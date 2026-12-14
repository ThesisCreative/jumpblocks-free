/**
 * Helpers shared by the easy editors.
 */

import { __, sprintf } from '@wordpress/i18n';
import { contrastRatio, DEFAULTS, toCss } from '@jumpblocks/controls';

/**
 * Is a stored value set? The data layer answers `null` for an unset field, not `undefined`.
 *
 * @param {*} value Stored value.
 * @return {boolean} True when set.
 */
export const has = ( value ) => undefined !== value && null !== value;

/** The theme's button corners (ADR-142), by `radius-ss`…, or `{}` when it sets none. */
export const THEME_CORNERS = window.jumpBlocksHub?.themeCorners ?? {};

/**
 * Do unset button corners follow the theme? Shape beats it, saved or not.
 *
 * @param {Object} [shape] The Shape section's values.
 * @return {boolean} True when they do.
 */
export const followsThemeCorners = ( shape ) => Object.keys( THEME_CORNERS ).length > 0 && ! has( shape?.corners ) && ! has( shape?.radiusMedium );

/** The root size a rem is shown against (16px unless typography changes it). */
export const ROOT_PX = 16;

/** The ten base slots, in the order the easy editor offers them: Brand, Surface, Neutrals. */
export const SLOTS = {
	brand: [ 'primary', 'secondary', 'accent' ],
	surface: [ 'base', 'contrast' ],
	neutrals: [ 'neutral-100', 'neutral-300', 'neutral-500', 'neutral-700', 'neutral-900' ],
};

/**
 * The palette as swatches: every base slot (and Pro's extras, after Brand), named as the site names
 * them.
 *
 * @param {Object} palette Resolved palette, slug → hex.
 * @param {Object} labels  Stored names, slug → label.
 * @param {Object} [opts]  `{ none: true }` adds a None swatch first.
 * @return {Object[]} `{ slug, name, hex }`.
 */
export function paletteSwatches( palette, labels = {}, opts = {} ) {
	const extras = Object.keys( palette ).filter( ( slug ) => /^extra-\d$/.test( slug ) ).sort();
	const order = [ ...SLOTS.brand, ...extras, ...SLOTS.surface, ...SLOTS.neutrals ];
	const out = order
		.filter( ( slug ) => palette[ slug ] )
		.map( ( slug ) => ( { slug, name: labels[ slug ] || nameFor( slug ), hex: palette[ slug ] } ) );
	return opts.none ? [ { slug: 'none', name: __( 'None', 'jumpblocks' ), hex: 'transparent' }, ...out ] : out;
}

/**
 * A slot's default display name.
 *
 * @param {string} slug Palette slug.
 * @return {string} Name.
 */
export function nameFor( slug ) {
	const extra = /^extra-(\d)$/.exec( slug );
	if ( extra ) {
		/* translators: %s: accent number, 1–6. */
		return sprintf( __( 'Accent %s', 'jumpblocks' ), extra[ 1 ] );
	}
	return slug.replace( /-/g, ' ' ).replace( /^\w/, ( c ) => c.toUpperCase() );
}

/**
 * A stored color reference (`color.primary`) as its slug, or `none`.
 *
 * @param {*} value Stored value.
 * @return {string|undefined} Slug.
 */
export function slugOf( value ) {
	if ( 'string' !== typeof value ) {
		return undefined;
	}
	if ( 'transparent' === value || 'none' === value ) {
		return 'none';
	}
	return value.startsWith( 'color.' ) ? value.slice( 6 ) : undefined;
}

/**
 * A slug as the value to store: a palette reference, never a hex (§4.1 rules).
 *
 * @param {string} slug Palette slug or `none`.
 * @return {string} Stored value.
 */
export const refOf = ( slug ) => ( 'none' === slug ? 'transparent' : `color.${ slug }` );

/**
 * A length in px as the page's current unit.
 *
 * @param {number} px    Pixels.
 * @param {string} units `px` or `rem`.
 * @return {string} e.g. `24` or `1.5`.
 */
export function shown( px, units ) {
	if ( null === px || undefined === px || Number.isNaN( px ) ) {
		return '';
	}
	return 'rem' === units ? String( Math.round( ( px / ROOT_PX ) * 1000 ) / 1000 ) : String( Math.round( px ) );
}

/**
 * A CSS length as px, where it can be read without a browser: px, rem, and a token's rem value. A
 * `clamp()` reads as its larger end, which is what a desktop shows.
 *
 * @param {*}      value Stored length or token id.
 * @param {string} group Token group, for a token id.
 * @return {number|null} Pixels.
 */
