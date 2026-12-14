/**
 * A control's value as the design document stores it. One conversion, shared by the Styles page and
 * the Design sidebar.
 */

import { isFluid, resolveValue } from '@jumpblocks/controls';

/**
 * Flatten a token envelope to a plain value — and **only** a token envelope.
 *
 * `resolveValue()` reads `{ token, custom }` and returns null for any other object. Running every
 * incoming value through it therefore worked for the controls it was added for and destroyed the
 * ones it was not: a **map** field's value is a plain object keyed by slug — `{ base: 'Brand navy' }`
 * — which is not an envelope, so it resolved to null and the whole map was wiped.
 *
 * That is the entire Colors bug. Typing a color name marked the panel dirty and saved cleanly; the
 * request carried `"labels": null`, and the name was gone on reload. Same for a picked color. It is
 * the second time this line has silently discarded a value it visibly accepted — the first was
 * `BorderBar`, and the fix then was to *add* this call rather than to bound it.
 *
 * @param {*} incoming Value from a control.
 * @return {*} A plain value for the design document.
 */
export function flatten( incoming ) {
	const isObject =
		null !== incoming && 'object' === typeof incoming && ! Array.isArray( incoming );
	const isEnvelope = isObject && ( 'token' in incoming || 'custom' in incoming );

	/*
	 * A map is flattened **entry by entry**, not passed through whole.
	 *
	 * Its values come from the same controls as everything else, so a picked color arrives as
	 * `{ base: { custom: '#ff0055' } }`. Returning that untouched fixed the nulling and stored an
	 * envelope where the document expects a plain value — the color saved, and came back as an
	 * object no consumer reads. Half a fix looks exactly like a whole one from the request log.
	 */
	if ( isObject && ! isEnvelope ) {
		return Object.fromEntries(
			Object.entries( incoming ).map( ( [ key, value ] ) => [
				key,
				isRecord( value ) ? value : leaf( value ),
			] ),
		);
	}

	return leaf( incoming );
}

/**
 * An entry that is a whole record rather than one value: a plain object that is not a
 * `{ token, custom }` envelope. An uploaded icon is `{ label, viewBox, body, color }` (ADR-097);
 * running it through `leaf()` reduced it to `null`, and the hub crashed reading its body.
 *
 * @param {*} value Map entry.
 * @return {boolean} True for a record, which passes through untouched.
 */
function isRecord( value ) {
	return (
		null !== value &&
		'object' === typeof value &&
		! Array.isArray( value ) &&
		! ( 'token' in value ) &&
		! ( 'custom' in value )
	);
}

/**
 * One value, flattened.
 *
 * @param {*} value Value from a control.
 * @return {*} A token id, a literal, or null.
 */
function leaf( value ) {
	// A switch's on/off is already plain. `resolveValue()` reads tokens and CSS values, so a boolean
	// came back `null` and every switch in the hub silently stored "not set".
	if ( 'boolean' === typeof value ) {
		return value;
	}
	// A fluid size is stored as its two ends, never as the `clamp()` it resolves to: the registry
	// refuses raw CSS functions, and the document should read back as two sizes (ADR-098).
	if ( isFluid( value ) ) {
		return value;
	}
	if ( isFluid( value?.custom ) ) {
		return value.custom;
	}
	return resolveValue( value )?.value ?? null;
}
