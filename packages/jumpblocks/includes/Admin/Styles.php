<?php
/**
 * The Styles hub — `JumpBlocks → Styles` (ADR-022).
 *
 * ## Why an admin screen and not the Site Editor
 *
 * `wp-admin/menu.php:227` gates Appearance → Editor on `wp_is_block_theme()`, so Global Styles does
 * not exist on the classic and hybrid themes ADR-009 commits us to — which are the sites we exist to
 * convert. Verified against WordPress 7.0.2.
 *
 * ## Why a top-level menu and not under Appearance
 *
 * Appearance is theme territory, and ADR-007 spent its whole argument establishing that these tokens
 * are ours rather than the theme's. Filing them there undercuts that exactly where a user forms
 * their mental model, and on a block theme it would sit beside Appearance → Editor — the
 * "two places for settings" confusion ADR-022 flags. Distance helps.
 *
 * Settings is wrong for a different reason: this screen is design authority, gated on
 * `edit_theme_options` like Global Styles, not the `manage_options` that menu implies.
 *
 * ## Why this file does so much enqueueing
 *
 * Locked Decision 6 makes block CSS *conditional* — it loads when a block renders. Nothing renders
 * on an admin screen, so previews would draw as unstyled markup unless the styles are asked for
 * explicitly. That failure looks like "the preview is broken" rather than "the styles are absent",
 * which is why it is spelled out here rather than left to a helper.
 *
 * @see docs/decisions/022-the-styles-hub.md
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

use JumpBlocks\Settings\Design;
use JumpBlocks\Fonts\Library;
use JumpBlocks\Styles\BaseLayer;
use JumpBlocks\Styles\Tokens;
use JumpBlocks\Settings\Portable;
use JumpBlocks\Settings\Registry;
use WP_Block_Editor_Context;
use WP_Block_Type_Registry;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the hub screen and its assets.
 */
final class Styles {

	/**
	 * Menu slug.
	 */
	public const SLUG = 'jumpblocks-styles';

	/**
	 * Capability. The same authority core requires for Global Styles — an editor who can restyle
	 * the site should not also need the capability that grants plugin installation.
	 */
	public const CAPABILITY = 'edit_theme_options';

	/**
	 * The screen id, once WordPress has assigned one.
	 *
	 * @var string|null
	 */
	private static ?string $hook = null;

	/**
	 * Register hooks.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'admin_menu', array( self::class, 'register_menu' ) );
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue' ) );
	}

	/**
	 * Add the menu entry.
	 *
	 * Position 59 puts it immediately above Appearance (60) — adjacent to the design tools a user is
	 * looking for, without being filed inside the theme's menu.
	 *
	 * @return void
	 */
	public static function register_menu(): void {
		// `add_menu_page()` returns an empty string when the current user lacks the capability, so
		// the result is normalized to null rather than trusted as a screen id — comparing `$hook`
		// against `''` later would match nothing and silently skip the enqueue.
		$hook = add_menu_page(
			__( 'JumpBlocks', 'jumpblocks' ),
			__( 'JumpBlocks', 'jumpblocks' ),
			self::CAPABILITY,
			self::SLUG,
			array( self::class, 'render' ),
			self::menu_icon(),
			59
		);

		self::$hook = '' === $hook ? null : $hook;

		// The first submenu item otherwise repeats the parent's label. Naming it explicitly leaves
		// room for the screens ADR-022 anticipates without renaming this one later.
		add_submenu_page(
			self::SLUG,
			__( 'Styles', 'jumpblocks' ),
			__( 'Styles', 'jumpblocks' ),
			self::CAPABILITY,
			self::SLUG,
			array( self::class, 'render' )
		);
	}

