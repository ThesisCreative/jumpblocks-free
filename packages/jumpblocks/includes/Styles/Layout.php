<?php
/**
 * The row's column model, expressed as CSS. ADR-019.
 *
 * ## Why the widths are not in the style map
 *
 * `grid-template-columns: 50fr 25fr 25fr` is a multi-part value, and `Styles\Value` allow-lists
 * values by shape — a number with a unit, a hex color, a bare keyword. It rejects this, correctly:
 * that allow-list is the boundary between stored content and a `<style>` element.
 *
 * So the template is **built here from numbers**. Every width is validated as numeric and cast
 * before it is formatted, which means nothing user-supplied reaches CSS as a string at all. That is
 * a stronger guarantee than widening the shared allow-list would have given, and it costs one
 * function rather than a wider surface for every block.
 *
 * ## Parent-only declarations, and why that decides grid over flex
 *
 * Every declaration here lands on the **row itself**. None of it targets the columns.
 *
 * That is the whole reason the layout is CSS Grid: `grid-template-columns` states all the widths in
 * one declaration on the parent, where flexbox would need a `flex` on each child. Per-child rules
 * would exist on the front end and **nowhere in the editor**, because editor preview is inline
 * custom properties on the block's own wrapper (Principle 5, and the failure Highlight+ shipped
 * with). A parent-only model is one the editor can mirror exactly.
 *
 * Collapse-with-reverse is the one case grid cannot express by itself, so the collapsed breakpoint
 * switches to `display: flex; flex-direction: column-reverse` — still parent-only, still one
 * declaration the editor can mirror.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Builds the row's column CSS.
 */
final class Layout {

	/**
	 * Column counts the row accepts.
	 */
	public const MIN_COLUMNS = 1;

	/**
	 * Eight, raised from six on 2026-11-14 (ADR-099) for a process line of seven stages drawn as one
	 * row of evenly spaced steps. Past six a column is narrow at desktop, so the editor warns when a
	 * track drops under 120px; it does not refuse. Per-breakpoint counts are how a phone gets fewer.
	 */
	public const MAX_COLUMNS = 8;

	/**
	 * `collapseAt` => the breakpoint whose media query stacks the row.
	 *
	 * `none` is absent rather than mapped to null: a row that never collapses emits no query.
	 */
	private const COLLAPSE = array(
		'tablet' => 'tablet',
		'mobile' => 'mobile',
	);

	/**
	 * The column widths, as validated numbers.
	 *
	 * Falls back to an equal split whenever the stored value disagrees with the column count —
	 * which happens legitimately, not just under tampering: `columns` and `columnWidths` are two
	 * attributes, and an undo can land between the two writes that change them together.
	 *
	 * An equal split is the right fallback because it is always renderable. Emitting nothing would
	 * drop the row to one column and read as the block breaking.
	 *
	 * @param mixed   $widths  Stored `columnWidths`.
	 * @param integer $columns Column count.
	 * @return float[] One positive number per column.
	 */
	public static function widths( mixed $widths, int $columns ): array {
		$columns = max( self::MIN_COLUMNS, min( self::MAX_COLUMNS, $columns ) );

		if ( is_array( $widths ) && count( $widths ) === $columns ) {
			$clean = array();
			foreach ( $widths as $width ) {
				// `is_numeric` accepts numeric strings, which is what a REST write or an import
				// produces. The cast is what actually makes this safe to format into CSS.
				if ( ! is_numeric( $width ) || (float) $width <= 0 ) {
					$clean = array();
					break;
				}
				$clean[] = round( (float) $width, 4 );
			}
			if ( count( $clean ) === $columns ) {
				return $clean;
			}
		}

		return array_fill( 0, $columns, round( 100 / $columns, 4 ) );
	}

