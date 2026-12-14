/**
 * The theme's body and heading fonts as our two custom properties (ADR-142).
 *
 * Plain JavaScript, so it can be unit-tested. Mirrors `BaseLayer::theme_fonts()`, which gets presets
 * already resolved; the canvas resolves them itself. `initial` unsets a property, so our default
 * applies.
 */

const NAME = `(?:"[\\p{L}\\p{N}][\\p{L}\\p{N} ._-]*"|'[\\p{L}\\p{N}][\\p{L}\\p{N} ._-]*'|-?\\p{L}[\\p{L}\\p{N}_-]*(?: [\\p{L}\\p{N}_-]+)*)`;
const STACK = new RegExp( `^(?!(?:inherit|initial|unset|revert|revert-layer)$)${ NAME }(?:\\s*,\\s*${ NAME })*$`, 'u' );
const PRESET = /^(?:var:preset\|font-family\||var\(--wp--preset--font-family--)([a-z0-9-]+)\)?$/;

/**
 * A font we can use: a plain list of names, or a preset. Anything else could refer to our own token,
 * which would make the token refer to itself.
 *
 * @param {*} value A theme.json font family.
 * @return {string|null} CSS, or null.
 */
function usable( value ) {
	if ( 'string' !== typeof value ) {
		return null;
	}
	// Jumpstarter's body font: a JumpBlocks Body font, with the theme's own behind it.
	const css = value.trim().replace( /^var\(\s*--jb--body-font-family\s*,\s*(.+)\)$/, '$1' );
	const preset = PRESET.exec( css );
	if ( preset ) {
		return `var(--wp--preset--font-family--${ preset[ 1 ] })`;
	}
	return STACK.test( css ) ? css : null;
}

/**
 * @param {Object}   base    The theme's styles.
 * @param {Object}   user    The Site Editor's styles, which win.
 * @param {string[]} follows The roles that follow the theme: `body`, `heading`.
 * @return {Object<string, string>} CSS values by custom property.
 */
export function themeFonts( base, user, follows ) {
	const body = usable( user?.typography?.fontFamily ?? base?.typography?.fontFamily );
	const at = ( styles ) => styles?.elements?.heading?.typography?.fontFamily;
	// A theme that names no heading font shows its headings in the body's.
	const fonts = { body, heading: usable( at( user ) ?? at( base ) ) ?? body };
	return Object.fromEntries( follows.map( ( role ) => [ `--jb--font-family--${ role }`, fonts[ role ] ?? 'initial' ] ) );
}
