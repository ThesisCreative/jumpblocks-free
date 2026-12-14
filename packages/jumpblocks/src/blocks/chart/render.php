<?php
/**
 * Chart (ADR-126): a bar chart from a table of numbers, drawn in HTML and CSS.
 *
 * `rows` is the Table's model: the first row names the series, the first column the categories. Each
 * bar is a box whose length is `--v`, its value over the scale's maximum. The drawing is hidden from
 * assistive technology; a visually hidden table carries the numbers. `shared/chart.js` builds the same
 * model for the canvas, and `chart.spec.js` holds the two to one answer.
 *
 * @package JumpBlocks
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Unused.
 * @var WP_Block $block      Block instance.
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Gradient;
use JumpBlocks\Blocks\NumberFormat;
use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Styles\Value;

defined( 'ABSPATH' ) || exit;

$jumpblocks_style_map = array(
	'height'           => '--jb-chart-height',
	'barRadius'        => '--jb-chart-radius',
	'textColor'        => '--jb-chart-text',
	'gridColor'        => '--jb-chart-grid',
	'marginBlockStart' => '--jb-chart-margin-bs',
	'marginBlockEnd'   => '--jb-chart-margin-be',
	'barThickness'     => '--jb-chart-bar',
)
	// Each text part's type and color (QA 2026-12-04): title, category labels, scale, values.
	+ array_merge(
		...array_map(
			static fn( string $part, string $stem ): array => array(
				$part . 'FontFamily' => "--jb-chart-$stem-family",
				$part . 'FontSize'   => "--jb-chart-$stem-size",
				$part . 'FontWeight' => "--jb-chart-$stem-weight",
				$part . 'Color'      => "--jb-chart-$stem-color",
			),
			array( 'title', 'label', 'tick', 'value' ),
			array( 'title', 'cat', 'tick', 'val' )
		)
	)
	// The value labels' and the bars' gradients (QA 2026-12-04).
	+ Gradient::style_map( 'value', 'jb-chart-value-grad' )
	+ Gradient::style_map( 'bar', 'jb-chart-bar-grad' );

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/chart', $attributes, $jumpblocks_style_map );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/*
 * The grid: every row the same width, every cell text. A malformed grid renders what it can, as the
 * Table does: a row that is not an array is dropped, a cell that is not a string is empty.
 */
$jumpblocks_rows = array();
foreach ( (array) ( $jumpblocks_attrs['rows'] ?? array() ) as $jumpblocks_row ) {
	if ( is_array( $jumpblocks_row ) ) {
		$jumpblocks_rows[] = array_map( static fn( $cell ) => is_scalar( $cell ) ? wp_strip_all_tags( (string) $cell ) : '', array_values( $jumpblocks_row ) );
	}
}
if ( count( $jumpblocks_rows ) < 2 ) {
	return;
}
$jumpblocks_head   = array_shift( $jumpblocks_rows );
$jumpblocks_series = max( 1, max( array_map( 'count', array_merge( array( $jumpblocks_head ), $jumpblocks_rows ) ) ) - 1 );

/**
 * A cell as a number: digits, a sign and a point, the rest ignored ("$1,200" is 1200). Null when
 * there is no number at all.
 *
 * @param string $text Cell text.
 * @return float|null Number.
 */
$jumpblocks_number = static function ( string $text ): ?float {
	$clean = preg_replace( '/[^0-9.\-]/', '', $text );
	return ( '' === $clean || ! is_numeric( $clean ) ) ? null : (float) $clean;
};

