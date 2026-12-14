/**
 * The number formatter for the Stat block (2026-11-17), mirrored in `includes/Blocks/NumberFormat.php`.
 *
 * Two runtimes have to agree about how a number is written: PHP writes the page, and this module writes
 * the editor's preview and every frame of JumpBlocks Pro's count. A disagreement is a count that lands
 * on "12,500" when the page said "12.5K". `tests/fixtures/number-format.json` runs the same cases
 * against both (`tests/number-format.test.mjs`, `tools/verify-blocks.php`).
 *
 * The rounding is done the same way in both languages, on purpose: integer units, half rounded up,
 * with a small epsilon. `toFixed()` and PHP's `number_format()` disagree on values such as 1.005.
 */

/** Abbreviation units, largest first. */
const UNITS = [
	[ 'billions', 1e9, 'B' ],
	[ 'millions', 1e6, 'M' ],
	[ 'thousands', 1e3, 'K' ],
];

/**
 * A stored value as a number, or null when it isn't one.
 *
 * A value written for people ("$1,250", "45%") reads as a number, as Progress's did. Anything else with
 * characters in it ("24/7") is not a number, and the Stat shows it as written.
 *
 * @param {number|string} raw Stored value.
 * @return {number|null} The number.
 */
export function parseNumber( raw ) {
	if ( 'number' === typeof raw ) {
		return Number.isFinite( raw ) ? raw : null;
	}
	const clean = String( raw ?? '' ).replace( /[\s,$€£¥%+]/g, '' );
	return /^-?\d*\.?\d+$/.test( clean ) ? Number( clean ) : null;
}

/**
 * How many decimals the value was written with: "1234.50" has 2.
 *
 * @param {number|string} raw Stored value.
 * @return {number} Decimals.
 */
function decimalsOf( raw ) {
	const clean = String( raw ?? '' ).replace( /[\s,$€£¥%+]/g, '' );
	const dot = clean.indexOf( '.' );
	return -1 === dot ? 0 : clean.length - dot - 1;
}

/**
 * Round to whole units of 10^-decimals, half up, the same way `NumberFormat::units()` does.
 *
 * @param {number} n        A non-negative number.
 * @param {number} decimals Decimals.
 * @return {number} Integer units.
 */
function units( n, decimals ) {
	return Math.floor( ( n * Math.pow( 10, decimals ) ) + 0.5 + 1e-9 );
}

/**
 * How a value is written: its number, the unit it is shown in, and its decimals.
 *
 * The count writes every frame with the final value's plan, so a count to "12.5K" runs "3.2K",
 * "8.7K"… rather than changing units and widths on the way.
 *
 * @param {number|string} raw  Stored value.
 * @param {Object}        opts `{ decimals, abbreviate }`.
 * @return {{value: number, divisor: number, unit: string, decimals: number}|null} Plan, or null.
 */
export function plan( raw, opts = {} ) {
	const value = parseNumber( raw );
	if ( null === value ) {
		return null;
	}

	const mode = opts.abbreviate ?? 'none';
	let unit = '';
	let divisor = 1;
	for ( const [ name, size, letter ] of UNITS ) {
		if ( mode === name || ( 'auto' === mode && Math.abs( value ) >= size ) ) {
			unit = letter;
			divisor = size;
			break;
		}
	}

	let decimals = opts.decimals;
	if ( null === decimals || undefined === decimals || '' === decimals ) {
		// Abbreviated: one decimal when it says something (12.5K), none when it would be ".0" (12K).
		if ( unit ) {
			decimals = 0 === units( Math.abs( value / divisor ), 1 ) % 10 ? 0 : 1;
		} else {
			decimals = decimalsOf( raw );
		}
	}

	return { value, divisor, unit, decimals: Math.max( 0, Math.min( 6, Number( decimals ) ) ) };
}

/**
 * A number written with a plan: separators, unit, prefix and suffix.
 *
 * @param {number} n    The number to write (the final value, or a frame of the count).
 * @param {Object} p    `plan()`'s result.
 * @param {Object} opts `{ grouping, thousands, decimal, prefix, suffix }`.
 * @return {string} Text.
 */
export function write( n, p, opts = {} ) {
	const scaled = Math.abs( n / p.divisor );
	const all = units( scaled, p.decimals );
	const factor = Math.pow( 10, p.decimals );
	const whole = String( Math.floor( all / factor ) );
	const fraction = p.decimals > 0 ? String( all % factor ).padStart( p.decimals, '0' ) : '';

	const grouped = false === opts.grouping
		? whole
		: whole.replace( /\B(?=(\d{3})+(?!\d))/g, opts.thousands ?? ',' );
	const sign = n < 0 && all > 0 ? '-' : '';
	const number = sign + grouped + ( fraction ? ( opts.decimal ?? '.' ) + fraction : '' ) + p.unit;

	return ( opts.prefix ?? '' ) + number + ( opts.suffix ?? '' );
}

/**
 * The value as the page shows it: formatted when it is a number, as written when it is not.
 *
 * @param {number|string} raw  Stored value.
 * @param {Object}        opts Everything `plan()` and `write()` take.
 * @return {string} Text.
 */
export function formatValue( raw, opts = {} ) {
	const p = plan( raw, opts );
	return p ? write( p.value, p, opts ) : ( opts.prefix ?? '' ) + String( raw ?? '' ) + ( opts.suffix ?? '' );
}
