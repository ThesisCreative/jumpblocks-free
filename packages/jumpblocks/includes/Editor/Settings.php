<?php
/**
 * Our design settings, handed to the editor synchronously.
 *
 * Color pickers in our blocks used to read `settings.colors` — the **active theme's** palette.
 * On Jumpstarter that happened to match, so nothing looked wrong. On Twenty Twenty-Five the
 * palette is `base, contrast, accent-1 … accent-6`, so `primary`, `secondary`, `accent` and every
 * neutral resolved to `undefined` and rendered as blank swatches. Every JumpBlocks color picker
 * was broken on every foreign theme — a direct ADR-007 violation the independence check missed,
 * because it asserts generated CSS rather than what the editor offers a user.
 *
 * **Delivered as an inline script, not through `block_editor_settings_all`.** That filter was the
 * obvious route and does not work: the value reaches the page HTML, but
 * `select( 'core/block-editor' ).getSettings()` returns a filtered subset — 73 known keys on
 * WordPress 7.0.2 — and a custom key is dropped on the way into the store. Verified rather than
 * assumed, after it appeared to work under one theme and not another.
 *
 * Attached to `wp-blocks`, which every one of our editor scripts depends on, so the global is
 * defined before any of them run regardless of enqueue order.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Editor;

use JumpBlocks\Icons\Library as Icons;
use JumpBlocks\Settings\Design;
use JumpBlocks\Styles\BaseLayer;
use JumpBlocks\Styles\CustomCss;
use JumpBlocks\Settings\Registry;

defined( 'ABSPATH' ) || exit;

/**
 * Publishes `window.jumpBlocksDesign` for the editor.
 */
final class Settings {

	/**
	 * Register hooks.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'enqueue_block_editor_assets', array( self::class, 'enqueue' ), 5 );
	}

	/**
	 * Print the design configuration ahead of our editor scripts.
	 *
	 * The **resolved** palette, not the stored overrides: the editor needs actual colors to
	 * render swatches, and resolving here means the generated neutrals come from the same code
	 * that renders them rather than from a second implementation.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		$config = array(
			'palette'       => Design::resolved_palette(),
			'labels'        => (object) Design::labels(),
			'links'         => (object) Design::links(),

			// What the hub renders. Shipped with the editor rather than fetched so the panel can
			// draw its sections on first paint instead of after a round trip (ADR-022).
			'sections'      => Registry::to_json(),

			// Resolved content and wide widths. The Row's editor preview has to reach the same
			// number the renderer does, or the canvas shows one width and the page another —
			// Principle 5's failure, and the reason ADR-021 took these off the theme in the first
			// place.
			'widths'        => (object) Design::values( 'widths' ),

			// Stored spacing only (ADR-109): a new Row starts from the site's section padding and
			// gap when they are set, and from its own defaults when they are not.
			'spacing'       => (object) ( Design::get()['spacing'] ?? array() ),

			// Each use's site gradient (Gradients › Where they're used), so a block's unset
			// gradient shows in its panel as the gradient the page falls back to.
			'gradientRoles' => (object) \JumpBlocks\Settings\StylesSections::role_gradients(),

			// Resolved button defaults. The preset tiles draw real samples, and a sample drawn in
			// a color the site does not use is worse than no sample — it is a promise the page
			// will not keep.
			'buttons'       => (object) Design::values( 'buttons' ),
			// Whether unset button corners may follow the theme, for `editor/themeStyles.js`.
			'themeCorners'  => ! BaseLayer::shape_sets_medium(),
			// Font tokens JumpBlocks sets no font for, which follow the theme's.
			'themeFonts'    => array_values( array_diff( array( 'body', 'heading' ), array_keys( Design::fonts() ) ) ),
			// The bullet an unset List+ shows, from Styles › Content › Lists (2026-11-16). The
			// renderer reads the same value through `ListDefaults::marker()`.
			'lists'         => array( 'marker' => \JumpBlocks\Blocks\ListDefaults::marker() ),
			// The site's thousands and decimal separators, so the Stat preview writes numbers as
			// the page does (`NumberFormat::separators()`, 2026-11-17).
			'numbers'       => \JumpBlocks\Blocks\NumberFormat::separators(),
			// Uploaded icons for every picker (ADR-097). Already sanitized by `Library::custom()`;
			// an object so an empty set is `{}`, which is the shape `customIcons()` reads.
			'icons'         => (object) Icons::custom(),

			/*
			 * Whether the custom-CSS escape hatch may be used on this post (ADR-056).
			 *
			 * Computed by the same function that gates rendering, so the control is offered exactly
			 * where it will work. A field that accepts CSS the page then silently drops is the
			 * failure Principle 5 names, and it is the failure a separate editor-side capability
			 * check would have produced: the editor would ask about the *current user* and the page
			 * about the post's *author*, which disagree the moment somebody edits another person's
			 * post.
			 */
			'customCss'     => CustomCss::is_allowed_for( get_post() ),

			/*
			 * Where the one-row Pro teaser at the foot of a free block's inspector links (ADR-104,
			 * R12). The same address Jumpstarter's upsell uses; filterable for resellers and agency
			 * builds. JumpBlocks Pro removes the row itself, so this is only read without it.
			 */
			'proUrl'        => (string) apply_filters( 'jumpblocks_pro_url', 'https://jumpstarterlabs.com/jumpblocks/pro/' ),

			/*
			 * Header Setup in the editor (ADR-129, tier 1): the Mega menus teaser's link, "Add pages",
			 * and whether the Mega menus step is live: it is when something builds the panels, which is
			 * JumpBlocks Pro (`jumpblocks_header_recipe_mega`).
			 */
			'headerSetup'   => array(
				'jumpblocksPro' => (string) apply_filters( 'jumpblocks_pro_url', 'https://jumpstarterlabs.com/jumpblocks/pro/' ),
				'addPage'       => admin_url( 'post-new.php?post_type=page' ),
				'pro'           => array( 'mega' => has_filter( 'jumpblocks_header_recipe_mega' ) ),
				// A theme that manages headers itself (Jumpstarter): the switch notice stays quiet there.
				'headerScreen'  => \JumpBlocks\Admin\HeaderLauncher::theme_screen(),
				'footerScreen'  => \JumpBlocks\Admin\FooterLauncher::theme_screen(),
			),
		);

		wp_add_inline_script(
			'wp-blocks',
			'window.jumpBlocksDesign = ' . wp_json_encode( $config ) . ';',
			'after'
		);
	}
}
