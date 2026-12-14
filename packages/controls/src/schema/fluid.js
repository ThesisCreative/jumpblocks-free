/**
 * A fluid custom font size: `{ min, max }`, turned into `clamp()` by us. ADR-098.
 *
 * Mirrors `JumpBlocks\Styles\Value::fluid()`. Both must produce the same string, because the editor
 * preview and the page have to agree (Principle 5). `test/fluid.test.js` and `tools/verify-fluid.php`
 * pin each side to the type scale's own clamps in `Tokens::DEFAULTS`, which this formula produced.
 *
 * Stored content never contains `clamp()` — only the two sizes — so `Value`'s refusal of raw CSS
 * functions stands, and an agent reads a fluid size back as two numbers rather than parsing CSS.
 */

/**
 * The viewport range, in px. The type scale's (`tokens.md`): 320 → 1400. Spacing runs to 1440;
 * type stops earlier, and a custom size should move the way the scale beside it does.
 */
export const FLUID_RANGE = Object.freeze( { min: 320, max: 1400 } );

const ROOT = 16;

/**
 * Is this a fluid size?
 *
 * @param {*} value Candidate.
 * @return {boolean} True for `{ min, max }`.
 */
export function isFluid( value ) {
	return (
		null !== value &&
		'object' === typeof value &&
		! Array.isArray( value ) &&
		'string' === typeof value.min &&
		'string' === typeof value.max
	);
}

/**
 * A px or rem length, in rem.
 *
 * @param {string} length Length.
 * @return {number|null} Rem, or null when it is not a px or rem length.
 */
function toRem( length ) {
	const match = /^(\d+(?:\.\d+)?|\.\d+)(px|rem)$/.exec( String( length ).trim() );
	if ( ! match ) {
		return null;
	}
	const number = parseFloat( match[ 1 ] );
	return 'px' === match[ 2 ] ? number / ROOT : number;
}

/**
 * Three decimal places, no trailing zeros.
 *
 * @param {number} number Number.
 * @return {string} Text.
 */
function round( number ) {
	return String( Number( number.toFixed( 3 ) ) );
}

/**
 * The `clamp()` for a fluid size, or null when it is not a valid one.
 *
 * Invalid means: not px/rem, or min not smaller than max. Dropped rather than corrected, like every
 * invalid value (settings.md) — a swapped pair is a value nobody chose.
 *
 * @param {*} value `{ min, max }`.
 * @return {string|null} CSS.
 */
export function fluidClamp( value ) {
	if ( ! isFluid( value ) ) {
		return null;
	}
	const min = toRem( value.min );
	const max = toRem( value.max );
	if ( null === min || null === max || ! ( min < max ) ) {
		return null;
	}

	const from = FLUID_RANGE.min / ROOT;
	const to = FLUID_RANGE.max / ROOT;
	const slope = ( max - min ) / ( to - from );
	const intercept = min - ( slope * from );

	return `clamp(${ round( min ) }rem, ${ round( intercept ) }rem + ${ round( slope * 100 ) }vw, ${ round( max ) }rem)`;
}
