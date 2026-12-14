<?php
/**
 * A gradient stored as parts (`…GradientType`, `…From`, `…Via`, `…To`, positions, angle), for the
 * blocks that paint one with their own stylesheet (QA 2026-12-04: backgrounds, numbers, fills).
 *
 * The stops travel as custom properties, so a token stays a token and a value can vary by screen
 * size; the type gates the gradient through a data attribute, so switching it off keeps the stops.
 * A middle stop has a gate of its own because CSS cannot leave out a stop whose variable is unset.
 * The same shape as Text+'s own text gradient (ADR-096). The JS twin is `src/shared/gradientParts.js`.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Gradient parts → custom properties and gates.
 */
final class Gradient {

	/**
	 * Stored part → custom property suffix.
	 */
	private const PARTS = array(
		'Angle'        => 'angle',
		'From'         => 'from',
		'FromPosition' => 'from-pos',
		'Via'          => 'via',
		'ViaPosition'  => 'via-pos',
		'To'           => 'to',
		'ToPosition'   => 'to-pos',
	);

	/**
	 * Style-map entries for one gradient: `{prefix}GradientFrom` → `--{stem}-from`, and so on.
	 *
	 * @param string $prefix Attribute prefix (`background`, `value` …).
	 * @param string $stem   Custom property stem, without the leading dashes.
	 * @return array<string, string>
	 */
	public static function style_map( string $prefix, string $stem ): array {
		$map = array();
		foreach ( self::PARTS as $part => $suffix ) {
			$map[ $prefix . 'Gradient' . $part ] = '--' . $stem . '-' . $suffix;
		}
		return $map;
	}

	/**
	 * The gates: `data-{gate}` carries the type (linear or radial) and switches the gradient on;
	 * `data-{gate}-via` is written only when a middle color is stored.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $prefix     Attribute prefix.
	 * @param string               $gate       Data attribute stem.
	 * @return array<string, string>
	 */
	public static function gates( array $attributes, string $prefix, string $gate ): array {
		$type = $attributes[ $prefix . 'GradientType' ] ?? '';
		if ( ! in_array( $type, array( 'linear', 'radial' ), true ) ) {
			return array();
		}
		$out = array( 'data-' . $gate => $type );
		$via = $attributes[ $prefix . 'GradientVia' ] ?? null;
		if ( null !== $via && '' !== $via && array() !== $via ) {
			$out[ 'data-' . $gate . '-via' ] = '1';
		}
		return $out;
	}

	/**
	 * One part's value at the widest screen size, as a number: an SVG gradient takes its angle and
	 * stop offsets as attributes, which cannot vary by screen size or read a custom property.
	 *
	 * @param mixed $value    Stored value (`"45deg"`, `"30%"`, or a per-screen map).
	 * @param float $fallback Default.
	 * @return float
	 */
	public static function number( mixed $value, float $fallback ): float {
		if ( is_array( $value ) ) {
			$value = $value['desktop'] ?? reset( $value );
		}
		if ( is_int( $value ) || is_float( $value ) ) {
			return (float) $value;
		}
		return is_string( $value ) && preg_match( '/^-?(?:\d+\.?\d*|\.\d+)/', trim( $value ), $match )
			? (float) $match[0]
			: $fallback;
	}
}
