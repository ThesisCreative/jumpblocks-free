<?php
/**
 * Loading priority for images inside content that starts hidden.
 *
 * ## The defect
 *
 * Core awards `fetchpriority="high"` to the first content image it renders, on the reasoning that it
 * is probably the Largest Contentful Paint element. Measured on a dogfooded site, that image was a
 * photograph **inside a closed mega-menu panel that nobody had opened** — and the page's real LCP
 * element got nothing. Every site with a picture in its menu would inherit that.
 *
 * ## Core's answer, which this follows rather than invents
 *
 * WordPress 7.0 added exactly this concept, and `wp_get_loading_optimization_attributes()` documents
 * it in as many words: *"An IMG with fetchpriority=low is not initially displayed; it may be hidden
 * in the Navigation Overlay, or it may be occluded in a non-initial carousel slide."* Passing
 * `fetchpriority => 'low'` does three things at once, all of them wanted:
 *
 * 1. `fetchpriority="high"` is not added.
 * 2. `loading="lazy"` is **not** added either — the browser has no heuristic for when a hidden image
 *    is about to be revealed, so lazy is the wrong answer, not a safer one.
 * 3. The content media counter is not incremented, so the image does not push the page's real LCP
 *    candidate past the threshold. This is the part that matters most and the part a post-render
 *    pass cannot achieve.
 *
 * Core does the same for `core/navigation`'s overlay, for a collapsed `core/details`, and for a
 * collapsed `core/accordion-item`.
 *
 * ## Why a render-time flag rather than a pass over the finished HTML
 *
 * Core sets the attribute on markup and lets `wp_filter_content_tags()` read it later, which works
 * because `core/image` is static. **Ours is not.** `jumpblocks/image` calls
 * `wp_get_attachment_image()` in its own render callback, so core's optimizer has already run — and
 * already incremented the counter — by the time any ancestor sees the rendered string. Rewriting the
 * attribute afterwards would fix the appearance and leave the damage.
 *
 * So the signal has to arrive *before* the image renders. `pre_render_block` opens the window and
 * `render_block` closes it, with a depth counter because panels nest.
 *
 * Verified against WordPress 7.1 source (`wp-includes/media.php`, `wp_get_loading_optimization_attributes`).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Marks images rendered inside initially-hidden content as low priority.
 */
final class Priority {

	/**
	 * Blocks whose inner content is hidden until a person acts, and the test for "hidden".
	 *
	 * A nav item's panel exists only when it has inner blocks; a pane is hidden unless it opens.
	 * Each callback receives the parsed block and answers whether *this* instance starts hidden —
	 * an accordion pane set to open is not hidden and must keep its shot at being the LCP element.
	 *
	 * @var array<string, callable(array<string, mixed>): bool>
	 */
	private const HIDDEN = array(
		'jumpblocks/nav-item'       => array( self::class, 'is_panel' ),
		'jumpblocks/accordion-pane' => array( self::class, 'is_closed' ),
		'jumpblocks/tab-pane'       => array( self::class, 'is_closed' ),
	);

	/**
	 * How many enclosing hidden blocks are currently rendering.
	 *
	 * A counter rather than a boolean, because a panel can hold an accordion and the inner one
	 * closing must not reveal the outer one.
	 *
	 * @var integer
	 */
	private static int $depth = 0;

	/**
	 * Register the render window.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_filter( 'pre_render_block', array( self::class, 'open' ), 10, 2 );
		add_filter( 'render_block', array( self::class, 'close' ), 10, 2 );
	}

	/**
	 * Whether an image rendering right now is inside content that starts hidden.
	 *
	 * @return boolean True while a hidden block is rendering.
	 */
	public static function is_hidden(): bool {
		return self::$depth > 0;
	}

	/**
	 * Add the deprioritizing attribute when one is called for.
	 *
	 * Returns the attributes unchanged otherwise, so a caller can merge unconditionally rather than
	 * branching — a block that has to remember to ask is a block that will forget.
	 *
	 * @param array<string, string> $attr Image attributes bound for `wp_get_attachment_image()`.
	 * @return array<string, string> The attributes, possibly with `fetchpriority`.
	 */
	public static function attributes( array $attr ): array {
		if ( self::is_hidden() && ! isset( $attr['fetchpriority'] ) ) {
			$attr['fetchpriority'] = 'low';
		}

		return $attr;
	}

	/**
	 * Open the window before a hidden block's inner blocks render.
	 *
	 * Always returns the value it was given: this filter is being used as a notification, not to
	 * short-circuit anything.
	 *
	 * @param string|null $pre_render   Pre-rendered content, or null.
	 * @param mixed       $parsed_block The block about to render.
	 * @return string|null `$pre_render`, untouched.
	 */
	public static function open( $pre_render, mixed $parsed_block ) {
		if ( self::hides( $parsed_block ) ) {
			++self::$depth;
		}

		return $pre_render;
	}

	/**
	 * Close the window once the block has finished rendering.
	 *
	 * `render_block` runs even when `pre_render_block` short-circuited the block — core applies it
	 * to the short-circuit value too — so the counter balances however the block was produced. Our
	 * own conditions gate uses that short-circuit, so this is not hypothetical.
	 *
	 * @param mixed $block_content The rendered block.
	 * @param mixed $parsed_block  The block that rendered.
	 * @return string `$block_content`, untouched.
	 */
	public static function close( mixed $block_content, mixed $parsed_block ) {
		if ( self::hides( $parsed_block ) && self::$depth > 0 ) {
			--self::$depth;
		}

		return $block_content;
	}

	/**
	 * Whether this block hides its own inner blocks until a person acts.
	 *
	 * @param mixed $parsed_block Parsed block.
	 * @return boolean True when its contents start hidden.
	 */
	private static function hides( mixed $parsed_block ): bool {
		if ( ! is_array( $parsed_block ) ) {
			return false;
		}

		$name = $parsed_block['blockName'] ?? '';
		if ( ! isset( self::HIDDEN[ $name ] ) ) {
			return false;
		}

		return (bool) call_user_func( self::HIDDEN[ $name ], $parsed_block );
	}

	/**
	 * A nav item is a panel when it has inner blocks; a plain link has none.
	 *
	 * @param array<string, mixed> $parsed_block Parsed block.
	 * @return boolean True when the item opens a panel.
	 */
	private static function is_panel( array $parsed_block ): bool {
		return ! empty( $parsed_block['innerBlocks'] );
	}

	/**
	 * A pane is hidden unless it was set to start open.
	 *
	 * The accordion's "start all collapsed" parent setting can only make this *more* true, so
	 * reading the pane's own attribute is enough and needs no context.
	 *
	 * @param array<string, mixed> $parsed_block Parsed block.
	 * @return boolean True when the pane starts closed.
	 */
	private static function is_closed( array $parsed_block ): bool {
		return empty( $parsed_block['attrs']['initiallyOpen'] );
	}
}
