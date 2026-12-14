<?php
/**
 * The part of the header that becomes the drawer.
 *
 * ## Why this is a block and not a per-child setting
 *
 * The brief proposed a per-child *stays in the bar / moves to the drawer* toggle. Building that
 * means adding an `inDrawer` attribute to every block that can sit in a header — which is every
 * block, ours and core's — through a `registerBlockType` filter. ADR-005 is explicit about what
 * that costs: *every extension point moves our breakage onto the user's live site.*
 *
 * A block costs one entry in the inserter and buys three things instead:
 *
 * 1. **Contiguity for free.** The drawer's contents are contiguous because they are one block's
 *    children. That is what lets `display: contents` work at full width — see below — and it is
 *    the difference between "nothing moves" being a claim and being a structural fact.
 * 2. **One element for `aria-controls`.** The toggle controls this, and focus goes here. The
 *    alternative, a toggle controlling several scattered siblings, is the ARIA problem the brief
 *    flagged as possibly forcing the whole design.
 * 3. **A mental model a designer already has.** *This stuff goes in the drawer* is a thing you can
 *    point at in the list view, rather than a checkbox to find inside each child.
 *
 * ## `display: contents` is the whole trick
 *
 * At full width this element draws **no box**: its children participate in the header's flex line
 * directly, at exactly the position this block sits in source order. So a header written as
 * `[ Logo ][ Drawer[ Nav, Button ] ]` renders as logo, nav, button — one row, nothing nested
 * visually, nothing moved. When the header collapses, the same element becomes the drawer.
 *
 * The consequence worth stating: **padding and background on this block apply only while it is a
 * drawer**, because at full width there is no box to paint. That is right, and the inspector says
 * so rather than leaving it to be discovered.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Drawer;
use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Styles\Background;

defined( 'ABSPATH' ) || exit;

$jumpblocks_style_map = array(
	'gap'                     => '--jb-drawer-gap',
	'justifyContent'          => '--jb-drawer-justify',

	/*
	 * What the tray *is*, which used to live on the header.
	 *
	 * The header decides when the bar becomes a tray; this block decides what the tray looks like.
	 * See `docs/schema/proposal-drawer-settings-2026-09-24.md` — ADR-060 argued the first of those
	 * and the second had been bolted onto it without an argument of its own.
	 */
	'width'                   => '--jb-drawer-width',
	'maxWidth'                => '--jb-drawer-max-width',
	'offset'                  => '--jb-drawer-offset',
	'background'              => '--jb-drawer-bg',
	'textColor'               => '--jb-drawer-text',

	/*
	 * `scrimColor` is **not** here, and that is the fix rather than an omission.
	 *
	 * The scrim is a pseudo-element on the header, so a property emitted on this element could never
	 * reach it — custom properties inherit downward and the header is upward. It sat in this map from
	 * the day the block shipped, doing nothing, with a color picker above it. `Blocks\Drawer::effects()`
	 * now hands it to the header, which is the element that paints it.
	 */

	'radiusStartStart'        => '--jb-drawer-radius-ss',
	'radiusStartEnd'          => '--jb-drawer-radius-se',
	'radiusEndEnd'            => '--jb-drawer-radius-ee',
	'radiusEndStart'          => '--jb-drawer-radius-es',

	'borderBlockStartWidth'   => '--jb-drawer-border-bs',
	'borderInlineEndWidth'    => '--jb-drawer-border-ie',
	'borderBlockEndWidth'     => '--jb-drawer-border-be',
	'borderInlineStartWidth'  => '--jb-drawer-border-is',
	'borderStyle'             => '--jb-drawer-border-style',
	'borderColor'             => '--jb-drawer-border-color',
	'borderBlockStartColor'   => '--jb-drawer-border-bs-color',
	'borderInlineEndColor'    => '--jb-drawer-border-ie-color',
	'borderBlockEndColor'     => '--jb-drawer-border-be-color',
	'borderInlineStartColor'  => '--jb-drawer-border-is-color',
	'borderBlockStartStyle'   => '--jb-drawer-border-bs-style',
	'borderInlineEndStyle'    => '--jb-drawer-border-ie-style',
	'borderBlockEndStyle'     => '--jb-drawer-border-be-style',
	'borderInlineStartStyle'  => '--jb-drawer-border-is-style',

	/*
	 * How long it takes and how it eases. The *type* is a gate below — slide and fade are different
	 * rules rather than different values — but these two are numbers a rule reads, so they come
	 * through the map like everything else.
	 */
	'transitionEasing'        => '--jb-drawer-ease',

	/*
	 * The tray's background, in the Row's vocabulary.
	 *
	 * Same attribute names as `jumpblocks/row` — `backgroundType`, `backgroundGradient*`,
	 * `backgroundSize` and the rest — because they describe the same idea and a generator that has
	 * learned one has learned the other. The tray keeps its own `background` for the solid color,
	 * which it had before any of this and which every saved drawer still uses.
	 *
	 * Video and slideshow are deliberately absent: they are Row markup rather than style, and a tray
	 * is not a hero. So is parallax, which needs something that scrolls with the page.
	 */
	'backgroundGradientAngle' => '--jb-drawer-gradient-angle',
	'backgroundGradientFrom'  => '--jb-drawer-gradient-from',
	'backgroundGradientTo'    => '--jb-drawer-gradient-to',
	'backgroundSize'          => '--jb-drawer-bg-size',
	'backgroundRepeat'        => '--jb-drawer-bg-repeat',
	'backgroundPositionX'     => '--jb-drawer-bg-x',
	'backgroundPositionY'     => '--jb-drawer-bg-y',

	'overlayColor'            => '--jb-drawer-overlay-color',
	'overlayGradientAngle'    => '--jb-drawer-overlay-angle',
	'overlayGradientFrom'     => '--jb-drawer-overlay-from',
	'overlayGradientTo'       => '--jb-drawer-overlay-to',
	'overlayOpacity'          => '--jb-drawer-overlay-opacity',
	'overlayBlend'            => '--jb-drawer-overlay-blend',

	/* The tray's own shadow, which unlike the scrim really is drawn on this element. */
	'shadowX'                 => '--jb-drawer-shadow-x',
	'shadowY'                 => '--jb-drawer-shadow-y',
	'shadowBlur'              => '--jb-drawer-shadow-blur',
	'shadowSpread'            => '--jb-drawer-shadow-spread',
	'shadowColor'             => '--jb-drawer-shadow-color',
);

