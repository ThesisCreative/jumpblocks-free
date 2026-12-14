<?php
/**
 * The background slideshow runtime — enqueued only by a Row that actually runs one.
 *
 * Same shape as `Runtime\Motion`, and for the same reason: a page pays for this when a block on it
 * asked for it, and never otherwise (Locked Decision 6). The flag is raised during render, which is
 * the only moment we know what a page contains, and the enqueue happens once at `wp_footer`.
 *
 * ## Why this is ours rather than a library
 *
 * Kadence's row slideshow is Splide (13.1KB gzipped) or tiny-slider (13.0KB), plus a 2.5KB
 * initializer. Our whole-page JavaScript budget is 20KB gzipped, so adopting one would spend roughly
 * three quarters of it on decoration behind the content — and would need an ADR for a new runtime
 * dependency besides.
 *
 * The size is not the interesting part, though; the fit is. A carousel library exists to solve
 * problems a *background* does not have: variable slide widths, multiple slides in view, drag and
 * momentum, responsive breakpoint configs, infinite-clone bookkeeping, keyboard roving within a
 * list of real content. A background slideshow shows exactly one full-bleed layer at a time. What is
 * left after removing all of that is a timer, an index, and a class swap.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Runtime;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and enqueues the slideshow runtime.
 */
final class Slider {

	/**
	 * Whether a block on this page runs a slideshow.
	 *
	 * @var boolean
	 */
	private static bool $needed = false;

	/**
	 * Whether the footer hook is attached.
	 *
	 * @var boolean
	 */
	private static bool $hooked = false;

	/**
	 * Declare that this page runs a slideshow.
	 *
	 * @return void
	 */
	public static function need(): void {
		self::$needed = true;
		self::hook();
	}

	/**
	 * Forget that this page asked for the runtime.
	 *
	 * For the budget gate, which renders several pages in one process and has to weigh each on its
	 * own. Mirrors `Motion::flush()`.
	 *
	 * @return void
	 */
	public static function flush(): void {
		self::$needed = false;
	}

	/**
	 * Has anything on this page asked for the runtime?
	 *
	 * @return boolean True when at least one Row runs a slideshow.
	 */
	public static function is_needed(): bool {
		return self::$needed;
	}

	/**
	 * Attach the footer hook, once.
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
	 * Public and callable directly for the same reason `Motion::enqueue()` is: the budget gate has
	 * to measure what a real page enqueues, and firing `wp_footer` under WP-CLI would terminate the
	 * process — which is exactly how an earlier version of that gate ended up blind to a runtime it
	 * was supposed to be weighing.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		if ( ! self::$needed ) {
			return;
		}

		$asset_file = JUMPBLOCKS_DIR . 'build/runtime/slider.asset.php';
		$asset      = is_readable( $asset_file )
			? require $asset_file
			: array(
				'dependencies' => array(),
				'version'      => \JumpBlocks\VERSION,
			);

		wp_enqueue_script(
			'jumpblocks-slider',
			plugins_url( 'build/runtime/slider.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);
	}
}
