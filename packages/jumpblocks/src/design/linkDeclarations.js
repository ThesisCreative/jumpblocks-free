/**
 * Site-wide link defaults as custom properties — the JavaScript twin of
 * `BaseLayer::link_declarations()`, for previews of unsaved values.
 *
 * Every property is written, set or not. A preview sits on top of the stylesheet the page was loaded
 * with, which already carries the *saved* links; leaving an unset property out would let that saved
 * value show through. `initial` makes a custom property guaranteed-invalid, so each `var()` falls
 * back to its shipped default exactly as it does on a site with nothing stored.
 */

import { toCss } from '@jumpblocks/controls';

/**
 * @param {Object} [links] Links section values: color, hoverColor, style, thickness, offset.
 * @return {string} Declarations, without a selector.
 */
export function linkDeclarations( links = {} ) {
	const style = links?.style ?? null;
	const text = ( value ) => ( 'string' === typeof value && '' !== value ? value : null );
	// Always → underline; On hover and Never → none at rest (same as the server).
	let decoration = null;
	if ( null !== style ) {
		decoration = 'underline' === style ? 'underline' : 'none';
	}

	return [
		[ '--jb--link-color', toCss( links?.color ) || null ],
		[ '--jb--link-hover-color', toCss( links?.hoverColor ) || null ],
		[ '--jb--link-decoration', decoration ],
		[ '--jb--link-hover-decoration', 'hover' === style ? 'underline' : null ],
		[ '--jb--link-thickness', text( links?.thickness ) ],
		[ '--jb--link-offset', text( links?.offset ) ],
	]
		.map( ( [ property, value ] ) => `${ property }:${ value ?? 'initial' };` )
		.join( '' );
}
