/**
 * Steps ⇄ Custom conversion (UI-RULES-toggles-border-reset.md §1, ADR-037).
 *
 * Pure: the caller measures tokens, because only a browser can resolve a fluid one.
 */

import { isTokenId } from './tokens.js';
import { resolveValue, setCustom, tokenOrigin } from './values.js';

/**
 * A token's or plain value's size.
 *
 * @param {string}   value   Token id or CSS value.
 * @param {Function} measure `( tokenId ) => px|null`.
 * @return {{n:number, u:string}|null} Number and unit, or null when it has no single size.
 */
function sizeOf( value, measure ) {
	if ( isTokenId( value ) ) {
		const px = measure( value );
		return null === px ? null : { n: px, u: 'px' };
	}
	const m = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/i.exec( String( value ).trim() );
	return m ? { n: Number( m[ 1 ] ), u: m[ 2 ].toLowerCase() } : null;
}

/**
 * One stored value (at one screen size and state) after the Value type track is switched.
 *
 * - **To Custom:** a token becomes its px size, with the token kept as its origin. Anything else is
 *   a custom value already.
 * - **To Steps:** a custom value becomes the nearest step (the smaller on a tie), or its own origin
 *   when that is exactly its size, which is how an old-scale token comes back. Only steps in the
 *   value's own unit are compared. A negative value takes only a step of exactly its size, so a
 *   pulled-in margin never becomes 0. (-0 is 0.) A token is a step already, the old scale's included
 *   (ADR-103).
 *
 * Unset stays unset, and a value that can't be converted is returned as it is.
 *
 * @param {*}        value   Stored value.
 * @param {string}   mode    The mode switched to, `steps` or `custom`.
 * @param {Array}    steps   The steps on offer, smallest first: `{ value }`.
 * @param {Function} measure `( tokenId ) => px|null`.
 * @return {*} The value to store; `value` itself when nothing changes.
 */
export function convertForMode( value, mode, steps, measure ) {
	const current = resolveValue( value );
	if ( ! current ) {
		return value;
	}
	if ( 'custom' === mode ) {
		const size = 'token' === current.type ? sizeOf( current.value, measure ) : null;
		return size ? setCustom( value, `${ size.n }px` ) : value;
	}
	const size = 'custom' === current.type && ! steps.some( ( step ) => step.value === current.value ) ? sizeOf( current.value, measure ) : null;
	if ( ! size ) {
		return value;
	}
	// A bare 0 is the one length that needs no unit.
	const distance = ( candidate ) => {
		const to = sizeOf( candidate, measure );
		const d = to && ( to.u === size.u || ( 0 === size.n && '' === size.u ) ) ? Math.abs( to.n - size.n ) : Infinity;
		return size.n < 0 && 0 !== d ? Infinity : d;
	};
	const origin = tokenOrigin( value );
	if ( origin && 0 === distance( origin ) ) {
		return origin;
	}
	const nearest = steps.reduce( ( best, step ) => {
		const d = distance( step.value );
		return d < best.d ? { d, value: step.value } : best;
	}, { d: Infinity } );
	return nearest.value ?? value;
}
