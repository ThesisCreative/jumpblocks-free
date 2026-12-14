<?php
/**
 * The number formatter for the Stat block (2026-11-17), mirrored in `src/shared/numberFormat.mjs`.
 *
 * PHP writes the page; the JS module writes the editor's preview and every frame of JumpBlocks Pro's
 * count. Both run `tests/fixtures/number-format.json`, so a count can never land on a different string
 * than the page printed. The rounding is integer units, half up, with a small epsilon, in both; PHP's
 * `number_format()` and JS's `toFixed()` disagree on values such as 1.005, so neither is used.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Formats a Stat's number.
 */
final class NumberFormat {

	/**
	 * Abbreviation units, largest first: mode, size, letter.
	 */
	private const UNITS = array(
		array( 'billions', 1e9, 'B' ),
		array( 'millions', 1e6, 'M' ),
		array( 'thousands', 1e3, 'K' ),
	);

	/**
	 * The site's separators, from the locale, as `number_format_i18n()` uses them.
	 *
	 * Some locales store an entity (`&nbsp;`); the count writes text, so it is decoded here.
	 *
	 * @return array{thousands: string, decimal: string}
	 */
	public static function separators(): array {
		global $wp_locale;

		$format = $wp_locale instanceof \WP_Locale ? $wp_locale->number_format : array();

		return array(
			'thousands' => html_entity_decode( (string) ( $format['thousands_sep'] ?? ',' ), ENT_QUOTES, 'UTF-8' ),
			'decimal'   => html_entity_decode( (string) ( $format['decimal_point'] ?? '.' ), ENT_QUOTES, 'UTF-8' ),
		);
	}

	/**
	 * A stored value as a number, or null when it isn't one ("24/7").
	 *
	 * @param mixed $raw Stored value.
	 * @return float|null The number.
	 */
	public static function parse( mixed $raw ): ?float {
		if ( is_int( $raw ) || is_float( $raw ) ) {
			return is_finite( (float) $raw ) ? (float) $raw : null;
		}
		$clean = (string) preg_replace( '/[\s,$€£¥%+]/u', '', is_scalar( $raw ) ? (string) $raw : '' );
		return 1 === preg_match( '/^-?\d*\.?\d+$/', $clean ) ? (float) $clean : null;
	}

	/**
	 * How many decimals the value was written with.
	 *
	 * @param mixed $raw Stored value.
	 * @return integer Decimals.
	 */
	private static function decimals_of( mixed $raw ): int {
		if ( is_float( $raw ) ) {
			// A float that arrived as JSON: what JS would print for it, so both count the same digits.
			$raw = rtrim( rtrim( sprintf( '%.10F', $raw ), '0' ), '.' );
		}
		$clean = (string) preg_replace( '/[\s,$€£¥%+]/u', '', is_scalar( $raw ) ? (string) $raw : '' );
		$dot   = strpos( $clean, '.' );
		return false === $dot ? 0 : strlen( $clean ) - $dot - 1;
	}

	/**
	 * Whole units of 10^-decimals, half up. The same expression as the JS.
	 *
	 * @param float   $n        A non-negative number.
	 * @param integer $decimals Decimals.
	 * @return integer Units.
	 */
	private static function units( float $n, int $decimals ): int {
		return (int) floor( $n * ( 10 ** $decimals ) + 0.5 + 1e-9 );
	}

	/**
	 * How a value is written: its number, the unit it shows in, and its decimals.
	 *
	 * @param mixed                $raw  Stored value.
	 * @param array<string, mixed> $opts Options: `decimals`, `abbreviate`.
	 * @return array{value: float, divisor: float, unit: string, decimals: int}|null Plan, or null.
	 */
	public static function plan( mixed $raw, array $opts = array() ): ?array {
		$value = self::parse( $raw );
		if ( null === $value ) {
			return null;
		}

		$mode    = (string) ( $opts['abbreviate'] ?? 'none' );
		$unit    = '';
		$divisor = 1.0;
		foreach ( self::UNITS as $size ) {
			if ( $mode === $size[0] || ( 'auto' === $mode && abs( $value ) >= $size[1] ) ) {
				$unit    = $size[2];
				$divisor = (float) $size[1];
				break;
			}
		}

		$decimals = $opts['decimals'] ?? null;
		if ( null === $decimals || '' === $decimals ) {
			$decimals = '' !== $unit
				? ( 0 === self::units( abs( $value / $divisor ), 1 ) % 10 ? 0 : 1 )
				: self::decimals_of( $raw );
		}

		return array(
			'value'    => $value,
			'divisor'  => $divisor,
			'unit'     => $unit,
			'decimals' => max( 0, min( 6, (int) $decimals ) ),
		);
	}

	/**
	 * A number written with a plan.
	 *
	 * @param float                $n    The number.
	 * @param array                $plan The result of `plan()`.
	 * @param array<string, mixed> $opts Options: `grouping`, `thousands`, `decimal`, `prefix`, `suffix`.
	 * @return string Text.
	 */
	public static function write( float $n, array $plan, array $opts = array() ): string {
		$decimals = (int) $plan['decimals'];
		$all      = self::units( abs( $n / $plan['divisor'] ), $decimals );
		$factor   = 10 ** $decimals;
		$whole    = (string) intdiv( $all, $factor );
		$fraction = $decimals > 0 ? str_pad( (string) ( $all % $factor ), $decimals, '0', STR_PAD_LEFT ) : '';

		$grouped = false === ( $opts['grouping'] ?? true )
			? $whole
			: (string) preg_replace( '/\B(?=(\d{3})+(?!\d))/', (string) ( $opts['thousands'] ?? ',' ), $whole );
		$sign    = $n < 0 && $all > 0 ? '-' : '';
		$number  = $sign . $grouped . ( '' !== $fraction ? (string) ( $opts['decimal'] ?? '.' ) . $fraction : '' ) . $plan['unit'];

		return (string) ( $opts['prefix'] ?? '' ) . $number . (string) ( $opts['suffix'] ?? '' );
	}

	/**
	 * The value as the page shows it: formatted when it is a number, as written when it is not.
	 *
	 * @param mixed                $raw  Stored value.
	 * @param array<string, mixed> $opts Everything `plan()` and `write()` take.
	 * @return string Text.
	 */
	public static function format( mixed $raw, array $opts = array() ): string {
		$plan = self::plan( $raw, $opts );
		return null !== $plan
			? self::write( $plan['value'], $plan, $opts )
			: (string) ( $opts['prefix'] ?? '' ) . ( is_scalar( $raw ) ? (string) $raw : '' ) . (string) ( $opts['suffix'] ?? '' );
	}
}
