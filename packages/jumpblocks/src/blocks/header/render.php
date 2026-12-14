<?php
/**
 * The site header — one row, reflowed into a drawer, with sticky and transparent states.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Drawer;
use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Migrations\Migrator;
use JumpBlocks\Runtime\Header;
use JumpBlocks\Settings\Design;

defined( 'ABSPATH' ) || exit;

/*
 * ## What this block is for
 *
 * `jumpblocks/navigation` handles a menu becoming a drawer. This handles the *header* becoming
 * one: a logo that stays in the bar while everything else slides away, a bar that sticks and
 * changes color when it does, and a bar that starts transparent over a hero and resolves as the
 * visitor scrolls. Those three are the whole of what a Kadence header does that core's cannot
 * (`docs/validation/kadence-chrome.md`), minus the composition surface we deliberately do not
 * reproduce.
 *
 * ## It renders a `<div>`, not a `<header>`
 *
 * A `<header>` at the top of a document is a **banner** landmark, and a header template part
 * already is one — core renders `<header class="wp-block-template-part">` around anything in the
 * `header` area. A second `<header>` inside it produced three axe violations at once on the first
 * realistic menu built with this block: `landmark-no-duplicate-banner`, `landmark-unique`, and
 * `landmark-banner-is-top-level`, because ours was nested in the theme's.
 *
 * So the landmark belongs to the template part and this block is the *bar* inside it — the
 * reflow, the sticky behavior, the appearance states. Naming it Header is about what a designer
 * reaches for, not about which element it emits.
 *
 * The cost, stated: dropped into page content rather than a header part, this contributes no
 * landmark. That is the right way round — a missing banner on a block used outside its purpose is
 * a smaller failure than two banners on every page of a site using it correctly.
 *
 * ## Three appearances, one element
 *
 * `default`, `sticky` and `transparent` are **states on the state envelope** (ADR-060), not three
 * copies of the header. They emit `.is-stuck` and `.is-transparent` rather than pseudo-classes,
 * which is the one way they differ from `hover` and `focus`, and `Renderer::CONTEXT_STATE_SELECTORS`
 * is where that difference lives. Every state inherits from `default`, so a sticky header keeps its
 * normal colors until somebody deliberately changes one.
 *
 * ## The reflow
 *
 * Owned by `jumpblocks/header-drawer`, which see. In short: the drawer is a block, its children are
 * contiguous by construction, and at full width it is `display: contents` so those children sit in
 * the bar in exact source order. Nothing is duplicated and nothing moves — the same claim the
 * navigation makes, and made structurally rather than by CSS sleight of hand.
 */

/**
 * Attribute => CSS property.
 *
 * The five appearance values carry the state axis, so each is emitted three times at most — once
 * bare, once under `.is-stuck`, once under `.is-transparent` — and only where a state was actually
 * set. `Generator::build()` skips an inherited state rather than re-emitting it, which is what keeps
 * a header that never uses sticky from paying for the feature.
 */
$jumpblocks_style_map = array(
	/*
	 * The block's own margin, applied with `!important` in `style.css` (ADR-030). A header sits at
	 * the root of a template part beside arbitrary siblings — an announcement bar above it is the
	 * ordinary case — so it must hold itself off them without a spacer block standing in for the
	 * decision.
	 */
	'marginBlockStart'    => '--jb-header-margin-block-start',
	'marginBlockEnd'      => '--jb-header-margin-block-end',

	'maxWidth'            => '--jb-header-max-width',
	'minHeight'           => '--jb-header-min-height',
	'gap'                 => '--jb-header-gap',
	// Which side the menu button sits on, per size (2026-11-24); unset keeps the layout's own side.
	'toggleSide'          => '--jb-header-toggle-side',
	'paddingBlockStart'   => '--jb-header-pad-bs',
	'paddingBlockEnd'     => '--jb-header-pad-be',
	'paddingInlineStart'  => '--jb-header-pad-is',
	'paddingInlineEnd'    => '--jb-header-pad-ie',
	'verticalAlignment'   => '--jb-header-align',

	'drawerWidth'         => '--jb-header-drawer-width',
	'drawerBackground'    => '--jb-header-drawer-bg',

	'backgroundColor'     => '--jb-header-bg',
	'textColor'           => '--jb-header-color',

	/*
	 * Typography, written in the **site-wide** `--jb--type-*` namespace rather than a
	 * `--jb-header-font-*` of our own.
	 *
	 * Same move `Blocks\Row` makes with `--jb--link-color`, and for the same reason: the site's role
	 * rules already resolve `font-family: var( --jb--type-family, <the role's value> )`, so a header
	 * writing that name scoped to itself slots exactly between the block's own value and the site's.
	 * A header-specific property would have needed every text-bearing block's stylesheet to learn
	 * about it.
	 *
	 * `style.css` turns these back into real `font-*` declarations on the header itself, which is
	 * what carries them to anything with no role rule of its own — a menu link, a core block, a
	 * theme's markup.
	 */
	'fontFamily'          => '--jb--type-family',
	'fontSize'            => '--jb--type-size',
	'fontWeight'          => '--jb--type-weight',
	'lineHeight'          => '--jb--type-line-height',
	'letterSpacing'       => '--jb--type-letter-spacing',
	'textTransform'       => '--jb--type-transform',
	'borderBlockEndWidth' => '--jb-header-border-width',
	'borderBlockEndColor' => '--jb-header-border-color',

	/*
	 * The shadow, composed from five simple values so each passes `Styles\Value`'s allow-list on
	 * its own — a whole `box-shadow` string is none of the shapes it accepts, and widening it for
	 * one block is what `$derived` exists to avoid.
	 *
	 * No `data-shadow` gate, unlike the Row's. The color defaults to `transparent` in `style.css`,
	 * so an unset shadow paints nothing and the rule costs a header that never uses one exactly
	 * nothing. That matters more here than on the Row because these five carry the **state axis**:
	 * the case everybody wants is no shadow at rest and one once the header sticks, and a gate in
	 * the markup could not express that — a data attribute does not change when a class does.
	 */
	'shadowX'             => '--jb-header-shadow-x',
	'shadowY'             => '--jb-header-shadow-y',
	'shadowBlur'          => '--jb-header-shadow-blur',
	'shadowSpread'        => '--jb-header-shadow-spread',
	'shadowColor'         => '--jb-header-shadow-color',

	'stickyShrink'        => '--jb-header-stuck-min-height',
);


