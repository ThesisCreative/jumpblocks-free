<?php
/**
 * The header runtime — enqueued only by a page that renders a header needing one.
 *
 * Same shape as `Runtime\Navigation` and for the same reason (Locked Decision 6).
 *
 * A header that never sticks, never goes transparent and never collapses asks for nothing: it is a
 * styled `<header>`, and the script would have no work to do. `render.php` makes that call rather
 * than this class, because it is the thing that knows the attributes.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Runtime;

defined( 'ABSPATH' ) || exit;

/**
 * Collects header usage during render and enqueues the runtime once.
 */
final class Header {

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
	 * @return boolean True when at least one header needs behavior.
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

		$asset_file = JUMPBLOCKS_DIR . 'build/runtime/header.asset.php';
		$asset      = is_readable( $asset_file )
			? require $asset_file
			: array(
				'dependencies' => array(),
				'version'      => \JumpBlocks\VERSION,
			);

		wp_enqueue_script(
			'jumpblocks-header',
			plugins_url( 'build/runtime/header.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);
	}
}
