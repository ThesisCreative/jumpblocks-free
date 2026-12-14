<?php
/**
 * The token-reference value shape, and the responsive envelope around it.
 *
 * Mirrors `@jumpblocks/controls` `src/schema/values.js` and `src/schema/breakpoints.js`.
 *
 * @see docs/schema/attributes.md §3
 * @see docs/schema/breakpoints.md §3
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Reads stored attribute values.
 */
final class Value {

	/**
	 * Breakpoint names, in cascade order.
	 *
	 * @var string[]
	 */
	public const BREAKPOINTS = array( 'desktop', 'tablet', 'mobile' );

	/**
	 * Each breakpoint's fallback, walking up the cascade.
	 *
	 * @var array<string, string|null>
	 */
	private const INHERITS_FROM = array(
		'desktop' => null,
		'tablet'  => 'desktop',
		'mobile'  => 'tablet',
	);

	/**
	 * Is this value a per-breakpoint envelope?
	 *
	 * Detection is by key set, not by value type: a responsive envelope is keyed by breakpoint
	 * names, a token value by `token`/`custom`. No name appears in both, so the layer is
	 * identifiable from its keys alone — which is what allows the inner value to be a bare
	 * string when it is a pure token reference.
	 *
	 * @param mixed $value Candidate.
	 * @return boolean True when the value is a per-breakpoint array.
	 */
	public static function is_responsive( mixed $value ): bool {
		if ( ! is_array( $value ) || array() === $value ) {
			return false;
		}
		foreach ( array_keys( $value ) as $key ) {
			if ( ! in_array( $key, self::BREAKPOINTS, true ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * The value that applies at a breakpoint, following the cascade.
	 *
	 * @param mixed  $value      Responsive value, or a bare value applying everywhere.
	 * @param string $breakpoint Breakpoint name.
	 * @return mixed The effective value, or null when unset.
	 */
	public static function at( mixed $value, string $breakpoint ): mixed {
		if ( is_array( $value ) && array() === $value ) {
			return null;
		}
		if ( ! self::is_responsive( $value ) ) {
			return $value;
		}
		$current = $breakpoint;
		while ( null !== $current ) {
			if ( isset( $value[ $current ] ) ) {
				return $value[ $current ];
			}
			$current = self::INHERITS_FROM[ $current ] ?? null;
		}
		return null;
	}

	/**
	 * Does this breakpoint hold a value of its own, rather than inheriting one?
	 *
	 * Used by the CSS generator: an inherited value must not be re-emitted, because the
	 * overlapping `max-width` queries already produce that inheritance natively.
	 *
	 * @param mixed  $value      Responsive value.
	 * @param string $breakpoint Breakpoint name.
	 * @return boolean True when the breakpoint is explicitly set.
	 */
	public static function is_set_at( mixed $value, string $breakpoint ): bool {
		if ( is_array( $value ) && array() === $value ) {
			return false;
		}
		if ( ! self::is_responsive( $value ) ) {
			return 'desktop' === $breakpoint && null !== $value;
		}
		return isset( $value[ $breakpoint ] );
	}

	/**
	 * The CSS to emit for a token-reference value.
	 *
	 * Resolution is `custom ?? token`. An unknown token with a custom value still renders,
	 * because `custom` carries it; an unknown token alone emits nothing. That asymmetry is
	 * deliberate — overridden values survive a theme swap that drops a token, while
	 * un-overridden ones fail visibly rather than rendering something almost right.
	 *
	 * @param mixed $value Token-reference value: a bare token id, or an array with
	 *                     `token` and/or `custom`.
	 * @return string|null CSS value, or null when nothing should be emitted.
	 */
	public static function to_css( mixed $value ): ?string {
		if ( Tokens::is_token_id( $value ) ) {
			return Tokens::to_css_var( $value );
		}

		// A bare value that does not match the token-id pattern is a **literal CSS value**.
		//
		// This is what the disambiguation rule in attributes.md §3.2 is for: the pattern requires
		// a dot and a letter-leading group, so `center`, `1.2` and `uppercase` can never be
		// mistaken for token ids, and a length like `1.5rem` never was.
		//
		// Until 2026-07-27 this returned null, which meant every enum and keyword attribute
		// silently produced no CSS. `textAlign` shipped in Milestone 1 doing nothing at all on the
		// front end while the editor's inline preview made it look correct — Principle 5's failure
		// mode exactly.
		if ( is_string( $value ) || is_int( $value ) || is_float( $value ) ) {
			return self::sanitize_custom( (string) $value );
		}

		if ( ! is_array( $value ) ) {
			return null;
		}
		// A fluid size, `{ min, max }` (ADR-098): bare, as the design document stores it, or as the
		// custom half of the envelope. We write the `clamp()`; stored content never holds one.
		if ( self::is_fluid( $value ) ) {
			return self::fluid( $value );
		}
		if ( isset( $value['custom'] ) && self::is_fluid( $value['custom'] ) ) {
			$clamp = self::fluid( $value['custom'] );
			if ( null !== $clamp ) {
				return $clamp;
			}
		}
		if ( isset( $value['custom'] ) && is_string( $value['custom'] ) && '' !== $value['custom'] ) {
			return self::sanitize_custom( $value['custom'] );
		}
		if ( isset( $value['token'] ) && Tokens::is_token_id( $value['token'] ) ) {
			return Tokens::to_css_var( $value['token'] );
		}
		return null;
	}

	/**
	 * The viewport range a fluid size scales over, in px: the type scale's (`tokens.md`).
	 */
	public const FLUID_RANGE = array( 320, 1400 );

	/**
	 * Is this a fluid size, `{ min, max }`? ADR-098.
	 *
	 * @param mixed $value Candidate.
	 * @return boolean True when both ends are strings.
	 */
	public static function is_fluid( mixed $value ): bool {
		return is_array( $value ) && is_string( $value['min'] ?? null ) && is_string( $value['max'] ?? null );
	}

	/**
	 * The `clamp()` for a fluid size, or null when it is not a valid one. ADR-098.
	 *
	 * Mirrors `fluidClamp()` in `@jumpblocks/controls`. `tools/verify-fluid.php` and the controls
	 * unit test pin both to the type scale in `Tokens::DEFAULTS`, which this formula produced. Both ends must
	 * be px or rem and min smaller than max. Anything else is dropped, not corrected.
	 *
	 * Built from two parsed numbers, never from the stored strings, so nothing a user typed reaches
	 * the stylesheet except as a float we formatted ourselves.
	 *
	 * @param mixed $value Fluid size, `{ min, max }`.
	 * @return string|null CSS.
	 */
	public static function fluid( mixed $value ): ?string {
		if ( ! self::is_fluid( $value ) ) {
			return null;
		}

		$rem = static function ( string $length ): ?float {
			if ( 1 !== preg_match( '/^(\d+(?:\.\d+)?|\.\d+)(px|rem)$/', trim( $length ), $m ) ) {
				return null;
			}
			return 'px' === $m[2] ? (float) $m[1] / 16 : (float) $m[1];
		};

		$min = $rem( $value['min'] );
		$max = $rem( $value['max'] );
		if ( null === $min || null === $max || ! ( $min < $max ) ) {
			return null;
		}

		$from      = self::FLUID_RANGE[0] / 16;
		$to        = self::FLUID_RANGE[1] / 16;
		$slope     = ( $max - $min ) / ( $to - $from );
		$intercept = $min - ( $slope * $from );

		$round = static fn( float $n ): string => rtrim( rtrim( number_format( round( $n, 3 ), 3, '.', '' ), '0' ), '.' );

		return sprintf( 'clamp(%srem, %srem + %svw, %srem)', $round( $min ), $round( $intercept ), $round( $slope * 100 ), $round( $max ) );
	}

	/**
	 * The token a value originated from, whether or not it is currently overridden.
	 *
	 * @param mixed $value Token-reference value.
	 * @return string|null Token id, or null.
	 */
	public static function token_origin( mixed $value ): ?string {
		if ( Tokens::is_token_id( $value ) ) {
			return $value;
		}
		if ( is_array( $value ) && isset( $value['token'] ) && Tokens::is_token_id( $value['token'] ) ) {
			return $value['token'];
		}
		return null;
	}

	/**
	 * The shapes a color literal may take, as one definition both layers read.
	 *
	 * Hex in 3, 4, 6 or 8 digits — the 4 and 8 forms carry alpha — plus `rgb()`, `rgba()`, `hsl()`
	 * and `hsla()`.
	 *
	 * It lives here, in the block layer, because this is where it was already enforced; the
	 * settings layer kept a *second*, stricter idea of a color and the two disagreed. The color
	 * picker has `enableAlpha` on, so the panel offered a transparency slider whose value was
	 * dropped on save — the control promised something the storage refused.
	 *
	 * @var string[]
	 */
	/**
	 * A CSS font stack: one or more family names, quoted only where a name has spaces.
	 *
	 * Deliberately narrow. No parentheses, semicolons, braces, backslashes or comment openers can
	 * match, so a value that satisfies this cannot end its declaration or start a rule — which is
	 * what lets it be judged ahead of the general character guard.
	 *
	 * @var string
	 */
	private const FONT_STACK = '/^(?:"[A-Za-z0-9][A-Za-z0-9 \-]*"|[A-Za-z][A-Za-z0-9\-]*)(?:\s*,\s*(?:"[A-Za-z0-9][A-Za-z0-9 \-]*"|[A-Za-z][A-Za-z0-9\-]*))+$/';

	private const COLOR_SHAPES = array(
		'/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i',
		'/^(?:rgba?|hsla?)\([0-9\s.,%-]*\)$/i',
	);

	/**
	 * The two CSS-wide color keywords this accepts, and the reason the list stops there.
	 *
	 * Neither is expressible as a token, which is what separates them from `red` or
	 * `rebeccapurple`: those are colors a designer should be picking from the palette (Locked
	 * Decision 5), and accepting them would be a second, worse way to say what a token already
	 * says. `transparent` and `currentColor` say something a token cannot — *no color* and
	 * *whatever the text is* — and the stylesheets already speak both, for example the Pro
	 * Button's own `var( --jb--button-preset-default-bg, transparent )`.
	 *
	 * Added 2026-10-20 after a real build: a button preset saved with
	 * `borderColor: 'transparent'` lost the value here and rendered a 1px box on every
	 * Link-preset button. The value had been legal in CSS, legal in the picker, and refused only
	 * at the door.
	 *
	 * @var string[]
	 */
	private const COLOR_KEYWORDS = array( 'transparent', 'currentcolor' );

	/**
	 * One color literal, or null when the value is not a color.
	 *
	 * Narrower than `to_css()` on purpose: that accepts every design-value shape, so a color field
	 * validated through it would happily store `12px`.
	 *
	 * @param mixed $value Candidate.
	 * @return string|null The literal, trimmed, or null.
	 */
	public static function color( mixed $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}

		$candidate = trim( $value );

		// The same two guards `sanitize_custom()` applies before any shape test: bounded length,
		// and no character that could end the declaration and start a rule.
		if ( '' === $candidate || strlen( $candidate ) > 120 ) {
			return null;
		}
		if ( 1 === preg_match( '#[{};<>\\@"\']|/\*#', $candidate ) ) {
			return null;
		}

		// Case-insensitive, and returned as written: `currentColor` is the spelling everyone uses
		// and lower-casing it would be a change nobody asked for.
		if ( in_array( strtolower( $candidate ), self::COLOR_KEYWORDS, true ) ) {
			return $candidate;
		}

		foreach ( self::COLOR_SHAPES as $shape ) {
			if ( 1 === preg_match( $shape, $candidate ) ) {
				return $candidate;
			}
		}

		return null;
	}

	/**
	 * Sanitize a stored custom value before it reaches generated CSS.
	 *
	 * The editor validates custom values against a per-property allow-list, but stored content is
	 * untrusted input — it can arrive from an import, a REST write, or a hand-edited post. This
	 * value is interpolated into a declaration inside a `<style>` element, so the security
	 * boundary is here, not in the editor.
	 *
	 * Allow-listed by *shape* rather than escaped. Escaping CSS correctly is subtle, and there is
	 * no legitimate value in this position outside these forms.
	 *
	 * **Widened 2026-07-27.** It previously accepted only a number plus a length unit, which
	 * silently discarded every color (`#ff6600`), every unitless ratio (line height), and every
	 * keyword (`uppercase`, `center`). A user picking a custom color on any block got nothing on
	 * the front end while the editor preview showed it correctly.
	 *
	 * @param string $custom Raw stored value.
	 * @return string|null The value, or null when its shape is not allow-listed.
	 */
	private static function sanitize_custom( string $custom ): ?string {
		$custom = trim( $custom );

		// A long value is not a design value; it is someone probing. Bounded first so the
		// patterns below never run against a large hostile string.
		if ( '' === $custom || strlen( $custom ) > 120 ) {
			return null;
		}

		/*
		 * A font stack is the one legitimate design value that contains double quotes, so it is
		 * judged before the character guard below — by a pattern strict enough to be safe on its
		 * own, allowing only letters, digits, spaces, hyphens, commas and balanced quotes.
		 *
		 * It has to be here because **the block-level font picker stores a finished stack**, not a
		 * slug: a block attribute has to render with no database lookup (ADR-045). The guard refused
		 * every one of them, so choosing a Google font on a block emitted *nothing* and the block
		 * quietly kept inheriting. Only a `font-family.*` token worked.
		 *
		 * `fonts.spec.js` has a test called "a block can follow the site font or name its own" that
		 * passed throughout — it asserts the picker's catalog and installed list, never a rendered
		 * block. The capability ADR-045 exists for was never actually exercised end to end.
		 */
		if ( 1 === preg_match( self::FONT_STACK, $custom ) ) {
			return $custom;
		}

		// Characters that would let a value escape its own declaration and inject rules. Checked
		// before the shape patterns so no allow-listed form can smuggle one through.
		if ( 1 === preg_match( '#[{};<>\\\\@"\']|/\*#', $custom ) ) {
			return null;
		}

		$shapes = array(
			// Number, with or without a unit. Unitless covers line height and font weight.
			'/^-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|%|vw|vh|ch|ex|pt|deg|ms|s)?$/',
			// Hex color, 3/4/6/8 digits.
			'/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i',
			// Bare keyword, such as center, uppercase or nowrap.
			'/^[a-z][a-z-]*$/i',
			/*
			 * An aspect ratio: two numbers and a slash.
			 *
			 * Added for Image+ (ADR-025), and the omission was found the honest way — a `16/9`
			 * crop rendered in the editor and did nothing on the page, because this returned null
			 * and no property was emitted at all.
			 *
			 * A slash is not otherwise allowed here, and the guard above still refuses `/*`, so the
			 * only slash that survives is one between two numbers. That is a value this list can
			 * genuinely judge, which is the bar for being on it — the list exists to refuse what it
			 * cannot judge, not to refuse valid CSS.
			 */
			'/^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/',
			// Color functions only, with an inner set that cannot terminate a rule.
			//
			// Deliberately not `calc()`, `clamp()`, `min()`, `max()` or `var()`. No control we
			// ship produces them, so allowing them would widen the attack surface of a value
			// interpolated into a stylesheet in exchange for nothing a user can currently do.
			// Milestone 1 asserted `calc()` is refused from stored content; that decision stands.
			// Our own fluid type uses `clamp()`, but through `Tokens::DEFAULTS`, which is our code
			// and never passes through here.
			'/^(?:rgba?|hsla?)\([0-9\s.,%-]*\)$/i',
			/*
			 * An easing curve: four numbers, nothing else. Added 2026-11-14 (ADR-101) because a
			 * motion easing with an overshoot (`cubic-bezier( .34, 1.56, .64, 1 )`) was refused like
			 * every function and silently dropped. Numbers only, so it can judge it exactly.
			 */
			'/^cubic-bezier\(\s*-?[0-9.]+\s*,\s*-?[0-9.]+\s*,\s*-?[0-9.]+\s*,\s*-?[0-9.]+\s*\)$/i',
		);

		foreach ( $shapes as $shape ) {
			if ( 1 === preg_match( $shape, $custom ) ) {
				return $custom;
			}
		}

		return null;
	}
}
