/**
 * The button's inline style, in one state and one breakpoint.
 *
 * Extracted from the block so the Styles hub can reach it without importing the block's entry —
 * two bundles, and importing `blocks/button/index.js` from the hub would register the block a
 * second time. Nothing about the function changed in the move.
 *
 * **This is the single expression of "what a button's attributes look like."** The block's canvas
 * uses it, the block's inspector preview uses it, and the hub's live demo uses it three times over
 * — once per state — to build a real stylesheet instead of an inline style. Three callers, one
 * mapping: a fourth spelling of this in the hub is how the canvas and the page start to disagree.
 */

import { toCss, resolve, resolveStateAt } from '@jumpblocks/controls';

import { backgroundTypeOf, gradientTypeOf } from './designDefault.js';

/**
 * The button's own inline style, in the state and breakpoint being edited.
 *
 * The preview and the canvas share this, which is the point: what the preview shows *is* what the
 * canvas shows, rather than a second rendering that could disagree.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} state      Active interaction state.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
export function buttonStyle( attributes, state, breakpoint ) {
	const at = ( name ) => toCss( resolveStateAt( attributes[ name ], state, breakpoint ) );
	const plain = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );
	// Structural, so it carries no state — see the note in `panels.js`.
	const background = backgroundTypeOf( attributes );

	return {
		backgroundColor: 'none' === background ? 'transparent' : at( 'backgroundColor' ),
		color: at( 'textColor' ),
		borderColor: at( 'borderColor' ),
		borderStyle: at( 'borderStyle' ),
		borderWidth: at( 'borderWidth' ),
		fontSize: at( 'fontSize' ),
		fontFamily: at( 'fontFamily' ),
		fontWeight: at( 'fontWeight' ),
		lineHeight: at( 'lineHeight' ),
		letterSpacing: at( 'letterSpacing' ),
		textTransform: at( 'textTransform' ),
		fontStyle: at( 'fontStyle' ),
		textDecoration: at( 'textDecoration' ),
		/*
		 * The gradient stops, read by the same `[data-background='gradient']` rule that paints the
		 * page. The stops carry state so a gradient can shift on hover; the angle and the stop
		 * positions do not.
		 */
		'--jb-button-grad-from': at( 'backgroundGradientFrom' ),
		'--jb-button-grad-via': at( 'backgroundGradientVia' ),
		'--jb-button-grad-to': at( 'backgroundGradientTo' ),
		'--jb-button-grad-angle': plain( 'backgroundGradientAngle' ),
		'--jb-button-grad-from-pos': plain( 'backgroundGradientFromPosition' ),
		'--jb-button-grad-via-pos': plain( 'backgroundGradientViaPosition' ),
		'--jb-button-grad-to-pos': plain( 'backgroundGradientToPosition' ),
		// The icon reads these off the button, exactly as style.css does on the page.
		'--jb-icon-size': at( 'iconSize' ),
		'--jb-icon-color': at( 'iconColor' ),
		'--jb-icon-gap': at( 'iconGap' ),
		// Read through the state too: the Styles page stores these per state, and the live demo hands
		// its envelopes over whole. A block's own plain value reads the same either way.
		paddingBlockStart: at( 'paddingBlockStart' ),
		paddingBlockEnd: at( 'paddingBlockEnd' ),
		paddingInlineStart: at( 'paddingInlineStart' ),
		paddingInlineEnd: at( 'paddingInlineEnd' ),
		borderStartStartRadius: at( 'borderStartStartRadius' ),
		borderStartEndRadius: at( 'borderStartEndRadius' ),
		borderEndStartRadius: at( 'borderEndStartRadius' ),
		borderEndEndRadius: at( 'borderEndEndRadius' ),
		// The fixed width applies only at Fixed; switching away keeps the value but stops using it.
		// Per screen since disco button-02: the mode at this breakpoint decides; Auto writes `auto` only when
		// another screen is wider, so a plain Auto button keeps no inline width.
		width: { full: '100%', fixed: plain( 'fixedWidth' ), auto: 'string' === typeof attributes.width ? undefined : 'auto' }[ resolve( attributes.width, breakpoint ) ],
		// No `display`: style.css owns it (inline-flex, so the label centers in the 44px floor; flex at
		// full width via `data-jb-width`). An inline `inline-block` here outranked it in the editor
		// only, so the label sat higher in the canvas than on the page (Principle 5).

		/*
		 * Alignment travels as the custom property, **never as `text-align` here**.
		 *
		 * `style.css` reads this one value into two declarations with different fallbacks —
		 * `align-self: start` for where the button sits, `text-align: center` for where its label
		 * sits. Writing either of them inline would put them beyond the reach of every rule that
		 * has to override them, because an inline declaration beats a stylesheet at any
		 * specificity. That is the bug that made the Column's content-edge rule work on the page
		 * and do nothing in the canvas.
		 */
		'--jb-button-align': at( 'alignment' ),

		/*
		 * The shadow parts, assembled by `style.css` into one `box-shadow` — not composed here,
		 * because a composite built in the editor and a composite built in PHP are two spellings of
		 * one rule and they drift.
		 */
		'--jb-button-shadow-x': at( 'shadowX' ),
		'--jb-button-shadow-y': at( 'shadowY' ),
		'--jb-button-shadow-blur': at( 'shadowBlur' ),
		'--jb-button-shadow-spread': at( 'shadowSpread' ),
		'--jb-button-shadow-color': at( 'shadowColor' ),

		'--jb-button-translate-y': at( 'translateY' ),
		'--jb-button-scale': at( 'scale' ),

		/*
		 * The focus ring carries no state: it *is* the focus state (ADR-026 §1). Written as plain
		 * values so the state preview cannot accidentally offer "focus ring at hover".
		 */
		'--jb-button-outline-color': plain( 'outlineColor' ),
		'--jb-button-outline-width': plain( 'outlineWidth' ),
		'--jb-button-outline-style': plain( 'outlineStyle' ),
		'--jb-button-outline-offset': plain( 'outlineOffset' ),

		'--jb-button-min-height': plain( 'minHeight' ),
		// A number of ms since Button v5 (BRIEF §2); render.php writes the same `Nms`.
		'--jb-button-transition': 'number' === typeof attributes.transition ? `${ attributes.transition }ms` : plain( 'transition' ),
		'--jb-button-easing': plain( 'easing' ),
	};
}

