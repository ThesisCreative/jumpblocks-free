/**
 * The responsive envelope.
 *
 * Desktop-first cascade with three fixed breakpoints. `desktop` is the base layer and is
 * emitted without a media query; `tablet` and `mobile` are `max-width` overrides layered on
 * top, in that order.
 *
 * Resolution walks up: mobile → tablet → desktop. Because both overrides are `max-width`,
 * their ranges overlap and the browser performs that same inheritance natively — which is why
 * inherited values are never emitted redundantly.
 *
 * See docs/schema/breakpoints.md.
 */

import { valuesEqual, normalizeValue } from './values.js';

/**
 * Breakpoint names in cascade order. Serialization uses this order, always, so identical
 * designs produce byte-identical markup.
 */
export const BREAKPOINTS = Object.freeze( [ 'desktop', 'tablet', 'mobile' ] );

/**
 * Each breakpoint's fallback, walking up the cascade.
 */
const INHERITS_FROM = Object.freeze( {
	desktop: null,
	tablet: 'desktop',
	mobile: 'tablet',
} );

const BREAKPOINT_SET = new Set( BREAKPOINTS );

/**
 * Is this value in expanded (per-breakpoint) form?
 *
 * Detection is by key set, not by value type: a responsive envelope is keyed by breakpoint
 * names, a token value by `token`/`custom`, a state envelope by `default`/`hover`/…. No name
 * appears in two of those sets, so the layer is identifiable from its keys alone. That is what
 * allows the inner value to be a bare string when it is a pure token reference.
 *
 * @param {unknown} value Candidate.
 * @return {boolean} True when the value is a per-breakpoint object.
 */
export function isResponsive( value ) {
	if ( typeof value !== 'object' || value === null || Array.isArray( value ) ) {
		return false;
	}
	const keys = Object.keys( value );
	return keys.length > 0 && keys.every( ( key ) => BREAKPOINT_SET.has( key ) );
}

/**
 * The value that applies at a breakpoint, following the cascade.
 *
 * @param {*}      value      Responsive value, or a bare value applying everywhere.
 * @param {string} breakpoint Breakpoint name.
 * @return {*} The effective value, or undefined when unset.
 */
export function resolve( value, breakpoint ) {
	if ( isEmptyObject( value ) ) {
		return undefined;
	}
	if ( ! isResponsive( value ) ) {
		return value;
	}
	let current = breakpoint;
	while ( current ) {
		if ( value[ current ] !== undefined ) {
			return value[ current ];
		}
		current = INHERITS_FROM[ current ];
	}
	return undefined;
}

/**
 * Which breakpoint a value is actually inherited from.
 *
 * This is what drives the inheritance indicator in `ResponsiveControl` — when a breakpoint has
 * no value of its own, the control shows the inherited one grayed with its source, rather than
 * an empty field that implies "nothing here".
 *
 * @param {*}      value      Responsive value.
 * @param {string} breakpoint Breakpoint name.
 * @return {string|null} The breakpoint the value comes from, or null when unset everywhere.
 */
export function inheritedFrom( value, breakpoint ) {
	if ( isEmptyObject( value ) ) {
		return null;
	}
	if ( ! isResponsive( value ) ) {
		return value === undefined ? null : 'desktop';
	}
	let current = breakpoint;
	while ( current ) {
		if ( value[ current ] !== undefined ) {
			return current;
		}
		current = INHERITS_FROM[ current ];
	}
	return null;
}

/**
 * Does this breakpoint hold a value of its own, rather than inheriting one?
 *
 * @param {*}      value      Responsive value.
 * @param {string} breakpoint Breakpoint name.
 * @return {boolean} True when the breakpoint is explicitly set.
 */
export function isSetAt( value, breakpoint ) {
	if ( isEmptyObject( value ) ) {
		return false;
	}
	if ( ! isResponsive( value ) ) {
		return breakpoint === 'desktop' && value !== undefined;
	}
	return value[ breakpoint ] !== undefined;
}

/**
 * Expand to the full three-breakpoint form, with inheritance applied.
 *
 * For reading and for CSS generation. Never for storage — storage is always normalized.
 *
 * @param {*} value Responsive or bare value.
 * @return {Object} `{ desktop, tablet, mobile }`.
 */
export function expand( value ) {
	const out = {};
	for ( const breakpoint of BREAKPOINTS ) {
		const resolved = resolve( value, breakpoint );
		if ( resolved !== undefined ) {
			out[ breakpoint ] = resolved;
		}
	}
	return out;
}

/**
 * Set the value at one breakpoint, returning a new normalized responsive value.
 *
 * @param {*}      value      Current value.
 * @param {string} breakpoint Breakpoint to write.
 * @param {*}      next       New value, or undefined to clear.
 * @return {*} Normalized value.
 */
export function setAt( value, breakpoint, next ) {
	const expanded = { ...expandExplicit( value ) };
	if ( next === undefined ) {
		delete expanded[ breakpoint ];
	} else {
		expanded[ breakpoint ] = next;
	}
	return normalize( expanded );
}

