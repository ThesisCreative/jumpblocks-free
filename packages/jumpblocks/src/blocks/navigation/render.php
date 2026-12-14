<?php
/**
 * Navigation — one tree, two presentations.
 *
 * ## The claim this block exists to make
 *
 * Kadence ships two navigation trees, a desktop one and a tablet one, and so does its block-based
 * header. `core/navigation` ships one and reflows it, but its items accept only more navigation
 * items, so a mega menu is unreachable through it (verified against WordPress 7.1:
 * `core/navigation-link` and `core/navigation-submenu` both declare `allowedBlocks` of exactly
 * those two names).
 *
 * This renders **one** list and lets CSS present it as a bar or as a drawer. The markup a visitor
 * gets on a phone is the markup they get on a laptop; a menu item is authored once; and there is
 * no second landmark for axe to report as `landmark-unique`, which is the defect measured in the
 * two-tree header we are replacing.
 *
 * ## Where the items come from
 *
 * Either a `wp_navigation` post (`ref`) or this block's own inner blocks. The `ref` path mirrors
 * `core/navigation` deliberately — same post type, same publish-status check, same
 * `parse_blocks()` — so a menu is shared between our navigation and core's, and the Site Editor's
 * Navigation screen keeps working as the place a menu is edited. We are a second door onto core's
 * storage, never a fork of it.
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
use JumpBlocks\Runtime\Navigation;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property.
 *
 * Custom properties rather than real declarations, for the reason `Renderer::prepare()` documents
 * at length: the instance class lands on the `<nav>`, and every value here is consumed by an
 * element below it — the list, a link, a panel, the drawer. A descendant selector would exist on
 * the page and nowhere in the editor.
 */
