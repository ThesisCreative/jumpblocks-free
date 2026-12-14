<?php
/**
 * Button Group render callback. ADR-023.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Styles\Flow;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order, which is what keeps generated CSS
 * deterministic regardless of how the editor serialized the attributes.
 *
 * Everything here is arrangement. The Group has no Styles tab and emits no background, border or
 * shadow — a group that needs a surface nests inside a Row (ADR-023).
 */
$jumpblocks_style_map = array(
	'justifyContent'     => 'justify-content',
	'alignItems'         => 'align-items',
	'columnGap'          => 'column-gap',
	'rowGap'             => 'row-gap',
	'paddingBlockStart'  => 'padding-block-start',
	'paddingBlockEnd'    => 'padding-block-end',
	'paddingInlineStart' => 'padding-inline-start',
	'paddingInlineEnd'   => 'padding-inline-end',
	/*
	 * Margins travel as custom properties and are applied by `style.css` with `!important`, because
	 * a theme rule can out-specify an instance class and silently discard them — the List+ case,
	 * diagnosed in ADR-030. Kadence's `.single-content ul` is (0,1,1) against a single class; the
	 * equivalent rule for a `div` group is `.single-content > *` or any of a dozen shapes, and none
	 * of them are things we can out-specify by construction.
	 */
	'marginBlockStart'   => '--jb-buttons-margin-block-start',
	'marginBlockEnd'     => '--jb-buttons-margin-block-end',
	'marginInlineStart'  => '--jb-buttons-margin-inline-start',
	'marginInlineEnd'    => '--jb-buttons-margin-inline-end',
);

/*
 * `flex-direction` is built by `Styles\Flow` rather than mapped, because it is composed from two
 * attributes — direction and reverse — into a keyword no user ever stored. `Styles\Value`
 * allow-lists by shape and would have to be widened to pass it, so the keyword is built from two
 * closed sets instead. Same reasoning as the Row's grid template: narrow the boundary rather than
 * widen the validator.
 */
$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/buttons',
	$attributes,
	$jumpblocks_style_map,
	array(),
	static fn( string $selector, array $attrs ): string => Flow::css( $selector, $attrs )
);

$jumpblocks_extra = array( 'class' => 'jb-buttons-block' );

printf(
	'<div %1$s>%2$s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
);
