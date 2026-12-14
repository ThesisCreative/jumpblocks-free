<?php
/**
 * List Item+ render callback. ADR-028.
 *
 * An item draws two things and decides neither: the marker its parent specified, and its own text.
 * Every design setting lives on the list, so this file has no style map and emits no instance CSS —
 * which is why an item costs nothing on a page with fifty of them.
 *
 * **The icon marker is a real element, not a CSS mask.** A mask would mean inlining an SVG as a
 * data URI inside generated CSS, hand-escaping it past `Styles\Value`, and building a second icon
 * pipeline beside the one Text+ and Button+ already use. Instead the parent publishes the
 * marker through **core's block context** — infrastructure Principle 2 says to build on — and the
 * item renders the same `Icons::render()` output every other block does, colored and sized by the
 * same `--jb-icon-*` properties.
 *
 * Bullets and numerals need no element: those are drawn by `::before` or by the native marker, so
 * an item that is not icon-marked emits exactly one span.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup — a nested list, when there is one.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Icons\Library as Icons;

defined( 'ABSPATH' ) || exit;

/*
 * **An instance class, and it is the one thing this block generates.**
 *
 * Every design setting still lives on the list — there is no style map here and an item that hides
 * nothing emits no CSS at all, so a fifty-item list stays as cheap as the note above promises. What
 * `prepare()` adds is `Styles\Visibility`, which needs a class of its own to hang a `display: none`
 * on. An item that *does* hide pays for one media query; every other item pays nothing.
 */
$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/list-item', $attributes, array() );
$jumpblocks_class    = '' === $jumpblocks_prepared['class']
	? 'jb-list__item'
	: 'jb-list__item ' . $jumpblocks_prepared['class'];

$jumpblocks_marker = '';

/*
 * Only when the parent says icon. Reading the context rather than an attribute of our own is what
 * keeps "every setting lives on the list" true — an item has no marker of its own to disagree with.
 */
if ( 'icon' === ( $block->context['jumpblocks/listMarker'] ?? '' )
	&& 'ordered' !== ( $block->context['jumpblocks/listType'] ?? 'unordered' ) ) {

	/*
	 * Decorative, always. The marker repeats on every item and says nothing the text does not — a
	 * screen reader announcing "check, check, check" down a list is noise, and the list structure
	 * already conveys that these are items. An empty title makes `Icons::render()` emit
	 * `aria-hidden`, which is the contract it documents.
	 */
	$jumpblocks_icon = Icons::render( $block->context['jumpblocks/listIcon'] ?? null, '', array( 'class' => 'jb-icon' ) );

	if ( '' !== $jumpblocks_icon ) {
		$jumpblocks_marker = sprintf(
			'<span class="jb-list__marker" aria-hidden="true">%s</span>',
			$jumpblocks_icon
		);
	}
}

/*
 * What other features add to the wrapper: JumpBlocks Pro's motion marker (a List's "children in
 * sequence", ADR-101) and anything else `jumpblocks_wrapper_attributes` supplies. The item writes its
 * own `<li>` rather than calling `get_block_wrapper_attributes()`, so it has to pass these through
 * itself; until 2026-11-14 it did not, and an animated item rendered with no marker at all.
 */
$jumpblocks_extra = '';
foreach ( (array) ( $jumpblocks_prepared['extra'] ?? array() ) as $jumpblocks_name => $jumpblocks_value ) {
	if ( 'class' === $jumpblocks_name || ! is_string( $jumpblocks_name ) || ! preg_match( '/^[a-z][a-z0-9-]*$/', $jumpblocks_name ) ) {
		continue;
	}
	$jumpblocks_extra .= sprintf( ' %s="%s"', $jumpblocks_name, esc_attr( (string) $jumpblocks_value ) );
}

printf(
	'<li class="%4$s"%5$s>%1$s<span class="jb-list__text">%2$s</span>%3$s</li>',
	$jumpblocks_marker, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Icons::render() escapes.
	wp_kses_post( (string) ( $attributes['content'] ?? '' ) ),
	\JumpBlocks\Schema\Fallback::children( $content, $block ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped; the saved fallback around them is dropped (ADR-139).
	esc_attr( $jumpblocks_class ),
	$jumpblocks_extra // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Names checked against a pattern above, values escaped with esc_attr().
);
