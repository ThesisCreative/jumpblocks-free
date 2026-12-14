<?php
/**
 * The carousel runtime, enqueued only by a page that renders one, and the markup blocks other than the Gallery
 * put around their slides. (The Gallery builds its own: its class names and thumbnails are its own.)
 *
 * Same shape as `Runtime\Lightbox` and `Runtime\Tabs`, and for the same reason: a page pays for
 * this when a block on it asked for it, and never otherwise (Locked Decision 6).
 *
 * The scrolling itself is CSS — `scroll-snap-type` on the track — so a page whose script is blocked
 * still has a working, swipeable, keyboard-scrollable gallery. This file adds the arrows, the
 * pagination and autoplay on top of it.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Runtime;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and enqueues the carousel runtime.
 */
final class Carousel {

	/**
	 * Whether a rendered block has asked for it.
	 *
	 * @var boolean
	 */
	private static bool $needed = false;

	/**
	 * Whether the footer hook is in place.
	 *
	 * @var boolean
	 */
	private static bool $hooked = false;

	/**
	 * Ask for the runtime. Called from a render callback.
	 *
	 * @return void
	 */
	public static function need(): void {
		self::$needed = true;
		self::hook();
	}

	/**
	 * A slide's attributes: a role to describe, and a name of its own ("3 of 12").
	 *
	 * @param integer $position The slide's position, from 1.
	 * @param integer $total    How many slides there are.
	 * @return string Escaped attributes, with a leading space.
	 */
	public static function slide_attributes( int $position, int $total ): string {
		return sprintf(
			' role="group" aria-roledescription="%1$s" aria-label="%2$s"',
			esc_attr__( 'slide', 'jumpblocks' ),
			/* translators: 1: position of this slide, 2: how many there are. */
			esc_attr( sprintf( __( '%1$d of %2$d', 'jumpblocks' ), $position, $total ) )
		);
	}

	/**
	 * Put slides in a scroller with its controls, and ask for the runtime. ADR-053 has the reasons for each part.
	 *
	 * @param string               $slides The slides' HTML, already escaped. Each slide is one element.
	 * @param integer              $total  How many slides there are.
	 * @param array<string, mixed> $attrs  Block attributes.
	 * @param string               $label  The scroller's name for a screen reader.
	 * @return string HTML.
	 */
	public static function wrap( string $slides, int $total, array $attrs, string $label ): string {
		$html = sprintf(
			'<div class="jb-carousel__viewport"><div class="jb-carousel__track" data-jb-carousel-track tabindex="0" role="group" aria-label="%1$s">%2$s</div>',
			esc_attr( $label ),
			$slides
		);

		// One slide has nowhere to go, so it gets no controls.
		if ( 'none' !== ( $attrs['arrows'] ?? 'over' ) && $total > 1 ) {
			$html .= sprintf(
				'<button type="button" class="jb-carousel__arrow is-prev" data-jb-carousel-prev aria-label="%1$s"></button><button type="button" class="jb-carousel__arrow is-next" data-jb-carousel-next aria-label="%2$s"></button>',
				esc_attr__( 'Previous slide', 'jumpblocks' ),
				esc_attr__( 'Next slide', 'jumpblocks' )
			);
		}
		$html .= '</div>';

		// Hidden until the runtime knows autoplay really started: it never does under reduced motion.
		if ( ! empty( $attrs['autoplay'] ) ) {
			$html .= '<button type="button" class="jb-carousel__pause" data-jb-carousel-pause hidden></button>';
		}

		if ( 'none' !== ( $attrs['pagination'] ?? 'dots' ) && $total > 1 ) {
			$html .= sprintf( '<div class="jb-carousel__dots" role="group" aria-label="%s">', esc_attr__( 'Choose a slide', 'jumpblocks' ) );
			for ( $at = 0; $at < $total; $at++ ) {
				$html .= sprintf(
					'<button type="button" class="jb-carousel__dot" data-jb-carousel-go="%1$d" aria-label="%2$s"></button>',
					$at,
					/* translators: %d: position of the slide. */
					esc_attr( sprintf( __( 'Show slide %d', 'jumpblocks' ), $at + 1 ) )
				);
			}
			$html .= '</div>';
		}

		self::need();

		return $html;
	}