$jumpblocks_style_map = array(
	/*
	 * The block's own margin, as a custom property applied with `!important` in `style.css`
	 * (ADR-030). Every parent block carries one so a designer can separate it from its neighbors
	 * without a spacer, and every one of them has to survive a theme that styles the content area.
	 */
	'marginBlockStart'            => '--jb-nav-margin-block-start',
	'marginBlockEnd'              => '--jb-nav-margin-block-end',

	'gap'                         => '--jb-nav-gap',
	'justifyContent'              => '--jb-nav-justify',

	'drawerWidth'                 => '--jb-nav-drawer-width',
	'drawerBackground'            => '--jb-nav-drawer-bg',
	'drawerItemColor'             => '--jb-nav-drawer-item-color',

	'itemColor'                   => '--jb-nav-item-color',
	'itemBackground'              => '--jb-nav-item-bg',
	'itemCurrentColor'            => '--jb-nav-item-current-color',
	'itemCurrentBackground'       => '--jb-nav-item-current-bg',
	'itemAncestorColor'           => '--jb-nav-item-ancestor-color',
	'itemOpenColor'               => '--jb-nav-item-open-color',
	'itemOpenBackground'          => '--jb-nav-item-open-bg',
	'indicatorColor'              => '--jb-nav-indicator-color',
	'indicatorHeight'             => '--jb-nav-indicator-height',
	'separatorColor'              => '--jb-nav-separator-color',
	'separatorWidth'              => '--jb-nav-separator-width',
	'badgeColor'                  => '--jb-nav-badge-color',
	'badgeBackground'             => '--jb-nav-badge-bg',
	'itemRadiusStartStart'        => '--jb-nav-item-radius-ss',
	'itemRadiusStartEnd'          => '--jb-nav-item-radius-se',
	'itemRadiusEndEnd'            => '--jb-nav-item-radius-ee',
	'itemRadiusEndStart'          => '--jb-nav-item-radius-es',
	'itemPaddingBlockStart'       => '--jb-nav-item-pad-bs',
	'itemPaddingBlockEnd'         => '--jb-nav-item-pad-be',
	'itemPaddingInlineStart'      => '--jb-nav-item-pad-is',
	'itemPaddingInlineEnd'        => '--jb-nav-item-pad-ie',

	'fontFamily'                  => '--jb-nav-font-family',
	'fontSize'                    => '--jb-nav-font-size',
	'fontWeight'                  => '--jb-nav-font-weight',
	'lineHeight'                  => '--jb-nav-line-height',
	'letterSpacing'               => '--jb-nav-letter-spacing',
	'textTransform'               => '--jb-nav-text-transform',

	'panelBackground'             => '--jb-nav-panel-bg',
	'panelTextColor'              => '--jb-nav-panel-color',
	'panelBorderColor'            => '--jb-nav-panel-border-color',
	'panelBorderBlockStartWidth'  => '--jb-nav-panel-border-bs',
	'panelBorderInlineEndWidth'   => '--jb-nav-panel-border-ie',
	'panelBorderBlockEndWidth'    => '--jb-nav-panel-border-be',
	'panelBorderInlineStartWidth' => '--jb-nav-panel-border-is',
	'panelBorderStyle'            => '--jb-nav-panel-border-style',
	'panelRadiusStartStart'       => '--jb-nav-panel-radius-ss',
	'panelRadiusStartEnd'         => '--jb-nav-panel-radius-se',
	'panelRadiusEndEnd'           => '--jb-nav-panel-radius-ee',
	'panelRadiusEndStart'         => '--jb-nav-panel-radius-es',
	'panelPaddingBlockStart'      => '--jb-nav-panel-pad-bs',
	'panelPaddingInlineEnd'       => '--jb-nav-panel-pad-ie',
	'panelPaddingBlockEnd'        => '--jb-nav-panel-pad-be',
	'panelPaddingInlineStart'     => '--jb-nav-panel-pad-is',

	/*
	 * The panel's own items, separate from the bar's (2026-11-14). Type and the description apply
	 * wherever a panel is; the item box, the shadow and the width apply only while the menu is a bar,
	 * because the drawer already restyles every panel as an indented list (`style.css`).
	 */
	'panelItemFontFamily'         => '--jb-nav-panel-item-font-family',
	'panelItemFontSize'           => '--jb-nav-panel-item-font-size',
	'panelItemFontWeight'         => '--jb-nav-panel-item-font-weight',
	'panelItemLineHeight'         => '--jb-nav-panel-item-line-height',
	'panelDescriptionColor'       => '--jb-nav-panel-description-color',
	'panelDescriptionFontSize'    => '--jb-nav-panel-description-size',
	'panelItemPaddingBlockStart'  => '--jb-nav-panel-item-pad-bs',
	'panelItemPaddingInlineEnd'   => '--jb-nav-panel-item-pad-ie',
	'panelItemPaddingBlockEnd'    => '--jb-nav-panel-item-pad-be',
	'panelItemPaddingInlineStart' => '--jb-nav-panel-item-pad-is',
	'panelItemRadiusStartStart'   => '--jb-nav-panel-item-radius-ss',
	'panelItemRadiusStartEnd'     => '--jb-nav-panel-item-radius-se',
	'panelItemRadiusEndEnd'       => '--jb-nav-panel-item-radius-ee',
	'panelItemRadiusEndStart'     => '--jb-nav-panel-item-radius-es',
	'panelItemBackground'         => '--jb-nav-panel-item-bg',
	'panelItemHoverBackground'    => '--jb-nav-panel-item-hover-bg',
	'panelItemColor'              => '--jb-nav-panel-item-color',
	'panelShadowX'                => '--jb-nav-panel-shadow-x',
	'panelShadowY'                => '--jb-nav-panel-shadow-y',
	'panelShadowBlur'             => '--jb-nav-panel-shadow-blur',
	'panelShadowSpread'           => '--jb-nav-panel-shadow-spread',
	'panelShadowColor'            => '--jb-nav-panel-shadow-color',
	'panelWidth'                  => '--jb-nav-panel-width',
);

/**
 * Where a hover lands.
 *
 * The instance class is on the `<nav>`, so the default state suffix produces
 * `.jb-navigation-abc123:hover` — one rule that fires when the pointer is anywhere in the bar and
 * repaints **every** item, because the custom property is redefined on their shared ancestor and
 * inherited by all of them. Hovering "Services" turned the whole menu orange.
 *
 * Scoped to the link instead, which is the element a person is actually pointing at. The property
 * is then set on that one element and beats what it inherits.
 *
 * Every state-enveloped attribute on this block — `itemColor`, `itemBackground`, `panelItemColor`
 * and `drawerItemColor` — is a link property, so there is nothing this scope leaves behind. `itemCurrentColor` and `itemOpenColor`
 * are deliberately not state-enveloped (see `panels.js`) and are unaffected.
 *
 * `:focus-visible` rather than `:focus`, for the reason `Renderer::STATE_SELECTORS` gives.
 *
 * @var array<string, string>
 */
