<?php
/**
 * Accordion Pane render callback. ADR-031.
 *
 * Emits a real `<details>` / `<summary>`, which is the whole architecture of this block: the
 * browser supplies open/close, the keyboard, the ARIA and — through `name` — the "one open at a
 * time" behavior, so none of it is ours to re-derive or to ship a runtime for.
 *
 * **The content is reachable with no CSS and no JavaScript.** That is the property a
 * `<button aria-expanded>` accordion gives up: it hides panes in a stylesheet and depends on script
 * to reveal them, so a failed asset is a page with unreadable content. Here a failed asset is a page
 * that looks plain.
 *
 * Like `list-item`, a pane decides almost nothing. Every design setting lives on the accordion, so
 * this file has no style map and emits no instance CSS — which is what keeps a twelve-pane FAQ cheap.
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
 * The heading level is the parent's decision, and it is an accessibility decision rather than a
 * styling one — a screen reader user navigates a FAQ by heading, so a page of `div` titles is a page
 * with no structure to navigate. Allow-listed because it reaches a tag name.
 */
$jumpblocks_tag = $jumpblocks_context['jumpblocks/accordionTitleTag'] ?? 'h3';
if ( ! in_array( $jumpblocks_tag, array( 'div', 'h2', 'h3', 'h4', 'h5', 'h6' ), true ) ) {
	$jumpblocks_tag = 'h3';
}

/*
 * `<summary>` may contain heading content — the HTML spec allows phrasing content intermixed with
 * heading content — so the heading goes *inside* the summary rather than wrapping it. Wrapping a
 * `<summary>` in an `<h3>` is invalid and moves the disclosure semantics out of the heading.
 */
/*
 * **An instance class, so a pane can be hidden at a breakpoint.**
 *
 * No style map: every design setting still belongs to the parent, and a pane that hides nothing
 * emits no CSS. `prepare()` is here for `Styles\Visibility`, which needs a class to hang a
 * `display: none` on — and hiding a pane takes its trigger with it, because the trigger is inside
 * the `<details>` this renders rather than in a list the parent builds.
 */
$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/accordion-pane', $attributes, array() );

$jumpblocks_attributes = array(
	'class' => '' === $jumpblocks_prepared['class']
		? 'jb-accordion__pane'
		: 'jb-accordion__pane ' . $jumpblocks_prepared['class'],
);

/*
 * `name` is what makes the group exclusive, and it is the single reason this block ships no
 * JavaScript. Two `<details>` sharing a name behave as radio buttons do: opening one closes the
 * other, with no state for us to hold and nothing to fall out of sync.
 *
 * Keyed to the parent's `uniqueId` so two accordions on one page never collide.
 */
$jumpblocks_group = $jumpblocks_context['jumpblocks/accordionGroup'] ?? '';
if ( ! empty( $jumpblocks_context['jumpblocks/accordionExclusive'] ) && '' !== $jumpblocks_group ) {
	$jumpblocks_attributes['name'] = 'jb-acc-' . preg_replace( '/[^a-z0-9]/', '', (string) $jumpblocks_group );
}

/*
 * "Start with all panes collapsed" wins over a pane's own `initiallyOpen`.
 *
 * Resolved here rather than by clearing the pane attributes, so switching the parent toggle off
 * restores whatever each pane had chosen instead of having silently destroyed it — the same reason
 * the Row leaves a stored `maxWidth` in place when the width mode stops using it.
 */
if ( empty( $jumpblocks_context['jumpblocks/accordionStartCollapsed'] )
	&& ! empty( $attributes['initiallyOpen'] ) ) {
	$jumpblocks_attributes['open'] = 'open';
}

/*
 * The icon is drawn by the stylesheet from one span, not rendered per pane.
 *
 * Four glyphs that all animate on `[open]` — a chevron rotating, a plus closing into a minus — are
 * transforms of two pseudo-elements, and an SVG per pane would be markup repeated twelve times to
 * say what one CSS rule says once. The parent's `data-icon` gate picks which.
 */
$jumpblocks_icon = 'none' === ( $jumpblocks_context['jumpblocks/accordionIcon'] ?? 'chevron' )
	? ''
	: '<span class="jb-accordion__icon" aria-hidden="true"></span>';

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
	'<details %1$s><summary class="jb-accordion__trigger">%6$s<%2$s class="jb-accordion__title">%3$s</%2$s>%7$s%4$s</summary><div class="jb-accordion__content">%5$s</div></details>',
	Renderer::wrapper( '', $jumpblocks_attributes ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	esc_attr( $jumpblocks_tag ),
	wp_kses_post( (string) ( $attributes['title'] ?? '' ) ),
	$jumpblocks_icon, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Literal markup.
	$content, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
	$jumpblocks_title_icon['before'], // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Icons\Library's sanitized SVG.
	$jumpblocks_title_icon['after'] // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Icons\Library's sanitized SVG.
);