	/**
	 * Which of a row's columns do not render, and where.
	 *
	 * Two ways a column can be missing, and they behave differently. A **device** toggle hides it
	 * at one breakpoint band, so its track goes only there. A column that does not render for this
	 * request at all — `jumpblocks_block_renders` says so; JumpBlocks Pro's audience rules are what
	 * answer it (ADR-091) — loses its track everywhere, since a grid holding a place for it would be
	 * holding a place for nothing.
	 *
	 * Reads the *parsed* blocks rather than rendered output, because the row needs this while
	 * building its own CSS, which happens before its children render.
	 *
	 * @param array<int, mixed> $inner Parsed inner blocks, as they appear on `WP_Block`.
	 * @return array{total: int, hidden: array<string, list<int>>} Column count and hidden indices.
	 */
	public static function hidden_columns( array $inner ): array {
		$hidden = array(
			'desktop' => array(),
			'tablet'  => array(),
			'mobile'  => array(),
		);
		$index  = 0;

		foreach ( $inner as $child ) {
			if ( ! is_array( $child ) || 'jumpblocks/column' !== ( $child['blockName'] ?? '' ) ) {
				continue;
			}

			$attrs = is_array( $child['attrs'] ?? null ) ? $child['attrs'] : array();

			/**
			 * Whether a JumpBlocks block renders for this request at all. ADR-091.
			 *
			 * @param boolean $renders Whether it renders. Free never says no.
			 * @param array   $parsed  The parsed block.
			 */
			if ( ! apply_filters( 'jumpblocks_block_renders', true, $child ) ) {
				foreach ( array_keys( $hidden ) as $band ) {
					$hidden[ $band ][] = $index;
				}
			} else {
				foreach ( array( 'desktop', 'tablet', 'mobile' ) as $band ) {
					if ( ! empty( $attrs[ 'hideOn' . ucfirst( $band ) ] ) ) {
						$hidden[ $band ][] = $index;
					}
				}
			}

			++$index;
		}

		return array(
			'total'  => $index,
			'hidden' => $hidden,
		);
	}