/*
 * Migrated *here* rather than leaving it to `Renderer::prepare()`, because the width has to resolve
 * to a number before the style map runs and `prepare()` migrates inside itself. Running the chain
 * twice is safe by construction — every migration step is required to be idempotent, which is the
 * same property that lets it run at render on every request. Same arrangement as the Row, for the
 * same reason.
 */
$jumpblocks_input = Migrator::apply( 'jumpblocks/header', $attributes );

/*
 * Width resolves to a number from the plugin's own width settings, exactly as the Row does.
 *
 * Not a `--jb--container-*` custom property, which was the first attempt here and was inventing a
 * token that does not exist. ADR-007 puts the width values in the plugin's settings and
 * `Settings\Design` is where every other block reads them; a header resolving its width by some
 * other route would put the logo and the page content on two different grids.
 */
/*
 * Unset is full width from schema v4 (F57). No `block.json` default, on purpose: WordPress fills
 * defaults in before this file runs, so a v3 header that never stored a width would read as the
 * new default and the v3 → v4 migration above could not pin it to the old one.
 */
$jumpblocks_width = $jumpblocks_input['width'] ?? 'full';
if ( ! in_array( $jumpblocks_width, array( 'content', 'wide', 'full' ), true ) ) {
	$jumpblocks_width = 'full';
}

if ( 'full' === $jumpblocks_width ) {
	unset( $jumpblocks_input['maxWidth'] );
} else {
	$jumpblocks_widths            = Design::values( 'widths' );
	$jumpblocks_input['maxWidth'] = $jumpblocks_widths[ $jumpblocks_width ] ?? null;
}

if ( null === ( $jumpblocks_input['maxWidth'] ?? null ) ) {
	unset( $jumpblocks_input['maxWidth'] );
}

/*
 * Content and Wide measure the content, with the side padding outside, as a Row's width does (ADR-144).
 * Not a header saved up to v4, which the migration above gave `widthIncludesPadding`.
 */
$jumpblocks_measures_content = isset( $jumpblocks_input['maxWidth'] ) && true !== ( $jumpblocks_input['widthIncludesPadding'] ?? null );

$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/header',
	$jumpblocks_input,
	$jumpblocks_style_map,
	array(),
	null,
	/*
	 * This block's states, in place of `:hover` and `:focus-visible`.
	 *
	 * A header has no hover state worth styling and does have two contextual ones, so passing its
	 * own list is both more accurate and cheaper than inheriting two selectors it will never emit.
	 */
	Renderer::CONTEXT_STATE_SELECTORS
);
$jumpblocks_attrs = $jumpblocks_prepared['attributes'];

if ( '' === trim( $content ) ) {
	return;
}

/*
 * Allow-listed rather than interpolated. These reach HTML attributes that select CSS rules and
 * drive the runtime, and they arrive from stored content — `block.json` defaults are editor-side
 * convenience, never a security boundary.
 */
