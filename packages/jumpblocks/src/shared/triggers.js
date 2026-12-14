/**
 * The menu button's designs — the one list the canvas, the panel and the page all read.
 *
 * Shared rather than the header's, because the settings are the **Drawer's** and the button is the
 * **header's**: the drawer's inspector offers the list and the header's canvas renders from it, so
 * neither block can own the file. `render.php` mirrors both lists in PHP.
 *
 * ## Ten designs, and two settings that cut across all of them
 *
 * Weight and cap used to be designs of their own — `thin`, `thick`, `rounded` — which meant a
 * designer who wanted rounded dots or thin steps had no way to say so. They are now
 * `lineThickness` and `lineCaps`, and they apply to every design. See ADR-072 for why the list is
 * long, and `proposal-drawer-button-2026-09-25.md` for why it is this list.
 *
 * Two consequences of making them universal, because they are not obvious:
 *
 * - **A cap changes what a dot is.** Round gives the ellipses circles; butt gives them squares. It
 *   is the same question either way — are the ends of this stroke square or not.
 * - **Thickness is the stroke — and a dot is twice it.** One setting still means one thing, "how
 *   heavy is the mark", but a mark reads as a dot by its *area* and as a line by its *length*, so
 *   the number that makes a confident 4px rule makes a timid 4px speck. The ellipses convert it; see
 *   `blocks/header/style.css`, which is also where the spacing follows the size.
 */

import { __ } from '@wordpress/i18n';

import { resolve, toCss } from '@jumpblocks/controls';
import { resolveBorders } from './borderSides.js';

/** The ten designs of the button at rest, in the order the select offers them. */
export const TRIGGER_STYLES = [
	{ value: 'hamburger', label: __( 'Hamburger', 'jumpblocks' ) },
	{ value: 'hamburger-vertical', label: __( 'Hamburger, vertical', 'jumpblocks' ) },
	{ value: 'ellipses', label: __( 'Ellipses', 'jumpblocks' ) },
	{ value: 'ellipses-vertical', label: __( 'Ellipses, vertical', 'jumpblocks' ) },
	{ value: 'diagonal', label: __( 'Diagonal', 'jumpblocks' ) },
	{ value: 'arrow-down-left', label: __( 'Arrow, down and left', 'jumpblocks' ) },
	{ value: 'arrow-down-right', label: __( 'Arrow, down and right', 'jumpblocks' ) },
	{ value: 'plus', label: __( 'Plus', 'jumpblocks' ) },
	{ value: 'stepped-right', label: __( 'Stepped, flush right', 'jumpblocks' ) },
	{ value: 'stepped-left', label: __( 'Stepped, flush left', 'jumpblocks' ) },
];

/** What it becomes while the drawer is open. Every arrow keeps its shaft — see `style.css`. */
export const CLOSE_ICONS = [
	{ value: 'x', label: __( 'Cross', 'jumpblocks' ) },
	{ value: 'minus', label: __( 'Minus', 'jumpblocks' ) },
	{ value: 'arrow-right', label: __( 'Arrow, right', 'jumpblocks' ) },
	{ value: 'arrow-left', label: __( 'Arrow, left', 'jumpblocks' ) },
	{ value: 'arrow-up-right', label: __( 'Arrow, up and right', 'jumpblocks' ) },
	{ value: 'arrow-up-left', label: __( 'Arrow, up and left', 'jumpblocks' ) },
	{ value: 'none', label: __( 'No change', 'jumpblocks' ) },
];

/**
 * Designs that were values and are now a value plus a weight or a cap.
 *
 * Read at render as well as migrated, and the two do different amounts of work on purpose: a
 * migration can write three attributes, and a gate can only answer one question. So `thin` renders
 * as a hamburger *today*, and becomes a hamburger at thickness 1 the moment the page is re-saved.
 * The alternative — a gate that silently implies a weight — would mean the stored document and the
 * rendered page disagreed about what is set, which is the thing a machine reader cannot recover from.
 */
export const LEGACY_TRIGGERS = {
	lines: 'hamburger',
	thin: 'hamburger',
	thick: 'hamburger',
	rounded: 'hamburger',
	'ragged-right': 'stepped-right',
	'ragged-left': 'stepped-left',
	dots: 'ellipses-vertical',
	'dots-row': 'ellipses',
};

/** The weight and cap each retired design implied, for the migration that can express them. */
export const LEGACY_TRIGGER_EXTRAS = {
	thin: { lineThickness: 1 },
	thick: { lineThickness: 4 },
	rounded: { lineCaps: 'round' },
};