$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/header-drawer',
	\JumpBlocks\Styles\BorderSides::resolve( $attributes, array( '' ) ),
	$jumpblocks_style_map,
	array(),
	/**
	 * The background image, which is an attachment id rather than a value.
	 *
	 * `Styles\Background::image()` resolves the id to a `url()` and refuses anything that is not an
	 * id — a stored URL is a composite value the style pipeline cannot allow-list by shape, which is
	 * the whole reason images go through an id. The Column reaches for the same method for the same
	 * reason; only the property name differs.
	 *
	 * @param string               $selector Instance selector.
	 * @param array<string, mixed> $attrs    Migrated attributes.
	 * @return string CSS.
	 */
	static function ( string $selector, array $attrs ): string {
		if ( 'image' !== ( $attrs['backgroundType'] ?? 'color' ) ) {
			return '';
		}

		return Background::image( $selector, $attrs['backgroundImageId'] ?? null, '--jb-drawer-image' );
	}
);
$jumpblocks_attrs = $jumpblocks_prepared['attributes'];

if ( '' === trim( $content ) ) {
	return;
}

/**
 * This block's value, or the header's, for a setting that moved between them.
 *
 * A page saved before the move still has `drawerSide` and friends on the *header*, and PHP migrates
 * one block at a time — `Migrator::apply()` is handed a block's attributes and knows nothing about
 * its children, so it cannot move a value from a parent to a child at render.
 *
 * The header hands them down as context instead. Migrated content has the value here and no context;
 * unmigrated content has no value here and the context. Both render identically, which is the whole
 * point of doing it this way rather than accepting a regression on every page nobody has re-opened.
 *
 * @param string $own  Attribute on this block.
 * @param string $from Context key the header provides.
 * @return mixed The value, or null.
 */
$jumpblocks_inherited = static function ( string $own, string $from ) use ( $jumpblocks_attrs, $block ) {
	if ( null !== ( $jumpblocks_attrs[ $own ] ?? null ) ) {
		return $jumpblocks_attrs[ $own ];
	}
	return $block->context[ $from ] ?? null;
};

$jumpblocks_side = $jumpblocks_inherited( 'side', 'jumpblocks/headerDrawerSide' );
if ( ! in_array( $jumpblocks_side, array( 'left', 'right', 'top' ), true ) ) {
	$jumpblocks_side = 'right';
}

/*
 * How the tray is sized, which is a question the width alone could not answer.
 *
 * `custom` is a length; `full` fills the edge it opens from; `auto` takes the width of what is in it.
 * The distinction matters because "unset" and "as wide as the screen" are different intentions that a
 * single length field expresses identically — a designer who wants a full-width tray had to type
 * `100vw` and hope, and one who left it blank got a default they could not see named anywhere.
 *
 * Absent means `custom`, so every drawer saved before this renders exactly as it did.
 */
