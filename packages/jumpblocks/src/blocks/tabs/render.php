<?php
/**
 * Tabs+ render callback. ADR-038.
 *
 * The parent owns every design decision and the tabs own none — the same split Accordion+ and Pro
 * List use, and the reason a six-tab block emits one rule set rather than six.
 *
 * **No JavaScript is enqueued, deliberately.** A tabs block is an exclusive disclosure group, and
 * `<details name>` is exactly that natively. Measured in Chromium 151 before this was written:
 * summaries place into a grid row, the generated `::details-content` box places into the row beneath
 * them, `checkVisibility()` confirms exactly one pane ever paints, and a fragment link into a closed
 * tab opens it — so deep-linking to a tab, which Kadence ships as a settings panel, is free here.
 *
 * The trade-off is recorded rather than hidden: the browser announces these as disclosure buttons in
 * a group, not as an ARIA tablist, and there is no arrow-key navigation between tabs. ADR-038 argues
 * that trade, and the deciding term is ADR-031's: content is reachable before the runtime runs and
 * if it never runs.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Styles\Visibility;
use JumpBlocks\Runtime\Tabs;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order, which is what makes the generated
 * CSS deterministic regardless of how the editor serialized the attributes.
 *
 * All of it travels as custom properties consumed by `style.css`, never as descendant rules. The
 * instance class lands on the tabs wrapper, and the values are needed on the trigger, the title and
 * the content — three elements the instance rule cannot address. `Renderer::prepare()`'s `$parts`
 * could address them and must not be used for it: generated CSS exists on the page and nowhere in
 * the editor, which is how Highlight+ shipped a canvas that disagreed with the front end.
 */