	/**
	 * The attributes a carousel's wrapper carries. The block adds the `jb-carousel` class itself.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $label The carousel's name for a screen reader.
	 * @return array<string, string> Attributes, for `Renderer::wrapper_for()` to escape.
	 */
	public static function root_attributes( array $attrs, string $label ): array {
		$root = array(
			'data-jb-carousel'     => '',
			'role'                 => 'group',
			'aria-roledescription' => __( 'carousel', 'jumpblocks' ),
			'aria-label'           => $label,
		);

		// Only known values reach the page, whatever an import or a REST write stored.
		foreach ( array(
			'arrows'     => array( 'data-arrows', array( 'outside', 'none' ) ),
			'arrowIcon'  => array( 'data-arrow-icon', array( 'arrow' ) ),
			'arrowShape' => array( 'data-arrow-shape', array( 'square', 'none' ) ),
			'dotStyle'   => array( 'data-dot-style', array( 'bars' ) ),
		) as $name => list( $gate, $values ) ) {
			if ( in_array( $attrs[ $name ] ?? '', $values, true ) ) {
				$root[ $gate ] = $attrs[ $name ];
			}
		}
		if ( ! empty( $attrs['peek'] ) ) {
			$root['data-peek'] = '';
		}
		if ( ! empty( $attrs['autoplay'] ) ) {
			$root['data-autoplay'] = '1';
			$root['data-interval'] = (string) (int) ( $attrs['autoplayInterval'] ?? 5000 );
		}

		return $root;
	}

	/**
	 * Forget that anything asked for it.
	 *
	 * For the measurement gate, which renders several pages in one process and must weigh each
	 * one's assets on its own.
	 *
	 * @return void
	 */
	public static function flush(): void {
		self::$needed = false;
	}

	/**
	 * Has anything on this page asked for the runtime?
	 *
	 * @return boolean True when at least one block asked.
	 */
	public static function is_needed(): bool {
		return self::$needed;
	}

	/**
	 * Arrange for the enqueue, once.
	 *
	 * @return void
	 */
	private static function hook(): void {
		if ( self::$hooked ) {
			return;
		}
		self::$hooked = true;

		add_action( 'wp_footer', array( self::class, 'enqueue' ), 1 );
	}

	/**
	 * Enqueue the runtime, if the page asked for it.
	 *
	 * Public and callable directly for the same reason `Tabs::enqueue()` is: the budget gate has to
	 * measure what a real page enqueues, and firing `wp_footer` under WP-CLI would terminate the
	 * process.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		if ( ! self::$needed ) {
			return;
		}

		$asset_file = JUMPBLOCKS_DIR . 'build/runtime/carousel.asset.php';
		$asset      = is_readable( $asset_file )
			? require $asset_file
			: array(
				'dependencies' => array(),
				'version'      => \JumpBlocks\VERSION,
			);

		wp_enqueue_script(
			'jumpblocks-carousel',
			plugins_url( 'build/runtime/carousel.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);

		/*
		 * One label, for the one control the runtime creates rather than renders.
		 *
		 * Everything else the carousel needs — the arrows, the dots, the thumbnails — is real markup
		 * from `render.php` and is already translated there. Only the pause button is labeled here,
		 * because it is the piece the script owns.
		 */
		wp_add_inline_script(
			'jumpblocks-carousel',
			'window.jumpBlocksCarousel=' . wp_json_encode(
				array(
					'pause' => __( 'Stop the slideshow', 'jumpblocks' ),
				)
			) . ';',
			'before'
		);
	}
}