// The scale: Max value when set, else the largest value rounded up to 1, 2, 2.5 or 5 times a power of ten.
$jumpblocks_largest = 0.0;
foreach ( $jumpblocks_rows as $jumpblocks_row ) {
	foreach ( array_slice( $jumpblocks_row, 1 ) as $jumpblocks_cell ) {
		$jumpblocks_largest = max( $jumpblocks_largest, (float) ( $jumpblocks_number( $jumpblocks_cell ) ?? 0 ) );
	}
}
$jumpblocks_set = $jumpblocks_number( (string) ( $jumpblocks_attrs['maxValue'] ?? '' ) );
if ( null !== $jumpblocks_set && $jumpblocks_set > 0 ) {
	$jumpblocks_max = $jumpblocks_set;
} elseif ( $jumpblocks_largest <= 0 ) {
	$jumpblocks_max = 1.0;
} else {
	$jumpblocks_power = 10 ** floor( log10( $jumpblocks_largest ) );
	$jumpblocks_max   = $jumpblocks_power * 10;
	foreach ( array( 1, 2, 2.5, 5, 10 ) as $jumpblocks_step ) {
		if ( $jumpblocks_step * $jumpblocks_power >= $jumpblocks_largest ) {
			$jumpblocks_max = $jumpblocks_step * $jumpblocks_power;
			break;
		}
	}
}

$jumpblocks_prefix = (string) ( $jumpblocks_attrs['valuePrefix'] ?? '' );
$jumpblocks_suffix = (string) ( $jumpblocks_attrs['valueSuffix'] ?? '' );

/*
 * Values show as typed until Number format is Formatted; then every value and the scale go through the Stat's formatter (`NumberFormat`), with the site's separators.
 */
$jumpblocks_formats = ! empty( $jumpblocks_attrs['formatNumbers'] );
$jumpblocks_opts    = array_merge(
	NumberFormat::separators(),
	array(
		'decimals'   => $jumpblocks_attrs['decimals'] ?? null,
		'abbreviate' => (string) ( $jumpblocks_attrs['abbreviate'] ?? 'none' ),
		'grouping'   => false !== ( $jumpblocks_attrs['grouping'] ?? true ),
	)
);

/**
 * A number as the axis shows it: no trailing zeros.
 *
 * @param float $n Number.
 * @return string Text.
 */
$jumpblocks_format = static fn( float $n ): string => $jumpblocks_formats
	? NumberFormat::format( $n, array( 'decimals' => null ) + $jumpblocks_opts )
	: rtrim( rtrim( number_format( $n, 2, '.', ',' ), '0' ), '.' );

// A color per series: the four set, then the palette in turn.
$jumpblocks_palette = array( 'color.primary', 'color.secondary', 'color.accent', 'color.neutral-500' );
$jumpblocks_color   = static function ( int $index ) use ( $jumpblocks_attrs, $jumpblocks_palette ): string {
	$set   = $index < 4 ? ( $jumpblocks_attrs[ 'seriesColor' . ( $index + 1 ) ] ?? null ) : null;
	$value = Value::to_css( $set ?? $jumpblocks_palette[ $index % 4 ] );
	return is_string( $value ) ? $value : 'currentColor';
};

$jumpblocks_type = in_array( $jumpblocks_attrs['chartType'] ?? '', array( 'dot', 'line' ), true ) ? $jumpblocks_attrs['chartType'] : 'bar';
// A line runs across categories left to right, so a line chart is always Columns.
$jumpblocks_horizontal = 'line' !== $jumpblocks_type && 'horizontal' === ( $jumpblocks_attrs['orientation'] ?? '' );
$jumpblocks_values     = ! empty( $jumpblocks_attrs['showValues'] );

/*
 * The grid lines and their labels, 0 to the maximum: five steps or four, whichever lands each line on
 * a round number (25 is 5, 10, 15, 20, 25; 20 is 5, 10, 15, 20), five when neither does.
 */
