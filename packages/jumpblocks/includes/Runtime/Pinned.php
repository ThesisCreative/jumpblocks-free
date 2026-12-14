<?php
/**
 * The runtime for a pinned row: reveal on scroll, dismiss, and remember the dismissal.
 *
 * Loaded only when a row on the page is actually pinned (Locked Decision 6), and only for the
 * behaviors that need JavaScript. **The pinning itself is CSS** — `position: fixed` is applied from
 * the block's own stylesheet, so a row pinned with `trigger: load` and no dismiss button is correct
 * with this script blocked, which is the ADR-016 shape rather than a new one.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Runtime;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and enqueues the tabs runtime.
 */
final class Pinned {

	/**
	 * Whether a block on this page renders tabs.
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
	 * Declare that this page renders tabs.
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
	 * @return boolean True when at least one Pro Pinned block rendered.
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
	 * process.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		if ( ! self::$needed ) {
			return;
		}

		$asset_file = JUMPBLOCKS_DIR . 'build/runtime/pinned.asset.php';
		$asset      = is_readable( $asset_file )
			? require $asset_file
			: array(
				'dependencies' => array(),
				'version'      => \JumpBlocks\VERSION,
			);

		wp_enqueue_script(
			'jumpblocks-pinned',
			plugins_url( 'build/runtime/pinned.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);
	}
}