$jumpblocks_style_map = array(
	/*
	 * The block's own margin, applied with `!important` in `style.css` (ADR-030). Every parent block
	 * carries one, because a theme rule that beats a single class either discards a set margin or
	 * supplies one nobody asked for, and both have shipped.
	 */
	'marginBlockStart'              => '--jb-tabs-margin-block-start',
	'marginBlockEnd'                => '--jb-tabs-margin-block-end',
	'marginInlineStart'             => '--jb-tabs-margin-inline-start',
	'marginInlineEnd'               => '--jb-tabs-margin-inline-end',

	'maxWidth'                      => '--jb-tabs-max-width',
	'tabGap'                        => '--jb-tabs-gap',
	'contentMinHeight'              => '--jb-tabs-content-min-height',

	/*
	 * Three colors per property, not a state envelope.
	 *
	 * `Styles\States` offers `default`, `hover` and `focus`, and its `active` key is reserved for
	 * the `:active` pseudo-class — a button being pressed. The "Active" a tabs designer means is the
	 * *selected* tab, which is structural (`details[open]`) rather than an interaction state, and
	 * `Renderer`'s state machinery appends pseudo-class suffixes it cannot express. Calling them the
	 * same thing would put a lie in the schema, which Locked Decision 4 forbids.
	 */
	'titleColor'                    => '--jb-tabs-title-color',
	'titleColorHover'               => '--jb-tabs-title-color-hover',
	'titleColorActive'              => '--jb-tabs-title-color-active',
	'titleBackground'               => '--jb-tabs-title-bg',
	'titleBackgroundHover'          => '--jb-tabs-title-bg-hover',
	'titleBackgroundActive'         => '--jb-tabs-title-bg-active',
	'titleBorderColor'              => '--jb-tabs-title-border-color',
	'titleBorderColorHover'         => '--jb-tabs-title-border-color-hover',
	'titleBorderColorActive'        => '--jb-tabs-title-border-color-active',

	'titleBorderBlockStartWidth'    => '--jb-tabs-title-border-bs',
	'titleBorderInlineEndWidth'     => '--jb-tabs-title-border-ie',
	'titleBorderBlockEndWidth'      => '--jb-tabs-title-border-be',
	'titleBorderInlineStartWidth'   => '--jb-tabs-title-border-is',
	'titleBorderStyle'              => '--jb-tabs-title-border-style',
	'titleBorderBlockStartColor'    => '--jb-tabs-title-border-bs-color',
	'titleBorderInlineEndColor'     => '--jb-tabs-title-border-ie-color',
	'titleBorderBlockEndColor'      => '--jb-tabs-title-border-be-color',
	'titleBorderInlineStartColor'   => '--jb-tabs-title-border-is-color',
	'titleBorderBlockStartStyle'    => '--jb-tabs-title-border-bs-style',
	'titleBorderInlineEndStyle'     => '--jb-tabs-title-border-ie-style',
	'titleBorderBlockEndStyle'      => '--jb-tabs-title-border-be-style',
	'titleBorderInlineStartStyle'   => '--jb-tabs-title-border-is-style',
	'titleRadiusStartStart'         => '--jb-tabs-title-radius-ss',
	'titleRadiusStartEnd'           => '--jb-tabs-title-radius-se',
	'titleRadiusEndStart'           => '--jb-tabs-title-radius-es',
	'titleRadiusEndEnd'             => '--jb-tabs-title-radius-ee',

	'titlePaddingBlockStart'        => '--jb-tabs-title-pad-bs',
	'titlePaddingBlockEnd'          => '--jb-tabs-title-pad-be',
	'titlePaddingInlineStart'       => '--jb-tabs-title-pad-is',
	'titlePaddingInlineEnd'         => '--jb-tabs-title-pad-ie',

	'titleFontFamily'               => '--jb-tabs-title-font-family',
	'titleFontSize'                 => '--jb-tabs-title-font-size',
	'titleFontWeight'               => '--jb-tabs-title-font-weight',
	'titleLineHeight'               => '--jb-tabs-title-line-height',
	'titleLetterSpacing'            => '--jb-tabs-title-letter-spacing',
	'titleTextTransform'            => '--jb-tabs-title-text-transform',

	'contentColor'                  => '--jb-tabs-content-color',
	'contentLinkColor'              => '--jb-tabs-content-link-color',
	'contentBackground'             => '--jb-tabs-content-bg',
	'contentBorderColor'            => '--jb-tabs-content-border-color',
	'contentBorderBlockStartWidth'  => '--jb-tabs-content-border-bs',
	'contentBorderInlineEndWidth'   => '--jb-tabs-content-border-ie',
	'contentBorderBlockEndWidth'    => '--jb-tabs-content-border-be',
	'contentBorderInlineStartWidth' => '--jb-tabs-content-border-is',
	'contentBorderStyle'            => '--jb-tabs-content-border-style',
	'contentBorderBlockStartColor'  => '--jb-tabs-content-border-bs-color',
	'contentBorderInlineEndColor'   => '--jb-tabs-content-border-ie-color',
	'contentBorderBlockEndColor'    => '--jb-tabs-content-border-be-color',
	'contentBorderInlineStartColor' => '--jb-tabs-content-border-is-color',
	'contentBorderBlockStartStyle'  => '--jb-tabs-content-border-bs-style',
	'contentBorderInlineEndStyle'   => '--jb-tabs-content-border-ie-style',
	'contentBorderBlockEndStyle'    => '--jb-tabs-content-border-be-style',
	'contentBorderInlineStartStyle' => '--jb-tabs-content-border-is-style',
	'contentRadiusStartStart'       => '--jb-tabs-content-radius-ss',
	'contentRadiusStartEnd'         => '--jb-tabs-content-radius-se',
	'contentRadiusEndStart'         => '--jb-tabs-content-radius-es',
	'contentRadiusEndEnd'           => '--jb-tabs-content-radius-ee',
	'contentPaddingBlockStart'      => '--jb-tabs-content-pad-bs',
	'contentPaddingBlockEnd'        => '--jb-tabs-content-pad-be',
	'contentPaddingInlineStart'     => '--jb-tabs-content-pad-is',
	'contentPaddingInlineEnd'       => '--jb-tabs-content-pad-ie',
);

