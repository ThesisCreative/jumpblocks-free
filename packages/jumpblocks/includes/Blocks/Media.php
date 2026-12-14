<?php
/**
 * The Row's video and slideshow backgrounds — the two that are *markup* rather than style.
 *
 * ## Why these are elements and not background layers
 *
 * Color, gradient and image all resolve to a `background-image` on the row, which is why they live
 * in `Styles\Background` and cost no markup at all. Video and slides cannot: a `<video>` is an
 * element, and a slideshow is several stacked elements that a runtime cross-fades between. This
 * follows the divider precedent — a real `<span>` per edge — for the same reason, that CSS has no
 * way to express the thing.
 *
 * ## Identifiers, never URLs
 *
 * `Styles\Background` refuses to put a stored URL inside `url()` because a URL is a composite value
 * `Styles\Value` cannot allow-list by shape. The same discipline holds here even though these
 * values reach HTML attributes rather than a `<style>` element, where escaping is available and
 * used:
 *
 *   - a **local** video is an attachment ID, resolved through `wp_get_attachment_url()`;
 *   - a **YouTube** video is an 11-character id matched against `[A-Za-z0-9_-]{11}`;
 *   - a **Vimeo** video is a run of digits;
 *   - a **slide image** is an attachment ID rendered by `wp_get_attachment_image()`, which brings
 *     `srcset`, sizes and dimensions with it rather than us hand-building an `<img>`.
 *
 * The embed URL is then *constructed here* from a validated id. Nothing a user typed is ever
 * interpolated whole. An id that fails its pattern renders no media at all, which is the same way
 * an unknown divider shape and a missing icon already degrade.
 *
 * YouTube is embedded through `youtube-nocookie.com`. It is the same player, and it is the variant
 * that does not write tracking cookies until playback — a background video the visitor never asked
 * to watch should not be the thing that sets them.
 *
 * ## What the browser is asked for, and what it may refuse
 *
 * A background video is `autoplay`, `playsinline` and — unless the designer turns it off — `muted`.
 * Muted is not decoration: every evergreen browser blocks autoplay *with* sound, so an unmuted
 * background video simply will not start. The control stays available because the designer may
 * legitimately want a click-to-play hero, and the editor says so rather than leaving them to
 * discover it on the front end (Principle 5).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Builds the Row's media background markup.
 */
final class Media {

	/**
	 * YouTube's id alphabet and length, as the URL form has used since v3 of their API.
	 */
	private const YOUTUBE_ID = '/^[A-Za-z0-9_-]{11}$/';

	/**
	 * A Vimeo id is a plain integer, kept as a string so a 64-bit id never meets a float.
	 */
	private const VIMEO_ID = '/^[0-9]{1,20}$/';

	/**
	 * The media layer for a row, or an empty string when there is nothing to show.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return string Markup.
	 */
	public static function markup( array $attributes ): string {
		switch ( $attributes['backgroundType'] ?? 'color' ) {
			case 'video':
				return self::video( $attributes );

			case 'slider':
				return self::slider( $attributes );

			/*
			 * An image is a CSS background — *unless* it has to move.
			 *
			 * `background-position` is a percentage of the overflow the image happens to have after
			 * `cover` scales it, and that overflow is a property of the picture, not of the setting.
			 * A 1500x1200 photo in a 1440x810 row overflows by 342px, so the full travel a parallax
			 * depth of 30 asks for measured **205px**; a wider photo in a taller row overflows by
			 * almost nothing and moves almost nothing, at any depth. The setting could not deliver
			 * what it promised, and could not say so.
			 *
			 * With parallax on, the image is therefore rendered as an element in the media layer —
			 * the same layer video and slides use — which is overscanned by the depth and moved by a
			 * transform. Travel then depends on the row and the setting, not on the photograph.
			 */
			case 'image':
				return true === ( $attributes['backgroundParallax'] ?? false )
					? self::image_layer( $attributes )
					: '';

			default:
				return '';
		}
	}

	/**
	 * A parallaxing image, as an element rather than a background.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return string Markup.
	 */
	private static function image_layer( array $attributes ): string {
		$id = $attributes['backgroundImageId'] ?? null;
		if ( ! is_numeric( $id ) || (int) $id <= 0 ) {
			return '';
		}

		/*
		 * `object-fit` cannot read the responsive custom property the background used, so the base
		 * value is resolved here and travels as a gate. A per-breakpoint fit alongside parallax is
		 * an edge this deliberately does not chase: the base value applies at every width.
		 */
		$size = $attributes['backgroundSize'] ?? 'cover';
		if ( is_array( $size ) ) {
			$size = $size['desktop'] ?? reset( $size );
		}

		$fit = match ( is_string( $size ) ? $size : 'cover' ) {
			'contain' => 'contain',
			'auto'    => 'none',
			default   => 'cover',
		};

		$image = wp_get_attachment_image(
			(int) $id,
			'full',
			false,
			array(
				'class' => 'jb-row__image',
				'alt'   => '',
			)
		);

		if ( '' === $image ) {
			// The attachment is gone. Render nothing, exactly as the background layer would have.
			return '';
		}

		return sprintf(
			'<div class="jb-row__media" data-media="image" data-fit="%1$s" aria-hidden="true">%2$s</div>',
			esc_attr( $fit ),
			$image
		);
	}