	/**
	 * The Jumpstarter mark, for the admin sidebar (Michael, 2026-11-23), as the inserter's JumpBlocks
	 * section shows it (`jumpstarterMark` in `src/shared/icons.js`).
	 *
	 * One color, on purpose: WordPress repaints a data-URI menu icon to the admin color scheme,
	 * including hover and the current page (`wp-admin/js/svg-painter.js`), the way every other
	 * sidebar icon behaves. Its gradients would be flattened anyway; the loop reads at 20px without
	 * them. From jumpstarterlabs-site `assets/logo/mark.svg`.
	 *
	 * @return string A `data:image/svg+xml` URI.
	 */
	private static function menu_icon(): string {
		$svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="55 45 225 265"><path fill="black" d="M81.641,248.653c15.093,21.356,68.591,43.888,68.591-3.455v-58.045s-8.723,1.751-23.972,5.015C98.353,198.143,63.584,223.122,81.641,248.653ZM85.396,253.788c-20.9-25.279-21.38-60.636-3.6-80.001,17.793-19.364,68.484-26.563,68.484-26.563v-41.992s-.42-26.683,22.172-41.128c2.471-1.584,5.219-3.012,8.17-4.26,4.463-1.883,9.43-3.359,14.661-4.307-1.931,1.284-3.647,3.06-4.523,5.135-1.307,3.096-3.191,9.119-3.191,13.966,0,13.809.192,65.232.192,65.232,0,0,8.818-1.692,24.019-5.615,27.631-7.127,61.513-37.421,40.805-60.841-.276-.324-.732-.936-1.452-1.764.516.516,1.02,1.056,1.524,1.608,27.259,30.066,14.841,69.971-2.964,84.344-17.36,14.038-61.812,20.732-61.812,20.732l.084,42.461s.948,33.077-26.527,47.079C133.951,281.887,102.745,274.784,85.396,253.788Z"/><path fill="black" d="M172.012,64.08c14.518-9.899,28.243-10.678,28.243-10.678-6.023,1.211-12.55,6.802-12.55,25.159,0,11.998.264,142.186.264,142.186,0,0,1.608,32.394-26.827,47.559-13.569,7.246-40.432,13.101-65.148-4.439.624.191,14.77,4.691,27.067.887,14.074-4.355,26.935-18.08,26.935-38.309,0-20.672-.156-121.237-.156-121.237C149.84,105.208,150.068,79.041,172.012,64.08Z"/><path fill="black" d="M117.678,194.53s-27.469,21.301-7.913,43.225c9.31,10.437,24.903,7.545,32.65,1.66,7.545-5.732,7.565-17.661,7.594-17.661v5.118c0,31.22-34.091,53.249-55.935,35.595-11.631-9.401-17.59-19.062-17.59-28.438,0-8.678,4.618-19.106,19.051-28.826C105.31,198.62,117.678,194.53,117.678,194.53Z"/><path fill="black" d="M252.616,106.951c8.58-12.49,8.839-24.277-1.346-35.21-11.091-11.905-27.101-18.833-43.759-18.833-2.637,0-4.721.076-7.254.498-5.463.91-12.549,6.186-12.549,25.155,0,18.579.022,32,.022,32,1.945-23.492,29.163-30.214,40.993-18.612,7.318,7.175,10.199,25.59-1.129,36.048C227.594,127.997,243.581,120.104,252.616,106.951Z"/></svg>';

		// phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- The data URI WordPress documents for menu icons.
		return 'data:image/svg+xml;base64,' . base64_encode( $svg );
	}

	/**
	 * The mount node, and nothing else.
	 *
	 * Everything visible is React. There is no Settings API form here and no `options.php` — writes
	 * go through `jumpblocks/v1/design`, which already owns the capability check and the
	 * sanitization boundary, so a second write path cannot disagree with it.
	 *
	 * @return void
	 */
	public static function render(): void {
		// Inside the admin frame (ADR-104), on its white ground: the hub draws its own panel and save bar.
		echo '<div class="wrap">';
		Frame::open( self::SLUG, array( 'ground' => 'white' ) );
		echo '<div id="' . esc_attr( self::SLUG ) . '"></div>';
		Frame::close();
		echo '</div>';
	}

