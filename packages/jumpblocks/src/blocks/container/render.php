<?php
/**
 * Container render callback.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Migrations\Migrator;
use JumpBlocks\Runtime\Scrollbar;
use JumpBlocks\Settings\Design;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order here is the emission order, which is what makes
 * generated CSS deterministic regardless of how the editor serialized the attributes.
 */
$jumpblocks_style_map = array(
	'paddingBlockStart'      => 'padding-block-start',
	'paddingBlockEnd'        => 'padding-block-end',
	'paddingInlineStart'     => 'padding-inline-start',
	'paddingInlineEnd'       => 'padding-inline-end',
	'marginBlockStart'       => 'margin-block-start',
	'marginBlockEnd'         => 'margin-block-end',
	'backgroundColor'        => 'background-color',
	'borderStartStartRadius' => 'border-start-start-radius',
	'borderStartEndRadius'   => 'border-start-end-radius',
	'borderEndStartRadius'   => 'border-end-start-radius',
	'borderEndEndRadius'     => 'border-end-end-radius',
	'maxWidth'               => 'max-width',
);

/*
 * `width` resolves to a max-width (ADR-021).
 *
 * The container is retired (ADR-019) and has no max-width of its own, so there is no `custom` here —
 * only the three widths that used to come from core alignment. It gets the attribute at all because
 * leaving one shipped block on `supports.align` would leave it rendering differently depending on
 * which theme is active, which is the thing ADR-021 exists to stop.
 *
 * Migrated here rather than inside `prepare()` for the same reason as the Row: the width has to be
 * known before the style map runs. Safe to run twice — every migration step is idempotent.
 */
$jumpblocks_input = Migrator::apply( 'jumpblocks/container', $attributes );
$jumpblocks_width = $jumpblocks_input['width'] ?? 'content';
$jumpblocks_sizes = Design::values( 'widths' );

if ( 'full' === $jumpblocks_width ) {
	unset( $jumpblocks_input['maxWidth'] );
} else {
	$jumpblocks_input['maxWidth'] = 'wide' === $jumpblocks_width
		? ( $jumpblocks_sizes['wide'] ?? null )
		: ( $jumpblocks_sizes['content'] ?? null );
}

if ( null === ( $jumpblocks_input['maxWidth'] ?? null ) ) {
	unset( $jumpblocks_input['maxWidth'] );
}

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/container', $jumpblocks_input, $jumpblocks_style_map );

// `data-width` gates the full-bleed rule the container shares with the Row.
$jumpblocks_extra = 'full' === $jumpblocks_width ? array( 'data-width' => 'full' ) : array();
if ( 'full' === $jumpblocks_width ) {
	Scrollbar::need();
}

$jumpblocks_allowed_tags = array( 'div', 'section', 'article', 'aside', 'header', 'footer', 'main' );
$jumpblocks_tag          = in_array( $jumpblocks_prepared['attributes']['tagName'] ?? 'div', $jumpblocks_allowed_tags, true )
	? $jumpblocks_prepared['attributes']['tagName']
	: 'div';

printf(
	'<%1$s %2$s>%3$s</%1$s>',
	esc_attr( $jumpblocks_tag ),
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
);
