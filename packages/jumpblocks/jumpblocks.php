<?php
/**
 * Plugin Name:       JumpBlocks
 * Plugin URI:        https://jumpstarterlabs.com/jumpblocks/
 * Description:       Primitive blocks built on a shared responsive controls framework and a rigorous token system.
 * Requires at least: 6.9
 * Requires PHP:      8.2
 * Version:           1.0.2
 * Author:            Jumpstarter
 * Author URI:        https://jumpstarterlabs.com
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       jumpblocks
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks;

defined( 'ABSPATH' ) || exit;

const VERSION = '1.0.2';

define( 'JUMPBLOCKS_FILE', __FILE__ );
define( 'JUMPBLOCKS_DIR', plugin_dir_path( __FILE__ ) );

/**
 * Minimal PSR-4 autoloader for JumpBlocks\ under includes/.
 *
 * No Composer runtime: the plugin ships zero third-party PHP, so pulling in a vendor
 * autoloader would add weight and a supply-chain surface for no benefit.
 */
spl_autoload_register(
	static function ( string $class_name ): void {
		if ( ! str_starts_with( $class_name, __NAMESPACE__ . '\\' ) ) {
			return;
		}
		$relative = substr( $class_name, strlen( __NAMESPACE__ . '\\' ) );
		$path     = JUMPBLOCKS_DIR . 'includes/' . str_replace( '\\', '/', $relative ) . '.php';
		if ( is_readable( $path ) ) {
			require_once $path;
		}
	}
);

/**
 * Register the blocks.
 *
 * Everything is block.json-driven. The blocks are dynamic (ADR-003): stored content is the
 * attributes, and markup plus instance CSS are generated at render. That is what lets
 * migrations reach content nobody reopens, and what makes conditional asset loading fall out
 * for free — the render callback is proof the block rendered.
 *
 * @return void
 */
function register_blocks(): void {
	$build = JUMPBLOCKS_DIR . 'build/blocks';
	if ( ! is_dir( $build ) ) {
		return;
	}
	foreach ( (array) glob( $build . '/*', GLOB_ONLYDIR ) as $dir ) {
		if ( is_readable( $dir . '/block.json' ) ) {
			register_block_type( $dir );
		}
	}
}
add_action( 'init', __NAMESPACE__ . '\register_blocks' );

/**
 * The controls framework and `src/shared`, each built once (`build/controls.js`, `build/shared.js`)
 * and shared by every editor bundle in JumpBlocks and Pro, which list `jumpblocks-controls` as a dependency in their `.asset.php`
 * (packages/controls/webpack-shared.cjs). Registered before the blocks, so their editor scripts can
 * depend on it. Its stylesheet (`jumpblocks-ui`) is the settings UI library's, editor-only.
 *
 * @return void
 */
function register_controls(): void {
	$asset_file = JUMPBLOCKS_DIR . 'build/controls.asset.php';
	if ( ! is_readable( $asset_file ) ) {
		return;
	}
	$asset = require $asset_file;
	wp_register_script( 'jumpblocks-controls', plugins_url( 'build/controls.js', __FILE__ ), $asset['dependencies'], $asset['version'], true );
	wp_set_script_translations( 'jumpblocks-controls', 'jumpblocks' );
	// `src/shared`, built once the same way; it reads the controls from the script above.
	$shared_file = JUMPBLOCKS_DIR . 'build/shared.asset.php';
	if ( is_readable( $shared_file ) ) {
		$shared = require $shared_file;
		wp_register_script( 'jumpblocks-shared', plugins_url( 'build/shared.js', __FILE__ ), $shared['dependencies'], $shared['version'], true );
		wp_set_script_translations( 'jumpblocks-shared', 'jumpblocks' );
	}
	if ( is_readable( JUMPBLOCKS_DIR . 'build/style-controls.css' ) ) {
		wp_register_style( 'jumpblocks-ui', plugins_url( 'build/style-controls.css', __FILE__ ), array( 'wp-components' ), $asset['version'] );
	}
}
add_action( 'init', __NAMESPACE__ . '\register_controls', 5 );