/**
 * Close shapes that were values and are now one of a pair.
 *
 * `arrow` pointed back toward the side the tray came from, so it has no single successor: it is
 * `arrow-right` or `arrow-left` depending on that side, which only the migration knows. At render
 * time it resolves to the right-pointing one, which is what a drawer opening from the right — the
 * default, and the overwhelming majority — wants.
 */
export const LEGACY_CLOSE = {
	arrow: 'arrow-right',
	'arrow-up': 'arrow-up-right',
	'arrow-down': 'arrow-right',
};

/**
 * Resolve a stored value against a list, through the legacy map, falling back to the list's first.
 *
 * Unrecognized values resolve rather than render: a page written by a machine, or by a version of
 * this block that had one more design than the one rendering it, gets the default look instead of an
 * attribute selector that matches nothing and a button with no lines at all.
 *
 * @param {Array}  list   One of the two lists above.
 * @param {Object} legacy The retired names for that list.
 * @param {string} stored The stored attribute value.
 * @return {string} A value from the list.
 */
const pick = ( list, legacy, stored ) => {
	const named = legacy[ stored ] ?? stored;
	return list.some( ( item ) => item.value === named ) ? named : list[ 0 ].value;
};

/**
 * The button's `data-jb-trigger` gate.
 *
 * @param {string} stored `triggerStyle`.
 * @return {string} The gate value.
 */
export const triggerGate = ( stored ) => pick( TRIGGER_STYLES, LEGACY_TRIGGERS, stored );

/**
 * The button's `data-jb-close` gate.
 *
 * @param {string} stored `closeIcon`.
 * @return {string} The gate value.
 */
export const closeGate = ( stored ) => pick( CLOSE_ICONS, LEGACY_CLOSE, stored );

/** How heavy a stroke may be. One pixel reads as a hairline; past four it stops being a line. */
export const THICKNESS = { min: 1, max: 4, default: 2 };

/** How thick a border round the button may be, which is a box rather than a stroke. */
export const BUTTON_BORDER_MAX = 10;

/**
 * Attribute on the Drawer → custom property on the header's button.
 *
 * ## Why a map and not a style map
 *
 * Every other block hands its map to `Renderer::prepare()`, which writes the properties onto that
 * block's own wrapper. These belong on an element that is **neither** block's wrapper: the button is
 * drawn by the header and configured on the drawer. So the map is read twice instead — here for the
 * canvas, and by `Blocks\Drawer` for the page — and `drawer-button-styling.spec.js` compares the two
 * surfaces on computed values rather than comparing the two files, because agreeing about names is
 * not the same as agreeing about output.
 *
 * ## The open state is not a second rule
 *
 * `closeColor` and friends become `--jb-burger-open-*`, written unconditionally beside the resting
 * ones. `style.css` then chooses between them with `var( --jb-burger-open-x, var( --jb-burger-x ) )`,
 * which means one rule per surface rather than two, and means the drawer-open state costs nothing
 * for the designs that do not use it.
 */
/** Press effect => the property `header/style.css` reads under `:active`. Mirrors `Drawer::PRESS`. */
const PRESS = {
	grow: { '--jb-burger-press-scale': '1.08' },
	shrink: { '--jb-burger-press-scale': '0.92' },
	turn: { '--jb-burger-press-rotate': '90deg' },
};

