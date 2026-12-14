<?php
/**
 * Gallery render callback. ADR-051.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Unused.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Media\Priority;
use JumpBlocks\Runtime\Carousel;
use JumpBlocks\Runtime\Lightbox;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => custom property. Mirrored in `styles.js` and compared by `tools/verify-blocks.php`.
 *
 * The grid and the treatment are gallery-wide by design: one crop, one radius, one filter across
 * the set. Per-image variation is what a Row of Image Pros is for, and a gallery that let every
 * tile differ would be that with extra steps.
 */
$jumpblocks_style_map = array(
	'columns'              => '--jb-gallery-columns',
	'gap'                  => '--jb-gallery-gap',
	'radiusStartStart'     => '--jb-gallery-radius-ss',
	'radiusStartEnd'       => '--jb-gallery-radius-se',
	'radiusEndStart'       => '--jb-gallery-radius-es',
	'radiusEndEnd'         => '--jb-gallery-radius-ee',
	'captionColor'         => '--jb-gallery-caption-color',
	'captionFontSize'      => '--jb-gallery-caption-font-size',
	'captionAlign'         => '--jb-gallery-caption-align',
	'marginBlockStart'     => '--jb-gallery-margin-block-start',
	'marginBlockEnd'       => '--jb-gallery-margin-block-end',
	'marginInlineStart'    => '--jb-gallery-margin-inline-start',
	'marginInlineEnd'      => '--jb-gallery-margin-inline-end',
	'maxWidth'             => '--jb-gallery-max-width',
	'arrowSize'            => '--jb-gallery-arrow-size',
	'arrowColor'           => '--jb-gallery-arrow-color',
	'arrowBackground'      => '--jb-gallery-arrow-bg',
	'arrowColorHover'      => '--jb-gallery-arrow-color-hover',
	'arrowBackgroundHover' => '--jb-gallery-arrow-bg-hover',
	'dotSize'              => '--jb-gallery-dot-size',
	'dotColor'             => '--jb-gallery-dot-color',
	'dotActiveColor'       => '--jb-gallery-dot-active-color',
	'thumbSize'            => '--jb-gallery-thumb-size',
	'thumbGap'             => '--jb-gallery-thumb-gap',
	'thumbActiveColor'     => '--jb-gallery-thumb-active-color',
	'thumbOpacity'         => '--jb-gallery-thumb-opacity',
);

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/gallery', $attributes, $jumpblocks_style_map );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/*
 * The stored ids are a reference, not a snapshot.
 *
 * Only the id is trusted: the url, alt and caption are re-read from the media library at render, so
 * an image replaced or re-described in the library is replaced and re-described everywhere it
 * appears. Storing the url would freeze a copy and produce the bug where fixing alt text in one
 * place fixes it nowhere.
 */
$jumpblocks_images = array();
foreach ( (array) ( $jumpblocks_attrs['images'] ?? array() ) as $jumpblocks_entry ) {
	$jumpblocks_id = is_array( $jumpblocks_entry ) ? ( $jumpblocks_entry['id'] ?? null ) : $jumpblocks_entry;
	if ( ! is_numeric( $jumpblocks_id ) ) {
		continue;
	}

	$jumpblocks_id = (int) $jumpblocks_id;
	if ( 'attachment' !== get_post_type( $jumpblocks_id ) || ! wp_attachment_is_image( $jumpblocks_id ) ) {
		/*
		 * An attachment deleted from the library costs a tile, not a fatal or a broken <img>. The
		 * image check is here rather than in the loop so the surviving count is known before
		 * anything renders — a carousel slide is labeled "3 of 12", and the 12 has to be the
		 * number actually drawn.
		 */
		continue;
	}

	$jumpblocks_images[] = $jumpblocks_id;
}

// An empty gallery renders nothing at all — no wrapper, no empty grid frame.
if ( array() === $jumpblocks_images ) {
	return;
}

