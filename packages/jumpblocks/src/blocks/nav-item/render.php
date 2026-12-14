<?php
/**
 * One menu item: a link, or a disclosure whose panel holds any blocks.
 *
 * The second shape is the entire reason this block exists rather than `core/navigation-link`,
 * which accepts only more navigation links and so cannot express a mega menu.
 *
 * ## A disclosure, not a menubar
 *
 * No `role="menubar"`, no `role="menuitem"`, no roving tabindex. The ARIA menu pattern describes
 * an *application* menu and brings keyboard expectations a website navigation does not meet; the
 * APG's own guidance is that site navigation is a set of links and disclosures, and that is what a
 * screen reader user expects from a website. Arrow keys are offered by the runtime as an addition
 * to Tab, never as a replacement for it.
 *
 * ## Why the panel element is chosen rather than fixed
 *
 * A submenu of links is a `<ul>` of `<li>`s; a mega menu is arbitrary blocks. Emitting `<div>` for
 * both would put `<li>` children directly inside a `<div>`, and emitting `<ul>` for both would put
 * a Row inside a list with no `<li>` around it. Both are invalid, and invalid list markup is the
 * kind that assistive technology reports wrongly rather than ignores — a screen reader announces
 * "list, 0 items". So the children decide: all menu items means a list, anything else means a
 * panel.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Menu;
use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Icons\Library as Icons;

defined( 'ABSPATH' ) || exit;

/*
 * No style map. Every design value belongs to the navigation, which is what lets a twelve-item
 * menu emit one rule set rather than twelve — the same split the accordion makes between itself
 * and its panes. `prepare()` is still called for migration, visibility and the motion markers.
 */
$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/nav-item',
	$attributes,
	/*
	 * The one per-item design value: an icon's color. Five items in five brand colors is the case
	 * that asked for it (client site, 2026-11-14), so it cannot live on the navigation.
	 */
	array( 'iconColor' => '--jb-nav-icon-color' )
);
$jumpblocks_attrs = $jumpblocks_prepared['attributes'];

$jumpblocks_label = trim( (string) ( $jumpblocks_attrs['label'] ?? '' ) );
if ( '' === $jumpblocks_label ) {
	return;
}

$jumpblocks_url = trim( (string) ( $jumpblocks_attrs['url'] ?? '' ) );

/*
 * Is this item the page being looked at?
 *
 * Compared by **id**, not by URL — which is why `kind` and `id` have been stored since the block
 * shipped even though nothing read them until now. A URL comparison has to survive permalinks with
 * and without a trailing slash, `http` against `https`, `www` against bare, and the home page
 * being reachable at two addresses; an id comparison has none of those failure modes.
 *
 * `aria-current="page"` is the half that matters most and the half nobody sees: without it a
 * screen reader user has no way at all to tell where they are in a menu. The class is for the
 * designer; the attribute is the feature.
 */
$jumpblocks_current = false;
if ( is_singular() && ! empty( $jumpblocks_attrs['id'] ) ) {
	$jumpblocks_current = (int) get_queried_object_id() === (int) $jumpblocks_attrs['id'];
}

/*
 * The inner blocks, needed here rather than further down because the ancestor test reads them.
 */
$jumpblocks_content = trim( $content );

/*
 * Is the page being looked at *inside* this item?
 *
 * A distinct state from `is-current`, and the menu design brief is emphatic that they must not look
 * alike: a bar or fill means "you are here", a dot means "you are inside here". On a page three
 * levels down, both the top-level item and the second-level one want to say so.
 *
 * **Two tests, because either alone leaves a real menu wrong** (decided 2026-09-23 against the menu
 * design audit):
 *
 * 1. **The page hierarchy.** `get_post_ancestors()` on the queried object, checked for this item's
 *    id. This is the case a generated page list produces and the one most people mean.
 * 2. **The panel.** Whether a descendant of this item already rendered itself as current. Inner
 *    blocks render before their parent, so by the time this file runs `$content` is finished markup
 *    and carrying `aria-current="page"` is proof that something inside it is the current page.
 *
 * The second is what makes a hand-picked mega panel work. A designer's Shop panel links to pages
 * that are not children of Shop — frequently Shop is not even a page — and hierarchy alone says
 * nothing about it. It is also depth-independent for free: a third-level item marks itself, its
 * parent sees the marked child, and the top level sees the marked parent.
 *
 * The limit, stated rather than discovered later: only a `jumpblocks/nav-item` emits
 * `aria-current`, so a panel whose links are Text blocks gets no ancestor state from test 2. That is
 * the right boundary — the attribute is what a screen reader reads, and a Text block's link has no
 * business claiming to be a menu item.
 */