	/**
	 * The row's grid template and collapse behavior.
	 *
	 * ## Why this needs to know about hidden columns
	 *
	 * The track list is explicit — `50fr 25fr 25fr` — so hiding a column does not remove its track.
	 * The survivors pack into the first tracks and the last one stays empty: measured at 1280px as a
	 * 234px hole on the right of a three-column row with its middle column hidden.
	 *
	 * So a track has to go when its column does. `fr` makes the result right for free: dropping the
	 * first of `50fr 25fr 25fr` leaves `25fr 25fr`, which is an even split of the row rather than
	 * two quarters of it and a gap.
	 *
	 * The rule for a breakpoint that only has a *count* is `min( tracks, visible )`. Fewer visible
	 * columns than tracks is the case that leaves a hole; more is ordinary wrapping and is left
	 * alone.
	 *
	 * @param string               $selector   Instance selector, including the leading dot.
	 * @param array<string, mixed> $attributes Stored attributes.
	 * @param array<string, mixed> $columns    Optional. `hidden` => breakpoint => list of column
	 *                                         indices that do not render there. Absent means every
	 *                                         column renders everywhere, which is what a row with no
	 *                                         visibility settings wants.
	 * @param boolean              $tray       Optional. The row is inside a header, so it may be shown in
	 *                                         a drawer: each breakpoint's rule is repeated as a container
	 *                                         query on the drawer's width (`jb-tray`), so a row in a narrow
	 *                                         drawer takes its narrow layout on any screen. See below.
	 * @return string CSS.
	 */
	public static function css( string $selector, array $attributes, array $columns = array(), bool $tray = false ): string {
		$stored  = $attributes['columns'] ?? 1;
		$desktop = self::count( Value::at( $stored, 'desktop' ) );

		$hidden = is_array( $columns['hidden'] ?? null ) ? $columns['hidden'] : array();
		$total  = is_numeric( $columns['total'] ?? null ) ? (int) $columns['total'] : $desktop;

		$widths = self::widths( $attributes['columnWidths'] ?? null, $desktop );

		/*
		 * Desktop drops the hidden columns' own tracks, so the widths that remain keep their
		 * relative proportions. Only the first `$desktop` children have a track to lose; anything
		 * past that was already wrapping.
		 */
		$gone = array_filter(
			array_map( 'intval', (array) ( $hidden['desktop'] ?? array() ) ),
			static fn( int $index ): bool => $index < $desktop
		);

		if ( array() !== $gone && count( $gone ) < $desktop ) {
			$widths  = array_values( array_diff_key( $widths, array_flip( $gone ) ) );
			$desktop = count( $widths );
		}

		// `fr` rather than percentages: the gap is then subtracted from the track sizes by the
		// grid itself. Percentages plus a gap overflow the row, which is the bug every hand-rolled
		// column system ships first.
		$tracks = implode(
			' ',
			array_map(
				static fn( float $width ): string => rtrim( rtrim( sprintf( '%.4F', $width ), '0' ), '.' ) . 'fr',
				$widths
			)
		);

		$css = sprintf( '%s{grid-template-columns:%s}', $selector, $tracks );

		/*
		 * Then each narrower breakpoint, in order, so the later rule wins where two overlap.
		 *
		 * The count can now vary per breakpoint (ADR-048), which is what lets a row go 4 → 2 → 1
		 * instead of only 4 → 1. `collapseAt` still covers the breakpoints the designer did not
		 * speak for: it is the simple case, not a competing model, and a row that says "stack on
		 * mobile" should not have to spell out `mobile: 1` as well.
		 *
		 * **Custom column widths belong to the desktop count.** A `58 / 42` pair has nothing to say
		 * about three tracks, so a breakpoint that changes the count gets equal tracks. The
		 * alternative is a widths array per breakpoint, which is a much larger schema for a case
		 * nobody has asked for.
		 */
		$collapse  = is_string( $attributes['collapseAt'] ?? null ) ? $attributes['collapseAt'] : 'tablet';
		$reverse   = 'reverse' === ( $attributes['collapseOrder'] ?? 'normal' );
		$effective = $desktop;
		$stacked   = false;

		foreach ( array( 'tablet', 'mobile' ) as $breakpoint ) {
			$stacks = isset( self::COLLAPSE[ $collapse ] )
				&& ( $breakpoint === $collapse || 'mobile' === $breakpoint );

			if ( Value::is_set_at( $stored, $breakpoint ) ) {
				$count = self::count( Value::at( $stored, $breakpoint ) );
			} elseif ( $stacks && $desktop > 1 ) {
				$count = 1;
			} else {
				continue;
			}

			/*
			 * Fewer columns left than tracks asked for leaves the same hole the desktop case has.
			 * More is ordinary wrapping, so only the shortfall is worth acting on.
			 */
			$showing = $total - count( (array) ( $hidden[ $breakpoint ] ?? array() ) );
			if ( $showing > 0 ) {
				$count = min( $count, $showing );
			}

			if ( $count === $effective ) {
				// Nothing to say: the overlapping `max-width` queries already inherit it.
				continue;
			}
			$effective = $count;

			$query = Breakpoints::media_query( $breakpoint );
			if ( null === $query ) {
				continue;
			}
			$unstacks = $stacked && $count > 1;
			$stacked  = 1 === $count;

			/*
			 * Reverse order is why this switches display: grid places items in source order and only
			 * explicit placement can undo that, which would mean a rule per column. `column-reverse`
			 * is one declaration on the parent and reads the same in the editor. It applies only
			 * where the row has actually stacked — reversing a two-track grid is not what the
			 * control means.
			 *
			 * `Breakpoints::media_query()` returns the condition alone — `(max-width: 1024px)` — and
			 * every caller supplies the at-rule. Omitting it here produced a stylesheet the browser
			 * discarded silently, so the row simply never collapsed.
			 */
			/*
			 * A sticky Column stops sticking once the row is one track (ADR-118): stacked, it would
			 * slide over the content below it. The editor marks the same state `data-jb-stacked`.
			 */
			/*
			 * Stacked, an extended Column's background runs edge to edge (ADR-123): it has no
			 * neighbor beside it to meet. The editor does the same under `data-jb-stacked`.
			 */
			/*
			 * The queries overlap, so everything stacking changed carries on to a smaller screen that has
			 * columns again: one column on tablet and two on mobile stayed one, reversed. So that screen
			 * changes it back, to what `column/style.css` says. Limiting the stacked rule to its own
			 * screens is not enough: a drawer can be as narrow as a phone on a tablet, where the tablet's
			 * rule still applies.
			 */
			$display = '';
			if ( $reverse ) {
				$display = $unstacks ? ';display:grid' : '';
				$display = 1 === $count ? ';display:flex;flex-direction:column-reverse' : $display;
			}
			$unstack = $unstacks
				? sprintf(
					'%1$s>.jb-column-block[data-jb-sticky]{position:sticky}'
						. '%1$s>.jb-column-block[data-content-edge=start]::after,%1$s>.jb-column-block[data-content-edge=start][data-overlay]::before{inset-inline:-100vw calc(var(--jb-row-gap-x,0px)/-2)}'
						. '%1$s>.jb-column-block[data-content-edge=end]::after,%1$s>.jb-column-block[data-content-edge=end][data-overlay]::before{inset-inline:calc(var(--jb-row-gap-x,0px)/-2) -100vw}',
					$selector
				)
				: '';

			$body = sprintf(
				'%s{grid-template-columns:%s%s}%s',
				$selector,
				1 === $count ? '1fr' : sprintf( 'repeat(%d,minmax(0,1fr))', $count ),
				$display,
				1 === $count
					? sprintf(
						'%1$s>.jb-column-block[data-jb-sticky]{position:static}%1$s>.jb-column-block[data-content-edge]::after,%1$s>.jb-column-block[data-content-edge][data-overlay]::before{inset-inline:-100vw}',
						$selector
					)
					: $unstack
			);

			$css .= sprintf( '@media %s{%s}', $query, $body );

			/*
			 * In a drawer, the drawer's width decides as well (2026-11-21, Corporate). A drawer is
			 * as narrow as it is on any screen: Auto Detect folded Corporate's header into a 400px
			 * drawer at 1100px, where the window is a desktop and the mega panel's rows kept their
			 * desktop columns, crushed to a word a line. The same rule again, as a container query
			 * on the drawer (`container-name: jb-tray`, set in `header/style.css` only while it is
			 * a drawer), with the same breakpoint value: a 400px drawer gets the mobile layout, a
			 * full-screen one at 1440 keeps the desktop columns. Emitted right after its media
			 * twin, so the narrower breakpoint still comes last and wins. A row set never to stack
			 * emits neither.
			 */
			if ( $tray ) {
				$css .= sprintf( '@container jb-tray %s{%s}', $query, $body );
			}
		}

		return $css . self::scroll_css( $selector, $attributes, $widths );
	}

