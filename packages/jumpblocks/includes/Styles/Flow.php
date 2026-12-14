<?php
/**
 * The Button Group's direction, expressed as CSS. ADR-023.
 *
 * ## Why this is not in the style map
 *
 * `flex-direction` is composed from **two** attributes — `direction` (row | stack) and `reverse` —
 * and the four results (`row`, `row-reverse`, `column`, `column-reverse`) are not any value a user
 * ever stored. `Styles\Value` allow-lists by shape and would have to be widened to pass a keyword it
 * cannot verify, so the keyword is built here from two closed sets instead. Same reasoning as
 * `Styles\Layout` and the grid template: narrow the boundary, do not widen the validator.
 *
 * ## Why reverse is its own attribute
 *
 * Kadence folds direction and reversal into one four-way arrow control, which is what makes its
 * icons unreadable — `←` could mean right-aligned or reversed order, and the control cannot say
 * which. Reversal is a different question from direction and applies to both, so it is a separate
 * boolean and the CSS composes them (ADR-023).
 *
 * ## Why it is per-breakpoint
 *
 * Row on desktop, stack on mobile is the commonest responsive move on this block. `direction`
 * therefore carries the ordinary responsive envelope, and only breakpoints that hold their **own**
 * value emit a rule — an inherited one is already inherited by the overlapping `max-width` queries,
 * and re-emitting it would pin a value that should have followed a later change.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Builds the button group's flex-direction CSS.
 */
final class Flow {

	/**
	 * Stored direction => CSS axis. A closed set: nothing else reaches the output.
	 */
	private const AXIS = array(
		'row'   => 'row',
		'stack' => 'column',
	);

	/**
	 * The CSS for one group's direction, across every breakpoint that sets one.
	 *
	 * @param string               $selector   Instance selector.
	 * @param array<string, mixed> $attributes Migrated attributes.
	 * @return string CSS, or an empty string when nothing is set.
	 */
	public static function css( string $selector, array $attributes ): string {
		$direction = $attributes['direction'] ?? null;
		$reverse   = true === ( $attributes['reverse'] ?? false );

		// Nothing stored and no reversal means the stylesheet's default (`row`) already says it.
		if ( null === $direction && ! $reverse ) {
			return '';
		}

		$css = '';

		foreach ( Value::BREAKPOINTS as $breakpoint ) {
			// Desktop always emits when anything is set, because it is the base rule the others
			// override. Other breakpoints emit only when they hold a value of their own.
			$is_base = 'desktop' === $breakpoint;
			if ( ! $is_base && ! Value::is_set_at( $direction, $breakpoint ) ) {
				continue;
			}

			$stored = Value::at( $direction, $breakpoint );
			$axis   = self::AXIS[ is_string( $stored ) ? $stored : 'row' ] ?? 'row';
			$value  = $reverse ? $axis . '-reverse' : $axis;

			$rule = sprintf( '%s{flex-direction:%s}', $selector, $value );

			if ( $is_base ) {
				$css .= $rule;
				continue;
			}

			$query = Breakpoints::media_query( $breakpoint );
			if ( null !== $query ) {
				$css .= sprintf( '@media %s{%s}', $query, $rule );
			}
		}

		return $css;
	}
}