// The token base layer. Registered at load rather than on `init` because it only adds hooks of
// its own, and the ones it adds must be in place before `wp_enqueue_scripts` fires.
Styles\BaseLayer::init();

// Who wrote the synced pattern being rendered, for its custom CSS (ADR-056). Before `init`, where
// core registers the pattern block.
Styles\CustomCss::init();

// The scroll bar's width for the full-width escape; its editor half needs `enqueue_block_assets`.
Runtime\Scrollbar::init();

/*
 * The palette, projected into theme.json so core blocks follow it too (ADR-064).
 *
 * Registered here for the same reason as the base layer: it only adds a filter, and
 * `wp_theme_json_data_theme` is read early — by the time `init` runs, a request that resolved
 * global styles has already read the layer this writes to.
 */
Styles\Projection::init();

/*
 * And the other half: a palette edit made in Global Styles is absorbed into the design document,
 * so the second panel genuinely works rather than silently losing the change (ADR-064).
 */
Styles\Readback::init();

/*
 * Catch up on activation: colors a person set in Global Styles while JumpBlocks was inactive never
 * passed through `Readback`, so JumpBlocks blocks would keep the default palette while core blocks
 * showed theirs. Measured 2026-10-21: `--jb--color--primary:#1f4ed8` against
 * `--wp--preset--color--primary:#ff0090` on the same page until the record was saved again.
 */
register_activation_hook( JUMPBLOCKS_FILE, array( Styles\Readback::class, 'catch_up' ) );

/*
 * No adoption of a host theme's colors on activation (ADR-132, superseding ADR-065). A fresh site
 * starts on the JumpBlocks palette; a theme's colors are offered in the picker, never copied in.
 */

/*
 * The `@font-face` rules for installed families (ADR-045).
 *
 * Ours to print because core's only prints from `theme.json`, so on a classic theme an installed
 * font reaches nothing. Registered beside the base layer for the same reason: it adds hooks, and
 * they must exist before `wp_head` and `enqueue_block_assets` fire.
 */
Fonts\Library::init();

/*
 * Loading priority for images inside content that starts hidden (ADR-062). Registered here rather
 * than by each block, for the same reason as the line above.
 */
Media\Priority::init();

/*
 * And the other half of getting a lazy image's box right: core's `auto,` prefix defeats the
 * `sizes` the image block computes from `displayWidth`, so it comes off ours (and only ours).
 */
Media\AutoSizes::init();

/*
 * SVG in the media library, when an administrator turns it on (ADR-101). Every file is checked on
 * the way in by `Media\Svg`, and refused with the reason when it could run or fetch anything.
 */
Media\SvgUploads::init();

// Starter patterns, assembled from the primitives (ADR-056).
Content\Patterns::init();
Content\FooterPatterns::init();

// Automatic excerpts read JumpBlocks text (client pilot, 2026-11-19).
Content\Excerpt::init();

// Gravity Forms buttons take the site's button style (0.2.x builds, 2026-11-21).
Content\GravityFormsButtons::init();

// Editor styles that must land inside the canvas iframe rather than the page around it.
Admin\Canvas::init();

// REST access to the design document.
Rest\DesignController::init();

// Header Setup's generator: a header recipe in, block markup out (ADR-129).
Rest\HeaderRecipeController::init();
Content\HeaderPreview::init();

// The font catalog, and installing from it (ADR-045).
Rest\FontsController::init();

// Checking an uploaded SVG icon before it is saved (ADR-097).
Rest\IconsController::init();

// JumpBlocks actions as core abilities (ADR-114 spike). Off unless JUMPBLOCKS_ABILITIES is set.
Abilities\Abilities::init();

// REST saves are told what the validator finds in their JumpBlocks markup. Reports only (ADR-114 1.4).
Schema\SaveCheck::init();