$jumpblocks_steps = 5;
foreach ( array( 5, 4 ) as $jumpblocks_try ) {
	$jumpblocks_step = $jumpblocks_max / $jumpblocks_try;
	$jumpblocks_lead = $jumpblocks_step / ( 10 ** floor( log10( $jumpblocks_step ) ) );
	if ( in_array( round( $jumpblocks_lead, 6 ), array( 1.0, 2.0, 2.5, 5.0 ), true ) ) {
		$jumpblocks_steps = $jumpblocks_try;
		break;
	}
}
$jumpblocks_ticks      = '';
$jumpblocks_tick_chars = 0;
if ( empty( $jumpblocks_attrs['hideGrid'] ) ) {
	for ( $jumpblocks_t = 0; $jumpblocks_t <= $jumpblocks_steps; $jumpblocks_t++ ) {
		$jumpblocks_tick_text  = $jumpblocks_prefix . $jumpblocks_format( $jumpblocks_max * $jumpblocks_t / $jumpblocks_steps ) . $jumpblocks_suffix;
		$jumpblocks_tick_chars = max( $jumpblocks_tick_chars, mb_strlen( $jumpblocks_tick_text ) );
		$jumpblocks_ticks     .= sprintf(
			'<span class="jb-chart__tick" style="--t:%1$s"><span class="jb-chart__tick-label">%2$s</span></span>',
			esc_attr( (string) round( $jumpblocks_t / $jumpblocks_steps, 4 ) ),
			esc_html( $jumpblocks_tick_text )
		);
	}
}
// The longest category name, for the Bars label column (`style.css` sizes both gutters from these).
$jumpblocks_label_chars = max( 1, ...array_map( static fn( array $row ): int => mb_strlen( (string) ( $row[0] ?? '' ) ), $jumpblocks_rows ) );

$jumpblocks_groups = '';
$jumpblocks_points = array_fill( 0, $jumpblocks_series, array() );
foreach ( $jumpblocks_rows as $jumpblocks_r => $jumpblocks_row ) {
	$jumpblocks_bars = '';
	for ( $jumpblocks_s = 0; $jumpblocks_s < $jumpblocks_series; $jumpblocks_s++ ) {
		$jumpblocks_text  = (string) ( $jumpblocks_row[ $jumpblocks_s + 1 ] ?? '' );
		$jumpblocks_value = $jumpblocks_number( $jumpblocks_text );
		$jumpblocks_share = null === $jumpblocks_value ? 0 : min( 1, max( 0, $jumpblocks_value / $jumpblocks_max ) );
		if ( null !== $jumpblocks_value ) {
			// The line's points, on a 0–100 box: each category's middle across, the value up.
			$jumpblocks_points[ $jumpblocks_s ][] = round( ( $jumpblocks_r + 0.5 ) / count( $jumpblocks_rows ) * 100, 3 ) . ',' . round( ( 1 - $jumpblocks_share ) * 100, 3 );
			// The cell's text, as the editor formats it, so "1,200.50" keeps its two places with Decimals on Auto.
			if ( $jumpblocks_formats && null !== NumberFormat::parse( $jumpblocks_text ) ) {
				$jumpblocks_text = NumberFormat::format( $jumpblocks_text, $jumpblocks_opts );
			}
		}
		$jumpblocks_bars .= sprintf(
			'<span class="jb-chart__bar"%4$s style="--v:%1$s;--c:%2$s">%3$s</span>',
			esc_attr( (string) round( $jumpblocks_share, 4 ) ),
			esc_attr( $jumpblocks_color( $jumpblocks_s ) ),
			$jumpblocks_values && null !== $jumpblocks_value ? '<span class="jb-chart__value">' . esc_html( $jumpblocks_prefix . $jumpblocks_text . $jumpblocks_suffix ) . '</span>' : '',
			null === $jumpblocks_value ? ' data-empty' : ''
		);
	}
	$jumpblocks_groups .= sprintf(
		'<div class="jb-chart__group" style="--i:%3$d"><div class="jb-chart__bars">%1$s</div><span class="jb-chart__label">%2$s</span></div>',
		$jumpblocks_bars, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built from escaped parts above.
		esc_html( (string) ( $jumpblocks_row[0] ?? '' ) ),
		(int) $jumpblocks_r
	);
}

// A line chart: one line per series under its dots, drawn on the plot's 0–100 box.
if ( 'line' === $jumpblocks_type ) {
	$jumpblocks_lines = '';
	foreach ( $jumpblocks_points as $jumpblocks_s => $jumpblocks_line ) {
		$jumpblocks_lines .= sprintf( '<polyline points="%1$s" style="--c:%2$s"/>', esc_attr( implode( ' ', $jumpblocks_line ) ), esc_attr( $jumpblocks_color( $jumpblocks_s ) ) );
	}
	$jumpblocks_groups = '<svg class="jb-chart__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">' . $jumpblocks_lines . '</svg>' . $jumpblocks_groups;
}

