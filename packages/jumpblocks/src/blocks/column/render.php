<?php
/**
 * Column render callback. ADR-019.
 *
 * The column has no width attribute: widths belong to the Row, which states all of them in one
 * `grid-template-columns`. Two places to set one width is two places to disagree.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Runtime\Scrollbar;
use JumpBlocks\Styles\Background;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order.
 */
$jumpblocks_style_map = array(
	'justifyContent'                   => 'justify-content',
	'minHeight'                        => 'min-height',
	'textAlign'                        => 'text-align',
	'paddingBlockStart'                => 'padding-block-start',
	'paddingBlockEnd'                  => 'padding-block-end',
	/*
	 * The inline padding travels as a **custom property**, not as the longhand — `style.css` applies
	 * it from `var( --jb-column-pad-is, 0 )`.
	 *
	 * Two things need that. The content-edge rule computes `max( the designer's padding, the
	 * distance to the content column )`, and a rule cannot read its own element's
	 * `padding-inline-start`. And the same rule has to beat this value in the **editor**, where it
	 * arrives as an inline style that no stylesheet rule can out-specify. See the long note on
	 * `.jb-column-block` in `style.css`.
	 */
	'paddingInlineStart'               => '--jb-column-pad-is',
	'paddingInlineEnd'                 => '--jb-column-pad-ie',
	'marginBlockStart'                 => 'margin-block-start',
	'marginBlockEnd'                   => 'margin-block-end',
	'marginInlineStart'                => 'margin-inline-start',
	'marginInlineEnd'                  => 'margin-inline-end',

	/*
	 * Color as a custom property rather than as `background-color` directly (ADR-056).
	 *
	 * `style.css` composes the color, the image and the hover from these, which is what lets the
	 * editor preview a hover it cannot otherwise observe: a rule in the block's stylesheet runs in
	 * the canvas, a rule generated at render does not. Same reasoning that moved Highlight+ off
	 * descendant selectors.
	 */
	'backgroundColor'                  => '--jb-column-bg',
	'backgroundColorHover'             => '--jb-column-bg-hover',
	'textColor'                        => '--jb-column-text',
	'textColorHover'                   => '--jb-column-text-hover',
	'backgroundSize'                   => '--jb-column-bg-size',
	'backgroundRepeat'                 => '--jb-column-bg-repeat',
	'backgroundPositionX'              => '--jb-column-bg-x',
	'backgroundPositionY'              => '--jb-column-bg-y',

	'borderColor'                      => 'border-color',
	'borderStyle'                      => 'border-style',
	'borderBlockStartWidth'            => 'border-block-start-width',
	'borderInlineEndWidth'             => 'border-inline-end-width',
	'borderBlockEndWidth'              => 'border-block-end-width',
	'borderInlineStartWidth'           => 'border-inline-start-width',
	'borderStartStartRadius'           => 'border-start-start-radius',
	'borderStartEndRadius'             => 'border-start-end-radius',
	'borderEndStartRadius'             => 'border-end-start-radius',
	'borderEndEndRadius'               => 'border-end-end-radius',

	/*
	 * Lift on hover (ADR-101): composed by `style.css` under `data-jb-lift`, on `:hover` and
	 * `:focus-within`, so the canvas previews it by hovering and keyboard users get the same cue.
	 */
	'translateYHover'                  => '--jb-column-lift-y',
	'scaleHover'                       => '--jb-column-lift-scale',
	'shadowXHover'                     => '--jb-column-lift-shadow-x',
	'shadowYHover'                     => '--jb-column-lift-shadow-y',
	'shadowBlurHover'                  => '--jb-column-lift-shadow-blur',
	'shadowSpreadHover'                => '--jb-column-lift-shadow-spread',
	'shadowColorHover'                 => '--jb-column-lift-shadow-color',
	'transition'                       => '--jb-column-transition',
	'easing'                           => '--jb-column-easing',

	/*
	 * Sticky (ADR-118). The offset is *added to* the sticky header's height, which the header's
	 * runtime publishes as `--jb-sticky-header`; `style.css` composes the `top`.
	 */
	'stickyOffset'                     => '--jb-column-sticky-offset',

	/*
	 * The overlay and its hover (ADR-118): the Row's names, plus stop positions and a `Hover` set in
	 * the Column's own convention (ADR-056, ADR-101). Composed by `style.css` on `::before`.
	 */
	'overlayColor'                     => '--jb-column-overlay-color',
	'overlayGradientAngle'             => '--jb-column-overlay-angle',
	'overlayGradientFrom'              => '--jb-column-overlay-from',
	'overlayGradientFromPosition'      => '--jb-column-overlay-from-pos',
	'overlayGradientTo'                => '--jb-column-overlay-to',
	'overlayGradientToPosition'        => '--jb-column-overlay-to-pos',
	'overlayOpacity'                   => '--jb-column-overlay-opacity',
	'overlayBlend'                     => '--jb-column-overlay-blend',
	'overlayColorHover'                => '--jb-column-overlay-color-hover',
	'overlayGradientFromHover'         => '--jb-column-overlay-from-hover',
	'overlayGradientFromPositionHover' => '--jb-column-overlay-from-pos-hover',
	'overlayGradientToHover'           => '--jb-column-overlay-to-hover',
	'overlayGradientToPositionHover'   => '--jb-column-overlay-to-pos-hover',
	'overlayOpacityHover'              => '--jb-column-overlay-opacity-hover',

	// The resting shadow (ADR-118), the Row's names; the hover shadow above replaces it on hover.
	'shadowX'                          => '--jb-column-shadow-x',
	'shadowY'                          => '--jb-column-shadow-y',
	'shadowBlur'                       => '--jb-column-shadow-blur',
	'shadowSpread'                     => '--jb-column-shadow-spread',
	'shadowColor'                      => '--jb-column-shadow-color',
);