export function pxOf( value, group = 'spacing' ) {
	if ( 'string' !== typeof value ) {
		return null;
	}
	let css = value;
	if ( value.startsWith( `${ group }.` ) ) {
		css = DEFAULTS[ group ]?.[ value.slice( group.length + 1 ) ] ?? '';
	}
	const clamp = /^clamp\(\s*([^,]+),[^,]+,\s*([^)]+)\)$/.exec( css );
	if ( clamp ) {
		css = clamp[ 2 ];
	}
	// A bare zero is a length (the `none` steps store `0`): read as unset, None drew the fallback.
	if ( '0' === css.trim() ) {
		return 0;
	}
	const px = /^(-?[\d.]+)px$/.exec( css.trim() );
	if ( px ) {
		return parseFloat( px[ 1 ] );
	}
	const rem = /^(-?[\d.]+)rem$/.exec( css.trim() );
	return rem ? parseFloat( rem[ 1 ] ) * ROOT_PX : null;
}

/**
 * A token's smaller end (its phone size), as px.
 *
 * @param {*}      value Stored length or token id.
 * @param {string} group Token group.
 * @return {number|null} Pixels.
 */
export function phonePxOf( value, group ) {
	if ( 'string' !== typeof value ) {
		return value && 'object' === typeof value && value.min ? pxOf( value.min, group ) : null;
	}
	const css = value.startsWith( `${ group }.` ) ? DEFAULTS[ group ]?.[ value.slice( group.length + 1 ) ] ?? '' : value;
	const clamp = /^clamp\(\s*([^,]+),/.exec( css );
	return clamp ? pxOf( clamp[ 1 ].trim(), group ) : pxOf( value, group );
}

/**
 * A contrast ratio for display, rounded down to one decimal.
 *
 * Rounding to nearest showed 4.48:1 as "4.5:1" beside an "AA large" grade, and a 2.96:1 focus ring as
 * "3.0:1" beside "needs 3:1": the number said pass while the grade said fail (found on a test site's
 * accent, 2026-11-16). The WCAG thresholds (3, 4.5, 7) all sit on a tenth, so rounding down never
 * shows a failing ratio as a passing one.
 *
 * @param {number} ratio Contrast ratio.
 * @return {string} "4.4".
 */
export const ratioText = ( ratio ) => ( Math.floor( ratio * 10 ) / 10 ).toFixed( 1 );

/**
 * The best text color on a background, and how well it reads: "Paper text · 8.8:1 · AAA".
 *
 * @param {string} hex     Background.
 * @param {Object} palette Resolved palette.
 * @param {Object} labels  Stored names.
 * @return {{ text: string, tone: string }} The meaning tag.
 */
export function contrastTag( hex, palette, labels = {} ) {
	const onBase = contrastRatio( hex, palette.base ) ?? 0;
	const onContrast = contrastRatio( hex, palette.contrast ) ?? 0;
	const [ slug, ratio ] = onBase >= onContrast ? [ 'base', onBase ] : [ 'contrast', onContrast ];
	let grade = __( 'Low', 'jumpblocks' );
	if ( ratio >= 7 ) {
		grade = 'AAA';
	} else if ( ratio >= 4.5 ) {
		grade = 'AA';
	} else if ( ratio >= 3 ) {
		grade = __( 'AA large', 'jumpblocks' );
	}
	return {
		text: sprintf(
			/* translators: 1: a color's name, 2: contrast ratio, 3: WCAG grade. */
			__( '%1$s text · %2$s:1 · %3$s', 'jumpblocks' ),
			labels[ slug ] || nameFor( slug ),
			ratioText( ratio ),
			grade,
		),
		tone: ratio >= 4.5 ? 'ok' : 'warn',
	};
}

/** Small, medium and large for each Shape › Corners choice, in px. Mirrors `BaseLayer::styles_page_rules()`. */
export const CORNER_SIZES = { none: [ 0, 0, 0 ], subtle: [ 2, 4, 8 ], rounded: [ 4, 8, 14 ], soft: [ 8, 14, 24 ] };

/**
 * The corner sizes in use, in the page's order: a size set by hand, then the choice, then
 * JumpBlocks' own (`Tokens::DEFAULTS`: 0.25, 0.5 and 1rem).
 *
 * @param {Function} get `( key ) => value` for the Shape section.
 * @return {string[]} Small, medium and large, as CSS.
 */
export const cornerSizes = ( get ) =>
	[ 'radiusSmall', 'radiusMedium', 'radiusLarge' ].map(
		( key, i ) => toCss( get( key ) ) ?? `${ ( CORNER_SIZES[ get( 'corners' ) ] ?? [ 4, 8, 16 ] )[ i ] }px`,
	);
