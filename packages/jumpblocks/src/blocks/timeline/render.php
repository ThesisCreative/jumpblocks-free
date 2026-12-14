<?php
/**
 * Timeline+ (ADR-125): an ordered list of steps, the line and markers drawn by the stylesheet.
 *
 * @package JumpBlocks
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Rendered steps.
 * @var WP_Block $block      Block instance.
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Styles\Breakpoints;

defined( 'ABSPATH' ) || exit;

$jumpblocks_style_map = array(
	'markerSize'        => '--jb-tl-marker-size',
	'markerColor'       => '--jb-tl-marker-color',
	'markerTextColor'   => '--jb-tl-marker-text',
	'markerBorderWidth' => '--jb-tl-marker-border',
	'lineWidth'         => '--jb-tl-line-width',
	'lineColor'         => '--jb-tl-line-color',
	'stepGap'           => '--jb-tl-step-gap',
	'contentGap'        => '--jb-tl-content-gap',
	'maxWidth'          => '--jb-tl-max-width',
	'marginBlockStart'  => '--jb-tl-margin-bs',
	'marginBlockEnd'    => '--jb-tl-margin-be',
);

$jumpblocks_orientation = 'horizontal' === ( $attributes['orientation'] ?? 'vertical' ) ? 'horizontal' : 'vertical';

/*
 * A horizontal Timeline stacks below a breakpoint (Tablet unless set): the vertical values of the
 * orientation properties, in the breakpoint's media query. The same values `style.css` gives a
 * vertical Timeline, so the two never disagree.
 */
$jumpblocks_stack = (string) ( $attributes['stackAt'] ?? 'tablet' );

$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/timeline',
	$attributes,
	$jumpblocks_style_map,
	array(),
	static function ( string $selector ) use ( $jumpblocks_orientation, $jumpblocks_stack ): string {
		if ( 'horizontal' !== $jumpblocks_orientation || ! in_array( $jumpblocks_stack, array( 'tablet', 'mobile' ), true ) ) {
			return '';
		}
		$query = Breakpoints::media_query( $jumpblocks_stack );
		if ( null === $query ) {
			return '';
		}
		$vertical = '--jb-tl-flow:row;--jb-tl-cols:var(--jb-tl-m) minmax(0,1fr);--jb-tl-rows:auto;'
			. '--jb-tl-seg-x:calc(var(--jb-tl-m) / 2 - var(--jb-tl-lw) / 2);--jb-tl-seg-y:calc(var(--jb-tl-m) / 2 + var(--jb-tl-trim));'
			. '--jb-tl-seg-w:0px;--jb-tl-seg-h:calc(100% + var(--jb-tl-gap) - 2 * var(--jb-tl-trim));--jb-tl-seg-bl:var(--jb-tl-lw);--jb-tl-seg-bt:0px;'
			. '--jb-tl-seg-origin:top;--jb-tl-seg-hidden:scaleY(0);--jb-tl-content-pad:max(0px, calc(var(--jb-tl-m) / 2 - 0.75em))';
		// `[data-orientation]` added, so this outranks the stylesheet's horizontal rule (0,2,0).
		return sprintf( '@media %s{%s.jb-timeline-block[data-orientation]{%s}}', $query, $selector, $vertical );
	}
);
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

$jumpblocks_marker = (string) ( $jumpblocks_attrs['markerType'] ?? 'number' );
if ( ! in_array( $jumpblocks_marker, array( 'number', 'icon', 'dot' ), true ) ) {
	$jumpblocks_marker = 'number';
}

// The counter starts one before the first number, since each step increments it before it shows.
$jumpblocks_start = (int) ( $jumpblocks_attrs['numberStart'] ?? 1 );

$jumpblocks_styles = array( '--jb-tl-start:' . ( $jumpblocks_start - 1 ) );
if ( in_array( $jumpblocks_attrs['lineStyle'] ?? '', array( 'solid', 'dashed', 'dotted' ), true ) ) {
	$jumpblocks_styles[] = '--jb-tl-line-style:' . $jumpblocks_attrs['lineStyle'];
}

$jumpblocks_extra = array(
	'class'            => 'jb-timeline-block',
	'data-orientation' => $jumpblocks_orientation,
	'data-marker'      => $jumpblocks_marker,
	'style'            => implode( ';', $jumpblocks_styles ),
);
if ( 'outline' === ( $jumpblocks_attrs['markerStyle'] ?? '' ) ) {
	$jumpblocks_extra['data-marker-style'] = 'outline';
}
if ( in_array( $jumpblocks_attrs['markerShape'] ?? '', array( 'rounded', 'square', 'hexagon', 'diamond' ), true ) ) {
	$jumpblocks_extra['data-marker-shape'] = $jumpblocks_attrs['markerShape'];
}
if ( 'center' === ( $jumpblocks_attrs['contentAlign'] ?? '' ) ) {
	$jumpblocks_extra['data-align'] = 'center';
}

printf(
	'<ol %1$s>%2$s</ol>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The steps, already rendered by their own block.
);