$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/column',
	$attributes,
	$jumpblocks_style_map,
	array(),
	// The image is resolved from its attachment id, never from the stored URL. `Styles\Background`
	// explains at length why a URL cannot be allow-listed by shape and an id can.
	static fn ( string $selector, array $attrs ): string =>
		Background::bound( $block ) ? '' : Background::image( $selector, $attrs['backgroundImageId'] ?? null, '--jb-column-image' )
);

$jumpblocks_attrs = $jumpblocks_prepared['attributes'];

/*
 * The whole column as one link.
 *
 * A stretched overlay rather than an anchor wrapping the content: a column holds arbitrary blocks,
 * and an `<a>` around a block that contains its own link is invalid HTML the parser will unnest.
 * `style.css` covers the column with this and lifts anything interactive back above it.
 *
 * **A label is required.** The overlay has no text, so without one this would be an anchor with no
 * accessible name — announced as "link" and nothing more. The editor says so in the panel and this
 * agrees rather than shipping the broken version; `linkIsLive()` in `index.js` is the same gate.
 */
$jumpblocks_url   = trim( (string) ( $jumpblocks_attrs['linkUrl'] ?? '' ) );
$jumpblocks_label = trim( (string) ( $jumpblocks_attrs['linkLabel'] ?? '' ) );
$jumpblocks_link  = '';

if ( '' !== $jumpblocks_url && '' !== $jumpblocks_label ) {
	$jumpblocks_new_tab = ! empty( $jumpblocks_attrs['linkTarget'] );

	// The label gets its own element. Hiding it by shrinking the *anchor* is the shortcut that
	// collapses the overlay to one pixel and quietly un-stretches the whole feature — see the
	// comment on `.jb-column-block__label`.
	$jumpblocks_link = sprintf(
		'<a class="jb-column-block__link" href="%1$s"%2$s><span class="jb-column-block__label">%3$s</span></a>',
		esc_url( $jumpblocks_url ),
		// `noopener` on every new-tab link, without exception: the opened page can otherwise reach
		// back through `window.opener`.
		$jumpblocks_new_tab ? ' target="_blank" rel="noopener"' : '',
		esc_html( $jumpblocks_label )
	);
}

