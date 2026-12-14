<?php
/**
 * Styles that have to reach inside the editor canvas.
 *
 * The block canvas is an iframe, so the editor entry's stylesheet — which lands in the admin
 * document around it — cannot style anything in it. Annotations on a block need to be in the
 * iframe's own document, and `enqueue_block_assets` is the hook that puts them there.
 *
 * Guarded to the admin side because that hook fires on the front end too, where there is no canvas
 * and nothing to annotate.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Enqueues canvas-only editor styles.
 */
final class Canvas {

	/**
	 * Attach the hook.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'enqueue_block_assets', array( self::class, 'enqueue' ) );
	}

	/**
	 * Enqueue the canvas stylesheet.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		if ( ! is_admin() ) {
			return;
		}

		$file = JUMPBLOCKS_DIR . 'build/editor/canvas.css';
		if ( ! is_readable( $file ) ) {
			return;
		}

		wp_enqueue_style(
			'jumpblocks-editor-canvas',
			plugins_url( 'build/editor/canvas.css', JUMPBLOCKS_FILE ),
			array(),
			(string) filemtime( $file )
		);

		wp_add_inline_style( 'jumpblocks-editor-canvas', self::tray_layout_css() );
	}

	/**
	 * A Row in a canvas drawer previews the layout the drawer's width gives it (2026-11-21).
	 *
	 * The page repeats a header Row's breakpoint rules as `@container jb-tray` queries
	 * (`Styles\Layout::css()`). The canvas draws a Row's columns inline, for the previewed device, so
	 * the Row's edit writes its tablet and mobile templates as `--jb-row-tray-*` and these rules apply
	 * them by the drawer's width. `!important` because they have to beat the inline template, which is
	 * the only thing they override. Built here because the breakpoints are site settings.
	 *
	 * @return string CSS.
	 */
	private static function tray_layout_css(): string {
		$css = '';
		foreach ( array( 'tablet', 'mobile' ) as $breakpoint ) {
			$query = \JumpBlocks\Styles\Breakpoints::media_query( $breakpoint );
			if ( null !== $query ) {
				$css .= sprintf(
					'@container jb-tray %1$s{.jb-row-block[data-jb-tray-layout]{grid-template-columns:var(--jb-row-tray-%2$s)!important}}',
					$query,
					$breakpoint
				);
			}
		}
		return $css;
	}
}