/**
 * `setAt()` for a Row's `columns`, and only that: a count that matches what it would inherit stays.
 *
 * There, "set" and "inherits the same number" are different designs. A screen with no count of its
 * own may stack (`collapseAt`); one with a count never does (ADR-048, amended 2026-11-30).
 *
 * @param {*}      value      Current value.
 * @param {string} breakpoint Breakpoint to write.
 * @param {*}      next       New value, or undefined to clear.
 * @return {*} A bare value when only desktop is set, undefined when nothing is.
 */
export function setExplicitAt( value, breakpoint, next ) {
	const expanded = { ...expandExplicit( value ), [ breakpoint ]: next };
	const kept = BREAKPOINTS.map( ( name ) => [ name, normalizeInner( expanded[ name ] ) ] ).filter(
		( [ , count ] ) => undefined !== count,
	);
	const smaller = kept.some( ( [ name ] ) => 'desktop' !== name );
	return smaller ? Object.fromEntries( kept ) : kept[ 0 ]?.[ 1 ];
}

/**
 * Reduce a responsive value to canonical form.
 *
 * Three rules, applied in order (breakpoints.md §3):
 *
 * 1. A breakpoint whose value equals what it would inherit loses its key.
 * 2. If only `desktop` remains, collapse to the bare shorthand.
 * 3. If nothing remains, return undefined so the attribute is dropped entirely.
 *
 * Together these guarantee one design → exactly one serialization, which is what makes the
 * markup snapshot tests meaningful and what the generator depends on: two prompts producing
 * the same page must produce the same markup.
 *
 * @param {*} value Responsive or bare value.
 * @return {*} Canonical value.
 */
export function normalize( value ) {
	if ( ! isResponsive( value ) ) {
		return normalizeInner( value );
	}

	// Normalize each present breakpoint first, dropping any that normalize away.
	const present = {};
	for ( const breakpoint of BREAKPOINTS ) {
		if ( value[ breakpoint ] === undefined ) {
			continue;
		}
		const inner = normalizeInner( value[ breakpoint ] );
		if ( inner !== undefined ) {
			present[ breakpoint ] = inner;
		}
	}

	// Drop breakpoints that merely restate what they would inherit anyway.
	const out = {};
	for ( const breakpoint of BREAKPOINTS ) {
		if ( present[ breakpoint ] === undefined ) {
			continue;
		}
		const parent = INHERITS_FROM[ breakpoint ];
		const inherited = parent ? resolveIn( out, parent ) : undefined;
		if ( parent && inherited !== undefined && valuesEqual( present[ breakpoint ], inherited ) ) {
			continue;
		}
		out[ breakpoint ] = present[ breakpoint ];
	}

	const keys = Object.keys( out );
	if ( keys.length === 0 ) {
		return undefined;
	}
	if ( keys.length === 1 && keys[ 0 ] === 'desktop' ) {
		return out.desktop;
	}

	// Re-emit in fixed cascade order rather than insertion order.
	const ordered = {};
	for ( const breakpoint of BREAKPOINTS ) {
		if ( out[ breakpoint ] !== undefined ) {
			ordered[ breakpoint ] = out[ breakpoint ];
		}
	}
	return ordered;
}

/**
 * Expand to only those breakpoints explicitly set, without applying inheritance.
 *
 * @param {*} value Responsive or bare value.
 * @return {Object} Sparse per-breakpoint object.
 */
function expandExplicit( value ) {
	if ( isResponsive( value ) ) {
		return { ...value };
	}
	return value === undefined ? {} : { desktop: value };
}

/**
 * An empty object is invalid input per the schema — the attribute should have been dropped
 * instead (attributes.md §3.2). Treat it as unset rather than as a value, so that every reader
 * agrees with what `normalize()` would have produced.
 *
 * @param {unknown} value Candidate.
 * @return {boolean} True for `{}`.
 */
function isEmptyObject( value ) {
	return (
		typeof value === 'object' &&
		value !== null &&
		! Array.isArray( value ) &&
		Object.keys( value ).length === 0
	);
}

function resolveIn( partial, breakpoint ) {
	let current = breakpoint;
	while ( current ) {
		if ( partial[ current ] !== undefined ) {
			return partial[ current ];
		}
		current = INHERITS_FROM[ current ];
	}
	return undefined;
}

function normalizeInner( value ) {
	if ( value === undefined || value === null ) {
		return undefined;
	}
	// Token-reference values have their own canonical form; anything else passes through.
	if ( typeof value === 'string' || ( typeof value === 'object' && ! Array.isArray( value ) ) ) {
		const normalized = normalizeValue( value );
		if ( normalized !== undefined ) {
			return normalized;
		}
		// Not a token-reference value (a plain enum string, say) — keep it as-is.
		return typeof value === 'string' ? value : undefined;
	}
	return value;
}
