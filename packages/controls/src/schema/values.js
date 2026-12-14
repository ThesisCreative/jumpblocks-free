/**
 * The token-reference value shape.
 *
 * Three forms, per docs/schema/attributes.md §3.2:
 *
 *   "spacing.large"                                shorthand — a pure token reference
 *   { custom: "23px" }                             a custom value with no token origin
 *   { token: "spacing.large", custom: "23px" }     a custom value that started as a token
 *
 * Resolution is `custom ?? token`. The origin is retained when a user overrides a token so
 * that "reset to token" knows what to reset to, and so a later re-tokenization pass — or the
 * Figma importer — can snap the value back to the system.
 */

import { fluidClamp, isFluid } from './fluid.js';
import { isTokenId, toCssVar } from './tokens.js';

/**
 * Units accepted for a custom value, by property group.
 *
 * `vw` is deliberately absent from `font-size`: a viewport-relative font size ignores both the
 * user's browser font-size preference and browser zoom, which fails WCAG 1.4.4. The fluid type
 * tokens already do what people reach for `vw` to achieve, and do it correctly.
 */
export const UNITS = Object.freeze( {
	spacing: Object.freeze( [ 'px', 'rem', 'em', '%', 'vw', 'vh' ] ),
	sizing: Object.freeze( [ 'px', 'rem', 'em', '%', 'vw', 'vh' ] ),
	'font-size': Object.freeze( [ 'px', 'rem', 'em' ] ),
	radius: Object.freeze( [ 'px', 'rem', '%' ] ),
} );

/**
 * Default unit offered when a control switches to custom mode.
 *
 * `px` because designers think in px and comps are in px. The value is stored exactly as
 * typed — never silently converted to rem, which would be a computed stored value and is
 * forbidden by the determinism rules (attributes.md §6). Anyone on the default token path
 * gets rem-based, preference-respecting sizes without having to know it.
 */
export const DEFAULT_UNIT = 'px';

const CUSTOM_VALUE_PATTERN = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]+)$/;

/**
 * Is this a token-reference value in any of its forms?
 *
 * @param {unknown} value Candidate.
 * @return {boolean} True for a shorthand token id or an expanded object.
 */
export function isTokenValue( value ) {
	if ( isTokenId( value ) ) {
		return true;
	}
	if ( ! isPlainObject( value ) ) {
		return false;
	}
	const keys = Object.keys( value );
	return keys.length > 0 && keys.every( ( key ) => key === 'token' || key === 'custom' );
}

/**
 * The effective value: `custom ?? token`.
 *
 * @param {string|Object} value Token-reference value.
 * @return {{type: 'token'|'custom', value: string}|null} Effective value, or null when unset.
 */
export function resolveValue( value ) {
	if ( isTokenId( value ) ) {
		return { type: 'token', value };
	}

	// A bare value that does not match the token-id pattern is a **literal CSS value**.
	//
	// This is what the disambiguation rule in attributes.md §3.2 is for: the pattern requires a
	// dot and a letter-leading group, so `center`, `1.2` and `uppercase` can never be mistaken
	// for token ids, and a length like `1.5rem` never was.
	//
	// Until 2026-07-27 this returned null, so every enum and keyword attribute produced no CSS.
	// `textAlign` shipped in Milestone 1 doing nothing on the front end while the editor's inline
	// preview made it look correct.
	if ( typeof value === 'string' || typeof value === 'number' ) {
		return { type: 'custom', value: String( value ) };
	}

	if ( ! isPlainObject( value ) ) {
		return null;
	}
	// A fluid size, `{ min, max }` (ADR-098) — bare, as the design document stores it, or as the
	// custom half of the envelope. Resolved to our own `clamp()`; an invalid pair resolves to
	// nothing here and falls through to the token, as an absent custom would.
	if ( isFluid( value ) ) {
		const clamp = fluidClamp( value );
		return clamp ? { type: 'custom', value: clamp } : null;
	}
	if ( isFluid( value.custom ) ) {
		const clamp = fluidClamp( value.custom );
		if ( clamp ) {
			return { type: 'custom', value: clamp };
		}
	}
	if ( typeof value.custom === 'string' && value.custom !== '' ) {
		return { type: 'custom', value: value.custom };
	}
	if ( isTokenId( value.token ) ) {
		return { type: 'token', value: value.token };
	}
	return null;
}

/**
 * The CSS to emit for a token-reference value.
 *
 * @param {string|Object} value Token-reference value.
 * @return {string|null} CSS value, or null when nothing should be emitted.
 */
export function toCss( value ) {
	const resolved = resolveValue( value );
	if ( ! resolved ) {
		return null;
	}
	return resolved.type === 'token' ? toCssVar( resolved.value ) : resolved.value;
}

