<?php
/**
 * The "keep one tab open" runtime — enqueued only by a page that renders a Tabs+ block.
 *
 * Same shape as `Runtime\Motion` and `Runtime\Slider`, and for the same reason: a page pays for this
 * when a block on it asked for it, and never otherwise (Locked Decision 6). The flag is raised during
 * render, which is the only moment we know what a page contains, and the enqueue happens once at
 * `wp_footer`.
 *
 * ADR-038 recorded that Tabs+ needed no runtime, and for the block's *behavior* that is still
 * true — switching, the keyboard and the ARIA all come from `<details name>`. This does not add a
 * behavior; it removes one, refusing the click that would close the only open tab. The distinction
 * matters for the failure mode: without this file the block still works and a visitor merely regains
 * the ability to collapse it.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Runtime;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and enqueues the tabs runtime.
 */
final class Tabs {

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
	 * @return boolean True when at least one Tabs+ block rendered.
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

		$asset_file = JUMPBLOCKS_DIR . 'build/runtime/tabs.asset.php';
		$asset      = is_readable( $asset_file )
			? require $asset_file
			: array(
				'dependencies' => array(),
				'version'      => \JumpBlocks\VERSION,
			);

		wp_enqueue_script(
			'jumpblocks-tabs',
			plugins_url( 'build/runtime/tabs.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);
	}
}
