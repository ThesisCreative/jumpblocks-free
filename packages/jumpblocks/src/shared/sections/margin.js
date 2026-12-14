/**
 * The Margin box — one control for a block's outside space, on every block. ADR-094.
 *
 * Blocks that store all four sides already drew this box; Divider, Header, Navigation and the Pro
 * blocks store only the top and bottom, and drew two loose fields under three different names. The
 * same box now draws for both, showing only the sides the block stores — a missing side is absent
 * rather than offered and dropped.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { boxSetting } from '../ui.js';

export const MARGIN_BLOCK = { top: 'marginBlockStart', bottom: 'marginBlockEnd' };

/**
 * A block's margin as the library Box, with only the sides it stores (top and bottom by default).
 * Negative custom values are allowed (an overlap is a design decision).
 *
 * @param {Object} map      Side → attribute.
 * @param {string} keywords Search words.
 * @return {Object} Descriptor.
 */
export function marginBox( map = MARGIN_BLOCK, keywords = 'margin outside space above below gap' ) {
	return boxSetting( { id: 'margin', label: __( 'Margin', 'jumpblocks' ), keywords, map, steps: UI.SPACING_STEPS } );
}

export default marginBox;
