<?php
/**
 * A signpost on the Site Editor's Design screen, pointing at `JumpBlocks → Styles`. ADR-064.
 *
 * ## Why this exists
 *
 * ADR-064 established that two color panels are the honest end state — core offers no way to
 * remove, demote or annotate its own Styles panel, and read-back makes both panels genuinely
 * work rather than one of them being a decoy. What read-back does *not* fix is discoverability:
 * a user who opens `Design → Styles` has no way to learn that a fuller surface exists.
 *
 * This is the one mechanism that reaches that screen. `admin_notices` does not render inside
 * `edit-site`; `admin_enqueue_scripts` does, and ADR-064 recorded it as verified against
 * WordPress 7.1.1.
 *
 * ## Deliberately additive
 *
 * It inserts one link above core's nav list and moves, hides and restyles nothing of core's. That
 * is not politeness — anything subtractive would break the moment core's markup changed, and
 * ADR-064's probes are the record of how little of `edit-site` is ours to touch.
 *
 * **Experiment (2026-09-20).** Self-contained on purpose: this file, `src/site-editor/pointer.js`
 * and its stylesheet, plus one webpack entry. Deleting them removes the feature entirely.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Enqueues the Site Editor signpost.
 */
final class SiteEditorPointer {

	/**
	 * Attach the hook.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue' ) );
	}

	/**
	 * Enqueue on the Site Editor only.
	 *
	 * @param string $hook Current admin page.
	 * @return void
	 */
	public static function enqueue( string $hook ): void {
		if ( 'site-editor.php' !== $hook ) {
			return;
		}

		/*
		 * The same capability the target screen requires. Pointing a user at a page they will be
		 * refused is worse than not pointing at all — it reads as a broken link rather than as a
		 * permission boundary.
		 */
		if ( ! current_user_can( Styles::CAPABILITY ) ) {
			return;
		}

		$asset_file = JUMPBLOCKS_DIR . 'build/site-editor/pointer.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}

		$asset = require $asset_file;

		wp_enqueue_script(
			'jumpblocks-site-editor-pointer',
			plugins_url( 'build/site-editor/pointer.js', JUMPBLOCKS_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);

		wp_set_script_translations( 'jumpblocks-site-editor-pointer', 'jumpblocks' );

		wp_add_inline_script(
			'jumpblocks-site-editor-pointer',
			'window.jumpblocksSiteEditorPointer = ' . wp_json_encode(
				array(
					'url'         => admin_url( 'admin.php?page=' . Styles::SLUG ),
					'label'       => __( 'JumpBlocks Styles', 'jumpblocks' ),
					'description' => __( 'Brand colors, type scale, spacing and links — shared by JumpBlocks and core blocks.', 'jumpblocks' ),
				)
			) . ';',
			'before'
		);

		/*
		 * `pointer.css`, **not** `style-pointer.css`. wp-scripts adds the `style-` prefix only to an
		 * import literally named `style.css`; any other name is emitted as-is. Written the other way
		 * round first and caught by reading the build output rather than by testing — the failure is
		 * a silently missing stylesheet, which renders as an unstyled link nobody would call a bug.
		 */
		$style = JUMPBLOCKS_DIR . 'build/site-editor/pointer.css';
		if ( is_readable( $style ) ) {
			wp_enqueue_style(
				'jumpblocks-site-editor-pointer',
				plugins_url( 'build/site-editor/pointer.css', JUMPBLOCKS_FILE ),
				array(),
				$asset['version']
			);
		}
	}
}