/*
 * **The tab row's track count, recomputed for every band a pane hides in.**
 *
 * `--jb-tabs-count` drives `repeat( var( --jb-tabs-count ), max-content )`, so it is a *track list*
 * derived from the children — the same shape as a Row's columns, and the same bug ADR-055 fixed
 * there: hide a child and its track stays behind as a gap. CLAUDE.md records these panes as "the
 * smaller case ... none of them sits in a grid whose shape depends on it", and for the list and the
 * accordion that is true. For tabs it is not.
 *
 * The base count is still every pane and still inline, for the reason below. The overrides are the
 * only thing that has to be generated, and only for bands where the number actually differs — a
 * block with no hidden panes emits nothing here at all.
 */
$jumpblocks_bands = static function ( \WP_Block $block ): array {
	$counts = array(
		'desktop' => 0,
		'tablet'  => 0,
		'mobile'  => 0,
	);

	foreach ( $block->inner_blocks as $pane ) {
		if ( 'jumpblocks/tab-pane' !== $pane->name ) {
			continue;
		}
		$toggles = array(
			'desktop' => 'hideOnDesktop',
			'tablet'  => 'hideOnTablet',
			'mobile'  => 'hideOnMobile',
		);

		foreach ( $toggles as $band => $toggle ) {
			if ( empty( $pane->attributes[ $toggle ] ) ) {
				++$counts[ $band ];
			}
		}
	}

	return $counts;
};

$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/tabs',
	\JumpBlocks\Styles\BorderSides::resolve( $attributes, array( 'title', 'content' ) ),
	$jumpblocks_style_map,
	array(),
	static function ( string $selector ) use ( $block, $jumpblocks_bands ): string {
		$counts = $jumpblocks_bands( $block );
		$total  = 0;

		foreach ( $block->inner_blocks as $pane ) {
			if ( 'jumpblocks/tab-pane' === $pane->name ) {
				++$total;
			}
		}

		/*
		 * The base count lives here rather than inline, and that is what makes the overrides below
		 * able to win. An inline declaration beats a stylesheet at any specificity, so with the
		 * base inline a hidden pane kept its track no matter what the media query said — measured,
		 * after the query was already correct.
		 *
		 * The canvas cannot read generated CSS, so `index.js` sets the property inline for the one
		 * breakpoint it is previewing. Both surfaces agree at every width a designer can look at,
		 * which is the parity that matters.
		 */
		$css = sprintf( '%s{--jb-tabs-count:%d}', $selector, max( 1, $total ) );

		foreach ( $counts as $band => $visible ) {
			if ( $visible === $total ) {
				continue;
			}

			$query = Visibility::band_query( $band );
			if ( null === $query ) {
				continue;
			}

			$css .= sprintf(
				'@media %s{%s{--jb-tabs-count:%d}}',
				$query,
				$selector,
				max( 1, $visible )
			);
		}

		return $css;
	}
);
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/*
 * `data-*` gates. Each selects a rule in `style.css` rather than carrying a value, so a gate is
 * either present and meaningful or absent — there is no half-configured state to render.
 *
 * Allow-listed rather than interpolated: these reach HTML attributes, and `block.json` enums are
 * editor-side validation, which is not a security boundary.
 */
$jumpblocks_extra = array( 'class' => 'jb-tabs' );

$jumpblocks_preset = $jumpblocks_attrs['presetStyle'] ?? 'boxed';
if ( in_array( $jumpblocks_preset, array( 'boxed', 'bar', 'underline', 'minimal' ), true ) ) {
	$jumpblocks_extra['data-preset'] = $jumpblocks_preset;
}

/*
 * Horizontal or vertical is a gate rather than a responsive value on purpose: a data attribute
 * carries one value, and a designer who wants different arrangements per breakpoint wants the
 * *collapse* below, which is a media query rather than three copies of a layout.
 */