/**
 * The token this value originated from, whether or not it is currently overridden.
 *
 * This is what "reset to token" restores to, and what a re-tokenization pass reads.
 *
 * @param {string|Object} value Token-reference value.
 * @return {string|null} Token id, or null when the value never had one.
 */
export function tokenOrigin( value ) {
	if ( isTokenId( value ) ) {
		return value;
	}
	return isPlainObject( value ) && isTokenId( value.token ) ? value.token : null;
}

/**
 * Validate a custom value against the allowed units for a property group.
 *
 * @param {string} custom Raw custom value, e.g. `23px`.
 * @param {string} group  Property group key from UNITS.
 * @return {boolean} True when the value parses and its unit is allowed.
 */
export function isValidCustom( custom, group ) {
	if ( typeof custom !== 'string' ) {
		return false;
	}
	const match = CUSTOM_VALUE_PATTERN.exec( custom.trim() );
	if ( ! match ) {
		return false;
	}
	return ( UNITS[ group ] ?? [] ).includes( match[ 2 ] );
}

/**
 * Split a custom value into number and unit.
 *
 * @param {string} custom Raw custom value.
 * @return {{number: number, unit: string}|null} Parts, or null when unparseable.
 */
export function parseCustom( custom ) {
	if ( typeof custom !== 'string' ) {
		return null;
	}
	const match = CUSTOM_VALUE_PATTERN.exec( custom.trim() );
	return match ? { number: parseFloat( match[ 1 ] ), unit: match[ 2 ] } : null;
}

/**
 * Set a token on a value, clearing any custom override.
 *
 * Picking a token from the picker is an explicit statement of intent, so it replaces the
 * custom value rather than sitting behind it.
 *
 * @param {string} tokenId Token id to select.
 * @return {string} Canonical shorthand form.
 */
export function setToken( tokenId ) {
	return tokenId;
}

/**
 * Set a custom value, retaining the token origin if there was one.
 *
 * @param {string|Object} value  Current value.
 * @param {string}        custom New custom value.
 * @return {Object} Expanded form.
 */
export function setCustom( value, custom ) {
	const origin = tokenOrigin( value );
	return origin ? { token: origin, custom } : { custom };
}

/**
 * Clear the custom override, falling back to the token origin.
 *
 * @param {string|Object} value Current value.
 * @return {string|undefined} The origin token, or undefined when there was none.
 */
export function resetToToken( value ) {
	return tokenOrigin( value ) ?? undefined;
}

/**
 * Reduce a value to its canonical serialization.
 *
 * - A pure token collapses to the bare-string shorthand.
 * - An empty object becomes undefined, so the attribute is dropped rather than stored empty.
 * - Keys are emitted in fixed order (`token`, then `custom`) so identical designs produce
 *   byte-identical markup.
 *
 * @param {string|Object|undefined} value Value to normalize.
 * @return {string|Object|undefined} Canonical value.
 */
export function normalizeValue( value ) {
	if ( isTokenId( value ) ) {
		return value;
	}
	if ( ! isPlainObject( value ) ) {
		return undefined;
	}

	const token = isTokenId( value.token ) ? value.token : undefined;
	let custom =
		typeof value.custom === 'string' && value.custom.trim() !== ''
			? value.custom.trim()
			: undefined;

	// A fluid size (ADR-098) is the one non-string custom. Kept as its two ends, exactly as typed
	// (§6.5: never a computed stored value), and only when it resolves; an invalid pair is dropped
	// like any invalid custom, leaving the token.
	if ( isFluid( value.custom ) && fluidClamp( value.custom ) ) {
		custom = { min: value.custom.min.trim(), max: value.custom.max.trim() };
	}

	if ( ! custom ) {
		return token ?? undefined;
	}

	const out = {};
	if ( token ) {
		out.token = token;
	}
	out.custom = custom;
	return out;
}

/**
 * Structural equality for token-reference values, comparing canonical forms.
 *
 * @param {unknown} a First value.
 * @param {unknown} b Second value.
 * @return {boolean} True when the two serialize identically.
 */
export function valuesEqual( a, b ) {
	// Only token-reference values get canonicalized. Anything else — an enum string like
	// "space-between", a number — is compared as-is. Normalizing a non-token value would
	// return undefined, which would make every pair of unrelated plain values compare equal.
	const na = isTokenValue( a ) ? normalizeValue( a ) : a;
	const nb = isTokenValue( b ) ? normalizeValue( b ) : b;
	if ( na === nb ) {
		return true;
	}
	if ( ! isPlainObject( na ) || ! isPlainObject( nb ) ) {
		return false;
	}
	return na.token === nb.token && na.custom === nb.custom;
}

function isPlainObject( value ) {
	return typeof value === 'object' && value !== null && ! Array.isArray( value );
}
