<?php
/**
 * The interaction-state envelope — hover and focus, beside the responsive envelope.
 *
 * The PHP mirror of `packages/controls/src/schema/states.js`. Two runtimes have to agree about what
 * a stored value means: the editor resolves at edit, PHP resolves at render, and a disagreement is a
 * canvas that shows one thing and a page that shows another. `states.spec.js` runs the same cases
 * against both.
 *
 * Reserved in Milestone 1 (`docs/schema/attributes.md` §4) and built for the Button+:
 *
 *     "backgroundColor": { "desktop": { "default": "color.primary", "hover": "color.secondary" } }
 *
 * **Both nestings are supported** (ADR-023, amended 2026-11-30): breakpoint → state, above, and
 * state → breakpoint, which is what the panels write. Every method here reads either one. The key sets
 * are disjoint, so the outer keys say which it is.
 *
 * `default` is the stored key; **Normal** is what the panel shows. Same separation as color slugs
 * and their labels (ADR-011).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves the interaction-state layer of a stored value.
 */
final class States {

	/**
	 * Stored state keys, in panel order — what the *shared* panel offers.
	 *
	 * `active` and `disabled` are reserved by §4 and not yet offered; `sticky` and `transparent`
	 * are reserved for `jumpblocks/header` (ADR-060), which declares them itself. Widening this
	 * array would give every block a state it cannot mean.
	 */
	public const STATES = array( 'default', 'hover', 'focus' );

	/**
	 * Every key §4 reserves at this position. Wider than `STATES`, because a document written by a
	 * newer build may carry one and must not be mistaken for something else.
	 */
	private const RESERVED = array(
		'default',
		'hover',
		'focus',
		'active',
		'disabled',
		'sticky',
		'transparent',
	);

	/**
	 * Every state inherits from `default`; `default` inherits from nothing.
	 *
	 * Flat rather than chained on purpose — focus does **not** inherit from hover. They are
	 * alternative states, not a sequence, and a focused button is not a hovered one.
	 */
	private const INHERITS_FROM = array(
		'hover'       => 'default',
		'focus'       => 'default',
		'active'      => 'default',
		'disabled'    => 'default',
		'sticky'      => 'default',
		'transparent' => 'default',
	);

	/**
	 * Is this a state envelope?
	 *
	 * @param mixed $value Candidate.
	 * @return boolean True when keyed by state.
	 */
	public static function is_stateful( mixed $value ): bool {
		if ( ! is_array( $value ) || array() === $value ) {
			return false;
		}
		foreach ( array_keys( $value ) as $key ) {
			if ( ! in_array( $key, self::RESERVED, true ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * A breakpoint → state value as state → breakpoint, so one state can be read before the device
	 * cascade. Anything else comes back unchanged. The JS twin is `stateFirst()`.
	 *
	 * Equal neighbors are kept: dropping them would change the CSS this nesting already emits.
	 *
	 * @param mixed $value Stored value.
	 * @return mixed The value with its state keys outermost.
	 */
	private static function state_first( mixed $value ): mixed {
		if ( ! Value::is_responsive( $value ) || array() === array_filter( $value, array( self::class, 'is_stateful' ) ) ) {
			return $value;
		}
		$out = array();
		foreach ( $value as $breakpoint => $inner ) {
			foreach ( self::is_stateful( $inner ) ? $inner : array( 'default' => $inner ) as $state => $leaf ) {
				if ( null !== $leaf ) {
					$out[ $state ][ $breakpoint ] = $leaf;
				}
			}
		}
		// Desktop alone is the bare value (breakpoints.md §3), unless it would read as a device map.
		return array_map( static fn( array $map ): mixed => array( 'desktop' ) === array_keys( $map ) && ! Value::is_responsive( $map['desktop'] ) ? $map['desktop'] : $map, $out );
	}

	/**
	 * The value that applies in a state, following the state cascade. It may be a responsive
	 * envelope, whichever way the stored value nests.
	 *
	 * @param mixed  $value Stateful value, or a bare value applying in every state.
	 * @param string $state State name.
	 * @return mixed Effective value, or null when unset.
	 */
	public static function at( mixed $value, string $state = 'default' ): mixed {
		$value = self::state_first( $value );
		if ( ! self::is_stateful( $value ) ) {
			return $value;
		}
		$current = $state;
		while ( null !== $current ) {
			if ( isset( $value[ $current ] ) ) {
				return $value[ $current ];
			}
			$current = self::INHERITS_FROM[ $current ] ?? null;
		}
		return null;
	}

	/**
	 * Does this state hold a value of its own, rather than inheriting one?
	 *
	 * The CSS generator needs this: an inherited hover must not be re-emitted, because `:hover`
	 * already inherits from the base rule natively. Emitting it anyway would double the CSS and,
	 * worse, pin a value that should have followed a later change to normal.
	 *
	 * @param mixed  $value Stateful value.
	 * @param string $state State name.
	 * @return boolean True when explicitly set here.
	 */
	public static function is_set_at( mixed $value, string $state ): bool {
		$value = self::state_first( $value );
		if ( ! self::is_stateful( $value ) ) {
			return 'default' === $state && null !== $value;
		}
		return isset( $value[ $state ] );
	}

	/**
	 * Every state a value carries an explicit entry for, in panel order.
	 *
	 * What the renderer iterates to decide which `:hover` / `:focus-visible` rules to emit at all.
	 *
	 * @param mixed                  $value   Stateful value.
	 * @param array<int,string>|null $offered The states the block offers, when they are not the
	 *                                        shared three (ADR-060). A header names its own.
	 * @return string[] State names.
	 */
	public static function set_states( mixed $value, ?array $offered = null ): array {
		$out = array();
		foreach ( $offered ?? self::STATES as $state ) {
			if ( self::is_set_at( $value, $state ) ) {
				$out[] = $state;
			}
		}
		return $out;
	}
}
