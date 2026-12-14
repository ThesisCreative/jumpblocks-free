<?php
/**
 * The scroll bar's width, as `--jb-scrollbar` on the root, for the full-bleed escape (2026-11-16).
 *
 * Full width escapes its container with `margin-inline: calc( 50% - 50vw )`. `vw` includes the
 * vertical scroll bar, so wherever the browser reserves space for one (Windows; macOS with "Show
 * scroll bars: Always") each side pushed out by half its width and every page with a full-width Row
 * was about 8px wider than the window, with a horizontal scroll bar. a client found it in
 * review; reproduced on all ten pages of a client site at 1440, 820 and 390px.
 *
 * CSS alone cannot know that width: a container unit on the root would mean restyling the theme's
 * `<html>`, which a plugin that runs on any theme does not do. So a few lines measure
 * `innerWidth − clientWidth`, and the escapes subtract half of it. With overlay scroll bars, or with
 * the script blocked, the variable is unset, the `0px` fallback applies, and the geometry is
 * byte-for-byte what it was.
 *
 * An inline script, not a file: it is about 300 bytes, and a request would cost more than it does.
 * Printed in the head when the block renders before `wp_head` (a block theme's template), otherwise
 * in the footer. Loaded only when something on the page escapes (Locked Decision 6), and always in
 * the editor canvas, which shows the same scroll bar and must not overflow where the page does not
 * (Principle 5).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Runtime;

defined( 'ABSPATH' ) || exit;

/**
 * Measures the scroll bar for the full-width escape.
 */
final class Scrollbar {

	/**
	 * Script handle.
	 */
	public const HANDLE = 'jumpblocks-scrollbar';

	/**
	 * The measurement.
	 *
	 * A ResizeObserver on `<html>` rather than only `resize`: the scroll bar also appears and
	 * disappears when the page's height changes (an accordion opening, an image loading), and that
	 * changes `<html>`'s width without resizing the window. Written only when the value changes, so
	 * the style write cannot feed itself.
	 */
	private const SCRIPT = '(()=>{const r=document.documentElement;let w=-1;const s=()=>{const n=Math.max(0,innerWidth-r.clientWidth);if(n!==w){w=n;r.style.setProperty("--jb-scrollbar",n+"px")}};s();addEventListener("resize",s);if(window.ResizeObserver){new ResizeObserver(s).observe(r)}})();';

	/**
	 * Whether something on this page escapes.
	 *
	 * @var boolean
	 */
	private static bool $needed = false;

	/**
	 * Register the editor hook.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'enqueue_block_assets', array( self::class, 'enqueue_editor' ) );
	}

	/**
	 * Declare that this page has a full-width escape.
	 *
	 * @return void
	 */
	public static function need(): void {
		self::$needed = true;
		self::enqueue();
	}

	/**
	 * Forget that this page asked, for the budget gate, which weighs several pages in one process.
	 *
	 * @return void
	 */
	public static function flush(): void {
		self::$needed = false;
	}

	/**
	 * Has anything on this page asked for the measurement?
	 *
	 * @return boolean True when a full-width Row, Container or Divider, or a content-edge Column, rendered.
	 */
	public static function is_needed(): bool {
		return self::$needed;
	}

	/**
	 * Enqueue the measurement. Idempotent.
	 *
	 * Public for the budget gate, which weighs what a real page enqueues.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		if ( wp_script_is( self::HANDLE, 'enqueued' ) ) {
			return;
		}
		if ( ! wp_script_is( self::HANDLE, 'registered' ) ) {
			// No source: the handle exists to carry the inline script.
			wp_register_script( self::HANDLE, false, array(), \JumpBlocks\VERSION, false ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.NotInFooter -- in the head when possible, so the first paint is already corrected.
			wp_add_inline_script( self::HANDLE, self::SCRIPT );
		}
		wp_enqueue_script( self::HANDLE );
	}

	/**
	 * The editor canvas.
	 *
	 * `enqueue_block_assets` fires on the front end too; that side is left to `need()`.
	 *
	 * @return void
	 */
	public static function enqueue_editor(): void {
		if ( is_admin() ) {
			self::enqueue();
		}
	}
}