/**
 * The background-type gates, identical in both contexts.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Data attributes.
 */
/**
 * A stored value that says something: a string, or a state map with at least one entry.
 *
 * @param {*} value Stored value.
 * @return {boolean} True when set.
 */
const hasValue = ( value ) =>
	( 'string' === typeof value && '' !== value ) ||
	( !! value && 'object' === typeof value && Object.keys( value ).length > 0 );

export function backgroundGates( attributes ) {
	const type = backgroundTypeOf( attributes );

	if ( 'gradient' !== type && 'none' !== type ) {
		return {};
	}

	return {
		'data-background': type,
		// Follows the site's gradient shape when the block has not chosen one, exactly as the
		// background type does — `render.php` resolves the same default server-side.
		'data-gradient-type':
			'gradient' === type && 'radial' === gradientTypeOf( attributes ) ? 'radial' : undefined,
		// The middle stop's rule, as `render.php` gates it (ADR-106).
		'data-gradient-via':
			'gradient' === type && hasValue( attributes.backgroundGradientVia ) ? '' : undefined,
	};
}

/**
 * A React style object as a CSS declaration list.
 *
 * Custom properties pass through untouched — `--jb-button-bg` is already the property name, and
 * hyphenating it again would produce `---jb-button-bg`. Everything else is camelCase from the style
 * object and becomes its kebab-case property.
 *
 * @param {Object} style Style object from `buttonStyle()`.
 * @return {string} Declarations, or '' if every value was unset.
 */
export function declarations( style ) {
	return Object.entries( style )
		.filter( ( [ , value ] ) => undefined !== value && null !== value && '' !== value )
		.map( ( [ property, value ] ) => {
			const name = property.startsWith( '--' )
				? property
				: property.replace( /[A-Z]/g, ( char ) => `-${ char.toLowerCase() }` );
			return `\t${ name }: ${ value };`;
		} )
		.join( '\n' );
}

/**
 * One rule, or nothing when the state declares nothing.
 *
 * An empty rule is not harmless: `:focus-visible {}` in the generated CSS tells a reader that a
 * focus state exists, and reading the generated CSS is the first thing anyone does with a preview
 * they suspect.
 *
 * @param {string} selector Full selector.
 * @param {Object} style    Style object.
 * @return {string} CSS.
 */
export function rule( selector, style ) {
	const body = declarations( style );
	return body ? `${ selector } {\n${ body }\n}` : '';
}

/**
 * The canvas button's own rules: Initial, then Hover (which keyboard focus shares) with only what
 * Hover changes. Written as a style block rather than inline styles, because an inline style outranks
 * every `:hover` rule, which is why the canvas used to show Initial only (Michael, 2026-11-19: show
 * hover and transitions live in the canvas, as on the page).
 *
 * @param {Object} attributes Block attributes.
 * @param {string} selector   The canvas button's selector.
 * @param {string} breakpoint Screen size shown.
 * @return {string} CSS.
 */
export function buttonRules( attributes, selector, breakpoint ) {
	const rest = buttonStyle( attributes, 'default', breakpoint );
	const hover = buttonStyle( attributes, 'hover', breakpoint );
	const changed = Object.fromEntries( Object.entries( hover ).filter( ( [ key, value ] ) => value !== rest[ key ] ) );
	return [ rule( selector, rest ), rule( `${ selector }:is(:hover, :focus-visible)`, changed ) ].filter( Boolean ).join( '\n' );
}
