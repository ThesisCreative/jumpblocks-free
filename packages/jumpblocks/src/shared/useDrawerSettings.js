/**
 * The drawer's settings, read from the header that draws its button.
 *
 * ## Why a parent reads a child here, when nothing else in the repo does
 *
 * The toggle has to stay in the bar while the thing it controls slides away, so the **header**
 * renders it — that is `render.php`'s note and ADR-060's reflow. Its settings belong to the
 * **drawer**, because that is where a designer looks for anything about the drawer, which is the
 * whole argument of `proposal-drawer-settings-2026-09-24.md`.
 *
 * Those two facts point opposite ways, and block context only travels one of them. Context exists to
 * get a *parent's* value to a *child*; here the parent kept the job of drawing, so it does the
 * reading instead: the drawer's value, then the header's own (for content saved before the move),
 * then the default. Three lookups in the one place that needs them, and no value moves at render.
 *
 * `render.php` does the same walk over `$block->parsed_block['innerBlocks']`.
 */

import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';

import { toCss } from '@jumpblocks/controls';

/** How deep to look. A drawer inside a Row inside the header is three; beyond that is not a header. */
const DEPTH = 4;

/**
 * The first drawer among a tree of blocks.
 *
 * Depth-first and shallow-first, so a drawer sitting directly in the bar wins over one buried in a
 * Row — and the first one wins outright, because two drawers in one header would mean two burgers,
 * which is the arrangement ADR-060 exists to prevent.
 *
 * @param {Array}  blocks Blocks to search.
 * @param {number} depth  Remaining depth.
 * @return {Object|null} The drawer block, or null.
 */
export const findDrawer = ( blocks, depth = DEPTH ) => {
	if ( ! Array.isArray( blocks ) || depth < 1 ) {
		return null;
	}

	const here = blocks.find( ( block ) => 'jumpblocks/header-drawer' === block?.name );
	if ( here ) {
		return here;
	}

	for ( const block of blocks ) {
		const found = findDrawer( block?.innerBlocks, depth - 1 );
		if ( found ) {
			return found;
		}
	}

	return null;
};

/**
 * The attributes of the header's drawer, in the canvas.
 *
 * @param {string} clientId The header's client id.
 * @return {Object} The drawer's attributes, or `{}` when the header has no drawer.
 */
export function useDrawerSettings( clientId ) {
	return useSelect(
		( select ) => {
			const blocks = select( blockEditorStore ).getBlocks( clientId );
			return findDrawer( blocks )?.attributes ?? {};
		},
		[ clientId ],
	);
}

/**
 * Drawer settings the **header** has to write on itself, mirroring `Blocks\Drawer::effects()`.
 *
 * The scrim is a pseudo-element on the header — it has to be, because the drawer is transformed while
 * closed and a fixed pseudo-element inside a transformed ancestor positions against that ancestor
 * rather than the viewport. So its settings live on a block whose element is a *child* of the one
 * that paints them, and custom properties only inherit downward.
 *
 * They did not travel. `scrimColor` was emitted on the drawer and read on the header's `::after`,
 * where it was never in scope, so the color picker did nothing and the scrim was always the
 * hardcoded default.
 *
 * @param {Object} settings The drawer's attributes.
 * @return {Object} Inline style for the header.
 */
export function effectsStyle( settings = {} ) {
	const style = {};
	const scrim = toCss( settings.scrimColor );

	if ( scrim ) {
		style[ '--jb-drawer-scrim' ] = scrim;
	}

	// A number rather than a length, because a blur is a strength on a slider; it gets its unit here.
	const blur = Number( settings.blurStrength );
	if ( Number.isFinite( blur ) && blur > 0 && blur <= 40 ) {
		style[ '--jb-drawer-blur' ] = `${ blur }px`;
	}

	return style;
}
