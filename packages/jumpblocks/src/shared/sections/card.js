/**
 * A card's surface: background, padding, border, corners, lift. Posts+ and Pro's Loop Card+ share it.
 */

import { __ } from '@wordpress/i18n';
import { UI, toCss, resolve } from '@jumpblocks/controls';

import { POSTS_STYLE_MAP } from '../../blocks/posts/styles.js';
import { resolveBorders } from '../borderSides.js';
import { borderSetting, boxSetting, colorSetting, lengthSetting, upward } from '../ui.js';

/** Physical side => the card's own padding attribute. */
const CARD_PADDING = {
	top: 'cardPaddingBlockStart',
	right: 'cardPaddingInlineEnd',
	bottom: 'cardPaddingBlockEnd',
	left: 'cardPaddingInlineStart',
};

/** Physical corner => the card's own radius attribute, clockwise from the top left. */
const CARD_RADIUS = {
	'top-left': 'cardRadiusStartStart',
	'top-right': 'cardRadiusStartEnd',
	'bottom-right': 'cardRadiusEndEnd',
	'bottom-left': 'cardRadiusEndStart',
};

/**
 * The Card section.
 *
 * @param {Object}   options             Options.
 * @param {Object[]} options.themeColors Our palette.
 * @return {Object} Section descriptor.
 */
export const cardSurfaceSection = ( { themeColors } ) => ( {
	id: 'cardSurface',
	tab: 'styles',
	title: __( 'Card', 'jumpblocks' ),
	controls: [
		colorSetting( { id: 'cardBackground', label: __( 'Background', 'jumpblocks' ), keywords: 'background card fill', themeColors } ),
		boxSetting( { id: 'cardPadding', label: __( 'Padding', 'jumpblocks' ), keywords: 'padding inside card', map: CARD_PADDING, steps: UI.SPACING_STEPS } ),
		borderSetting( { prefix: 'card', keywords: 'stroke outline rule card', themeColors } ),
		boxSetting( { id: 'cardRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round card', map: CARD_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
		// Up is positive in the row; stored as the Button's lift, a negative translateY (QA 2026-11-20).
		lengthSetting( { id: 'cardTranslateY', label: __( 'Lift on hover', 'jumpblocks' ), keywords: 'motion lift move translate hover raise card', units: [ 'px', 'em', 'rem' ], placeholder: '0', ...upward() } ),
	],
} );

/**
 * The card's custom properties for the canvas, in the breakpoint being edited, as render.php prints them.
 *
 * @param {Object} attributes Attributes carrying the `card*` values.
 * @param {string} breakpoint Active breakpoint.
 * @param {string} stem       The block's stem, e.g. `loop` for `--jb-loop-card-bg`.
 * @return {Object} Inline style.
 */
export function cardStyle( attributes, breakpoint, stem ) {
	const resolved = resolveBorders( attributes, [ 'card' ] );
	const style = {};
	for ( const [ name, property ] of Object.entries( POSTS_STYLE_MAP ) ) {
		const value = name.startsWith( 'card' ) ? toCss( resolve( resolved[ name ], breakpoint ) ) : undefined;
		// Unset emits nothing, so the stylesheet's fallback applies.
		if ( undefined !== value && null !== value && '' !== value ) {
			style[ property.replace( '--jb-posts-card', `--jb-${ stem }-card` ) ] = value;
		}
	}
	return style;
}
