<?php
/**
 * JumpBlocks › UI kit: the component playground (ADR-104).
 *
 * Every kit component in every state, rendered by `src/kit/index.js` from the real components.
 * It is a review tool for the people building the UI, so it is registered only when `WP_DEBUG` is
 * on or the `jumpblocks_show_ui_kit` filter returns true — never on a production site by default.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and draws the playground.
 */
final class Kit {

	public const SLUG = 'jumpblocks-ui-kit';

	/**
	 * Hooks, when the playground is enabled.
	 *
	 * @return void
	 */
	public static function init(): void {
		/**
		 * Whether to register JumpBlocks › UI kit. Defaults to `WP_DEBUG`.
		 *
		 * @param bool $show Show the playground.
		 */
		if ( ! apply_filters( 'jumpblocks_show_ui_kit', defined( 'WP_DEBUG' ) && WP_DEBUG ) ) {
			return;
		}

		add_action( 'admin_menu', array( self::class, 'register' ), 30 );
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue' ) );
		add_filter( 'jumpblocks_frame_tabs', array( self::class, 'frame_tab' ), 20 );
	}

	/**
	 * The submenu entry.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_submenu_page(
			Styles::SLUG,
			__( 'UI kit', 'jumpblocks' ),
			__( 'UI kit', 'jumpblocks' ),
			Styles::CAPABILITY,
			self::SLUG,
			array( self::class, 'render' )
		);
	}

	/**
	 * The playground's masthead tab, pushed to the right end.
	 *
	 * @param array $tabs Slug => tab.
	 * @return array
	 */
	public static function frame_tab( array $tabs ): array {
		$tabs[ self::SLUG ] = array(
			'label' => __( 'UI kit', 'jumpblocks' ),
			'url'   => admin_url( 'admin.php?page=' . self::SLUG ),
			'icon'  => 'docs',
			'end'   => true,
		);

		return $tabs;
	}

	/**
	 * The bundle and the controls stylesheet.
	 *
	 * @param string $hook Admin page hook.
	 * @return void
	 */
	public static function enqueue( string $hook ): void {
		if ( ! str_ends_with( $hook, '_page_' . self::SLUG ) ) {
			return;
		}

		$asset_file = JUMPBLOCKS_DIR . 'build/kit.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;

		wp_enqueue_script(
			'jumpblocks-ui-kit',
			plugins_url( 'build/kit.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);
		wp_set_script_translations( 'jumpblocks-ui-kit', 'jumpblocks' );

		wp_enqueue_style( 'wp-components' );
		wp_enqueue_style( 'jumpblocks-ui' );
		foreach ( array( 'style-index', 'style-kit' ) as $name ) {
			if ( is_readable( JUMPBLOCKS_DIR . "build/{$name}.css" ) ) {
				wp_enqueue_style(
					'jumpblocks-' . $name,
					plugins_url( "build/{$name}.css", JUMPBLOCKS_FILE ),
					array( 'wp-components' ),
					$asset['version']
				);
			}
		}
	}

	/**
	 * The mount node, inside the admin frame.
	 *
	 * @return void
	 */
	public static function render(): void {
		echo '<div class="wrap">';
		Frame::open( self::SLUG );
		echo '<div id="' . esc_attr( self::SLUG ) . '"></div>';
		Frame::close();
		echo '</div>';
	}
}
