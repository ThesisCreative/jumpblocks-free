/**
 * The interaction-state envelope — hover and focus, beside the responsive envelope.
 *
 * Reserved in Milestone 1 (`docs/schema/attributes.md` §4) and built now for the Button+, which is
 * the first block whose values genuinely vary by state. The shape was decided then, so this
 * implements a recorded decision rather than making a new one:
 *
 *     "backgroundColor": {
 *       "desktop": { "default": "color.primary", "hover": "color.secondary" }
 *     }
 *
 * ## Both nestings are supported
 *
 * Breakpoint → state, above, and state → breakpoint, which is what the panels write (ADR-023, amended
 * 2026-11-30). Every reader here takes either one, and `setAtState()` always returns state →
 * breakpoint. The key sets are disjoint, so the outer keys say which it is. `Styles\States` is the
 * PHP twin.
 *
 * ## Why `default` rather than `normal`
 *
 * `default` is the stored key; **Normal** is what the panel displays. Same rule as color slugs and
 * their user-facing labels (ADR-011) — the contract is stable, the wording is presentation.
 *
 * ## The cascade
 *
 * Hover and focus inherit from `default` until set, exactly as tablet inherits from desktop. That is
 * what lets the panel say *Inherited from Initial* honestly, rather than silently duplicating a value
 * into three places where the user only ever chose one.
 */

import { isResponsive, resolve } from './breakpoints.js';

/**
 * Stored state keys, in panel order — what the *shared* panel offers.
 *
 * `active` and `disabled` are reserved by §4 and not yet offered; `sticky` and `transparent` are
 * reserved for `jumpblocks/header`, which declares them itself rather than inheriting them from
 * here. Widening this array would give every block a state it cannot mean.
 */
export const STATES = [ 'default', 'hover', 'focus' ];

/**
 * Every key reserved at this position — wider than `STATES`, which is only what the shared panel
 * offers.
 *
 * ## Why `sticky` and `transparent` are here
 *
 * Added 2026-09-16 for `jumpblocks/header` (ADR-060). They are not *interaction* states, and that
 * is the objection worth recording rather than glossing: `hover` and `focus` emit pseudo-classes,
 * while these emit runtime classes the header's own script toggles from scroll position and page
 * type.
 *
 * They are admitted anyway because the thing the envelope actually provides is the right one for
 * them — *the same property, a different value, depending on what the element currently is*, with
 * every state inheriting from `default` until set. A stuck header should keep its normal colors
 * until someone deliberately changes one, which is exactly the cascade, and the alternative
 * (twenty prefixed `stickyBackground`-style attributes) reproduces the machinery and loses it.
 *
 * **Reserved here, not offered everywhere.** `STATES` stays at three, so the shared `StateSwitcher`
 * is unchanged and no other block gains a state it has no meaning for. A block that wants these
 * declares them itself.
 */
const STATE_SET = new Set( [
	'default',
	'hover',
	'focus',
	'active',
	'disabled',
	'sticky',
	'transparent',
] );

/**
 * Every state inherits from `default`; `default` inherits from nothing.
 *
 * Deliberately flat rather than a chain — focus does *not* inherit from hover. They are alternative
 * states, not a sequence, and a focused button is not a hovered one.
 */
const INHERITS_FROM = {
	hover: 'default',
	focus: 'default',
	active: 'default',
	disabled: 'default',
	sticky: 'default',
	transparent: 'default',
};

/**
 * Is this a state envelope?
 *
 * Same test shape as `isResponsive()`: every key must be a known state, and there must be at least
 * one. A `{}` is not an envelope — it is an empty value, and `normalize()` drops it.
 *
 * @param {*} value Candidate.
 * @return {boolean} Whether it is keyed by state.
 */
export function isStateful( value ) {
	if ( typeof value !== 'object' || value === null || Array.isArray( value ) ) {
		return false;
	}
	const keys = Object.keys( value );
	return keys.length > 0 && keys.every( ( key ) => STATE_SET.has( key ) );
}

/**
 * A breakpoint → state value as state → breakpoint, so one state can be read before the device
 * cascade. Anything else comes back unchanged. The PHP twin is `States::state_first()`.
 *
 * @param {*} value Stored value.
 * @return {*} The value with its state keys outermost.
 */
function stateFirst( value ) {
	if ( ! isResponsive( value ) || ! Object.values( value ).some( isStateful ) ) {
		return value;
	}
	const out = {};
	for ( const [ breakpoint, inner ] of Object.entries( value ) ) {
		for ( const [ state, leaf ] of Object.entries( isStateful( inner ) ? inner : { default: inner } ) ) {
			if ( undefined !== leaf && null !== leaf ) {
				out[ state ] = { ...out[ state ], [ breakpoint ]: leaf };
			}
		}
	}
	for ( const [ state, map ] of Object.entries( out ) ) {
		// Desktop alone is the bare value (breakpoints.md §3), unless it would read as a device map.
		if ( 'desktop' === Object.keys( map ).join() && ! isResponsive( map.desktop ) ) {
			out[ state ] = map.desktop;
		}
	}
	return out;
}