$jumpblocks_arrange = (string) ( $jumpblocks_attrs['arrangement'] ?? 'grid' );
$jumpblocks_size    = (string) ( $jumpblocks_attrs['sizeSlug'] ?? 'large' );

/*
 * A ratio is a grid idea, and masonry is the arrangement that exists because the heights differ.
 * Dropping the attribute here rather than overriding it in CSS keeps the two out of a specificity
 * tie they would otherwise be in — `[data-ratio]` and `[data-arrangement]` weigh the same, so the
 * winner would be whichever rule came last in the file. The server knows the answer; it should say
 * it once.
 */
$jumpblocks_ratio    = 'masonry' === $jumpblocks_arrange
	? ''
	: (string) ( $jumpblocks_attrs['ratio'] ?? '' );
$jumpblocks_link     = (string) ( $jumpblocks_attrs['linkTo'] ?? 'none' );
$jumpblocks_lightbox = ! empty( $jumpblocks_attrs['lightbox'] ) && 'none' === $jumpblocks_link;
$jumpblocks_captions = ! empty( $jumpblocks_attrs['showCaption'] );
$jumpblocks_carousel = 'carousel' === $jumpblocks_arrange;
$jumpblocks_total    = count( $jumpblocks_images );
$jumpblocks_paging   = (string) ( $jumpblocks_attrs['pagination'] ?? 'dots' );
$jumpblocks_thumbs   = array();

ob_start();

foreach ( $jumpblocks_images as $jumpblocks_index => $jumpblocks_id ) {
	/*
	 * ADR-062. Inert unless this gallery is inside content that starts hidden, so it says nothing
	 * about carousel slides — whether a slide past the first is "not initially displayed" depends on
	 * how many the viewport shows, and that is a separate decision.
	 */
	$jumpblocks_img = wp_get_attachment_image(
		$jumpblocks_id,
		$jumpblocks_size,
		false,
		Priority::attributes( array( 'class' => 'jb-gallery__image' ) )
	);

	if ( '' === $jumpblocks_img ) {
		continue;
	}

	$jumpblocks_caption = wp_get_attachment_caption( $jumpblocks_id );
	$jumpblocks_full    = wp_get_attachment_image_url( $jumpblocks_id, 'full' );
	$jumpblocks_alt     = (string) get_post_meta( $jumpblocks_id, '_wp_attachment_image_alt', true );

	if ( $jumpblocks_carousel ) {
		/*
		 * `aria-roledescription="slide"` needs a role to describe, and a name of its own — a screen
		 * reader otherwise announces twelve identically named groups. Nothing is ever hidden here,
		 * so this is the whole of the slide bookkeeping.
		 */
		printf(
			'<figure class="jb-gallery__item" role="group" aria-roledescription="%1$s" aria-label="%2$s">',
			esc_attr__( 'slide', 'jumpblocks' ),
			esc_attr(
				sprintf(
					/* translators: 1: position of this image, 2: how many there are. */
					__( '%1$d of %2$d', 'jumpblocks' ),
					count( $jumpblocks_thumbs ) + 1,
					$jumpblocks_total
				)
			)
		);

		if ( 'thumbnails' === $jumpblocks_paging ) {
			$jumpblocks_thumbs[] = wp_get_attachment_image(
				$jumpblocks_id,
				'thumbnail',
				false,
				Priority::attributes( array( 'class' => 'jb-gallery__thumb-image' ) )
			);
		} else {
			$jumpblocks_thumbs[] = '';
		}
	} else {
		echo '<figure class="jb-gallery__item">';
	}

	/*
	 * Three ways a tile can behave, and only one of them is a link.
	 *
	 * The lightbox trigger is a `<button>`, not an anchor: it opens a dialog on this page rather
	 * than going anywhere, and a link that does not navigate is the single most common way a
	 * keyboard user is lied to. It carries the image's alt as its accessible name, because "Enlarge"
	 * twelve times in a row tells a screen-reader user nothing about which image they are enlarging.
	 */
	if ( $jumpblocks_lightbox ) {
		printf(
			'<button type="button" class="jb-gallery__trigger" data-jb-lightbox="%1$d" data-jb-full="%2$s" data-jb-caption="%3$s" aria-label="%4$s">%5$s</button>',
			(int) $jumpblocks_index,
			esc_url( (string) $jumpblocks_full ),
			esc_attr( (string) $jumpblocks_caption ),
			esc_attr(
				'' === $jumpblocks_alt
					/* translators: %d: the image's position in the gallery. */
					? sprintf( __( 'Enlarge image %d', 'jumpblocks' ), $jumpblocks_index + 1 )
					/* translators: %s: the image's alt text. */
					: sprintf( __( 'Enlarge: %s', 'jumpblocks' ), $jumpblocks_alt )
			),
			$jumpblocks_img // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes.
		);
	} elseif ( 'media' === $jumpblocks_link || 'attachment' === $jumpblocks_link ) {
		printf(
			'<a class="jb-gallery__link" href="%1$s">%2$s</a>',
			esc_url(
				'media' === $jumpblocks_link
					? (string) $jumpblocks_full
					: (string) get_attachment_link( $jumpblocks_id )
			),
			$jumpblocks_img // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes.
		);
	} else {
		echo $jumpblocks_img; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes.
	}

	if ( $jumpblocks_captions && '' !== $jumpblocks_caption ) {
		printf( '<figcaption class="jb-gallery__caption">%s</figcaption>', wp_kses_post( $jumpblocks_caption ) );
	}

	echo '</figure>';
}