// Our resolved palette and link defaults, handed to the editor synchronously.
Editor\Settings::init();

// The Styles hub — `JumpBlocks → Styles` (ADR-022).
Admin\Styles::init();

// The admin frame around every JumpBlocks settings page (ADR-104).
Admin\Frame::init();
Admin\Kit::init();

// JumpBlocks › Get Started, first in the menu (ADR-131).
Admin\GetStarted::init();

// JumpBlocks › Header and › Footer: straight to the theme's header and footer parts (ADR-129
// addendum, ADR-131). After Settings (20), so their menu positions land in order.
Admin\HeaderLauncher::init( 26 );
Admin\FooterLauncher::init( 27 );

/*
 * A signpost on the Site Editor's Design screen pointing at that hub (ADR-064). Read-back makes
 * both color panels work; this is the half that makes the fuller one findable.
 */
Admin\SiteEditorPointer::init();

/**
 * Enqueue the editor-only plugin UI (the design sidebar).
 *
 * Separate from block scripts: this registers a `PluginSidebar`, which belongs to the editor
 * rather than to any block. `PluginSidebar` comes from `@wordpress/editor` and the same slot is
 * used by the site editor, so one build serves both (verified against WordPress 7.0.2).
 *
 * @return void
 */
function enqueue_editor_ui(): void {
	$asset_file = JUMPBLOCKS_DIR . 'build/index.asset.php';
	if ( ! is_readable( $asset_file ) ) {
		return;
	}

	$asset = require $asset_file;

	wp_enqueue_script(
		'jumpblocks-design',
		plugins_url( 'build/index.js', __FILE__ ),
		$asset['dependencies'],
		$asset['version'],
		true
	);

	wp_set_script_translations( 'jumpblocks-design', 'jumpblocks' );

	// `style-index.css` is wp-scripts' output name for a plain `style.css` import. Despite the
	// name it is enqueued on the editor hook only — this is admin furniture, never front-end CSS.
	if ( is_readable( JUMPBLOCKS_DIR . 'build/style-index.css' ) ) {
		wp_enqueue_style(
			'jumpblocks-design',
			plugins_url( 'build/style-index.css', __FILE__ ),
			array(),
			$asset['version']
		);
	}

	/*
	 * And the *other* stylesheet this entry produces.
	 *
	 * wp-scripts splits an entry's CSS by the imported file's **name**: an import of `style.css`
	 * lands in `style-index.css` and an import of anything else lands in `index.css`. Only the first
	 * was enqueued, so every editor stylesheet in this bundle not called `style.css` was compiled,
	 * written to disk, and never sent to the browser.
	 *
	 * Found by adding one and watching it do nothing while its rules sat in `build/index.css`. It
	 * happened to be the first such import, so nothing had been lost before it — which is luck
	 * rather than design, and is why this is enqueued by rule instead of the file being renamed.
	 */
	// The settings UI library's stylesheet, from the shared controls bundle. Its own handle:
	// `jumpblocks-controls` is the hub's name for `style-index.css` (Admin\Styles).
	wp_enqueue_style( 'jumpblocks-ui' );

	// The shared bundle's stylesheet (the block toolbar kit, ADR-157): same trap as below.
	if ( is_readable( JUMPBLOCKS_DIR . 'build/shared.css' ) ) {
		wp_enqueue_style( 'jumpblocks-shared', plugins_url( 'build/shared.css', __FILE__ ), array(), (string) filemtime( JUMPBLOCKS_DIR . 'build/shared.css' ) );
	}

	if ( is_readable( JUMPBLOCKS_DIR . 'build/index.css' ) ) {
		wp_enqueue_style(
			'jumpblocks-editor',
			plugins_url( 'build/index.css', __FILE__ ),
			array(),
			$asset['version']
		);
	}
}
add_action( 'enqueue_block_editor_assets', __NAMESPACE__ . '\enqueue_editor_ui' );