/*
 * ## And the split caret is a sibling of the link, not the link
 *
 * A parent item that is also a real page renders as an `<a class="jb-nav__link">` plus a separate
 * `<button class="jb-nav__disclosure jb-nav__disclosure--split">` — and that button carries **no**
 * `jb-nav__link` class. So `.jb-nav__link:focus-visible` missed it, and an author's hover and focus
 * colors reached every item in the menu except the caret of every parent that has a page of its own,
 * which on a real site is most of them. Found auditing the menu design against what the block does
 * (`docs/validation/menu-design-audit.md`); it is the fourth instance in this project of a setting
 * reaching one surface of two.
 *
 * `:is()` rather than a comma, because the suffix is *concatenated* onto the instance selector — a
 * top-level comma would leave the second half of the pair unscoped and repaint every menu on the
 * page. `:is()` takes the specificity of its most specific argument, and both are classes, so
 * nothing about the cascade changes.
 */
$jumpblocks_states = array(
	'hover' => ' :is( .jb-nav__link, .jb-nav__disclosure--split ):hover',
	'focus' => ' :is( .jb-nav__link, .jb-nav__disclosure--split ):focus-visible',
);

$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/navigation',
	$attributes,
	$jumpblocks_style_map,
	array(),
	null,
	$jumpblocks_states
);
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/*
 * The items. A `ref` wins over inner blocks when it resolves, and falls back to them when it does
 * not — a menu that was deleted or unpublished should degrade to whatever the block itself holds,
 * not to an empty `<nav>` the author cannot see is empty.
 */
$jumpblocks_items = Menu::items_from_ref( $jumpblocks_attrs['ref'] ?? null, $block->context ?? array() );
if ( null === $jumpblocks_items ) {
	$jumpblocks_items = $content;
}

if ( '' === trim( $jumpblocks_items ) ) {
	return;
}

/*
 * Split around a centered logo (Header+ `splitMenu`, 2026-11-23): one menu, drawn as two lists in
 * this one `<nav>`, its first half before the logo and the rest after. The header's grid places each
 * half beside the logo; folded, the two stack in the drawer and read as one list. `splitAfter` sets
 * where (0, or unset, is the middle, the extra item going first).
 */
$jumpblocks_ctx   = $block->context ?? array();
$jumpblocks_split = 'center' === ( $jumpblocks_ctx['jumpblocks/headerLogoPosition'] ?? '' ) && ! empty( $jumpblocks_ctx['jumpblocks/headerSplitMenu'] );
$jumpblocks_lists = null;
if ( $jumpblocks_split ) {
	$jumpblocks_halves = Menu::split_items( $jumpblocks_items, (int) ( $jumpblocks_ctx['jumpblocks/headerSplitAfter'] ?? 0 ) );
	if ( null !== $jumpblocks_halves ) {
		$jumpblocks_lists = $jumpblocks_halves;
	}
}

/*
 * Allow-listed rather than interpolated. `block.json` has no `enum` here and would not be a
 * security boundary if it did — editor-side validation never reaches a value that arrived from
 * stored content, and these land in HTML attributes that select CSS rules.
 */
/*
 * ## A navigation inside a header does not collapse on its own
 *
 * Measured before this existed: a header collapsing at mobile, with a navigation collapsing at
 * mobile inside its drawer, rendered **two burgers and a drawer inside a drawer** — both toggles
 * visible at 390px and the nav's list `position: fixed` on top of the header's. That is the most
 * likely thing anyone would build, and it was the default.
 *
 * So `inherit` is the default, and it means *the header owns the reflow*. It is the same rule as
 * the one tree, one level up: whatever a header does to its contents, it does once.
 *
 * A standalone navigation — in a footer, in page content, anywhere with no header above it — sees
 * no context and falls back to `mobile`, which is what it would have done before. An author who
 * genuinely wants a nested drawer sets a breakpoint explicitly and gets one.
 */
$jumpblocks_collapse = $jumpblocks_attrs['collapseAt'] ?? 'inherit';