$jumpblocks_tiles = (string) ob_get_clean();

if ( $jumpblocks_carousel ) {
	/*
	 * One enum rather than a boolean plus a position, for the same reason `pagination` is one: a
	 * placement setting that does nothing whenever arrows are switched off is a control that lies
	 * about what it governs. `over` lays them on the images, `outside` reserves room beside them.
	 */
	$jumpblocks_arrows = (string) ( $jumpblocks_attrs['arrows'] ?? 'over' );
	$jumpblocks_auto   = ! empty( $jumpblocks_attrs['autoplay'] );

	ob_start();

	echo '<div class="jb-gallery__viewport">';

	/*
	 * `tabindex="0"` because the track is a scrollable region, and a scrollable region that cannot
	 * be focused cannot be scrolled from the keyboard at all. This is the single attribute that
	 * makes the carousel operable with no script: focus the track, use the arrow keys, and CSS scroll
	 * snapping does the rest.
	 */
	printf(
		'<div class="jb-gallery__track" tabindex="0" role="group" aria-label="%s">%s</div>',
		esc_attr__( 'Images, scrollable', 'jumpblocks' ),
		$jumpblocks_tiles // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built and escaped above.
	);

	if ( 'none' !== $jumpblocks_arrows ) {
		printf(
			'<button type="button" class="jb-gallery__arrow is-prev" data-jb-carousel-prev aria-label="%s"></button>',
			esc_attr__( 'Previous image', 'jumpblocks' )
		);
		printf(
			'<button type="button" class="jb-gallery__arrow is-next" data-jb-carousel-next aria-label="%s"></button>',
			esc_attr__( 'Next image', 'jumpblocks' )
		);
	}

	echo '</div>';

	/*
	 * The pause button ships hidden and the runtime reveals it.
	 *
	 * WCAG 2.2.2 wants a way to stop anything that moves on its own — but a control that stops
	 * something which is not moving is worse than none. Autoplay never starts when the visitor asked
	 * for reduced motion, so whether it is really running is only known in the browser.
	 */
	if ( $jumpblocks_auto ) {
		echo '<button type="button" class="jb-gallery__pause" data-jb-carousel-pause hidden></button>';
	}

	if ( 'none' !== $jumpblocks_paging && $jumpblocks_total > 1 ) {
		printf(
			'<div class="jb-gallery__%s" role="group" aria-label="%s">',
			'thumbnails' === $jumpblocks_paging ? 'thumbs' : 'dots',
			esc_attr__( 'Choose an image', 'jumpblocks' )
		);

		foreach ( $jumpblocks_thumbs as $jumpblocks_at => $jumpblocks_thumb ) {
			printf(
				'<button type="button" class="jb-gallery__%1$s" data-jb-carousel-go="%2$d" aria-label="%3$s">%4$s</button>',
				'thumbnails' === $jumpblocks_paging ? 'thumb' : 'dot',
				(int) $jumpblocks_at,
				esc_attr(
					sprintf(
						/* translators: %d: position of the image in the gallery. */
						__( 'Show image %d', 'jumpblocks' ),
						$jumpblocks_at + 1
					)
				),
				$jumpblocks_thumb // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes.
			);
		}

		echo '</div>';
	}

	$jumpblocks_tiles = (string) ob_get_clean();

	// Asked for at render, which is the only moment we know the page contains one.
	Carousel::need();
}

