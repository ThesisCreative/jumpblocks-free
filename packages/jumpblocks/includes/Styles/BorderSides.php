<?php
/**
 * Per-side borders (ADR-108): what each side of a border actually draws.
 *
 * The server half of `src/shared/borderSides.js`. Keep the two identical: the editor draws with the
 * script, the page with this, and the editor must not lie (Principle 5).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves linked and per-side border attributes into the per-side values the stylesheets read.
 */
final class BorderSides {

	/**
	 * Physical side => the logical part of the attribute name.
	 */
	private const SIDES = array(
		'top'    => 'BlockStart',
		'right'  => 'InlineEnd',
		'bottom' => 'BlockEnd',
		'left'   => 'InlineStart',
	);

	/**
	 * The attributes with each listed border resolved.
	 *
	 * Separate: each side's own value, else the linked one. Linked: the linked width (else the side
	 * widths, for content made before ADR-108), and no per-side color or style, so the stylesheet's
	 * fallback to the linked color and style applies.
	 *
	 * Separate, with a width on at least one side and none on another: that side draws 0, rather than
	 * falling through to a preset's width (F61, stress test 2026-11-18). Mirrors `borderSides.js`.
	 *
	 * @param array<string, mixed> $attrs    Block attributes.
	 * @param array<int, string>   $prefixes The block's border prefixes; `''` is its own border.
	 * @return array<string, mixed> A copy, for styling only.
	 */
	public static function resolve( array $attrs, array $prefixes ): array {
		$out = $attrs;

		foreach ( $prefixes as $prefix ) {
			$head     = '' === $prefix ? 'border' : $prefix . 'Border';
			$separate = self::is_separate( $attrs, $head );
			// A side someone drew makes the undrawn ones 0, not the preset's width (F61).
			$drawn = false;
			foreach ( self::SIDES as $part ) {
				$drawn = $drawn || isset( $attrs[ $head . $part . 'Width' ] );
			}

			foreach ( self::SIDES as $part ) {
				$w = $head . $part . 'Width';
				$c = $head . $part . 'Color';
				$s = $head . $part . 'Style';

				if ( $separate ) {
					$out[ $w ] = $attrs[ $w ] ?? $attrs[ $head . 'Width' ] ?? ( $drawn ? '0' : null );
					$out[ $c ] = $attrs[ $c ] ?? $attrs[ $head . 'Color' ] ?? null;
					$out[ $s ] = $attrs[ $s ] ?? $attrs[ $head . 'Style' ] ?? null;
				} else {
					$out[ $w ] = $attrs[ $head . 'Width' ] ?? $attrs[ $w ] ?? null;
					$out[ $c ] = null;
					$out[ $s ] = null;
				}

				foreach ( array( $w, $c, $s ) as $name ) {
					if ( null === $out[ $name ] ) {
						unset( $out[ $name ] );
					}
				}
			}
		}

		return $out;
	}

	/**
	 * Is this border edited (and drawn) per side?
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $head  The attribute head: `border`, or `{prefix}Border`.
	 * @return boolean
	 */
	private static function is_separate( array $attrs, string $head ): bool {
		if ( ! empty( $attrs[ $head . 'Sides' ] ) ) {
			return 'separate' === $attrs[ $head . 'Sides' ];
		}

		// Before ADR-108: widths that disagree were set per side.
		$widths = array();
		foreach ( self::SIDES as $part ) {
			$widths[] = wp_json_encode( $attrs[ $head . $part . 'Width' ] ?? null );
		}

		return 1 < count( array_unique( $widths ) );
	}
}
