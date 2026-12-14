/**
 * Core's button radius as the four custom properties `BaseLayer::theme_button_radius()` prints.
 *
 * Plain JavaScript, so it can be unit-tested. Mirrors the PHP: one value, or an object of physical
 * corners in which a missing one is 0. `initial` unsets a property, so Shape's size applies.
 */

const SUFFIXES = [ 'ss', 'se', 'es', 'ee' ];

const isObject = ( value ) => !! value && 'object' === typeof value;

/**
 * @param {*}       base  The theme's radius.
 * @param {*}       user  The Site Editor's radius, which wins.
 * @param {boolean} isRtl Whether the start side is the right one.
 * @return {Object<string, string>} CSS values by custom property.
 */
export function buttonCorners( base, user, isRtl = false ) {
	const radius = isObject( base ) && isObject( user ) ? { ...base, ...user } : user ?? base;
	const sides = isRtl
		? [ 'topRight', 'topLeft', 'bottomRight', 'bottomLeft' ]
		: [ 'topLeft', 'topRight', 'bottomLeft', 'bottomRight' ];
	const set = isObject( radius ) ? sides.some( ( side ) => side in radius ) : undefined !== radius && null !== radius && '' !== radius;

	return Object.fromEntries(
		SUFFIXES.map( ( suffix, i ) => {
			const value = isObject( radius ) ? radius[ sides[ i ] ] ?? '0' : radius;
			// Core stores a preset as `var:preset|border-radius|medium`.
			const css = String( value ).replace( /^var:(.+)$/, ( _, path ) => `var(--wp--${ path.replaceAll( '|', '--' ) })` );
			return [ `--jb--button-theme-radius-${ suffix }`, set ? css : 'initial' ];
		} ),
	);
}
