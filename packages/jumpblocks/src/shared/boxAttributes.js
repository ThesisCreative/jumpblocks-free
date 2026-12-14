/**
 * The bridge between what a designer sees and what the block stores.
 *
 * `BoxSpacingControl` and `BoxRadiusControl` speak in **physical** parts — Top, Right, TL, BR —
 * because that is what a comp shows and what a person points at. Attributes are **logical** —
 * `paddingInlineEnd`, `borderStartEndRadius` — because that is what survives a right-to-left
 * locale, where "right padding" is on the left.
 *
 * The mapping is here rather than in each block so container and button cannot drift into
 * disagreeing about which corner `borderEndStartRadius` is.
 *
 * The physical names below are the LTR reading. Under RTL the browser resolves the logical
 * property to the mirrored edge, which is the entire point of storing them this way.
 */

/** Physical side => padding attribute. */
export const PADDING_SIDES = {
	top: 'paddingBlockStart',
	right: 'paddingInlineEnd',
	bottom: 'paddingBlockEnd',
	left: 'paddingInlineStart',
};

/** Physical side => the inline icon's own padding attribute. */
export const ICON_PADDING_SIDES = {
	top: 'iconPaddingBlockStart',
	right: 'iconPaddingInlineEnd',
	bottom: 'iconPaddingBlockEnd',
	left: 'iconPaddingInlineStart',
};

/** Physical side => margin attribute. */
export const MARGIN_SIDES = {
	top: 'marginBlockStart',
	right: 'marginInlineEnd',
	bottom: 'marginBlockEnd',
	left: 'marginInlineStart',
};

/** Physical corner => radius attribute, clockwise from the top left. */
export const RADIUS_CORNERS = {
	'top-left': 'borderStartStartRadius',
	'top-right': 'borderStartEndRadius',
	'bottom-right': 'borderEndEndRadius',
	'bottom-left': 'borderEndStartRadius',
};

/**
 * Gather the attribute values a box control needs, keyed by the part ids it displays.
 *
 * @param {Object} attributes Block attributes.
 * @param {Object} map        Part id => attribute name.
 * @return {Object} Part id => value.
 */
export function partValues( attributes, map ) {
	return Object.fromEntries(
		Object.entries( map ).map( ( [ part, attribute ] ) => [ part, attributes[ attribute ] ] ),
	);
}

/**
 * Build the `onChange( part, next )` a box control expects.
 *
 * @param {Function} setAttributes Block attribute setter.
 * @param {Object}   map           Part id => attribute name.
 * @return {Function} Change handler.
 */
export function partWriter( setAttributes, map ) {
	return ( part, next ) => setAttributes( { [ map[ part ] ]: next } );
}

/**
 * The same map, for a box a block owns more than one of.
 *
 * `prefixed( PADDING_SIDES, 'trigger' )` gives `{ top: 'triggerPaddingBlockStart', … }`, so a block
 * with a second padded element reuses the box control rather than growing four rows of its own. The
 * prefix convention is `perSideBorder`'s, which is where it was first needed.
 *
 * @param {Object} map    Part id => attribute name.
 * @param {string} prefix Attribute prefix.
 * @return {Object} Part id => prefixed attribute name.
 */
export function prefixed( map, prefix ) {
	if ( ! prefix ) {
		return map;
	}

	return Object.fromEntries(
		Object.entries( map ).map( ( [ part, attribute ] ) => [
			part,
			`${ prefix }${ attribute.charAt( 0 ).toUpperCase() }${ attribute.slice( 1 ) }`,
		] ),
	);
}
