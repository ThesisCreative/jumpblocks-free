<?php
/**
 * Breakpoint pixel values, read from theme.json.
 *
 * The one place in PHP that knows what `tablet` and `mobile` are worth in pixels. Media
 * queries cannot read CSS custom properties — `@media (max-width: var(--x))` is not valid CSS
 * and never will be — so the published `--wp--custom--breakpoint--*` properties are for
 * JavaScript only, and every media query is generated from the token value resolved here.
 *
 * A hardcoded `1024px` or `767px` anywhere else in block styles is a review failure, the same
 * as any other hardcoded design value.
 *
 * @see docs/schema/breakpoints.md §2
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves breakpoint tokens to pixel values.
 */
final class Breakpoints {

	/**
	 * Used only when a theme defines no breakpoint tokens at all.
	 *
	 * @var array<string, string>
	 */
	private const FALLBACK = array(
		'tablet' => '1024px',
		'mobile' => '767px',
	);

	/**
	 * Resolved values, memoized per request.
	 *
	 * @var array<string, string>|null
	 */
	private static ?array $cache = null;

	/**
	 * Breakpoint name => pixel value.
	 *
	 * A site that overrides these tokens in a child theme gets correct media queries
	 * everywhere without touching block code, and stored content does not change — because
	 * content stores names, never pixels.
	 *
	 * @return array<string, string> Breakpoint values.
	 */
	public static function get(): array {
		if ( null !== self::$cache ) {
			return self::$cache;
		}

		$settings = wp_get_global_settings( array( 'custom', 'breakpoint' ) );
		$resolved = array();

		foreach ( self::FALLBACK as $name => $fallback ) {
			$value             = is_array( $settings ) ? ( $settings[ $name ] ?? null ) : null;
			$resolved[ $name ] = self::is_length( $value ) ? $value : $fallback;
		}

		self::$cache = $resolved;
		return $resolved;
	}

	/**
	 * The media query wrapping a breakpoint's rules, or null for the base layer.
	 *
	 * Desktop-first: `desktop` is emitted unqualified, `tablet` and `mobile` are `max-width`
	 * overrides. The ranges deliberately overlap — at 500px both match — so the browser
	 * performs mobile→tablet→desktop inheritance natively and inherited values never need
	 * re-emitting. It also means there is no fractional-viewport gap under browser zoom.
	 *
	 * @param string $breakpoint Breakpoint name.
	 * @return string|null Media query text, or null for `desktop`.
	 */
	public static function media_query( string $breakpoint ): ?string {
		if ( 'desktop' === $breakpoint ) {
			return null;
		}
		$values = self::get();
		if ( ! isset( $values[ $breakpoint ] ) ) {
			return null;
		}
		return sprintf( '(max-width: %s)', $values[ $breakpoint ] );
	}

	/**
	 * Reset the memo. Tests only.
	 *
	 * @return void
	 */
	public static function flush(): void {
		self::$cache = null;
	}

	/**
	 * @param mixed $value Candidate.
	 * @return boolean True for a plain CSS length.
	 */
	private static function is_length( mixed $value ): bool {
		return is_string( $value ) && 1 === preg_match( '/^\d+(?:\.\d+)?(px|rem|em)$/', $value );
	}
}
