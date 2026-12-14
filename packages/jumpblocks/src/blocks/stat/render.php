<?php
/**
 * Stat+: a number that stands on its own (2026-11-17, ADR-112).
 *
 * Still first. Everything here is the finished state: the real number, formatted, and the ring or bar
 * filled to `value / goal`. JumpBlocks Pro counts it and fills it on scroll from `data-jb-count`; without
 * Pro, with no script, or for a screen reader, the page already says what it means.
 *
 * Replaces Pro Progress for new content (Progress keeps rendering what exists, and converts to this).
 *
 * @package JumpBlocks
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks: the label, description, anything.
 * @var WP_Block $block      Block instance.
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Gradient;
use JumpBlocks\Blocks\NumberFormat;
use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Icons\Library as Icons;

defined( 'ABSPATH' ) || exit;

$jumpblocks_style_map = array(
	'valueFontSize'    => '--jb-stat-value-size',
	'valueFontFamily'  => '--jb-stat-value-family',
	'valueFontWeight'  => '--jb-stat-value-weight',
	'valueColor'       => '--jb-stat-value-color',
	'ringSize'         => '--jb-stat-ring',
	'barHeight'        => '--jb-stat-bar-height',
	'barRadius'        => '--jb-stat-bar-radius',
	'trackColor'       => '--jb-stat-track',
	'fillColor'        => '--jb-stat-fill',
	'iconSize'         => '--jb-stat-icon-size',
	'iconColor'        => '--jb-stat-icon-color',
	'textAlign'        => '--jb-stat-align',
	'marginBlockStart' => '--jb-stat-margin-bs',
	'marginBlockEnd'   => '--jb-stat-margin-be',
)
	// The number's and the ring or bar's gradients (QA 2026-12-04).
	+ Gradient::style_map( 'value', 'jb-stat-value-grad' )
	+ Gradient::style_map( 'fill', 'jb-stat-fill-grad' );

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/stat', $attributes, $jumpblocks_style_map );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

// --- the number ---------------------------------------------------------------------------------

$jumpblocks_opts = array_merge(
	NumberFormat::separators(),
	array(
		'decimals'   => $jumpblocks_attrs['decimals'] ?? null,
		'abbreviate' => (string) ( $jumpblocks_attrs['abbreviate'] ?? 'none' ),
		'grouping'   => false !== ( $jumpblocks_attrs['grouping'] ?? true ),
		'prefix'     => (string) ( $jumpblocks_attrs['prefix'] ?? '' ),
		'suffix'     => (string) ( $jumpblocks_attrs['suffix'] ?? '' ),
	)
);

$jumpblocks_raw  = $jumpblocks_attrs['value'] ?? 75;
$jumpblocks_plan = NumberFormat::plan( $jumpblocks_raw, $jumpblocks_opts );
$jumpblocks_text = NumberFormat::format( $jumpblocks_raw, $jumpblocks_opts );

// --- the visual ----------------------------------------------------------------------------------

$jumpblocks_visual = (string) ( $jumpblocks_attrs['visual'] ?? 'none' );
if ( ! in_array( $jumpblocks_visual, array( 'ring', 'bar' ), true ) ) {
	$jumpblocks_visual = 'none';
}
$jumpblocks_goal = NumberFormat::parse( $jumpblocks_attrs['goal'] ?? 100 ) ?? 0.0;
$jumpblocks_pct  = ( null !== $jumpblocks_plan && $jumpblocks_goal > 0 )
	? round( max( 0.0, min( 100.0, $jumpblocks_plan['value'] / $jumpblocks_goal * 100 ) ), 2 )
	: 0.0;

$jumpblocks_style = '--jb-stat-pct:' . $jumpblocks_pct
	. ';--jb-stat-thickness:' . max( 1, min( 50, (int) ( $jumpblocks_attrs['ringThickness'] ?? 10 ) ) );

$jumpblocks_extra = array(
	'class'       => 'jb-stat-block',
	'data-visual' => $jumpblocks_visual,
	'data-layout' => 'beside' === ( $jumpblocks_attrs['layout'] ?? 'stacked' ) ? 'beside' : 'stacked',
	'style'       => $jumpblocks_style,
)
	+ Gradient::gates( $jumpblocks_attrs, 'value', 'value-gradient' )
	+ Gradient::gates( $jumpblocks_attrs, 'fill', 'fill-gradient' );

/*
 * What Pro's count reads: where to start, and how to write each frame. Emitted only for a number,
 * and only when counting is on, so a page without it carries nothing for a script to find.
 */
if ( null !== $jumpblocks_plan && false !== ( $jumpblocks_attrs['countUp'] ?? true ) ) {
	$jumpblocks_extra['data-jb-count'] = (string) wp_json_encode(
		array(
			'from'     => (float) ( $jumpblocks_attrs['startValue'] ?? 0 ),
			'to'       => $jumpblocks_plan['value'],
			'duration' => max( 100, min( 20000, (int) ( $jumpblocks_attrs['countDuration'] ?? 1600 ) ) ),
			'delay'    => max( 0, min( 20000, (int) ( $jumpblocks_attrs['countDelay'] ?? 0 ) ) ),
			'plan'     => $jumpblocks_plan,
			'opts'     => array_intersect_key( $jumpblocks_opts, array_flip( array( 'grouping', 'thousands', 'decimal', 'prefix', 'suffix' ) ) ),
		)
	);
}

// --- the parts -----------------------------------------------------------------------------------

