/**
 * The chart's model, for the canvas: the same reading of `rows` and the same scale `render.php`
 * computes, so the canvas draws what the page draws (ADR-126).
 */

/**
 * A cell as a number: digits, a sign and a point, the rest ignored. Null when there is none.
 *
 * @param {string} text Cell text.
 * @return {number|null} Number.
 */
export const toNumber = ( text ) => {
	const clean = String( text ?? '' ).replace( /[^0-9.\-]/g, '' );
	return '' === clean || Number.isNaN( Number( clean ) ) ? null : Number( clean );
};

/**
 * A number as the axis shows it: up to two decimals, no trailing zeros, thousands separated.
 *
 * @param {number} n Number.
 * @return {string} Text.
 */
export const formatTick = ( n ) => {
	const fixed = n.toFixed( 2 ).replace( /\.?0+$/, '' );
	const [ whole, fraction ] = fixed.split( '.' );
	return whole.replace( /\B(?=(\d{3})+(?!\d))/g, ',' ) + ( fraction ? `.${ fraction }` : '' );
};

/**
 * The scale's maximum: Max value when set, else the largest value rounded up to 1, 2, 2.5 or 5
 * times a power of ten.
 *
 * @param {number}      largest Largest value.
 * @param {number|null} set     Max value, if set.
 * @return {number} Maximum.
 */
export const niceMax = ( largest, set ) => {
	if ( null !== set && set > 0 ) {
		return set;
	}
	if ( largest <= 0 ) {
		return 1;
	}
	const power = 10 ** Math.floor( Math.log10( largest ) );
	return ( [ 1, 2, 2.5, 5, 10 ].find( ( step ) => step * power >= largest ) ?? 10 ) * power;
};

/**
 * How many steps the grid takes: five or four, whichever lands each line on a round number; five
 * when neither does. As `render.php`.
 *
 * @param {number} max The scale's maximum.
 * @return {number} Steps.
 */
export const tickSteps = ( max ) =>
	[ 5, 4 ].find( ( n ) => {
		const step = max / n;
		const lead = step / ( 10 ** Math.floor( Math.log10( step ) ) );
		return [ 1, 2, 2.5, 5 ].includes( Math.round( lead * 1e6 ) / 1e6 );
	} ) ?? 5;

/** The palette a series takes when its color is not set. */
const PALETTE = [ 'primary', 'secondary', 'accent', 'neutral-500' ];

/**
 * Everything the canvas draws.
 *
 * @param {Object}   attributes Block attributes.
 * @param {Function} colorOf    `( stored ) => css` for a stored color.
 * @return {Object|null} `{ head, rows, series, max, color }`, or null with nothing to draw.
 */
export function chartModel( attributes, colorOf ) {
	const grid = ( attributes.rows ?? [] ).filter( Array.isArray ).map( ( row ) => row.map( ( cell ) => ( null === cell || 'object' === typeof cell ? '' : String( cell ).replace( /<[^>]*>/g, '' ) ) ) );
	if ( grid.length < 2 ) {
		return null;
	}
	const [ head, ...rows ] = grid;
	const series = Math.max( 1, Math.max( ...grid.map( ( row ) => row.length ) ) - 1 );
	const largest = Math.max( 0, ...rows.flatMap( ( row ) => row.slice( 1 ).map( ( cell ) => toNumber( cell ) ?? 0 ) ) );
	const max = niceMax( largest, toNumber( attributes.maxValue ) );
	const color = ( index ) => colorOf( ( index < 4 ? attributes[ `seriesColor${ index + 1 }` ] : undefined ) ?? `color.${ PALETTE[ index % 4 ] }` ) ?? 'currentColor';
	return { head, rows, series, max, color };
}
