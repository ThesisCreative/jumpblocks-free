<?php
/**
 * The gallery lightbox runtime. ADR-051.
 *
 * Enqueued only by a page that actually renders a Gallery with the lightbox on — Locked Decision 6,
 * and the reason the render callback is the right place to ask: it is the only moment we know what
 * a page contains.
 *
 * Core ships a lightbox of its own and this is deliberately not it. Core's is bound to `core/image`
 * through the Interactivity API, which arrives as a 14.8KB gzipped static dependency on top of its
 * own 2.5KB — against a 20KB budget for a whole page, and beside the 1.0KB every runtime we ship
 * today comes to combined. ADR-051 has the measurement and the rest of the argument.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Runtime;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and enqueues the lightbox runtime.
 */
final class Lightbox {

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

		$asset_file = JUMPBLOCKS_DIR . 'build/runtime/lightbox.asset.php';
		$asset      = is_readable( $asset_file )
			? require $asset_file
			: array(
				'dependencies' => array(),
				'version'      => \JumpBlocks\VERSION,
			);

		wp_enqueue_script(
			'jumpblocks-lightbox',
			plugins_url( 'build/runtime/lightbox.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);

		// The dialog's styles travel with the runtime rather than with a block, because more than one
		// block opens it (Gallery, and Image+ since 2026-10-20). See `src/runtime/lightbox.css`.
		wp_enqueue_style(
			'jumpblocks-lightbox',
			plugins_url( 'build/runtime/lightbox.css', JUMPBLOCKS_FILE ),
			array(),
			$asset['version']
		);

		/*
		 * The dialog's own labels, translated here rather than in JavaScript.
		 *
		 * The runtime builds its chrome in the browser, so the strings cannot come from a PHP
		 * `__()` at that point. Passing them in keeps the whole block translatable without shipping
		 * `wp-i18n` — which would cost more than the runtime does.
		 */
		wp_add_inline_script(
			'jumpblocks-lightbox',
			'window.jumpBlocksLightbox=' . wp_json_encode(
				array(
					'label'    => __( 'Image viewer', 'jumpblocks' ),
					'close'    => __( 'Close', 'jumpblocks' ),
					'previous' => __( 'Previous image', 'jumpblocks' ),
					'next'     => __( 'Next image', 'jumpblocks' ),
				)
			) . ';',
			'before'
		);
	}
}