if ( 'inherit' === $jumpblocks_collapse ) {
	/*
	 * Every value a header can hold, `fit` included.
	 *
	 * The list is "is there a header above me at all", not "which widths does it collapse at" — a
	 * header set to `never` still owns the decision, which is why it was here from the start. When
	 * `fit` was added to the header this list was not updated, and the consequence was the two-burger
	 * bug ADR-060 exists to prevent: the menu concluded no header was present, took `mobile` for
	 * itself, and set up its own drawer inside the header's.
	 */
	$jumpblocks_in_header = in_array(
		$block->context['jumpblocks/headerCollapseAt'] ?? null,
		array( 'never', 'tablet', 'mobile', 'fit', 'always' ),
		true
	);

	$jumpblocks_collapse = $jumpblocks_in_header ? 'never' : 'mobile';
}

/*
 * `fit` is the fourth value and the only one that is not a breakpoint: the bar becomes a drawer when
 * it no longer fits on one line, which is what the menu design brief asks for and what a breakpoint
 * can only approximate. It emits **no media query at all** — see `style.css` and ADR-070 for why the
 * absence is deliberate rather than an omission.
 */
if ( ! in_array( $jumpblocks_collapse, array( 'never', 'tablet', 'mobile', 'fit' ), true ) ) {
	$jumpblocks_collapse = 'mobile';
}

$jumpblocks_side = 'left' === ( $jumpblocks_attrs['drawerSide'] ?? 'right' ) ? 'left' : 'right';
$jumpblocks_open = 'hover' === ( $jumpblocks_attrs['submenuOpenOn'] ?? 'click' ) ? 'hover' : 'click';

/*
 * How a third level opens: beside its parent row, or inline inside the panel it is already in.
 *
 * Both shapes are in the design — a flyout on a wide screen, inline at around 900px, because a
 * flyout near the right edge has nowhere to go. This makes it an author's choice as well as a width,
 * because a menu whose third levels sit near the edge of the bar wants inline everywhere.
 *
 * Allow-listed rather than interpolated, like every other value here that selects a CSS rule. In the
 * drawer it is always inline whatever this says, because a flyout needs somewhere to fly to.
 */
$jumpblocks_nested = 'inline' === ( $jumpblocks_attrs['nestedPanels'] ?? 'flyout' ) ? 'inline' : 'flyout';

/*
 * One id per instance, derived from `uniqueId` so it is stable across renders — `aria-controls`
 * has to point at something, and a random id would change on every request and break nothing
 * visibly while breaking the toggle for every assistive technology.
 */
$jumpblocks_id = 'jb-nav-' . ( is_string( $jumpblocks_attrs['uniqueId'] ?? null ) ? $jumpblocks_attrs['uniqueId'] : 'x' );

/*
 * `aria-label` on the landmark, resolved in three steps: what the author typed, then the saved
 * menu's own title, then "Main".
 *
 * A page can hold more than one navigation — a header and a footer is the ordinary case — and two
 * landmarks with the same accessible name is an axe `landmark-unique` failure. The middle step is
 * what keeps the ordinary case correct without anyone being told the rule exists: two navigations
 * pointing at two saved menus are named after those menus. Two navigations holding their *own*
 * items still collide, and the inspector says so, because a block has no honest name to give
 * content it stores anonymously.
 */
$jumpblocks_label = trim( (string) ( $jumpblocks_attrs['label'] ?? '' ) );
if ( '' === $jumpblocks_label ) {
	$jumpblocks_label = Menu::title_from_ref( $jumpblocks_attrs['ref'] ?? null );
}
if ( '' === $jumpblocks_label ) {
	$jumpblocks_label = __( 'Main', 'jumpblocks' );
}

/*
 * How a submenu arrives. `none` is the default and the absence of the whole mechanism.
 *
 * Validated against the list rather than passed through, because the value reaches a CSS attribute
 * selector: an unknown name would simply match no rule, which is a silent no-op rather than an
 * honest one, and a stored value nobody can see is how a setting comes to look broken.
 */
$jumpblocks_motion = in_array( $jumpblocks_attrs['submenuMotion'] ?? '', array( 'fade', 'slide', 'zoom' ), true )
	? $jumpblocks_attrs['submenuMotion']
	: 'none';

/*
 * Two gates, so the defaults stay exactly what they were until a designer sets something.
 *
 * `data-jb-panel-items`: a panel item becomes a box (its padding, corners and backgrounds move from
 * the link to the whole item, so a title and its description share one hover). Set only when one of
 * those values is, because the box replaces the link's own padding inside a panel.
 *
 * `data-jb-panel-description`: a description color was chosen, so it is shown at full strength
 * rather than at the default `opacity: 0.75`.
 */
