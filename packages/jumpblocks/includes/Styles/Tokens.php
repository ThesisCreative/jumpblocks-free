<?php
/**
 * Token identifiers and their resolution to CSS custom properties.
 *
 * The PHP half of a pair. The JS half is `@jumpblocks/controls` `src/schema/tokens.js`, and
 * both are asserted against the same generated fixture
 * (`packages/controls/src/schema/__fixtures__/tokens.json`). Two implementations that can
 * silently disagree is how generated CSS and editor preview drift apart.
 *
 * @see docs/schema/tokens.md §7
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

use JumpBlocks\Fonts\Library;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves token ids to CSS custom properties.
 */
final class Tokens {

	/**
	 * Token group => generated custom property prefix.
	 *
	 * These are JumpBlocks' own properties, not WordPress preset properties (ADR-007). The plugin
	 * ships the values and emits them itself, so a block renders identically whatever theme is
	 * active — including no theme of ours at all.
	 *
	 * Uniform now: `--jb--{group}--{slug}`. The old table carried one exception, because `radius`
	 * had to become `--wp--preset--border-radius--*` to match core's name.
	 *
	 * @var array<string, string>
	 */
	private const GROUPS = array(
		'spacing'     => '--jb--spacing--',
		'font-size'   => '--jb--font-size--',
		'font-family' => '--jb--font-family--',
		'color'       => '--jb--color--',
		'radius'      => '--jb--radius--',
		'breakpoint'  => '--jb--breakpoint--',
	);

