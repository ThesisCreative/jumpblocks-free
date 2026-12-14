<?php
/**
 * Timeline step (ADR-125): a marker and the step's own blocks.
 *
 * The marker follows the Timeline (number, icon or dot, through block context) unless the step sets
 * its own text (a year, a label) or icon. A number is the list's CSS counter, so reordering steps
 * renumbers them with no stored index.
 *
 * @package JumpBlocks
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks.
 * @var WP_Block $block      Block instance.
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Icons\Library as Icons;

defined( 'ABSPATH' ) || exit;

$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/timeline-step',
	$attributes,
	array(
		'markerColor'     => '--jb-tl-step-marker-color',
		'markerTextColor' => '--jb-tl-step-marker-text',
	)
);
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

$jumpblocks_kind = (string) ( $block->context['jumpblocks/timelineMarker'] ?? 'number' );
$jumpblocks_text = trim( (string) ( $jumpblocks_attrs['markerText'] ?? '' ) );
$jumpblocks_icon = (string) ( $jumpblocks_attrs['markerIcon'] ?? $block->context['jumpblocks/timelineIcon'] ?? '' );

$jumpblocks_inner = '';
if ( '' !== $jumpblocks_text && 'dot' !== $jumpblocks_kind ) {
	$jumpblocks_kind  = 'text';
	$jumpblocks_inner = esc_html( $jumpblocks_text );
} elseif ( 'icon' === $jumpblocks_kind || ( '' !== (string) ( $jumpblocks_attrs['markerIcon'] ?? '' ) && 'dot' !== $jumpblocks_kind ) ) {
	$jumpblocks_svg = '' !== $jumpblocks_icon ? Icons::render( $jumpblocks_icon ) : '';
	// An icon Timeline with no icon chosen yet falls back to its number, never an empty disc.
	$jumpblocks_kind  = '' !== $jumpblocks_svg ? 'icon' : 'number';
	$jumpblocks_inner = $jumpblocks_svg;
} elseif ( 'dot' !== $jumpblocks_kind ) {
	$jumpblocks_kind = 'number';
}

printf(
	'<li %1$s><span class="jb-timeline__marker" data-kind="%2$s" aria-hidden="true">%3$s</span><div class="jb-timeline-step__content">%4$s</div></li>',
	Renderer::wrapper_for( $jumpblocks_prepared, array( 'class' => 'jb-timeline-step' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	esc_attr( $jumpblocks_kind ),
	$jumpblocks_inner, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped text, or Icons\Library's sanitized SVG.
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks, already rendered by their own blocks.
);