	/**
	 * Whether the row's media layer needs the slideshow runtime.
	 *
	 * Asked by the render callback so the script is enqueued per *instance* rather than per block
	 * type: a page whose only Row has an image background must not pay for the slider (Locked
	 * Decision 6). A slideshow of fewer than two slides is a still image and needs no runtime.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return boolean
	 */
	public static function needs_runtime( array $attributes ): bool {
		return 'slider' === ( $attributes['backgroundType'] ?? 'color' )
			&& count( self::slides( $attributes ) ) > 1;
	}

	/**
	 * The video layer.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return string Markup.
	 */
	private static function video( array $attributes ): string {
		$source = $attributes['backgroundVideoSource'] ?? 'local';

		$inner = match ( $source ) {
			'youtube' => self::embed(
				'youtube',
				$attributes['backgroundVideoYouTubeId'] ?? '',
				$attributes
			),
			'vimeo'   => self::embed(
				'vimeo',
				$attributes['backgroundVideoVimeoId'] ?? '',
				$attributes
			),
			default   => self::local_video( $attributes ),
		};

		if ( '' === $inner ) {
			return '';
		}

		/*
		 * Hidden from assistive technology *unless* it has controls.
		 *
		 * A decorative video carries no information a screen reader user needs, and announcing an
		 * unlabeled media element in the middle of a layout is noise. The moment controls are on it
		 * stops being decoration: it is an operable widget, so it has to stay in the accessibility
		 * tree and remain reachable, and `pointer-events` has to reach it (see `style.css`).
		 */
		$interactive = true === ( $attributes['backgroundVideoControls'] ?? false );

		return sprintf(
			'<div class="jb-row__media" data-media="video"%1$s>%2$s</div>',
			$interactive ? '' : ' aria-hidden="true"',
			$inner
		);
	}

	/**
	 * A self-hosted video, resolved from its attachment.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return string Markup.
	 */
	private static function local_video( array $attributes ): string {
		$id = $attributes['backgroundVideoId'] ?? null;
		if ( ! is_numeric( $id ) || (int) $id <= 0 ) {
			return '';
		}

		$url = wp_get_attachment_url( (int) $id );
		if ( ! is_string( $url ) || '' === $url ) {
			// The attachment was deleted. Render nothing rather than a broken source.
			return '';
		}

		$flags = array( 'autoplay', 'playsinline' );
		if ( false !== ( $attributes['backgroundVideoLoop'] ?? true ) ) {
			$flags[] = 'loop';
		}
		if ( false !== ( $attributes['backgroundVideoMuted'] ?? true ) ) {
			$flags[] = 'muted';
		}
		if ( true === ( $attributes['backgroundVideoControls'] ?? false ) ) {
			$flags[] = 'controls';
		}

		$poster    = '';
		$poster_id = $attributes['backgroundVideoPosterId'] ?? null;
		if ( is_numeric( $poster_id ) && (int) $poster_id > 0 ) {
			$poster_url = wp_get_attachment_image_url( (int) $poster_id, 'full' );
			if ( is_string( $poster_url ) && '' !== $poster_url ) {
				$poster = sprintf( ' poster="%s"', esc_url( $poster_url ) );
			}
		}

		/*
		 * `preload="metadata"`, not `auto`.
		 *
		 * A background video is decoration the visitor did not ask for, and `auto` invites the
		 * browser to pull the whole file before anything else on the page finishes. Metadata is
		 * enough for the first frame; autoplay starts the rest.
		 */
		$jumpblocks_mime = get_post_mime_type( (int) $id );

		return sprintf(
			'<video class="jb-row__video" %1$s preload="metadata"%2$s><source src="%3$s" type="%4$s" /></video>',
			implode( ' ', $flags ),
			$poster,
			esc_url( $url ),
			esc_attr( is_string( $jumpblocks_mime ) && '' !== $jumpblocks_mime ? $jumpblocks_mime : 'video/mp4' )
		);
	}

