<?php
/**
 * Collects instance CSS during rendering and prints it once.
 *
 * This is where Locked Decision 7 is actually enforced: a block's CSS reaches the page only
 * because that block rendered. There is no content scan and no guessing — the render callback
 * is the proof.
 *
 * Deduplication is by instance class, so a block rendered twice in one request (a query loop
 * re-rendering the same template, say) contributes its rules once.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Per-request store of generated CSS.
 */
final class Registry {

	/**
	 * Instance class => each distinct CSS it rendered with, keyed by itself.
	 *
	 * @var array<string, array<string, string>>
	 */
	private static array $rules = array();

	/**
	 * Block names that have rendered this request.
	 *
	 * @var array<string, true>
	 */
	private static array $rendered = array();

	/**
	 * Whether output has been hooked yet.
	 *
	 * @var boolean
	 */
	private static bool $hooked = false;

	/**
	 * Record CSS for one instance.
	 *
	 * @param string $block_name     Full block name.
	 * @param string $instance_class Instance class, without the leading dot.
	 * @param string $css            Generated CSS.
	 * @return void
	 */
	public static function add( string $block_name, string $instance_class, string $css ): void {
		self::$rendered[ $block_name ] = true;

		if ( '' === $css || isset( self::$rules[ $instance_class ][ $css ] ) ) {
			return;
		}

		/*
		 * One instance can render twice with different CSS: a saved menu shown by a core Navigation
		 * outside any header and again in a header's drawer, where a Row adds its drawer-width rules
		 * (Layout::css(), `$tray`). Keeping only the first dropped those, so the mega panel kept its
		 * desktop columns in a 400px drawer. Each version is complete, so the later one restates the
		 * earlier in order.
		 */
		self::$rules[ $instance_class ][ $css ] = $css;
		self::hook();
	}

	/**
	 * Has this block rendered during this request?
	 *
	 * @param string $block_name Full block name.
	 * @return boolean True when it has.
	 */
	public static function has_rendered( string $block_name ): bool {
		return isset( self::$rendered[ $block_name ] );
	}

	/**
	 * All collected CSS, in insertion order.
	 *
	 * Insertion order is document order, since blocks render in document order. That makes the
	 * output stable and diffable.
	 *
	 * @return string Concatenated CSS.
	 */
	public static function get_css(): string {
		return implode( '', array_merge( ...array_values( array_map( 'array_values', self::$rules ) ) ) );
	}

	/**
	 * Reset. Tests only.
	 *
	 * @return void
	 */
	public static function flush(): void {
		self::$rules    = array();
		self::$rendered = array();
	}

	/**
	 * Arrange for the collected CSS to be printed.
	 *
	 * Uses core's own mechanism rather than inventing one. `wp_enqueue_block_support_styles()`
	 * targets `wp_head` in block themes and `wp_footer` otherwise — but in a block theme the
	 * template renders inside the body, after `wp_head` has already fired, so a callback added
	 * during rendering would never run. `wp_footer` is therefore the only hook that is
	 * guaranteed to be ahead of us at the point a block renders.
	 *
	 * Printing in the footer is a real trade-off: it is late enough to cause a flash of
	 * unstyled content on a cold cache. Resolving it properly means generating this CSS before
	 * `wp_head`, which requires knowing the page's blocks before rendering them. That is a
	 * step-5 concern, tracked against the ADR-003 performance gate rather than guessed at now.
	 *
	 * @return void
	 */
	private static function hook(): void {
		if ( self::$hooked ) {
			return;
		}
		self::$hooked = true;

		add_action(
			'wp_footer',
			static function (): void {
				$css = self::get_css();
				if ( '' === $css ) {
					return;
				}
				// Inline-only handle: there is no file to cache-bust, so a version would be noise.
				wp_register_style( 'jumpblocks-instances', false, array(), \JumpBlocks\VERSION );
				wp_add_inline_style( 'jumpblocks-instances', $css );
				wp_enqueue_style( 'jumpblocks-instances' );
			},
			1
		);
	}
}