/**
 * The value that applies in a state, following the state cascade. It may be a responsive envelope,
 * whichever way the stored value nests.
 *
 * @param {*}      value Stateful value, or a bare value applying in every state.
 * @param {string} state State name.
 * @return {*} Effective value, or undefined when unset.
 */
export function resolveState( value, state = 'default' ) {
	value = stateFirst( value );
	if ( ! isStateful( value ) ) {
		return value;
	}
	let current = state;
	while ( current ) {
		if ( value[ current ] !== undefined ) {
			return value[ current ];
		}
		current = INHERITS_FROM[ current ];
	}
	return undefined;
}

/**
 * The value the page shows in a state at a breakpoint: what the canvas draws.
 *
 * As CSS resolves it. A state's own value cascades down the devices first, and only where it has none
 * does the default state's show through, at the same device.
 *
 * @param {*}      value      Stored value, in any supported shape.
 * @param {string} state      State name.
 * @param {string} breakpoint Breakpoint name.
 * @return {*} Effective value, or undefined when unset.
 */
export function resolveStateAt( value, state, breakpoint ) {
	return resolve( resolveState( value, state ), breakpoint ) ?? resolve( resolveState( value, 'default' ), breakpoint );
}

/**
 * Which state a value is actually inherited from, or null when it is set here.
 *
 * Drives the hollow-versus-filled cascade dot and the *Inherited from Initial* tooltip.
 *
 * @param {*}      value Stateful value.
 * @param {string} state State name.
 * @return {string|null} Source state, or null when set at this one.
 */
export function stateInheritedFrom( value, state ) {
	value = stateFirst( value );
	if ( ! isStateful( value ) || value[ state ] !== undefined ) {
		return null;
	}
	let current = INHERITS_FROM[ state ];
	while ( current ) {
		if ( value[ current ] !== undefined ) {
			return current;
		}
		current = INHERITS_FROM[ current ];
	}
	return null;
}

/**
 * Is a value explicitly set at this state, rather than inherited?
 *
 * The predicate behind the amber override dot on the state switcher — the thing Kadence's nested
 * Hover tab could not answer without being clicked.
 *
 * @param {*}      value Stateful value.
 * @param {string} state State name.
 * @return {boolean} Whether it carries its own value here.
 */
export function isSetAtState( value, state ) {
	value = stateFirst( value );
	if ( ! isStateful( value ) ) {
		// A bare value is the `default` state's value and nothing else's.
		return 'default' === state && value !== undefined;
	}
	return value[ state ] !== undefined;
}

/**
 * Write a value at one state, returning the canonical envelope.
 *
 * @param {*}      value Existing value.
 * @param {string} state State name.
 * @param {*}      next  New value, or undefined to clear.
 * @return {*} Normalized value.
 */
export function setAtState( value, state, next ) {
	// Opened up first, or editing one state of a breakpoint → state value would bury the others.
	value = stateFirst( value );

	// A bare value was the `default` state all along, so it keeps that meaning when the envelope
	// opens up. Dropping it here would silently reset a button the moment someone set a hover.
	let expanded;
	if ( isStateful( value ) ) {
		expanded = { ...value };
	} else if ( value === undefined ) {
		expanded = {};
	} else {
		expanded = { default: value };
	}

	if ( next === undefined ) {
		delete expanded[ state ];
	} else {
		expanded[ state ] = next;
	}

	return normalizeState( expanded );
}

/**
 * Reduce a stateful value to canonical form.
 *
 * Mirrors the breakpoint rules: a state whose value equals what it would inherit loses its key; a
 * lone `default` collapses to the bare value; nothing left returns undefined so the attribute is
 * dropped. Canonical form is what keeps serialized output deterministic — Principle 4.
 *
 * @param {*} value Candidate.
 * @return {*} Canonical value.
 */
export function normalizeState( value ) {
	// `{}` is not an envelope — `isStateful()` says so, because an envelope needs at least one key.
	// It reaches here after the last state is cleared, and passing it through would leave an empty
	// object in the block's attributes: serialized as `{}`, forever, meaning nothing.
	if (
		typeof value === 'object' &&
		value !== null &&
		! Array.isArray( value ) &&
		Object.keys( value ).length === 0
	) {
		return undefined;
	}

	if ( ! isStateful( value ) ) {
		return value;
	}

	const out = {};
	for ( const state of Object.keys( value ) ) {
		if ( value[ state ] === undefined ) {
			continue;
		}
		const inheritedFrom = INHERITS_FROM[ state ];
		if ( inheritedFrom && value[ inheritedFrom ] === value[ state ] ) {
			continue;
		}
		out[ state ] = value[ state ];
	}

	const keys = Object.keys( out );
	if ( keys.length === 0 ) {
		return undefined;
	}
	if ( keys.length === 1 && keys[ 0 ] === 'default' ) {
		return out.default;
	}

	return out;
}