	/**
	 * A third-party player, embedded from a validated id.
	 *
	 * @param string               $provider   Either `youtube` or `vimeo`.
	 * @param mixed                $id         Stored identifier.
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return string Markup.
	 */
	private static function embed( string $provider, mixed $id, array $attributes ): string {
		if ( ! is_string( $id ) || '' === $id ) {
			return '';
		}

		$pattern = 'youtube' === $provider ? self::YOUTUBE_ID : self::VIMEO_ID;
		if ( 1 !== preg_match( $pattern, $id ) ) {
			return '';
		}

		$loop     = false !== ( $attributes['backgroundVideoLoop'] ?? true );
		$muted    = false !== ( $attributes['backgroundVideoMuted'] ?? true );
		$controls = true === ( $attributes['backgroundVideoControls'] ?? false );

		if ( 'youtube' === $provider ) {
			$args = array(
				'autoplay'       => '1',
				'mute'           => $muted ? '1' : '0',
				'controls'       => $controls ? '1' : '0',
				'loop'           => $loop ? '1' : '0',
				// Looping a single video requires naming it as its own one-item playlist.
				'playlist'       => $id,
				'playsinline'    => '1',
				'modestbranding' => '1',
				'rel'            => '0',
			);

			$src = add_query_arg( $args, sprintf( 'https://www.youtube-nocookie.com/embed/%s', $id ) );
		} else {
			$args = array(
				// Vimeo's own parameter for exactly this job: no controls, no title, no chrome.
				'background' => $controls ? '0' : '1',
				'autoplay'   => '1',
				'muted'      => $muted ? '1' : '0',
				'loop'       => $loop ? '1' : '0',
			);

			$src = add_query_arg( $args, sprintf( 'https://player.vimeo.com/video/%s', $id ) );
		}

		/*
		 * Wrapped, because the iframe already carries a transform to centre itself over the row and
		 * parallax animates a transform too — the second would replace the first and knock the
		 * player off centre. The frame is what moves; the player stays centred inside it.
		 */
		return sprintf(
			'<div class="jb-row__embed-frame"><iframe class="jb-row__video jb-row__video--embed" src="%1$s" title="%2$s" frameborder="0" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>',
			esc_url( $src ),
			esc_attr__( 'Background video', 'jumpblocks' )
		);
	}

	/**
	 * The stored slides, filtered down to the ones that can actually render.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return array<int, array<string, mixed>> Usable slides.
	 */
	private static function slides( array $attributes ): array {
		$slides = $attributes['backgroundSlides'] ?? array();
		if ( ! is_array( $slides ) ) {
			return array();
		}

		$usable = array();
		foreach ( $slides as $slide ) {
			if ( ! is_array( $slide ) ) {
				continue;
			}

			$type = $slide['type'] ?? 'image';

			if ( 'color' === $type ) {
				if ( is_string( $slide['color'] ?? null ) && '' !== $slide['color'] ) {
					$usable[] = $slide;
				}
				continue;
			}

			$id = $slide['imageId'] ?? null;
			if ( is_numeric( $id ) && (int) $id > 0 ) {
				$usable[] = $slide;
			}
		}

		return $usable;
	}

	/**
	 * The slideshow layer.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return string Markup.
	 */
	private static function slider( array $attributes ): string {
		$slides = self::slides( $attributes );
		if ( array() === $slides ) {
			return '';
		}

		$autoplay = false !== ( $attributes['backgroundSliderAutoplay'] ?? true ) && count( $slides ) > 1;

		$panes = '';
		foreach ( $slides as $index => $slide ) {
			$panes .= self::slide( $slide, 0 === $index );
		}

		$controls = count( $slides ) > 1
			? self::arrows( $attributes ) . self::dots( $attributes, count( $slides ) ) . self::pause( $autoplay )
			: '';

		/*
		 * The layer is `aria-hidden` but its *controls* are not, so they are siblings rather than
		 * children of the hidden region — an `aria-hidden` ancestor takes its whole subtree out of
		 * the accessibility tree, focusable descendants included, which would leave a keyboard user
		 * able to reach a pause button no screen reader could name.
		 */
		/*
		 * The transition duration reaches CSS through the element's own `style` attribute rather
		 * than the generated stylesheet. `Styles\Value` allow-lists by shape and a bare millisecond
		 * count is not one of its shapes; casting to `int` here is both simpler and stricter than
		 * teaching it a new one for a single number.
		 */
		return sprintf(
			'<div class="jb-row__media" data-media="slider" data-transition="%1$s" data-interval="%2$d" data-speed="%3$d"%4$s style="--jb-row-slider-speed:%3$dms"><div class="jb-row__slides" aria-hidden="true">%5$s</div>%6$s</div>',
			esc_attr(
				in_array( $attributes['backgroundSliderTransition'] ?? 'fade', array( 'fade', 'slide' ), true )
				? $attributes['backgroundSliderTransition'] ?? 'fade'
				: 'fade'
			),
			max( 1000, (int) ( $attributes['backgroundSliderInterval'] ?? 7000 ) ),
			max( 0, (int) ( $attributes['backgroundSliderSpeed'] ?? 400 ) ),
			$autoplay ? ' data-autoplay="1"' : '',
			$panes,
			$controls
		);
	}