$jumpblocks_ancestor = false;
if ( ! $jumpblocks_current ) {
	$jumpblocks_queried = (int) get_queried_object_id();

	if ( is_singular() && $jumpblocks_queried && ! empty( $jumpblocks_attrs['id'] ) ) {
		$jumpblocks_ancestor = in_array(
			(int) $jumpblocks_attrs['id'],
			array_map( 'intval', get_post_ancestors( $jumpblocks_queried ) ),
			true
		);
	}

	if ( ! $jumpblocks_ancestor ) {
		$jumpblocks_ancestor = str_contains( $jumpblocks_content, 'aria-current="page"' );
	}
}

/*
 * The label, a badge and a description — what the design brief calls the reason we own this block.
 *
 * `core/navigation-link` has a label and nothing else, so "Pricing · New" or a line of explanatory
 * text under a mega-menu heading is unreachable through it. Both are plain text rather than rich
 * text on purpose: a menu item is a label, and markup inside one is the thing `render.php` escapes
 * away, so offering formatting would be a control that silently does nothing.
 */
$jumpblocks_badge       = trim( (string) ( $jumpblocks_attrs['badge'] ?? '' ) );
$jumpblocks_description = trim( (string) ( $jumpblocks_attrs['description'] ?? '' ) );

/*
 * The badge goes **inside** the link and the description after it.
 *
 * A badge outside the link would be a word about the item that is not part of the item — visually
 * attached and, to anyone navigating by link, absent. The description stays outside because it is
 * a sentence, and a link whose accessible name is a whole sentence is a link nobody can scan.
 */
$jumpblocks_label_html = esc_html( $jumpblocks_label );

/*
 * An icon, before the label and inside the link, so it is part of the thing being clicked.
 * Decorative: the label already says what the item is, so the icon is `aria-hidden` and adds nothing
 * to the link's name. An unknown name renders nothing, as everywhere else.
 */
$jumpblocks_icon = Icons::render( $jumpblocks_attrs['iconName'] ?? null, '', array( 'class' => 'jb-icon' ) );
if ( '' !== $jumpblocks_icon ) {
	$jumpblocks_label_html = '<span class="jb-nav__icon">' . $jumpblocks_icon . '</span>' . $jumpblocks_label_html;
}
if ( '' !== $jumpblocks_badge ) {
	$jumpblocks_label_html .= sprintf(
		'<span class="jb-nav__badge">%s</span>',
		esc_html( $jumpblocks_badge )
	);
}

$jumpblocks_description_html = '' === $jumpblocks_description
	? ''
	: sprintf( '<span class="jb-nav__description">%s</span>', esc_html( $jumpblocks_description ) );

$jumpblocks_item_class = 'jb-nav__item' . ( $jumpblocks_current ? ' is-current' : '' );
if ( $jumpblocks_ancestor ) {
	$jumpblocks_item_class .= ' is-ancestor';
}
if ( '' !== $jumpblocks_description ) {
	$jumpblocks_item_class .= ' has-description';
}
$jumpblocks_aria  = $jumpblocks_current ? ' aria-current="page"' : '';
$jumpblocks_panel = '' !== $jumpblocks_content;

/*
 * A link with no destination is a link to nowhere, and `href="#"` is worse than none: it is
 * focusable, announced as a link, and takes the visitor to the top of the page. An item with
 * neither a URL nor children renders as plain text instead, which is honest about what it is.
 */