/*
 * The gates the editor writes too, so `style.css` behaves identically in both contexts.
 *
 * Each key is *added* rather than set to null, because `get_block_wrapper_attributes()` renders
 * every key it is given — a null would become `data-jb-link=""`, which is present, and therefore
 * matches the very selector it is supposed to gate.
 */
$jumpblocks_wrapper = array( 'class' => 'jb-column-block' );
if ( Background::bound( $block ) ) {
	// A field's image differs per post: on the element, not in the shared instance rule.
	$jumpblocks_bg = Background::declaration( $jumpblocks_attrs['backgroundImageId'] ?? null, '--jb-column-image' );
	if ( '' !== $jumpblocks_bg ) {
		$jumpblocks_wrapper['style'] = $jumpblocks_bg;
	}
}

if ( '' !== $jumpblocks_link ) {
	$jumpblocks_wrapper['data-jb-link'] = '1';
}

/*
 * Lift on hover: two gates, so a block that sets none of it has no transform rule and no transition
 * on `transform` at all, and one that only lifts keeps its resting shadow (ADR-101).
 */
foreach ( array( 'translateYHover', 'scaleHover', 'shadowColorHover', 'shadowXHover', 'shadowYHover', 'shadowBlurHover', 'shadowSpreadHover' ) as $jumpblocks_key ) {
	if ( ! empty( $jumpblocks_attrs[ $jumpblocks_key ] ) ) {
		$jumpblocks_wrapper['data-jb-lift'] = '';
		break;
	}
}
// Any part: a preset tile writes the numbers only, and the color defaults (2026-11-19).
foreach ( array( 'shadowColorHover', 'shadowXHover', 'shadowYHover', 'shadowBlurHover', 'shadowSpreadHover' ) as $jumpblocks_key ) {
	if ( ! empty( $jumpblocks_attrs[ $jumpblocks_key ] ) ) {
		$jumpblocks_wrapper['data-jb-lift-shadow'] = '';
		break;
	}
}

/*
 * Sticky, the overlay and the resting shadow (ADR-118): each behind a gate, so a column that sets
 * none of them is byte-for-byte what it was.
 */
if ( 'top' === ( $jumpblocks_attrs['sticky'] ?? 'off' ) ) {
	$jumpblocks_wrapper['data-jb-sticky'] = 'top';
}
if ( in_array( $jumpblocks_attrs['overlayType'] ?? '', array( 'color', 'gradient' ), true ) ) {
	$jumpblocks_wrapper['data-overlay'] = $jumpblocks_attrs['overlayType'];
}
if ( true === ( $jumpblocks_attrs['shadowEnabled'] ?? false ) ) {
	$jumpblocks_wrapper['data-jb-shadow'] = '';
}

/*
 * The column places its own content (Middle, Bottom or Spread at any size): a Row's Match heights
 * then stretches the column but not the blocks inside it, or there is no free space to align in.
 */
$jumpblocks_justify = $jumpblocks_attrs['justifyContent'] ?? null;
$jumpblocks_justify = is_array( $jumpblocks_justify ) ? array_values( $jumpblocks_justify ) : array( $jumpblocks_justify );
if ( array_intersect( $jumpblocks_justify, array( 'center', 'flex-end', 'space-between' ) ) ) {
	$jumpblocks_wrapper['data-jb-valign'] = '';
}

$jumpblocks_edge = $jumpblocks_attrs['contentEdge'] ?? 'none';

if ( in_array( $jumpblocks_edge, array( 'start', 'end', 'both' ), true ) ) {
	$jumpblocks_wrapper['data-content-edge'] = $jumpblocks_edge;
	// The content-edge distance is measured in `vw`, so it needs the scroll bar too.
	Scrollbar::need();
}

printf(
	'<div %1$s>%2$s%3$s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_wrapper ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_link, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built and escaped above.
	\JumpBlocks\Schema\Fallback::children( $content, $block ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped; the saved fallback link after them is dropped (ADR-139).
);