$jumpblocks_gates = array();
foreach ( array(
	'panelItemPaddingBlockStart',
	'panelItemPaddingInlineEnd',
	'panelItemPaddingBlockEnd',
	'panelItemPaddingInlineStart',
	'panelItemRadiusStartStart',
	'panelItemRadiusStartEnd',
	'panelItemRadiusEndEnd',
	'panelItemRadiusEndStart',
	'panelItemBackground',
	'panelItemHoverBackground',
) as $jumpblocks_key ) {
	if ( isset( $jumpblocks_attrs[ $jumpblocks_key ] ) && '' !== $jumpblocks_attrs[ $jumpblocks_key ] ) {
		$jumpblocks_gates['data-jb-panel-items'] = '';
		break;
	}
}
if ( ! empty( $jumpblocks_attrs['panelDescriptionColor'] ) ) {
	$jumpblocks_gates['data-jb-panel-description'] = '';
}

/*
 * Link colors for the panels and the drawer (client pilot, 2026-11-19). Links take the bar's
 * `itemColor` everywhere, so a light item color for a dark bar painted white links on a white panel
 * and a white drawer. Each gate is present only when its color is set, so a menu that sets neither
 * is unchanged.
 */
if ( ! empty( $jumpblocks_attrs['panelItemColor'] ) ) {
	$jumpblocks_gates['data-jb-panel-item-color'] = '';
}
if ( ! empty( $jumpblocks_attrs['drawerItemColor'] ) ) {
	$jumpblocks_gates['data-jb-drawer-item-color'] = '';
}

/*
 * Sub-menus in the drawer: collapsed behind a caret (the default), or listed open (2026-11-14). The
 * bar is unaffected either way; this is read only while `--jb-nav-collapsed` is 1.
 */
// Where the separator draws (F58): the bar, the drawer, or both when unset.
if ( in_array( $jumpblocks_attrs['separatorScope'] ?? '', array( 'bar', 'drawer' ), true ) ) {
	$jumpblocks_gates['data-jb-separators'] = $jumpblocks_attrs['separatorScope'];
}

if ( 'expanded' === ( $jumpblocks_attrs['drawerSubmenus'] ?? '' ) ) {
	$jumpblocks_gates['data-jb-drawer-submenus'] = 'expanded';
}

// Sub-item icons draw in, one after another, when the drawer opens (ADR-102).
if ( true === ( $jumpblocks_attrs['drawerIconsDraw'] ?? false ) ) {
	$jumpblocks_gates['data-jb-draw-icons'] = '';
}

Navigation::need();

// One list, or two halves around a centered logo (above). The id stays on the first, which the
// drawer's toggle names in `aria-controls`.
$jumpblocks_list_html = null === $jumpblocks_lists
	? '<ul class="jb-nav__list" id="' . esc_attr( $jumpblocks_id ) . '">' . $jumpblocks_items . '</ul>'
	: '<ul class="jb-nav__list" id="' . esc_attr( $jumpblocks_id ) . '" data-jb-half="start">' . $jumpblocks_lists[0] . '</ul>'
		. '<ul class="jb-nav__list" data-jb-half="end">' . $jumpblocks_lists[1] . '</ul>';

printf(
	'<nav %1$s aria-label="%2$s" data-jb-collapse="%3$s" data-jb-side="%4$s" data-jb-open="%5$s"'
		. ' data-jb-nested="%9$s" data-submenu-motion="%10$s">'
		. '<button class="jb-nav__toggle" type="button" aria-expanded="false" aria-controls="%6$s">'
			. '<span class="jb-nav__toggle-bar" aria-hidden="true"></span>'
			. '<span class="screen-reader-text">%7$s</span>'
		. '</button>'
		. '%8$s'
	. '</nav>',
	Renderer::wrapper_for( $jumpblocks_prepared, array( 'class' => 'jb-nav' ) + $jumpblocks_gates ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	esc_attr( $jumpblocks_label ),
	esc_attr( $jumpblocks_collapse ),
	esc_attr( $jumpblocks_side ),
	esc_attr( $jumpblocks_open ),
	esc_attr( $jumpblocks_id ),
	esc_html__( 'Menu', 'jumpblocks' ),
	$jumpblocks_list_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above: inner blocks already rendered and escaped, the id escaped.
	esc_attr( $jumpblocks_nested ),
	esc_attr( $jumpblocks_motion )
);
