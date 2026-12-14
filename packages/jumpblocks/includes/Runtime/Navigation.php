<?php
/**
 * The navigation runtime — enqueued only by a page that renders one.
 *
 * Same shape as `Runtime\Carousel` and for the same reason (Locked Decision 6).
 *
 * ## What is *not* here
 *
 * The reflow. A navigation with its script blocked is still a list of links, still keyboard
 * reachable, and still styled — because the bar-to-drawer change is CSS (`navigation/style.css`)
 * and the only thing this file does is toggle state. The one thing that genuinely needs script is
 * the drawer, and a drawer that cannot open is the failure mode we can live with; a menu that
 * disappears is not.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Runtime;

defined( 'ABSPATH' ) || exit;

/**
 * Collects navigation usage during render and enqueues the runtime once.
 */
final class Navigation {

	/**
	 * Whether anything on this page asked for the runtime.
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
	 * Register the page's need for the runtime.
	 *
	 * @return void
	 */
	public static function need(): void {
		self::$needed = true;
		if ( self::$hooked ) {
			return;
		}
		self::$hooked = true;
		add_action( 'wp_footer', array( self::class, 'enqueue' ), 1 );
	}

	/**
	 * Reset between renders. Test-facing.
	 *
	 * @return void
	 */
	public static function flush(): void {
		self::$needed = false;
	}

	/**
	 * Has anything on this page asked for it?
	 *
	 * @return boolean True when at least one navigation rendered.
	 */
	public static function is_needed(): bool {
		return self::$needed;
	}

	/**
	 * Enqueue the runtime, if the page asked for it.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		if ( ! self::$needed ) {
			return;
		}

		$asset_file = JUMPBLOCKS_DIR . 'build/runtime/navigation.asset.php';
		$asset      = is_readable( $asset_file )
			? require $asset_file
			: array(
				'dependencies' => array(),
				'version'      => \JumpBlocks\VERSION,
			);

		wp_enqueue_script(
			'jumpblocks-navigation',
			plugins_url( 'build/runtime/navigation.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);
	}
}