if ( 'vertical' === ( $jumpblocks_attrs['layout'] ?? 'horizontal' ) ) {
	$jumpblocks_extra['data-layout'] = 'vertical';
}

// Pointing at a tab opens it (runtime/tabs.js), as a mega menu's category list does (2026-12-04).
if ( ! empty( $jumpblocks_attrs['openOnHover'] ) ) {
	$jumpblocks_extra['data-hover'] = 'open';
}

/*
 * Where the tab row sits. A gate rather than a property, because each alignment is a different grid
 * template — filler tracks before, after, both or neither — and a template is not a value a single
 * custom property can carry.
 */
$jumpblocks_align = $jumpblocks_attrs['tabAlign'] ?? 'start';
if ( in_array( $jumpblocks_align, array( 'center', 'end', 'stretch' ), true ) ) {
	$jumpblocks_extra['data-align'] = $jumpblocks_align;
}

/*
 * Below the collapse point the tabs stack and become an accordion — which costs nothing here,
 * because they already *are* an accordion. The block is the same `<details name>` group either way;
 * only the grid placement differs, so "tabs on desktop, accordion on a phone" is a media query
 * rather than a feature.
 */
$jumpblocks_collapse = $jumpblocks_attrs['collapse'] ?? 'mobile';
if ( in_array( $jumpblocks_collapse, array( 'tablet', 'mobile' ), true ) ) {
	$jumpblocks_extra['data-collapse'] = $jumpblocks_collapse;

	/*
	 * Stacked, this is an accordion — so it gets an accordion's two rules: nothing open to begin
	 * with, and an open pane can be clicked shut. Reported against a real header: *"when collapsed
	 * to vertical tabs with content opening below the tab in mobile, the behavior is more like an
	 * accordion."*
	 *
	 * ADR-038's amendment — that the open tab may not be closed — is **not** reversed. It was argued
	 * about a horizontal row, where closing the last one leaves labels above nothing and reads as a
	 * block that lost its content. A stack closing to a list of headings reads as a collapsed
	 * accordion, because that is what it is. The amendment is scoped to the row now, not repealed.
	 *
	 * Emitted only when the block actually collapses: with `collapse: off` there is no stacked state
	 * for this to describe, and an attribute claiming a behavior that cannot occur is one more thing
	 * to disbelieve.
	 *
	 * **The `open` pane is still rendered.** Closing it is the runtime's job, so a page whose script
	 * fails behaves exactly as this block did before this attribute existed — at every width. The
	 * runtime's own docblock is the rule it follows: it removes an action, it never supplies one.
	 */
	if ( false !== ( $jumpblocks_attrs['stackedAccordion'] ?? true ) ) {
		$jumpblocks_extra['data-jb-accordion'] = 'stacked';
	}
}

/*
 * The tab count, published as a custom property.
 *
 * `grid-template-columns: repeat( var( --jb-tabs-count ), max-content ) 1fr` is what puts every
 * summary in one row with the pane spanning beneath — and CSS cannot count elements. Measured at 2,
 * 3 and 5 tabs; the count-free alternatives (`grid-auto-flow: column`, spanning a large fixed
 * number) both left the pane the width of a single tab.
 *
 * Inline rather than in the generated instance CSS, because the editor sets the same property the
 * same way. Generated CSS exists on the page and nowhere in the canvas, and a layout that only
 * resolves on the front end is Principle 5's failure exactly.
 */
$jumpblocks_count = 0;
foreach ( $block->inner_blocks as $jumpblocks_pane ) {
	if ( 'jumpblocks/tab-pane' === $jumpblocks_pane->name ) {
		++$jumpblocks_count;
	}
}

// The count is emitted in the instance CSS by the callback above, not here: see the note there.

/*
 * The one script this block enqueues, and it exists to *refuse* an action rather than to provide
 * one: clicking the tab that is already open would otherwise close it and leave the block showing
 * nothing. Everything else — switching, the keyboard, the ARIA — is still the browser's.
 */
Tabs::need();

printf(
	'<div %1$s>%2$s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
);