$jumpblocks_icon     = '';
$jumpblocks_icon_pos = 'none';
if ( ! empty( $jumpblocks_attrs['iconName'] ) && 'ring' !== $jumpblocks_visual ) {
	$jumpblocks_svg = Icons::render( (string) $jumpblocks_attrs['iconName'], '', array( 'class' => 'jb-stat__icon-svg' ) );
	if ( '' !== $jumpblocks_svg ) {
		$jumpblocks_icon_pos = 'start' === ( $jumpblocks_attrs['iconPosition'] ?? 'above' ) ? 'start' : 'above';
		$jumpblocks_icon     = '<span class="jb-stat__icon" aria-hidden="true">' . $jumpblocks_svg . '</span>';
	}
}

// The goal, said in words where a ring or bar shows it: the visual itself is decoration.
$jumpblocks_goal_text = '';
if ( 'none' !== $jumpblocks_visual && null !== $jumpblocks_plan && $jumpblocks_goal > 0 ) {
	$jumpblocks_goal_text = '<span class="jb-sr-only">'
		// The goal keeps the currency but not a "+": "$12.5K+ of $20K", since a goal is exact.
		/* translators: %s: the goal, as a number. */
		. esc_html( sprintf( __( ' of %s', 'jumpblocks' ), NumberFormat::format( $jumpblocks_goal, array_merge( $jumpblocks_opts, array( 'suffix' => trim( str_replace( '+', '', $jumpblocks_opts['suffix'] ) ) ) ) ) ) )
		. '</span>';
}

/*
 * A ring's gradient is an SVG one: a stroke cannot take a CSS gradient. Its stops read the same
 * custom properties as the bar's (style.css); its angle and offsets are attributes, so they take the
 * widest screen size's values. The ring is turned -90deg to start at the top, and the gradient turns
 * with it, so `rotate( angle )` lands on the same direction a CSS gradient's angle names.
 */
$jumpblocks_ring_defs  = '';
$jumpblocks_ring_style = '';
$jumpblocks_fill_type  = $jumpblocks_extra['data-fill-gradient'] ?? '';
if ( 'ring' === $jumpblocks_visual && '' !== $jumpblocks_fill_type ) {
	$jumpblocks_grad_id    = 'jb-stat-grad-' . preg_replace( '/[^a-z0-9]/', '', (string) ( $jumpblocks_attrs['uniqueId'] ?? wp_unique_id() ) );
	$jumpblocks_stop       = static fn( string $part, float $at ): string => sprintf( '<stop class="jb-stat__stop jb-stat__stop--%1$s" offset="%2$s%%" />', $part, esc_attr( (string) $at ) );
	$jumpblocks_stops      = $jumpblocks_stop( 'from', Gradient::number( $jumpblocks_attrs['fillGradientFromPosition'] ?? null, 0 ) )
		. ( isset( $jumpblocks_extra['data-fill-gradient-via'] ) ? $jumpblocks_stop( 'via', Gradient::number( $jumpblocks_attrs['fillGradientViaPosition'] ?? null, 50 ) ) : '' )
		. $jumpblocks_stop( 'to', Gradient::number( $jumpblocks_attrs['fillGradientToPosition'] ?? null, 100 ) );
	$jumpblocks_ring_defs  = 'radial' === $jumpblocks_fill_type
		? sprintf( '<defs><radialGradient id="%1$s" cx="0.5" cy="0.5" r="0.5">%2$s</radialGradient></defs>', esc_attr( $jumpblocks_grad_id ), $jumpblocks_stops )
		: sprintf( '<defs><linearGradient id="%1$s" gradientTransform="rotate(%2$s 0.5 0.5)">%3$s</linearGradient></defs>', esc_attr( $jumpblocks_grad_id ), esc_attr( (string) Gradient::number( $jumpblocks_attrs['fillGradientAngle'] ?? null, 135 ) ), $jumpblocks_stops );
	$jumpblocks_ring_style = ' style="--jb-stat-ring-paint:url(#' . esc_attr( $jumpblocks_grad_id ) . ')"';
}

$jumpblocks_ring = 'ring' === $jumpblocks_visual
	? '<svg class="jb-stat__ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false"' . $jumpblocks_ring_style . '>'
		. $jumpblocks_ring_defs
		. '<circle class="jb-stat__track" cx="50" cy="50" r="45" pathLength="100" />'
		. '<circle class="jb-stat__fill" cx="50" cy="50" r="45" pathLength="100" />'
		. '</svg>'
	: '';

$jumpblocks_bar = 'bar' === $jumpblocks_visual
	? '<div class="jb-stat__bar" aria-hidden="true"><div class="jb-stat__fill"></div></div>'
	: '';

$jumpblocks_figure = sprintf(
	'<div class="jb-stat__figure">%1$s<span class="jb-stat__value">%2$s</span>%3$s</div>',
	$jumpblocks_ring, // Built above from literals.
	esc_html( $jumpblocks_text ),
	$jumpblocks_goal_text // Escaped as built.
);

$jumpblocks_main = '<div class="jb-stat__main">' . $jumpblocks_figure . $jumpblocks_bar . '</div>';

// The head is the icon and the figure together, so an icon set beside the number sits beside it.
printf(
	'<div %1$s><div class="jb-stat__head" data-icon="%2$s">%3$s%4$s</div><div class="jb-stat__content">%5$s</div></div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	esc_attr( $jumpblocks_icon_pos ),
	$jumpblocks_icon, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Icons\Library escapes; the wrapper is literal.
	$jumpblocks_main, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Every part escaped as built above.
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks, already rendered and filtered by their own blocks.
);