	/**
	 * Scroll sideways instead of stacking, below a breakpoint (2026-11-14).
	 *
	 * For a row whose columns only make sense side by side: a timeline, a logo strip, a comparison.
	 * Below `scrollBelow` the row keeps its desktop track list, each track gets a minimum that is its
	 * share of `scrollMinWidth`, and the row scrolls inside its own box. The page never scrolls
	 * sideways, because the overflow is the row's.
	 *
	 * Emitted after the collapse and per-breakpoint rules, so it wins below its breakpoint: asking
	 * for a scroll is asking not to stack. The minimums are computed here as plain pixel numbers, so
	 * no `calc()` from stored content reaches the stylesheet.
	 *
	 * @param string               $selector   Instance selector.
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param float[]              $widths     The desktop track weights, hidden columns removed.
	 * @return string CSS, or an empty string when the row does not scroll.
	 */
	public static function scroll_css( string $selector, array $attributes, array $widths ): string {
		$below = $attributes['scrollBelow'] ?? '';
		$min   = self::scroll_min( $attributes['scrollMinWidth'] ?? null );

		if ( ! in_array( $below, array( 'tablet', 'mobile' ), true ) || null === $min || array() === $widths ) {
			return '';
		}

		$query = Breakpoints::media_query( $below );
		if ( null === $query ) {
			return '';
		}

		$sum    = array_sum( $widths );
		$tracks = implode(
			' ',
			array_map(
				static fn( float $width ): string => sprintf(
					'minmax(%spx,%sfr)',
					rtrim( rtrim( sprintf( '%.2F', $min * $width / $sum ), '0' ), '.' ),
					rtrim( rtrim( sprintf( '%.4F', $width ), '0' ), '.' )
				),
				$widths
			)
		);

		return sprintf(
			'@media %s{%s{grid-template-columns:%s;display:grid;overflow-x:auto;overscroll-behavior-x:contain}}',
			$query,
			$selector,
			$tracks
		);
	}

	/**
	 * A scroll minimum in px, from `600px` or `40rem`; null for anything else.
	 *
	 * @param mixed $value Stored `scrollMinWidth`.
	 * @return float|null Pixels.
	 */
	private static function scroll_min( mixed $value ): ?float {
		if ( ! is_string( $value ) || 1 !== preg_match( '/^(\d+(?:\.\d+)?)(px|rem)$/', trim( $value ), $m ) ) {
			return null;
		}
		$px = 'rem' === $m[2] ? (float) $m[1] * 16 : (float) $m[1];

		return $px > 0 && $px <= 4000 ? $px : null;
	}

	/**
	 * One column count, clamped to what the row can actually lay out.
	 *
	 * @param mixed $value Stored count at some breakpoint.
	 * @return integer A usable count.
	 */
	private static function count( mixed $value ): int {
		$count = is_numeric( $value ) ? (int) $value : 1;

		return max( self::MIN_COLUMNS, min( self::MAX_COLUMNS, $count ) );
	}
}