	/**
	 * One slide.
	 *
	 * @param array<string, mixed> $slide  Stored slide.
	 * @param boolean              $active Whether it is the one shown first.
	 * @return string Markup.
	 */
	private static function slide( array $slide, bool $active ): string {
		$class = 'jb-row__slide' . ( $active ? ' is-active' : '' );

		if ( 'color' === ( $slide['type'] ?? 'image' ) ) {
			/*
			 * The color runs through `sanitize_hex_color()` rather than the token pipeline that
			 * `backgroundColor` uses. A slide is stored inside an array, and `Styles\Value` reads
			 * flat attributes by name — reaching into array members would mean teaching it a second
			 * shape. A literal hex is the honest limit, and the picker offers palette colors as
			 * resolved values.
			 */
			$color = sanitize_hex_color( (string) $slide['color'] );
			if ( null === $color || '' === $color ) {
				return '';
			}

			return sprintf(
				'<div class="%1$s" data-slide="color" style="background-color:%2$s"></div>',
				esc_attr( $class ),
				esc_attr( $color )
			);
		}

		/*
		 * `wp_get_attachment_image()` rather than a hand-built `<img>`: it brings `srcset`, `sizes`
		 * and intrinsic dimensions, which is core infrastructure we are told to use rather than
		 * reimplement (Principle 2). `alt` is empty on purpose — the slide is decoration behind
		 * content, and its wrapper is already `aria-hidden`.
		 */
		$image = wp_get_attachment_image(
			(int) $slide['imageId'],
			'full',
			false,
			array(
				'class'   => 'jb-row__slide-image',
				'alt'     => '',
				'loading' => $active ? 'eager' : 'lazy',
			)
		);

		if ( '' === $image ) {
			return '';
		}

		return sprintf(
			'<div class="%1$s" data-slide="image">%2$s</div>',
			esc_attr( $class ),
			$image
		);
	}

	/**
	 * Previous/next controls.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return string Markup.
	 */
	private static function arrows( array $attributes ): string {
		$style = $attributes['backgroundSliderArrows'] ?? 'none';
		if ( ! in_array( $style, array( 'light', 'dark' ), true ) ) {
			return '';
		}

		return sprintf(
			'<button type="button" class="jb-row__slider-arrow" data-slider-arrow="prev" data-tone="%1$s"><span class="screen-reader-text">%2$s</span></button>'
			. '<button type="button" class="jb-row__slider-arrow" data-slider-arrow="next" data-tone="%1$s"><span class="screen-reader-text">%3$s</span></button>',
			esc_attr( $style ),
			esc_html__( 'Previous background slide', 'jumpblocks' ),
			esc_html__( 'Next background slide', 'jumpblocks' )
		);
	}

	/**
	 * Position indicators.
	 *
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @param integer              $count      Slide count.
	 * @return string Markup.
	 */
	private static function dots( array $attributes, int $count ): string {
		$style = $attributes['backgroundSliderDots'] ?? 'none';
		if ( ! in_array( $style, array( 'light', 'dark' ), true ) ) {
			return '';
		}

		$buttons = '';
		for ( $i = 0; $i < $count; $i++ ) {
			$buttons .= sprintf(
				'<button type="button" class="jb-row__slider-dot%1$s" data-slider-dot="%2$d"><span class="screen-reader-text">%3$s</span></button>',
				0 === $i ? ' is-active' : '',
				$i,
				esc_html(
					sprintf(
						/* translators: %d: slide number. */
						__( 'Show background slide %d', 'jumpblocks' ),
						$i + 1
					)
				)
			);
		}

		return sprintf(
			'<div class="jb-row__slider-dots" data-tone="%1$s">%2$s</div>',
			esc_attr( $style ),
			$buttons
		);
	}

	/**
	 * The pause control.
	 *
	 * **Not optional, and that is a deliberate difference from Kadence**, whose slider defaults to
	 * `autoPlay: true`, a 7-second interval and `showPauseButton: false`. Content that moves on its
	 * own for more than five seconds has to be pausable — WCAG 2.2.2, Pause/Stop/Hide — so a
	 * setting that can switch the pause button off is a setting that can produce an inaccessible
	 * page. Accessibility is a launch requirement here, so there is no attribute for this: the
	 * button exists whenever the slideshow advances by itself, and not at all when it does not.
	 *
	 * @param boolean $autoplay Whether the slideshow advances on its own.
	 * @return string Markup.
	 */
	private static function pause( bool $autoplay ): string {
		if ( ! $autoplay ) {
			return '';
		}

		return sprintf(
			'<button type="button" class="jb-row__slider-pause" data-slider-pause aria-pressed="false"><span class="screen-reader-text">%s</span></button>',
			esc_html__( 'Pause background slideshow', 'jumpblocks' )
		);
	}
}