$jumpblocks_width_mode = $jumpblocks_attrs['widthMode'] ?? 'custom';
if ( ! in_array( $jumpblocks_width_mode, array( 'custom', 'full', 'auto' ), true ) ) {
	$jumpblocks_width_mode = 'custom';
}

/*
 * How it arrives. `slide` is what a drawer does and what this has always done, so it is the default
 * and an unset drawer is unchanged.
 */
$jumpblocks_transition = $jumpblocks_attrs['transitionType'] ?? 'slide';
if ( ! in_array( $jumpblocks_transition, array( 'slide', 'fade', 'slide-fade', 'reveal' ), true ) ) {
	$jumpblocks_transition = 'slide';
}

/*
 * The speed, in milliseconds, given as a number because it is a slider rather than a length.
 *
 * Emitted here rather than through the style map for that reason: the map passes stored values
 * through `Value::to_css()`, which would render `240` as `240` and leave the declaration invalid.
 */
$jumpblocks_speed = $jumpblocks_attrs['transitionSpeed'] ?? null;
$jumpblocks_speed = is_numeric( $jumpblocks_speed ) && (float) $jumpblocks_speed >= 0
	&& (float) $jumpblocks_speed <= 2000
		? (float) $jumpblocks_speed
		: null;

/*
 * What kind of background it has, as a gate: the three kinds are different *rules* rather than
 * different values, and `color` — the default and what every saved drawer is — emits nothing at all.
 */
$jumpblocks_background = $jumpblocks_attrs['backgroundType'] ?? 'color';
if ( ! in_array( $jumpblocks_background, array( 'color', 'gradient', 'image' ), true ) ) {
	$jumpblocks_background = 'color';
}

$jumpblocks_extra = array(
	'class'              => 'jb-header__drawer',
	'data-jb-side'       => $jumpblocks_side,
	'data-jb-bg'         => $jumpblocks_background,
	'data-jb-width'      => $jumpblocks_width_mode,
	'data-jb-transition' => $jumpblocks_transition,
);
if ( 'gradient' === $jumpblocks_background && 'radial' === ( $jumpblocks_attrs['backgroundGradientType'] ?? '' ) ) {
	$jumpblocks_extra['data-jb-gradient'] = 'radial';
}

/*
 * "Covers the header" is the default because it is what a drawer does, and because it is what the
 * header has always done — this setting exists so a design can say otherwise, not to change anyone's.
 */
if ( false === ( $jumpblocks_attrs['coversHeader'] ?? true ) ) {
	$jumpblocks_extra['data-jb-covers'] = 'no';
}

/*
 * The last block pinned to the bottom of the open tray (2026-11-21, the Paige header): the phone
 * menu's call to action, or the desktop tray's contact block, stays in view while the menus above
 * it scroll. Off by default, so every saved drawer is unchanged.
 */
if ( true === ( $jumpblocks_attrs['pinLast'] ?? false ) ) {
	$jumpblocks_extra['data-jb-pin-last'] = '1';
}

if ( false !== $jumpblocks_inherited( 'scrim', 'jumpblocks/headerDrawerScrim' ) ) {
	$jumpblocks_extra['data-jb-scrim'] = '1';
}

if ( null !== $jumpblocks_speed ) {
	$jumpblocks_extra['style'] = '--jb-drawer-speed:' . $jumpblocks_speed . 'ms;';
}

/*
 * A blur needs the scrim element to exist, and a designer may want one without the dim — so it is a
 * second, independent reason for the same pseudo-element rather than part of the first.
 */
if ( Drawer::blurs( $jumpblocks_attrs ) ) {
	$jumpblocks_extra['data-jb-blur'] = '1';
}

if ( in_array( $jumpblocks_attrs['overlayType'] ?? '', array( 'color', 'gradient' ), true ) ) {
	$jumpblocks_extra['data-jb-overlay'] = $jumpblocks_attrs['overlayType'];
}

/*
 * The id the header's toggle points at. Derived from `uniqueId` so it is stable across renders —
 * `aria-controls` must name something that exists, and an id that changed per request would break
 * every assistive technology while looking perfectly fine.
 */
$jumpblocks_id = 'jb-header-drawer-' . ( is_string( $jumpblocks_attrs['uniqueId'] ?? null ) ? $jumpblocks_attrs['uniqueId'] : 'x' );

printf(
	'<div %1$s id="%2$s">%3$s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	esc_attr( $jumpblocks_id ),
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
);
