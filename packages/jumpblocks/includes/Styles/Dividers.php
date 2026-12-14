<?php
/**
 * Row edge shapes — the sloped, curved and torn edges between sections. ADR-019 phase 2.
 *
 * ## The shape is a mask, not a colored image
 *
 * Each divider is a `::before` / `::after` whose **`mask-image`** is an SVG data URI and whose
 * `background-color` is an ordinary token-resolved property.
 *
 * The obvious alternative — an SVG data URI with the color baked into its `fill` — cannot work
 * here. A token resolves to `var(--jb--color--primary)`, and a `var()` inside a data URI is just
 * text: the browser never substitutes it. Baking the color would mean dividers alone could not use
 * the token system, which is Locked Decision 5's whole subject. Masking separates the two: the SVG
 * carries only geometry, and the color stays a property like every other color in the block.
 *
 * The path data is ours and constant — a fixed table below, never anything from content — so the
 * data URI carries no user input at all.
 *
 * ## Why this is generated CSS rather than a stylesheet rule
 *
 * The shape *selects* which of nine paths to use, so the mask cannot be a static rule. It is emitted
 * as a custom property, and `style.css` does the composing, which keeps the editor able to mirror it
 * by setting the same property inline.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Builds divider masks.
 */
final class Dividers {

	/**
	 * Shape name => path data, drawn in a 100×40 viewBox.
	 *
	 * Constant and ours. Nothing from content reaches the data URI, which is what makes embedding
	 * SVG here safe where accepting an uploaded one would not be.
	 */
	private const SHAPES = array(
		'tilt'         => 'M0,40 L100,0 L100,40 Z',
		'tilt-reverse' => 'M0,0 L100,40 L0,40 Z',
		'curve'        => 'M0,40 Q50,0 100,40 Z',
		'curve-asym'   => 'M0,40 Q70,-6 100,26 L100,40 Z',
		'wave'         => 'M0,26 Q25,6 50,26 T100,26 L100,40 L0,40 Z',
		'waves'        => 'M0,28 Q12,14 25,28 T50,28 T75,28 T100,28 L100,40 L0,40 Z',
		'arrow'        => 'M0,0 L50,26 L100,0 L100,40 L0,40 Z',
		'split'        => 'M0,0 L46,34 L54,34 L100,0 L100,40 L0,40 Z',
		'mountains'    => 'M0,40 L22,14 L40,30 L64,6 L84,26 L100,16 L100,40 Z',
	);

	/**
	 * The shape names, for the editor and for validation.
	 *
	 * @return string[] Names.
	 */
	public static function names(): array {
		return array_keys( self::SHAPES );
	}

	/**
	 * A shape as a `mask-image` value.
	 *
	 * @param string $shape Shape name.
	 * @return string|null The `url(...)` value, or null when the name is unknown.
	 */
	public static function mask( string $shape ): ?string {
		if ( ! isset( self::SHAPES[ $shape ] ) ) {
			return null;
		}

		$svg = sprintf(
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40" preserveAspectRatio="none"><path d="%s" fill="%s"/></svg>',
			self::SHAPES[ $shape ],
			'#000'
		);

		// `rawurlencode` rather than base64: smaller, and it keeps the SVG readable in devtools,
		// which matters when someone is working out why an edge looks wrong.
		return sprintf( 'url("data:image/svg+xml,%s")', rawurlencode( $svg ) );
	}

	/**
	 * The divider custom properties for a row.
	 *
	 * @param string               $selector   Instance selector, including the leading dot.
	 * @param array<string, mixed> $attributes Stored attributes.
	 * @return string CSS.
	 */
	public static function css( string $selector, array $attributes ): string {
		$declarations = array();

		foreach ( array( 'Top', 'Bottom' ) as $edge ) {
			$shape = $attributes[ 'divider' . $edge . 'Shape' ] ?? null;
			if ( ! is_string( $shape ) ) {
				continue;
			}

			$mask = self::mask( $shape );
			if ( null === $mask ) {
				continue;
			}

			$key = strtolower( $edge );

			/*
			 * Flip and invert are transforms rather than nine more paths. `scaleX(-1)` mirrors the
			 * shape; `scaleY(-1)` turns a slope that rises into one that falls. Nine shapes times
			 * four orientations is thirty-six paths to maintain, or two booleans.
			 */
			$flip   = true === ( $attributes[ 'divider' . $edge . 'Flip' ] ?? false );
			$invert = true === ( $attributes[ 'divider' . $edge . 'Invert' ] ?? false );

			$transform = array();
			if ( $flip ) {
				$transform[] = 'scaleX(-1)';
			}
			/*
			 * Which edge needs the baseline flip, measured rather than assumed.
			 *
			 * Every path in `DIVIDER_SHAPES` fills **downward** — from its feature line to `y=40`,
			 * the foot of the viewBox. `wave` is `M0,26 Q25,6 50,26 T100,26 L100,40 L0,40 Z`: the
			 * solid part is the bottom of the band. That is already the orientation a *bottom* edge
			 * wants, where the divider color has to meet the section below across the full width.
			 *
			 * So the edge needing `scaleY(-1)` is the **top**, and this had it exactly backwards —
			 * flipping the bottom and leaving the top alone. Both edges came out with the row's own
			 * background and the divider color swapped: navy poking up over the white above it, and
			 * down into the white below.
			 *
			 * `tilt` hid it. A diagonal flipped vertically is still a diagonal meeting a corner, so
			 * it reads as plausible either way; the wave is the shape that shows which side is
			 * solid.
			 */
			// `out` (F68): the shape sits outside the row, pointing away from it, so the baseline
			// flip moves to the other edge. A top edge rises into the section above as a dome.
			$out = 'out' === ( $attributes[ 'divider' . $edge . 'Direction' ] ?? null );
			if ( ( ( 'top' === $key ) !== $out ) !== $invert ) {
				$transform[] = 'scaleY(-1)';
			}

			$declarations[] = sprintf( '--jb-row-divider-%s:%s', $key, $mask );
			if ( array() !== $transform ) {
				$declarations[] = sprintf(
					'--jb-row-divider-%s-transform:%s',
					$key,
					implode( ' ', $transform )
				);
			}
		}

		return array() === $declarations
			? ''
			: sprintf( '%s{%s}', $selector, implode( ';', $declarations ) );
	}
}