export const BUTTON_STYLE_MAP = {
	buttonSize: '--jb-burger-size',
	buttonColor: '--jb-burger-color',
	buttonBackground: '--jb-burger-bg',
	buttonColorHover: '--jb-burger-color-hover',
	buttonBackgroundHover: '--jb-burger-bg-hover',
	buttonColorActive: '--jb-burger-color-active',
	buttonBackgroundActive: '--jb-burger-bg-active',

	buttonPaddingBlockStart: '--jb-burger-pad-bs',
	buttonPaddingInlineEnd: '--jb-burger-pad-ie',
	buttonPaddingBlockEnd: '--jb-burger-pad-be',
	buttonPaddingInlineStart: '--jb-burger-pad-is',

	buttonMarginBlockStart: '--jb-burger-margin-bs',
	buttonMarginInlineEnd: '--jb-burger-margin-ie',
	buttonMarginBlockEnd: '--jb-burger-margin-be',
	buttonMarginInlineStart: '--jb-burger-margin-is',

	buttonRadiusStartStart: '--jb-burger-radius-ss',
	buttonRadiusStartEnd: '--jb-burger-radius-se',
	buttonRadiusEndEnd: '--jb-burger-radius-ee',
	buttonRadiusEndStart: '--jb-burger-radius-es',

	buttonBorderBlockStartWidth: '--jb-burger-border-bs',
	buttonBorderInlineEndWidth: '--jb-burger-border-ie',
	buttonBorderBlockEndWidth: '--jb-burger-border-be',
	buttonBorderInlineStartWidth: '--jb-burger-border-is',
	buttonBorderStyle: '--jb-burger-border-style',
	buttonBorderColor: '--jb-burger-border-color',
	buttonBorderBlockStartColor: '--jb-burger-border-bs-color',
	buttonBorderInlineEndColor: '--jb-burger-border-ie-color',
	buttonBorderBlockEndColor: '--jb-burger-border-be-color',
	buttonBorderInlineStartColor: '--jb-burger-border-is-color',
	buttonBorderBlockStartStyle: '--jb-burger-border-bs-style',
	buttonBorderInlineEndStyle: '--jb-burger-border-ie-style',
	buttonBorderBlockEndStyle: '--jb-burger-border-be-style',
	buttonBorderInlineStartStyle: '--jb-burger-border-is-style',

	buttonDividerWidth: '--jb-burger-div-width',
	buttonDividerColor: '--jb-burger-div-color',

	closeColor: '--jb-burger-open-color',
	closeBackground: '--jb-burger-open-bg',
	closeBorderBlockStartWidth: '--jb-burger-open-border-bs',
	closeBorderInlineEndWidth: '--jb-burger-open-border-ie',
	closeBorderBlockEndWidth: '--jb-burger-open-border-be',
	closeBorderInlineStartWidth: '--jb-burger-open-border-is',
	closeBorderStyle: '--jb-burger-open-border-style',
	closeBorderColor: '--jb-burger-open-border-color',
	closeBorderBlockStartColor: '--jb-burger-open-border-bs-color',
	closeBorderInlineEndColor: '--jb-burger-open-border-ie-color',
	closeBorderBlockEndColor: '--jb-burger-open-border-be-color',
	closeBorderInlineStartColor: '--jb-burger-open-border-is-color',
	closeBorderBlockStartStyle: '--jb-burger-open-border-bs-style',
	closeBorderInlineEndStyle: '--jb-burger-open-border-ie-style',
	closeBorderBlockEndStyle: '--jb-burger-open-border-be-style',
	closeBorderInlineStartStyle: '--jb-burger-open-border-is-style',
};

/**
 * The custom properties the button's shapes and its box are drawn from.
 *
 * Written on the toggle by the **header**, from the **drawer's** settings, because the header is what
 * draws the element — the same read-down as the two gates.
 *
 * Two of them are not in the map above, because neither is a stored value passed through:
 *
 * - **`--jb-burger-h`** is a bare number in the schema, since "how many pixels thick" is a number a
 *   designer sets on a slider rather than a length they can give in `rem`. It gets its unit here.
 * - **`--jb-burger-r`** is derived rather than stored. A stroke with round caps has a radius of half
 *   its thickness; a dot is a square whose side *is* the thickness, so half of it is half the dot.
 *   One expression covers a rounded line and a circle, and there is no second rule keeping them in
 *   step — see `style.css`, where the ellipses double it.
 *
 * @param {Object} settings   The drawer's settings, or the header's fallback.
 * @param {string} breakpoint The breakpoint being previewed.
 * @return {Object} Inline style properties.
 */
export function burgerStyle( settings = {}, breakpoint = 'desktop' ) {
	const style = {};
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	settings = resolveBorders( settings, [ 'button', 'close' ] );

	for ( const [ attribute, property ] of Object.entries( BUTTON_STYLE_MAP ) ) {
		const value = toCss( resolve( settings[ attribute ], breakpoint ) );

		if ( value ) {
			style[ property ] = value;
		}
	}

	const thickness = Number( settings.lineThickness );
	if ( Number.isFinite( thickness ) && thickness >= THICKNESS.min && thickness <= THICKNESS.max ) {
		style[ '--jb-burger-h' ] = `${ thickness }px`;
	}

	if ( 'round' === settings.lineCaps ) {
		style[ '--jb-burger-r' ] = 'calc( var( --jb-burger-h, 2px ) / 2 )';
	}

	const speed = Number( settings.buttonTransitionSpeed );
	if ( Number.isFinite( speed ) && speed >= 0 && speed <= 2000 ) {
		style[ '--jb-burger-speed' ] = `${ speed }ms`;
	}

	// The press effect, as `Drawer::PRESS` writes it (QA 2026-11-20).
	Object.assign( style, PRESS[ settings.buttonPress ] ?? {} );

	return style;
}
