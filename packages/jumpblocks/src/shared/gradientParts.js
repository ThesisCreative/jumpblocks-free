/**
 * A gradient stored as parts, for the blocks that paint one with their own stylesheet. The editor
 * twin of `includes/Blocks/Gradient.php`: the same custom properties and the same gates, so the
 * canvas and the page draw the same gradient.
 */

const PARTS = {
	Angle: 'angle',
	From: 'from',
	FromPosition: 'from-pos',
	Via: 'via',
	ViaPosition: 'via-pos',
	To: 'to',
	ToPosition: 'to-pos',
};

/**
 * The stops, angle and positions as custom properties.
 *
 * @param {string}   prefix Attribute prefix (`background`, `value` …).
 * @param {string}   stem   Custom property stem, without the leading dashes.
 * @param {Function} css    The block's `( name ) => css value` at the current screen size.
 * @return {Object} Style entries.
 */
export function gradientStyle( prefix, stem, css ) {
	return Object.fromEntries(
		Object.entries( gradientMap( prefix, stem ) ).map( ( [ name, property ] ) => [ property, css( name ) ] ),
	);
}

/**
 * Attribute → custom property, for a block that keeps a style map (`Gradient::style_map()`).
 *
 * @param {string} prefix Attribute prefix.
 * @param {string} stem   Custom property stem.
 * @return {Object} Map.
 */
export function gradientMap( prefix, stem ) {
	return Object.fromEntries( Object.entries( PARTS ).map( ( [ part, suffix ] ) => [ `${ prefix }Gradient${ part }`, `--${ stem }-${ suffix }` ] ) );
}

/**
 * The gates, as `Gradient::gates()` writes them.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} prefix     Attribute prefix.
 * @param {string} gate       Data attribute stem.
 * @return {Object} Data attributes.
 */
export function gradientGates( attributes, prefix, gate ) {
	const type = attributes[ `${ prefix }GradientType` ];
	if ( ! [ 'linear', 'radial' ].includes( type ) ) {
		return {};
	}
	const via = attributes[ `${ prefix }GradientVia` ];
	return {
		[ `data-${ gate }` ]: type,
		[ `data-${ gate }-via` ]: undefined !== via && null !== via && '' !== via ? '1' : undefined,
	};
}

/**
 * One part at the widest screen size, as a number (an SVG gradient's angle and offsets).
 *
 * @param {*}      value    Stored value.
 * @param {number} fallback Default.
 * @return {number} Number.
 */
export function gradientNumber( value, fallback ) {
	const v = value && 'object' === typeof value ? value.desktop ?? Object.values( value )[ 0 ] : value;
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : fallback;
}

/**
 * The attribute names `gradientSetting` and `fillSetting` take for one prefix.
 *
 * @param {string} prefix Attribute prefix.
 * @return {Object} Part → attribute.
 */
export function gradientNames( prefix ) {
	const name = ( part ) => `${ prefix }Gradient${ part }`;
	return {
		type: name( 'Type' ),
		from: name( 'From' ),
		via: name( 'Via' ),
		to: name( 'To' ),
		angle: name( 'Angle' ),
		fromPosition: name( 'FromPosition' ),
		viaPosition: name( 'ViaPosition' ),
		toPosition: name( 'ToPosition' ),
	};
}