/*
 * The drawer's own settings, for the two of them this block draws.
 *
 * `Blocks\Drawer` explains why a parent reads its child here when nothing else in the plugin does.
 * A header with no drawer gets an empty array and the defaults below — the drawer is in the header's
 * default template but a user can delete it, and a toggle with nothing to open should still be a
 * toggle rather than a fatal.
 */
$jumpblocks_drawer = Drawer::settings_in( $block->parsed_block['innerBlocks'] ?? array() );

/*
 * What the button looks like, at rest and while the drawer is open.
 *
 * Two gates and a pair of custom properties, all resolved in one place by `Blocks\Drawer` — the
 * drawer's value, then this header's own. The header still declares both attributes with no
 * controls: they are the compatibility carriers for content saved before the settings moved, and a
 * page nobody has re-opened renders exactly as it did.
 */
$jumpblocks_button = Drawer::button( $jumpblocks_drawer, $jumpblocks_attrs );

/*
 * And the page effects, which are the drawer's settings written on *this* element.
 *
 * The scrim is a pseudo-element here rather than on the drawer, because a fixed pseudo-element inside
 * a transformed ancestor positions against that ancestor and the closed drawer is transformed off
 * screen. So the element that paints the scrim is the parent of the block that configures it, and
 * custom properties only inherit downward — see `Blocks\Drawer::effects()`.
 */
$jumpblocks_effects = Drawer::effects( $jumpblocks_drawer );

$jumpblocks_collapse = $jumpblocks_attrs['collapseAt'] ?? 'mobile';
if ( ! in_array( $jumpblocks_collapse, array( 'never', 'tablet', 'mobile', 'fit', 'always' ), true ) ) {
	$jumpblocks_collapse = 'mobile';
}

$jumpblocks_sticky = $jumpblocks_attrs['sticky'] ?? 'off';
if ( ! in_array( $jumpblocks_sticky, array( 'off', 'on', 'after-scroll' ), true ) ) {
	$jumpblocks_sticky = 'off';
}

$jumpblocks_side = 'left' === ( $jumpblocks_attrs['drawerSide'] ?? 'right' ) ? 'left' : 'right';

/*
 * How the bar distributes what is in it.
 *
 * A gate rather than a style-map value, because one of the four is not a `justify-content` at all —
 * see `style.css`. The default is `end`, which is the layout almost every header has and the one
 * this block could not express until the header patterns tried to.
 */
$jumpblocks_justify = $jumpblocks_attrs['justifyContent'] ?? 'end';
// `menu-center` (disco-adv site-01, client review JB-5): logo left, menu in the middle of the bar, the rest right.
if ( ! in_array( $jumpblocks_justify, array( 'start', 'center', 'between', 'end', 'menu-center' ), true ) ) {
	$jumpblocks_justify = 'end';
}
// Spread is retired (Menu position, Michael 2026-12-10): a saved `between` renders as Center.
if ( 'between' === $jumpblocks_justify ) {
	$jumpblocks_justify = 'menu-center';
}

/*
 * Logo position (ADR-129). `center` centers the bar's first block between two equal sides: the
 * links on the start side, pushed-to-end blocks and the menu button on the end side, the menu
 * button moving to the start side once the menu folds. `start`, or unset, is the arrangement above.
 * `stacked` (2026-11-24) is a centered logo whose menu takes a row of its own beneath it while the bar
 * is open: every centered rule applies, and `data-jb-stacked` adds the second row.
 */
$jumpblocks_logo_position = $jumpblocks_attrs['logoPosition'] ?? 'start';
$jumpblocks_logo_center   = in_array( $jumpblocks_logo_position, array( 'center', 'stacked' ), true );

$jumpblocks_extra = array(
	'class'            => 'jb-header',
	'data-jb-collapse' => $jumpblocks_collapse,
	'data-jb-side'     => $jumpblocks_side,
	'data-jb-justify'  => $jumpblocks_justify,
);

if ( $jumpblocks_measures_content ) {
	$jumpblocks_extra['data-jb-measure'] = 'content';
}

if ( $jumpblocks_logo_center ) {
	$jumpblocks_extra['data-jb-logo'] = 'center';
	if ( 'stacked' === $jumpblocks_logo_position ) {
		$jumpblocks_extra['data-jb-stacked'] = '';
	} elseif ( ! empty( $jumpblocks_attrs['splitMenu'] ) ) {
		// The menu split around the logo (2026-11-23): its first half before it, the rest after.
		$jumpblocks_extra['data-jb-split'] = '';
	}
}

// The scrim is a pseudo-element on the header, so its gate is an attribute rather than a wrapper.
if ( false !== ( $jumpblocks_attrs['drawerScrim'] ?? true ) ) {
	$jumpblocks_extra['data-jb-scrim'] = '1';
}

