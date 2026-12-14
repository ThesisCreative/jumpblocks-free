<?php
/**
 * Tab render callback. ADR-038.
 *
 * A tab is a `<details>` in an exclusive `name` group, exactly as an accordion pane is. The
 * difference between a tabs block and an accordion is entirely in the parent's stylesheet: the
 * summaries are placed in a grid row instead of stacked, and the disclosure content is placed in the
 * row beneath them. There is no second mechanism and no runtime.
 *
 * Measured in Chromium 151 before this was written, because the layout depends on behavior that is
 * not obvious from the spec:
 *
 * - `display: contents` on `<details>` alone does **not** hoist the pane into the parent grid —
 *   Chrome generates a `::details-content` box that becomes the grid item instead. Placing that
 *   generated box is what works.
 * - `checkVisibility()` confirms exactly one pane renders at a time; the closed ones keep a layout
 *   box under `content-visibility: hidden` but never paint, and the grid sizes to one pane.
 * - A fragment link into a closed tab opens it, so deep-linking to a tab is free.
 *
 * **The content is reachable with no CSS and no JavaScript**, which is the property ADR-031 chose
 * `<details>` for and the reason this block keeps it: a failed asset leaves a plain list of
 * openable sections, never a page with unreachable content.
 *
 * Like `accordion-pane` and `list-item`, a tab decides nothing about how it looks. Every design
 * setting lives on the parent, so this file has no style map and emits no instance CSS.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Icons\Library as Icons;

defined( 'ABSPATH' ) || exit;

$jumpblocks_context = $block->context;

/*
 * The heading level is the parent's decision and an accessibility one rather than a styling one: a
 * tab label is a navigable landmark for a screen reader user, and a page of `div` labels is a page
 * with no structure to navigate. Allow-listed because it reaches a tag name.
 */
$jumpblocks_tag = $jumpblocks_context['jumpblocks/tabsTitleTag'] ?? 'h3';
if ( ! in_array( $jumpblocks_tag, array( 'div', 'h2', 'h3', 'h4', 'h5', 'h6' ), true ) ) {
	$jumpblocks_tag = 'h3';
}

/*
 * **An instance class, so a pane can be hidden at a breakpoint.**
 *
 * No style map: every design setting still belongs to the parent, and a pane that hides nothing
 * emits no CSS. `prepare()` is here for `Styles\Visibility`, which needs a class to hang a
 * `display: none` on — and hiding a pane takes its trigger with it, because the trigger is inside
 * the `<details>` this renders rather than in a list the parent builds.
 */
$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/tab-pane', $attributes, array() );

$jumpblocks_attributes = array(
	'class' => '' === $jumpblocks_prepared['class']
		? 'jb-tabs__pane'
		: 'jb-tabs__pane ' . $jumpblocks_prepared['class'],
);

/*
 * `name` is what makes the group exclusive, and it is why this block ships no JavaScript. Two
 * `<details>` sharing a name behave as radio buttons do: opening one closes the others, with no
 * state to hold and nothing to fall out of sync.
 *
 * Unlike the accordion, where exclusivity is a designer's choice, tabs are exclusive by definition —
 * so there is no toggle and the name is always emitted. Keyed to the parent's `uniqueId` so two
 * tabs blocks on one page never collide.
 */
$jumpblocks_group = (string) ( $jumpblocks_context['jumpblocks/tabsGroup'] ?? '' );
if ( '' !== $jumpblocks_group ) {
	$jumpblocks_attributes['name'] = 'jb-tabs-' . preg_replace( '/[^a-z0-9]/', '', $jumpblocks_group );
}

// "None — all closed" wins over a pane's own `initiallyOpen`, as Accordion+'s does (disco tabs-01).
if ( empty( $jumpblocks_context['jumpblocks/tabsStartClosed'] ) && ! empty( $attributes['initiallyOpen'] ) ) {
	$jumpblocks_attributes['open'] = 'open';
}

/*
 * The pane's own title icon (QA 2026-11-20): before or after the title, in its color at its size.
 * The editor draws the same span (`shared/sections/titleIcon.js`).
 */
$jumpblocks_icon_at    = 'after' === ( $attributes['titleIconPosition'] ?? '' ) ? 'after' : 'before';
$jumpblocks_title_icon = array(
	'before' => '',
	'after'  => '',
);
if ( ! empty( $attributes['titleIcon'] ) ) {
	$jumpblocks_svg = Icons::render( (string) $attributes['titleIcon'] );
	if ( '' !== $jumpblocks_svg ) {
		$jumpblocks_title_icon[ $jumpblocks_icon_at ] = '<span class="jb-pane-icon" data-at="' . $jumpblocks_icon_at . '" aria-hidden="true">' . $jumpblocks_svg . '</span>';
	}
}

printf(
	'<details %1$s><summary class="jb-tabs__trigger">%5$s<%2$s class="jb-tabs__title">%3$s</%2$s>%6$s</summary><div class="jb-tabs__content">%4$s</div></details>',
	Renderer::wrapper( '', $jumpblocks_attributes ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	esc_attr( $jumpblocks_tag ),
	wp_kses_post( (string) ( $attributes['title'] ?? '' ) ),
	$content, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
	$jumpblocks_title_icon['before'], // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Icons\Library's sanitized SVG.
	$jumpblocks_title_icon['after'] // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Icons\Library's sanitized SVG.
);