	/**
	 * Assets, on this screen only.
	 *
	 * @param string $hook Current screen id.
	 * @return void
	 */
	public static function enqueue( string $hook ): void {
		if ( null === self::$hook || $hook !== self::$hook ) {
			return;
		}

		$asset_file = JUMPBLOCKS_DIR . 'build/hub.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}

		$asset = require $asset_file;

		/*
		 * Four stylesheets, and each covers a different failure:
		 *
		 * - `wp-block-editor` styles `.block-editor-block-preview__*`, which lives in *this*
		 *   document rather than the iframe. Its `transform-origin: top left` is what makes the
		 *   preview's scale expand downward-right instead of outward from the center. Without it a
		 *   scaled preview overflows its container symmetrically and lands on top of the admin menu
		 *   — which looks like a broken component and is really one missing declaration.
		 * - `wp-edit-blocks` gives the preview the editor's canvas styling.
		 * - `wp-block-library` covers core blocks a preview may contain.
		 * - `wp-components` styles the cards and controls around it.
		 */
		wp_enqueue_style( 'wp-block-editor' );
		wp_enqueue_style( 'wp-edit-blocks' );
		wp_enqueue_style( 'wp-block-library' );
		wp_enqueue_style( 'wp-components' );

		self::enqueue_block_assets();

		/*
		 * The token layer, in **this** document rather than only in the preview iframes.
		 *
		 * `BaseLayer` hooks `enqueue_block_assets`, which does not fire on an arbitrary admin screen
		 * — the same reason the block styles above are asked for by hand. The iframed previews get
		 * it regardless, because `_wp_get_iframed_editor_assets()` fires that action against its own
		 * `WP_Styles` instance, so the gap was invisible until something outside an iframe needed a
		 * token: the live demo button, which resolves `var( --jb--color--primary )` in this document
		 * and would otherwise render with no color at all.
		 */
		BaseLayer::enqueue_editor();

		wp_enqueue_script(
			'jumpblocks-hub',
			plugins_url( 'build/hub.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);

		/*
		 * Shipped with the script rather than fetched, so the hub draws its sections on first paint
		 * instead of after a round trip (ADR-022). The REST route serves the same shapes for saving
		 * and re-reading; this is the initial state, not a second source of truth.
		 */
		$document = Design::get();
		$values   = array();
		foreach ( Registry::to_json() as $section ) {
			$values[ $section['id'] ] = $document[ $section['id'] ] ?? array();
		}

		wp_add_inline_script(
			'jumpblocks-hub',
			'window.jumpBlocksHub = ' . wp_json_encode(
				array(
					'settings'      => self::editor_settings(),
					'registry'      => Registry::to_json(),
					// What the user set — unset fields are null, so an empty control looks empty
					// rather than pre-filled with a default nobody chose.
					'values'        => (object) $values,
					// Resolved, for color controls to draw swatches from.
					'palette'       => (object) Design::resolved_palette(),
					/*
					 * The palette's shape and what each color is for.
					 *
					 * The flat ten-row list mixed brand colors, the two structural ones and a
					 * generated ramp with nothing distinguishing them, so `neutral-100 … 900` read
					 * as five unrelated colors rather than one scale. Grouping is token knowledge
					 * (`Tokens::color_groups()`); the cascade phrases are derived from the registry
					 * rather than written, so they cannot go stale (`Design::palette_uses()`).
					 */
					'paletteGroups' => Tokens::color_groups(),
					'paletteUses'   => (object) Design::palette_uses(),
					/*
					 * Installed fonts as slug => CSS stack, so the canvas can resolve a **pending**
					 * choice without a round trip. The design document stores a slug; the base layer
					 * turns it into a stack at page load, which is one save and one reload too late
					 * for a preview of the thing being chosen.
					 */
					'fonts'         => (object) array_map(
						static fn( array $family ): string => $family['stack'],
						Library::installed()
					),
					// The theme's button corners (ADR-142), whatever Shape is: an unsaved Shape can change.
					'themeCorners'  => (object) BaseLayer::theme_button_radius(),
					// Keys a `jumpblocks.json` is pinning. The hub disables and explains rather than
					// accepting an edit that would silently do nothing (ADR-022).
					'governed'      => (object) Portable::governed(),
				)
			) . ';',
			'before'
		);

		wp_set_script_translations( 'jumpblocks-hub', 'jumpblocks' );

		/*
		 * The shared controls stylesheet, which the hub's own controls need.
		 *
		 * It lives in `style-index.css` rather than `style-hub.css` because wp-scripts' `splitChunks`
		 * names a CSS module shared between entries after `chunks[0]` — so importing it from the hub
		 * entry emits nothing new and leaves this screen unstyled. Enqueued explicitly for that
		 * reason; the alternative is a build-config fight for no gain.
		 */
		if ( is_readable( JUMPBLOCKS_DIR . 'build/style-index.css' ) ) {
			wp_enqueue_style(
				'jumpblocks-controls',
				plugins_url( 'build/style-index.css', JUMPBLOCKS_FILE ),
				array(),
				$asset['version']
			);
		}

		// `style-hub.css` is wp-scripts' output name for a plain `style.css` import in the `hub`
		// entry. Despite the name it is enqueued on this admin screen only, never on the front end.
		if ( is_readable( JUMPBLOCKS_DIR . 'build/style-hub.css' ) ) {
			wp_enqueue_style(
				'jumpblocks-hub',
				plugins_url( 'build/style-hub.css', JUMPBLOCKS_FILE ),
				// `jumpblocks-ui` is the settings UI library's stylesheet (registered in
				// jumpblocks.php): the Styles page draws its rows with the library (Phase 3).
				array( 'jumpblocks-controls', 'jumpblocks-ui' ),
				$asset['version']
			);
		}
	}

	/**
	 * The block editor settings a preview needs to render like the editor does.
	 *
	 * ## The thing that is easy to get wrong here
	 *
	 * `BlockPreview` renders into an **iframe**, and `wp_enqueue_style()` styles the *parent*
	 * document only. Enqueueing a block's stylesheet on this screen therefore does nothing for the
	 * preview — the first build of this screen drew an unstyled button sitting outside its own card,
	 * which reads as "the preview is broken" rather than "the styles never crossed the boundary".
	 *
	 * Core's answer is `__unstableResolvedAssets`, built by `_wp_get_iframed_editor_assets()`, which
	 * fires `enqueue_block_assets` against a throwaway `WP_Styles` instance and hands the resulting
	 * markup to the iframe to inject. Every registered block's `style` is picked up by that action,
	 * so nothing here needs a list of handles that could go stale.
	 *
	 * `get_block_editor_settings()` assembles it for us (`block-editor.php:607`, WordPress 7.0.2),
	 * along with the global-styles CSS the preview needs to resolve token custom properties.
	 *
	 * Only the keys a preview actually uses are passed on. The full settings object carries an
	 * autosave interval, discussion settings and an allowed-block-types list that mean nothing to a
	 * read-only preview, and shipping them would imply this screen honors them.
	 *
	 * @return array<string, mixed> Settings for `BlockEditorProvider`.
	 */
	private static function editor_settings(): array {
		$context  = new WP_Block_Editor_Context( array( 'name' => 'jumpblocks/styles' ) );
		$settings = get_block_editor_settings( array(), $context );

		return array(
			'styles'                   => $settings['styles'] ?? array(),
			'__unstableResolvedAssets' => $settings['__unstableResolvedAssets'] ?? array(),
		);
	}

	/**
	 * Every JumpBlocks block's front-end stylesheet *and* its editor script.
	 *
	 * Both, and for the same underlying reason. A block's styles are conditional on it rendering,
	 * and a block's *type* is registered by its editor script, which core enqueues on
	 * `enqueue_block_editor_assets` — a hook that does not fire on an arbitrary admin screen. Without
	 * the scripts `getBlockTypes()` is empty and `BlockPreview` has nothing to draw; without the
	 * styles it draws unstyled markup. The two failures look alike from the outside, which is why
	 * both are handled here rather than assumed.
	 *
	 * Read from the block registry rather than a hardcoded list, so a block added later previews
	 * correctly without anybody remembering to come back here.
	 *
	 * @return void
	 */
	private static function enqueue_block_assets(): void {
		$registry = WP_Block_Type_Registry::get_instance();

		foreach ( $registry->get_all_registered() as $name => $type ) {
			if ( ! str_starts_with( $name, 'jumpblocks/' ) ) {
				continue;
			}
			foreach ( (array) ( $type->style_handles ?? array() ) as $handle ) {
				wp_enqueue_style( $handle );
			}
			foreach ( (array) ( $type->editor_script_handles ?? array() ) as $handle ) {
				wp_enqueue_script( $handle );
			}
			foreach ( (array) ( $type->editor_style_handles ?? array() ) as $handle ) {
				wp_enqueue_style( $handle );
			}
		}
	}
}