if ( ! $jumpblocks_panel && '' === $jumpblocks_url ) {
	printf(
		'<li %1$s><span class="jb-nav__link jb-nav__link--plain">%2$s</span>%3$s</li>',
		Renderer::wrapper( $jumpblocks_prepared['class'], array( 'class' => $jumpblocks_item_class ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
		$jumpblocks_label_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above from esc_html() parts.
		$jumpblocks_description_html // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above from esc_html().
	);
	return;
}

if ( ! $jumpblocks_panel ) {
	printf(
		'<li %1$s><a class="jb-nav__link" href="%2$s"%3$s%4$s%6$s>%5$s</a>%7$s</li>',
		Renderer::wrapper( $jumpblocks_prepared['class'], array( 'class' => $jumpblocks_item_class ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
		esc_url( $jumpblocks_url ),
		empty( $jumpblocks_attrs['newTab'] ) ? '' : ' target="_blank"',
		Menu::rel_attribute( $jumpblocks_attrs ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Menu::rel_attribute() returns a complete attribute built from an allow-list and escaped with esc_attr().
		$jumpblocks_label_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above from esc_html() parts.
		$jumpblocks_aria, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- A literal, chosen by a boolean.
		$jumpblocks_description_html // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above from esc_html().
	);
	return;
}

/*
 * Are the children menu items, or are they a mega menu? Asked of the parsed blocks rather than of
 * the rendered string, because a child that renders to nothing — a hidden item, an item with no
 * label — must not change the element the surviving children sit in.
 */
$jumpblocks_all_items = true;
foreach ( $block->inner_blocks as $jumpblocks_child ) {
	if ( 'jumpblocks/nav-item' !== $jumpblocks_child->name ) {
		$jumpblocks_all_items = false;
		break;
	}
}

$jumpblocks_id = 'jb-nav-panel-' . ( is_string( $jumpblocks_attrs['uniqueId'] ?? null ) ? $jumpblocks_attrs['uniqueId'] : 'x' );

/*
 * The trigger is a `<button>` when the item has no destination of its own, and an `<a>` plus a
 * separate toggle button when it does.
 *
 * The one-element version is what most menus want and is what a keyboard user finds simplest. But
 * a parent item that is *also* a real page — "Services", with a Services page — cannot be a button
 * without losing the page, and cannot be a link alone without losing the submenu on touch, where
 * there is no hover. Two elements is the only shape that keeps both, and it is what the APG's
 * disclosure navigation example does for the same reason.
 */
$jumpblocks_wrapper = Renderer::wrapper( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_prepared['class'],
	// `extra` carries what another feature asks for: JumpBlocks Pro's panel width (ADR-091).
	array( 'class' => $jumpblocks_item_class . ' has-panel' ) + $jumpblocks_prepared['extra']
);

$jumpblocks_open_tag  = $jumpblocks_all_items ? '<ul class="jb-nav__panel jb-nav__submenu"' : '<div class="jb-nav__panel"';
$jumpblocks_close_tag = $jumpblocks_all_items ? '</ul>' : '</div>';

if ( '' === $jumpblocks_url ) {
	printf(
		'<li %1$s><button class="jb-nav__link jb-nav__disclosure" type="button" aria-expanded="false" aria-controls="%2$s">%3$s</button>%7$s%4$s id="%2$s" hidden>%5$s%6$s</li>',
		$jumpblocks_wrapper, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built by Renderer::wrapper().
		esc_attr( $jumpblocks_id ),
		$jumpblocks_label_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above from esc_html() parts.
		$jumpblocks_open_tag, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- One of two literals above.
		$jumpblocks_content, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
		$jumpblocks_close_tag, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- One of two literals above.
		$jumpblocks_description_html // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above from esc_html().
	);
	return;
}

/*
 * Note `%11$s` and `%12$s`.
 *
 * They were missing. This branch passed twelve arguments to a format string that referenced ten, and
 * `printf` discards the extras without a word — so a parent item that is *also* a real page rendered
 * with **no `aria-current`** and **no description**, while the other two branches emitted both. The
 * styling still worked, because `is-current` is a class on the `<li>` and that was applied.
 *
 * It survived because no fixture had ever taken this branch: every demo and every guard gave parent
 * items no url, which produces the `<button>` above instead. Building the menu against thirty-one
 * real pages is what rendered it for the first time.
 */
printf(
	'<li %1$s><a class="jb-nav__link" href="%2$s"%3$s%4$s%11$s>%5$s</a>'
		. '<button class="jb-nav__disclosure jb-nav__disclosure--split" type="button" aria-expanded="false" aria-controls="%6$s">'
			. '<span class="screen-reader-text">%7$s</span>'
		. '</button>'
		. '%12$s'
		. '%8$s id="%6$s" hidden>%9$s%10$s</li>',
	$jumpblocks_wrapper, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built by Renderer::wrapper().
	esc_url( $jumpblocks_url ),
	empty( $jumpblocks_attrs['newTab'] ) ? '' : ' target="_blank"',
	Menu::rel_attribute( $jumpblocks_attrs ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Menu::rel_attribute() returns a complete attribute built from an allow-list and escaped with esc_attr().
	$jumpblocks_label_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above from esc_html() parts.
	esc_attr( $jumpblocks_id ),
	/* translators: %s: the menu item's label. */
	esc_html( sprintf( __( 'Show submenu for %s', 'jumpblocks' ), $jumpblocks_label ) ),
	$jumpblocks_open_tag, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- One of two literals above.
	$jumpblocks_content, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
	$jumpblocks_close_tag, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- One of two literals above.
	$jumpblocks_aria, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- A literal, chosen by a boolean.
	$jumpblocks_description_html // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above from esc_html().
);