$jumpblocks_extra = array( 'class' => 'jb-gallery' );

if ( '' !== $jumpblocks_ratio ) {
	$jumpblocks_extra['data-ratio'] = $jumpblocks_ratio;
}
if ( 'grid' !== $jumpblocks_arrange && '' !== $jumpblocks_arrange ) {
	$jumpblocks_extra['data-arrangement'] = $jumpblocks_arrange;
}
if ( '' !== (string) ( $jumpblocks_attrs['filterPreset'] ?? '' ) && 'none' !== $jumpblocks_attrs['filterPreset'] ) {
	$jumpblocks_extra['data-filter'] = (string) $jumpblocks_attrs['filterPreset'];
}
if ( $jumpblocks_carousel ) {
	$jumpblocks_extra['data-jb-carousel']     = '';
	$jumpblocks_extra['role']                 = 'group';
	$jumpblocks_extra['aria-roledescription'] = __( 'carousel', 'jumpblocks' );
	$jumpblocks_extra['aria-label']           = __( 'Gallery', 'jumpblocks' );

	if ( 'over' !== $jumpblocks_arrows ) {
		$jumpblocks_extra['data-arrows'] = $jumpblocks_arrows;
	}
	if ( ! empty( $jumpblocks_attrs['peek'] ) ) {
		$jumpblocks_extra['data-peek'] = '';
	}
	// The controls' look (QA 2026-11-20): gates for what a custom property cannot say.
	if ( 'arrow' === ( $jumpblocks_attrs['arrowIcon'] ?? '' ) ) {
		$jumpblocks_extra['data-arrow-icon'] = 'arrow';
	}
	if ( in_array( $jumpblocks_attrs['arrowShape'] ?? '', array( 'square', 'none' ), true ) ) {
		$jumpblocks_extra['data-arrow-shape'] = $jumpblocks_attrs['arrowShape'];
	}
	if ( 'bars' === ( $jumpblocks_attrs['dotStyle'] ?? '' ) ) {
		$jumpblocks_extra['data-dot-style'] = 'bars';
	}
	if ( ! empty( $jumpblocks_attrs['autoplay'] ) ) {
		$jumpblocks_extra['data-autoplay'] = '1';
		// Milliseconds since schema v2 (QA 2026-11-20); the runtime reads them as such.
		$jumpblocks_extra['data-interval'] = (string) (int) ( $jumpblocks_attrs['autoplayInterval'] ?? 5000 );
	}
}

if ( $jumpblocks_lightbox ) {
	$jumpblocks_extra['data-jb-gallery'] = 'lightbox';

	// Asked for at render, which is the only moment we know the page contains one.
	Lightbox::need();
}

printf(
	'<div %1$s>%2$s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_tiles // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built and escaped above.
);