	/**
	 * Slug order per group, mirroring `SCALES` in the JS half.
	 *
	 * @var array<string, array<int, string>>
	 */
	private const SCALES = array(
		'spacing'     => array( 'none', 'xxxs', 'xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl', 'xxxl' ),
		'font-size'   => array( 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large' ),
		'font-family' => array( 'body', 'heading', 'mono' ),
		'color'       => array( 'base', 'contrast', 'primary', 'secondary', 'accent', 'neutral-100', 'neutral-300', 'neutral-500', 'neutral-700', 'neutral-900' ),
		'radius'      => array( 'none', 'small', 'medium', 'large', 'x-large', 'full' ),
		'breakpoint'  => array( 'tablet', 'mobile' ),
	);

	/**
	 * Slugs that resolve and render but are no longer offered. Mirrors `LEGACY` in the JS half.
	 *
	 * The spacing scale changed names in ADR-103. Content saved before then names these, so they
	 * keep emitting at their old values and no published page moves.
	 *
	 * @var array<string, array<int, string>>
	 */
	private const LEGACY = array(
		'spacing' => array( 'xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large' ),
	);

	/**
	 * The five colors a user actually chooses; everything else is derived or fixed (ADR-011).
	 *
	 * @var array<int, string>
	 */
	public const PALETTE_SEEDS = array( 'base', 'contrast', 'primary', 'secondary', 'accent' );

	/**
	 * Pro's Accents: up to six more brand colors (ADR-109).
	 *
	 * Known to free on purpose. Adding one is a Pro control, but a stored accent is data, and data
	 * keeps rendering with Pro off (ADR-079: Pro is additive, never a repair). Every one of the six is
	 * always emitted — an unset or deleted accent falls back to Primary — so a block still pointing at
	 * `color.extra-3` after the accent is gone renders in Primary rather than losing its declaration.
	 *
	 * @var array<int, string>
	 */
	public const EXTRA_COLORS = array( 'extra-1', 'extra-2', 'extra-3', 'extra-4', 'extra-5', 'extra-6' );

	/**
	 * How far each neutral step sits between `base` and `contrast`, as a percentage.
	 *
	 * @var array<string, int>
	 */
	private const NEUTRAL_MIX = array(
		'neutral-100' => 4,
		'neutral-300' => 14,
		'neutral-500' => 43,
		'neutral-700' => 76,
		'neutral-900' => 94,
	);

	/**
	 * Shipped token values. `color` holds only the seeds — neutrals are generated.
	 *
	 * The type scale carries its own `clamp()`. It used to rely on core's fluid-typography
	 * engine, which only processes `theme.json` presets; these are our own custom properties, so
	 * core never sees them and the fluidity has to be authored here or it silently disappears.
	 *
	 * @var array<string, array<string, string>>
	 */
	private const DEFAULTS = array(
		'spacing'     => array(
			// The scale (ADR-103): fixed, rem, a 4px grid at the default root size.
			'none'      => '0',
			'xxxs'      => '0.25rem',
			'xxs'       => '0.5rem',
			'xs'        => '1rem',
			's'         => '1.5rem',
			'm'         => '2rem',
			'l'         => '3rem',
			'xl'        => '4rem',
			'xxl'       => '6rem',
			'xxxl'      => '8rem',
			// Legacy (ADR-103): kept at their old values so saved content renders unchanged.
			'xx-small'  => '0.25rem',
			'x-small'   => '0.5rem',
			'small'     => '0.75rem',
			'medium'    => '1rem',
			'large'     => 'clamp(1.5rem, 1.357rem + 0.714vw, 2rem)',
			'x-large'   => 'clamp(2.5rem, 2.071rem + 2.143vw, 4rem)',
			'xx-large'  => 'clamp(4rem, 3.429rem + 2.857vw, 6rem)',
			'xxx-large' => 'clamp(6rem, 4.857rem + 5.714vw, 10rem)',
		),
		'font-size'   => array(
			'small'     => '0.8125rem',
			'medium'    => '1.125rem',
			'large'     => 'clamp(1.5rem, 1.426rem + 0.37vw, 1.75rem)',
			'x-large'   => 'clamp(1.875rem, 1.764rem + 0.556vw, 2.25rem)',
			'xx-large'  => 'clamp(2.25rem, 2.028rem + 1.111vw, 3rem)',
			'xxx-large' => 'clamp(3rem, 2.556rem + 2.222vw, 4.5rem)',
		),
		'font-family' => array(
			'body'    => '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
			'heading' => '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
			'mono'    => 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
		),
		'color'       => array(
			'base'      => '#ffffff',
			'contrast'  => '#14161a',
			'primary'   => '#1f4ed8',
			'secondary' => '#0f766e',
			'accent'    => '#c2410c',
		),
		'radius'      => array(
			'none'    => '0',
			'small'   => '0.25rem',
			'medium'  => '0.5rem',
			'large'   => '1rem',
			'x-large' => '1.5rem',
			'full'    => '9999px',
		),
		'breakpoint'  => array(
			'tablet' => '1024px',
			'mobile' => '767px',
		),
	);

	/**
	 * A token id is `{group}.{slug}`, and the group must begin with a letter.
	 *
	 * That is what lets a bare string be unambiguously either a token id or a CSS value:
	 * `1.5rem` cannot match, because it starts with a digit.
	 */
	private const ID_PATTERN = '/^[a-z][a-z-]*\.[a-z0-9-]+$/';

	/**
	 * Is this a syntactically valid token id?
	 *
	 * Syntax only — it does not check that the token exists.
	 *
	 * @param mixed $value Candidate.
	 * @return boolean True when the string parses as a token id.
	 */
	public static function is_token_id( mixed $value ): bool {
		return is_string( $value ) && 1 === preg_match( self::ID_PATTERN, $value );
	}

	/**
	 * Split a token id into its parts.
	 *
	 * @param string $token_id Token id, e.g. `spacing.large`.
	 * @return array{group: string, slug: string}|null Parts, or null when malformed.
	 */
	public static function parse( string $token_id ): ?array {
		if ( ! self::is_token_id( $token_id ) ) {
			return null;
		}
		$separator = strpos( $token_id, '.' );
		return array(
			'group' => substr( $token_id, 0, $separator ),
			'slug'  => substr( $token_id, $separator + 1 ),
		);
	}

	/**
	 * Resolve a token id to a `var()` reference, carrying the shipped default as a fallback.
	 *
	 * An unknown group returns null rather than guessing. A missing token should be visible in
	 * the snapshot diff, not papered over with a default that looks almost right.
	 *
	 * ## Why the fallback (ADR-064)
	 *
	 * **An undefined custom property invalidates the whole declaration.** That is the mechanism
	 * behind the failure Milestone 2 existed to fix — `padding`, `color` and `radius` collapsing to
	 * nothing on a theme that did not define the properties being referenced. Milestone 2 fixed the
	 * *cause* by making the plugin ship its own base layer; this closes the *class*, so a base layer
	 * that fails to load for any reason degrades to a sensible value instead of to nothing.
	 *
	 * The fallback is the **shipped default**, never the resolved value. Resolving here would inline
	 * the answer and make the `var()` decorative, and it would change every block's instance CSS
	 * whenever a token changed. Kadence reached the same design — their blocks emit
	 * `var( --global-palette1, #3182CE )`, where the literal is their shipped default and not the
	 * site's current value.
	 *
	 * Applies to **every** group rather than only color, because the failure it prevents was never
	 * color-specific. ADR-064 scoped its text to color, where the bug was reproduced; the mechanism
	 * is identical for the rest and leaving them out would keep the same hole open under a different
	 * name.
	 *
	 * @param string $token_id Token id, e.g. `spacing.large`.
	 * @return string|null `var(--jb--spacing--large,1rem)`, or null.
	 */
	public static function to_css_var( string $token_id ): ?string {
		$parsed = self::parse( $token_id );
		if ( null === $parsed ) {
			return null;
		}
		$prefix = self::GROUPS[ $parsed['group'] ] ?? null;
		if ( null === $prefix ) {
			return null;
		}

		/*
		 * Color reads the *resolved* shipped palette rather than `DEFAULTS['color']`, because the
		 * neutral ramp is generated rather than declared — `neutral-100…900` have no entry in
		 * DEFAULTS at all. Taking them from `resolve_palette()` with no overrides gives the ramp
		 * as shipped, which is exactly the value a fallback should carry. Skipping them would have
		 * left the half of the palette *most* likely to be undefined with no protection.
		 *
		 * Memoized: this runs once per token reference, and the ramp costs six hex mixes.
		 */
		static $shipped_palette = null;
		if ( 'color' === $parsed['group'] ) {
			if ( null === $shipped_palette ) {
				$shipped_palette = self::resolve_palette();
			}
			// An accent falls back to Primary, as its emitted value does when unset.
			$fallback = $shipped_palette[ $parsed['slug'] ] ?? ( in_array( $parsed['slug'], self::EXTRA_COLORS, true ) ? $shipped_palette['primary'] : null );
		} else {
			$fallback = self::DEFAULTS[ $parsed['group'] ][ $parsed['slug'] ] ?? null;
		}

		if ( ! is_string( $fallback ) || '' === $fallback ) {
			// A token with no shipped default — nothing honest to fall back to, so reference it
			// bare rather than inventing a value.
			return sprintf( 'var(%s%s)', $prefix, $parsed['slug'] );
		}

		return sprintf( 'var(%s%s,%s)', $prefix, $parsed['slug'], $fallback );
	}

	/**
	 * Every token id that resolves to a shipped value: the scales, the legacy spacing slugs and the
	 * six accents. What the block validator (ADR-115) holds a token reference to.
	 *
	 * @return array<int, string> Token ids, e.g. `spacing.l`.
	 */
	public static function known_ids(): array {
		$ids = array();
		foreach ( array_keys( self::GROUPS ) as $group ) {
			$slugs = array_merge( self::SCALES[ $group ] ?? array(), self::LEGACY[ $group ] ?? array() );
			if ( 'color' === $group ) {
				$slugs = array_merge( $slugs, self::EXTRA_COLORS );
			}
			foreach ( $slugs as $slug ) {
				$ids[] = $group . '.' . $slug;
			}
		}
		return $ids;
	}

	/**
	 * Does this slug name a color that actually exists in the palette?
	 *
	 * Existence, not syntax. Settings arriving over REST are untrusted input, and an unknown slug
	 * is silently discarded rather than stored — a stored value nothing reads is a value that
	 * looks saved to the user and does nothing.
	 *
	 * @param string $slug Color slug, e.g. `primary`.
	 * @return boolean True when the slug is in the color scale.
	 */
	public static function is_known_color_slug( string $slug ): bool {
		return in_array( $slug, self::SCALES['color'], true );
	}

	/**
	 * Every color slug, in scale order.
	 *
	 * @return array<int, string> Slugs.
	 */
	public static function color_slugs(): array {
		return self::SCALES['color'];
	}

	/**
	 * Every slug the palette may store: the scale plus the six accents.
	 *
	 * @return array<int, string> Slugs.
	 */
	public static function stored_color_slugs(): array {
		return array_merge( self::SCALES['color'], self::EXTRA_COLORS );
	}

	/**
	 * The font-family token slugs a site can point at a font.
	 *
	 * @return array<int, string>
	 */
	public static function font_family_slugs(): array {
		return self::SCALES['font-family'];
	}

	/**
	 * Resolve the font-family scale against the fonts a user has chosen.
	 *
	 * The same shape as `resolve_palette()`, and for the same reason: every token in the scale must
	 * come back with a value, because an undefined custom property invalidates the whole declaration
	 * that references it. A slug naming a font that is not installed — uninstalled since, or arriving
	 * in an imported design document — falls back to the shipped stack rather than emitting nothing.
	 *
	 * @param array<string, string> $overrides Token slug => installed font slug.
	 * @return array<string, string> Token slug => CSS font stack.
	 */
	public static function resolve_font_families( array $overrides = array() ): array {
		$out = self::DEFAULTS['font-family'];

		foreach ( self::SCALES['font-family'] as $slug ) {
			$chosen = $overrides[ $slug ] ?? '';
			if ( '' === $chosen ) {
				continue;
			}

			$stack = Library::stack( (string) $chosen );
			if ( null !== $stack ) {
				$out[ $slug ] = $stack;
			}
		}

		return $out;
	}

	/**
	 * The palette in the three groups it actually has, rather than as ten flat rows.
	 *
	 * The flat list mixes three different kinds of thing and says so nowhere, which is what makes
	 * `neutral-100 … neutral-900` read as five unrelated colors instead of one ramp:
	 *
	 * - **Brand** — the three a designer picks to look like themselves.
	 * - **Surface** — the ground and the ink. Structural rather than semantic, and *upstream*: these
	 *   two are what the neutral ramp is mixed from, so changing either moves five other tokens.
	 * - **Neutrals** — generated, not chosen. Each carries how far it sits between the two above,
	 *   which is the one fact that makes the ramp legible as a scale.
	 *
	 * `mix` is null for anything a user picks outright and a percentage for anything derived. That
	 * distinction is the point of the grouping, so it travels with it rather than being inferred
	 * from the slug's spelling.
	 *
	 * @return array<int, array{id: string, label: string, slugs: array<int, array{slug: string, mix: int|null}>}>
	 */
	public static function color_groups(): array {
		$seeds = self::PALETTE_SEEDS;
		$brand = array_values( array_diff( $seeds, array( 'base', 'contrast' ) ) );

		$entry = static fn( string $slug ): array => array(
			'slug' => $slug,
			'mix'  => self::NEUTRAL_MIX[ $slug ] ?? null,
		);

		return array(
			array(
				'id'    => 'brand',
				'label' => __( 'Brand', 'jumpblocks' ),
				'slugs' => array_map( $entry, $brand ),
			),
			array(
				'id'    => 'surface',
				'label' => __( 'Surface', 'jumpblocks' ),
				'slugs' => array_map( $entry, array( 'base', 'contrast' ) ),
			),
			array(
				'id'    => 'neutrals',
				'label' => __( 'Neutrals', 'jumpblocks' ),
				'slugs' => array_map( $entry, array_keys( self::NEUTRAL_MIX ) ),
			),
		);
	}

	/**
	 * The custom property name for a token id, without the `var()` wrapper.
	 *
	 * @param string $token_id Token id.
	 * @return string|null `--jb--spacing--large`, or null.
	 */
	public static function to_css_property( string $token_id ): ?string {
		$parsed = self::parse( $token_id );
		if ( null === $parsed ) {
			return null;
		}
		$prefix = self::GROUPS[ $parsed['group'] ] ?? null;
		return null === $prefix ? null : $prefix . $parsed['slug'];
	}

	/**
	 * Parse `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa` into channels.
	 *
	 * **Alpha is parsed off and discarded**, deliberately. The callers are the neutral-ramp
	 * derivation and the two-color mix behind it, which are arithmetic on RGB — a translucent brand
	 * seed still has a hue to build a ramp from, and dropping the whole value would send the ramp
	 * back to its shipped defaults with nothing said. That was the behavior before the 4- and
	 * 8-digit forms were allowed through the settings panel, and it would have turned a legal
	 * palette color into a silently ignored one.
	 *
	 * @param mixed $hex Hex color.
	 * @return array{r: int, g: int, b: int}|null Channels, or null when unparseable.
	 */
	public static function parse_hex( mixed $hex ): ?array {
		if ( ! is_string( $hex ) || 1 !== preg_match( '/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i', trim( $hex ), $m ) ) {
			return null;
		}

		$raw    = strlen( $m[1] ) < 6 ? substr( $m[1], 0, 3 ) : substr( $m[1], 0, 6 );
		$digits = strlen( $raw ) === 3
			? $raw[0] . $raw[0] . $raw[1] . $raw[1] . $raw[2] . $raw[2]
			: $raw;
		return array(
			'r' => (int) hexdec( substr( $digits, 0, 2 ) ),
			'g' => (int) hexdec( substr( $digits, 2, 2 ) ),
			'b' => (int) hexdec( substr( $digits, 4, 2 ) ),
		);
	}

	/**
	 * Mix two hex colors by a percentage.
	 *
	 * `floor($x + 0.5)` rather than `round()`, matching the JS half exactly. PHP's `round()` is
	 * half-away-from-zero and JavaScript's `Math.round()` is half-up; they agree on the 0–255
	 * range used here, but relying on that silently is how a mirrored pair drifts.
	 *
	 * @param string  $from    Hex color at 0%.
	 * @param string  $to      Hex color at 100%.
	 * @param integer $percent How far toward `$to`, 0–100.
	 * @return string|null `#rrggbb`, or null when either input is unparseable.
	 */
	public static function mix_hex( string $from, string $to, int $percent ): ?string {
		$a = self::parse_hex( $from );
		$b = self::parse_hex( $to );
		if ( null === $a || null === $b ) {
			return null;
		}
		$ratio   = max( 0, min( 100, $percent ) ) / 100;
		$channel = static fn( int $x, int $y ): string => str_pad(
			dechex( (int) floor( $x + ( $y - $x ) * $ratio + 0.5 ) ),
			2,
			'0',
			STR_PAD_LEFT
		);
		return '#' . $channel( $a['r'], $b['r'] ) . $channel( $a['g'], $b['g'] ) . $channel( $a['b'], $b['b'] );
	}

	/**
	 * Produce the neutral ramp from the two structural colors.
	 *
	 * Deterministic: the same base and contrast always produce the same ramp, so regenerating a
	 * palette can never silently shift a live site.
	 *
	 * @param string $base     Page background color.
	 * @param string $contrast Body text color.
	 * @return array<string, string> Neutral slug => hex.
	 */
	public static function generate_neutrals( string $base, string $contrast ): array {
		$out = array();
		foreach ( self::NEUTRAL_MIX as $slug => $percent ) {
			$mixed = self::mix_hex( $base, $contrast, $percent );
			if ( null !== $mixed ) {
				$out[ $slug ] = $mixed;
			}
		}
		return $out;
	}

	/**
	 * Resolve stored palette settings into the full ten-color palette.
	 *
	 * Precedence, highest first: an explicit override for that exact slug, then the generated
	 * neutral, then the shipped default. A user who edited `neutral-500` keeps their value when
	 * the brand colors change — regeneration never clobbers a deliberate choice (ADR-011).
	 *
	 * @param array<string, string> $overrides Stored color overrides, slug => hex.
	 * @return array<string, string> Complete palette, slug => value.
	 */
	public static function resolve_palette( array $overrides = array() ): array {
		// An unparseable override falls back to the shipped default rather than being passed
		// through. The guarantee this method exists to provide is that every color token has a
		// value: a junk `base` must not be able to take the whole neutral ramp down with it,
		// because a `var()` with no definition invalidates the declaration entirely.
		$seeds = array();
		foreach ( self::PALETTE_SEEDS as $slug ) {
			$candidate      = $overrides[ $slug ] ?? null;
			$seeds[ $slug ] = null !== self::parse_hex( $candidate )
				? (string) $candidate
				: self::DEFAULTS['color'][ $slug ];
		}

		$neutrals = self::generate_neutrals( $seeds['base'], $seeds['contrast'] );
		$palette  = $seeds;
		foreach ( array_keys( self::NEUTRAL_MIX ) as $slug ) {
			$candidate        = $overrides[ $slug ] ?? null;
			$palette[ $slug ] = null !== self::parse_hex( $candidate )
				? (string) $candidate
				: ( $neutrals[ $slug ] ?? '' );
		}

		// Accents only when set: the palette offered to pickers lists the ones that exist.
		foreach ( self::EXTRA_COLORS as $slug ) {
			$candidate = $overrides[ $slug ] ?? null;
			if ( null !== self::parse_hex( $candidate ) ) {
				$palette[ $slug ] = (string) $candidate;
			}
		}

		return $palette;
	}

	/**
	 * Every shipped token value, flattened to `{group}.{slug}` => value.
	 *
	 * This is what the CSS base layer is generated from, in both languages.
	 *
	 * @param array<string, string> $color_overrides Stored color overrides.
	 * @param array<string, string> $font_overrides  Stored font-family choices, token slug => font slug.
	 * @return array<string, string> Token id => value.
	 */
	public static function token_values( array $color_overrides = array(), array $font_overrides = array() ): array {
		$out = array();
		foreach ( self::SCALES as $group => $slugs ) {
			/*
			 * Two scales take user values; the rest ship fixed. Spacing, radius and the type scale
			 * are a *system* — steps a designer picks between rather than numbers they invent — and
			 * that is ADR-011's decision, not an omission. Color and font family are the two where
			 * the value is the brand rather than the scale.
			 */
			switch ( $group ) {
				case 'color':
					$values = self::resolve_palette( $color_overrides );
					break;
				case 'font-family':
					$values = self::resolve_font_families( $font_overrides );
					break;
				default:
					$values = self::DEFAULTS[ $group ];
			}
			// Legacy slugs are emitted too — that is what keeps old content rendering (ADR-103).
			foreach ( array_merge( $slugs, self::LEGACY[ $group ] ?? array() ) as $slug ) {
				if ( isset( $values[ $slug ] ) ) {
					$out[ $group . '.' . $slug ] = $values[ $slug ];
				}
			}
			// All six accents, set or not; an unset one is Primary (see EXTRA_COLORS).
			if ( 'color' === $group ) {
				foreach ( self::EXTRA_COLORS as $slug ) {
					$out[ 'color.' . $slug ] = $values[ $slug ] ?? $values['primary'];
				}
			}
		}
		return $out;
	}
}