// The legend, for more than one series unless hidden.
$jumpblocks_legend = '';
if ( $jumpblocks_series > 1 && empty( $jumpblocks_attrs['hideLegend'] ) ) {
	for ( $jumpblocks_s = 0; $jumpblocks_s < $jumpblocks_series; $jumpblocks_s++ ) {
		$jumpblocks_legend .= sprintf(
			'<li class="jb-chart__key" style="--c:%1$s">%2$s</li>',
			esc_attr( $jumpblocks_color( $jumpblocks_s ) ),
			esc_html( (string) ( $jumpblocks_head[ $jumpblocks_s + 1 ] ?? '' ) )
		);
	}
	$jumpblocks_legend = '<ul class="jb-chart__legend" aria-hidden="true">' . $jumpblocks_legend . '</ul>';
}

// The numbers, for assistive technology and anyone without the drawing.
$jumpblocks_table = '<tr><th scope="col">' . esc_html( (string) ( $jumpblocks_head[0] ?? '' ) ) . '</th>';
for ( $jumpblocks_s = 0; $jumpblocks_s < $jumpblocks_series; $jumpblocks_s++ ) {
	$jumpblocks_table .= '<th scope="col">' . esc_html( (string) ( $jumpblocks_head[ $jumpblocks_s + 1 ] ?? '' ) ) . '</th>';
}
$jumpblocks_table = '<thead>' . $jumpblocks_table . '</tr></thead><tbody>';
foreach ( $jumpblocks_rows as $jumpblocks_row ) {
	$jumpblocks_table .= '<tr><th scope="row">' . esc_html( (string) ( $jumpblocks_row[0] ?? '' ) ) . '</th>';
	for ( $jumpblocks_s = 0; $jumpblocks_s < $jumpblocks_series; $jumpblocks_s++ ) {
		$jumpblocks_table .= '<td>' . esc_html( (string) ( $jumpblocks_row[ $jumpblocks_s + 1 ] ?? '' ) ) . '</td>';
	}
	$jumpblocks_table .= '</tr>';
}
$jumpblocks_table .= '</tbody>';

$jumpblocks_title = trim( (string) ( $jumpblocks_attrs['title'] ?? '' ) );

$jumpblocks_extra = array_filter(
	array(
		'class'            => 'jb-chart',
		'data-orientation' => $jumpblocks_horizontal ? 'horizontal' : 'vertical',
		'style'            => '--jb-chart-tick-chars:' . $jumpblocks_tick_chars . ';--jb-chart-label-chars:' . $jumpblocks_label_chars,
		'data-chart'       => 'bar' === $jumpblocks_type ? null : $jumpblocks_type,
		'data-stems'       => 'dot' === $jumpblocks_type && ! empty( $jumpblocks_attrs['showStems'] ) ? '' : null,
	),
	static fn( $value ): bool => null !== $value
)
	+ Gradient::gates( $jumpblocks_attrs, 'value', 'value-gradient' )
	// One series takes a gradient; more keep a color each, so the legend can tell them apart.
	+ ( 1 === $jumpblocks_series ? Gradient::gates( $jumpblocks_attrs, 'bar', 'bar-gradient' ) : array() );

printf(
	'<figure %1$s>%2$s<div class="jb-chart__plot" aria-hidden="true">%3$s<div class="jb-chart__groups">%4$s</div></div>%5$s<table class="jb-chart__data">%6$s%7$s</table></figure>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	'' === $jumpblocks_title ? '' : '<figcaption class="jb-chart__title">' . esc_html( $jumpblocks_title ) . '</figcaption>',
	$jumpblocks_ticks, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built from escaped parts above.
	$jumpblocks_groups, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built from escaped parts above.
	$jumpblocks_legend, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built from escaped parts above.
	'' === $jumpblocks_title ? '' : '<caption>' . esc_html( $jumpblocks_title ) . '</caption>',
	$jumpblocks_table // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built from escaped parts above.
);
