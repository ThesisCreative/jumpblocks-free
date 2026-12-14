/**
 * The editor's resolved JumpBlocks palette as slug => hex.
 *
 * `ColorControl` works in slot names, but the swatch UI needs actual colors to render. This is
 * the one place that bridge exists.
 *
 * Reads **our** palette from `window.jumpBlocksDesign`, published by `JumpBlocks\Editor\Settings`.
 * It used to read `settings.colors` — the active *theme's* palette — which happened to match
 * under Jumpstarter and matched nothing under any other theme: on Twenty Twenty-Five the slugs
 * are `base, contrast, accent-1 … accent-6`, so `primary`, `secondary`, `accent` and every
 * neutral rendered as a blank swatch. ADR-007 says the plugin owns its palette; that has to
 * include what the editor offers, not only what the page renders.
 *
 * A global rather than editor settings because a custom key does not survive into the
 * block-editor store — see the note in `Editor\Settings`.
 *
 * Falls back to the theme's palette when ours is unavailable, so a control still renders
 * something rather than a row of empty swatches.
 */

import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';

export function usePaletteColors() {
	const themeColors = useSelect( ( select ) => {
		const colors = select( blockEditorStore ).getSettings()?.colors ?? [];
		return Object.fromEntries( colors.map( ( { slug, color } ) => [ slug, color ] ) );
	}, [] );

	const ours = window.jumpBlocksDesign?.palette;
	return ours && Object.keys( ours ).length ? ours : themeColors;
}