/*
 * The runtime is asked for only when there is something for it to do.
 *
 * A header that never sticks, never goes transparent and never collapses is a styled `<header>`
 * and needs no script at all — Locked Decision 6 in its strictest reading. The drawer is the
 * interesting case: the *reflow* is CSS, but opening the drawer is not, so a collapsing header
 * needs the runtime even when nothing else about it is dynamic.
 */
if ( 'off' !== $jumpblocks_sticky ) {
	$jumpblocks_extra['data-jb-sticky'] = $jumpblocks_sticky;

	if ( ! empty( $jumpblocks_attrs['revealOnScrollUp'] ) ) {
		$jumpblocks_extra['data-jb-reveal'] = 'up';
	}
}

/*
 * Transparency is a *page* decision, resolved here rather than in the browser.
 *
 * `transparentOn` names page types — front page, singular, archive. Deciding in PHP means the
 * header ships with the class already on it, so it paints transparent on the first frame; deciding
 * in JS would show an opaque bar for a moment on every load over a hero image, which is the flash
 * every Kadence site with a transparent header has.
 */
$jumpblocks_transparent = false;
foreach ( (array) ( $jumpblocks_attrs['transparentOn'] ?? array() ) as $jumpblocks_where ) {
	$jumpblocks_transparent = match ( $jumpblocks_where ) {
		'front'    => is_front_page(),
		'singular' => is_singular(),
		'archive'  => is_archive() || is_home(),
		default    => false,
	};

	if ( $jumpblocks_transparent ) {
		break;
	}
}

if ( $jumpblocks_transparent ) {
	$jumpblocks_extra['class']              .= ' is-transparent';
	$jumpblocks_extra['data-jb-transparent'] = '1';
	// The first section moves down by the header's height (disco feedback 3, site-06): see style.css.
	if ( ! empty( $jumpblocks_attrs['transparentPad'] ) ) {
		$jumpblocks_extra['data-jb-pad-first'] = '1';
	}
}

if ( '' !== $jumpblocks_effects ) {
	$jumpblocks_extra['style'] = $jumpblocks_effects;
}

// Drawer extras (ADR-120) put a tray and its button on a wide screen, even under `never`.
$jumpblocks_has_extras = str_contains( $content, 'jb-header__extras' );

if ( 'off' !== $jumpblocks_sticky || $jumpblocks_transparent || 'never' !== $jumpblocks_collapse || $jumpblocks_has_extras ) {
	Header::need();
}

/*
 * The toggle lives here rather than in the drawer, because it has to stay in the bar while the
 * thing it controls slides away. `aria-controls` is filled in by the runtime from the drawer it
 * finds: the drawer owns its own id, and duplicating that derivation here is how the two drift.
 */
printf(
	'<div %1$s>'
		. '<div class="jb-header__bar">%2$s'
			. sprintf(
				'<button class="jb-header__toggle" type="button" aria-expanded="false"'
					. ' data-jb-trigger="%1$s" data-jb-close="%2$s"%3$s%4$s>',
				esc_attr( $jumpblocks_button['trigger'] ),
				esc_attr( $jumpblocks_button['close'] ),
				$jumpblocks_button['style'] ? ' style="' . esc_attr( $jumpblocks_button['style'] ) . '"' : '',
				'' !== $jumpblocks_button['icon'] ? ' data-jb-trigger-label="' . esc_attr( $jumpblocks_button['icon'] ) . '"' : ''
			)
				. '<span class="jb-header__toggle-bar" aria-hidden="true"></span>'
				/*
				 * A text trigger's label is visible, and it is the button's name: the same words read
				 * out as shown, rather than a hidden "Menu" beside a visible one. The open state is
				 * `aria-expanded`'s job in both shapes.
				 */
				. ( '' !== $jumpblocks_button['label']
					? '<span class="jb-header__toggle-label">' . esc_html( $jumpblocks_button['label'] ) . '</span>'
					: '<span class="screen-reader-text">%3$s</span>' )
			. '</button>'
		. '</div>'
	. '</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$content, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
	esc_html__( 'Menu', 'jumpblocks' )
);

/*
 * The header's height for the first section (disco feedback 3, site-06), published here, inline and
 * right after the header, so it is set before the browser has parsed (or painted) that section: no
 * jump on load. Re-measured on resize and reflow; not while stuck, when a shrunk or fixed header says
 * nothing about the space at the top of the page.
 */
if ( isset( $jumpblocks_extra['data-jb-pad-first'] ) ) {
	wp_print_inline_script_tag( '(function(h){var r=document.documentElement.style,m=function(){if(!h.classList.contains("is-stuck")){r.setProperty("--jb-header-overlap",Math.ceil(h.getBoundingClientRect().height)+"px")}};m();new ResizeObserver(m).observe(h)})(document.currentScript.previousElementSibling);' );
}
