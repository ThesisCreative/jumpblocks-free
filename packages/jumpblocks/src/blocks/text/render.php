<?php
/**
 * Text render callback.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Unused; content is an attribute on this block.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Gradient;
use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Icons\Library as Icons;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order here is the emission order, which is what makes
 * generated CSS deterministic regardless of how the editor serialized the attributes.
 */
/**
 * Styles for elements *inside* the block are emitted as custom properties on the block root,
 * not as descendant rules.
 *
 * `Renderer::prepare()` can generate real descendant selectors, and this block originally used
 * them. The problem is Principle 5: instance CSS is generated server-side at render, so a
 * descendant rule exists on the front end and **nowhere in the editor** — the highlight rendered
 * correctly on the page while the editor showed the browser's default yellow `<mark>`.
 *
 * Custom properties fix that without duplicating the generator in JavaScript. The server sets
 * them here (so they stay responsive and token-resolved), `style.css` consumes them, and the
 * editor sets the same properties inline on the wrapper — one static stylesheet, two contexts,
 * one appearance.
 *
 * Naming: `--jb--*` (double dash) is the token namespace and is global. `--jb-*` (single dash)
 * is a component property scoped to a block instance. Do not mix them.
 */
$jumpblocks_style_map = array(
	'fontSize'                        => 'font-size',
	'fontFamily'                      => 'font-family',
	'fontWeight'                      => 'font-weight',
	'lineHeight'                      => 'line-height',
	'letterSpacing'                   => 'letter-spacing',
	'textTransform'                   => 'text-transform',
	'fontStyle'                       => 'font-style',
	'textDecoration'                  => 'text-decoration',
	'textColor'                       => 'color',
	'backgroundColor'                 => 'background-color',
	'textAlign'                       => 'text-align',
	'maxWidth'                        => 'max-width',
	'paddingBlockStart'               => 'padding-block-start',
	'paddingBlockEnd'                 => 'padding-block-end',
	'paddingInlineStart'              => 'padding-inline-start',
	'paddingInlineEnd'                => 'padding-inline-end',
	'marginBlockStart'                => 'margin-block-start',
	'marginBlockEnd'                  => 'margin-block-end',
	'marginInlineStart'               => 'margin-inline-start',
	'marginInlineEnd'                 => 'margin-inline-end',
	'borderBlockStartWidth'           => 'border-block-start-width',
	'borderInlineEndWidth'            => 'border-inline-end-width',
	'borderBlockEndWidth'             => 'border-block-end-width',
	'borderInlineStartWidth'          => 'border-inline-start-width',
	'borderStyle'                     => 'border-style',
	'borderColor'                     => 'border-color',
	'borderBlockStartColor'           => 'border-block-start-color',
	'borderInlineEndColor'            => 'border-inline-end-color',
	'borderBlockEndColor'             => 'border-block-end-color',
	'borderInlineStartColor'          => 'border-inline-start-color',
	'borderBlockStartStyle'           => 'border-block-start-style',
	'borderInlineEndStyle'            => 'border-inline-end-style',
	'borderBlockEndStyle'             => 'border-block-end-style',
	'borderInlineStartStyle'          => 'border-inline-start-style',
	'borderStartStartRadius'          => 'border-start-start-radius',
	'borderStartEndRadius'            => 'border-start-end-radius',
	'borderEndStartRadius'            => 'border-end-start-radius',
	'borderEndEndRadius'              => 'border-end-end-radius',
	'writingMode'                     => 'writing-mode',
	'textOrientation'                 => 'text-orientation',
	'maxHeight'                       => 'max-height',
	'textGradientAngle'               => '--jb-grad-angle',
	'textGradientFrom'                => '--jb-grad-from',
	'textGradientFromPosition'        => '--jb-grad-from-pos',
	'textGradientTo'                  => '--jb-grad-to',
	'textGradientToPosition'          => '--jb-grad-to-pos',
	'textGradientVia'                 => '--jb-grad-via',
	'textGradientViaPosition'         => '--jb-grad-via-pos',
	'highlightGradientAngle'          => '--jb-hl-grad-angle',
	'highlightGradientFrom'           => '--jb-hl-grad-from',
	'highlightGradientFromPosition'   => '--jb-hl-grad-from-pos',
	'highlightGradientVia'            => '--jb-hl-grad-via',
	'highlightGradientViaPosition'    => '--jb-hl-grad-via-pos',
	'highlightGradientTo'             => '--jb-hl-grad-to',
	'highlightGradientToPosition'     => '--jb-hl-grad-to-pos',
	'textShadowX'                     => '--jb-shadow-x',
	'textShadowY'                     => '--jb-shadow-y',
	'textShadowBlur'                  => '--jb-shadow-blur',
	'textShadowColor'                 => '--jb-shadow-color',
	'iconSize'                        => '--jb-icon-size',
	'iconColor'                       => '--jb-icon-color',
	'iconHoverColor'                  => '--jb-icon-hover-color',
	'iconGap'                         => '--jb-icon-gap',
	'iconPaddingBlockStart'           => '--jb-icon-pad-bs',
	'iconPaddingBlockEnd'             => '--jb-icon-pad-be',
	'iconPaddingInlineStart'          => '--jb-icon-pad-is',
	'iconPaddingInlineEnd'            => '--jb-icon-pad-ie',
	'iconVerticalAlign'               => '--jb-icon-valign',
	'iconBackgroundColor'             => '--jb-icon-bg',
	'iconBackgroundHoverColor'        => '--jb-icon-bg-hover',
	'iconRadiusStartStart'            => '--jb-icon-radius-ss',
	'iconRadiusStartEnd'              => '--jb-icon-radius-se',
	'iconRadiusEndEnd'                => '--jb-icon-radius-ee',
	'iconRadiusEndStart'              => '--jb-icon-radius-es',
	'linkColor'                       => '--jb-link-color',
	'linkHoverColor'                  => '--jb-link-hover-color',
	'linkStyle'                       => '--jb-link-decoration',
	'highlightColor'                  => '--jb-highlight-color',
	'highlightBackgroundColor'        => '--jb-highlight-bg',
	'highlightFontSize'               => '--jb-highlight-font-size',
	'highlightFontFamily'             => '--jb-highlight-font-family',
	'highlightFontWeight'             => '--jb-highlight-font-weight',
	'highlightLineHeight'             => '--jb-highlight-line-height',
	'highlightLetterSpacing'          => '--jb-highlight-letter-spacing',
	'highlightTextTransform'          => '--jb-highlight-text-transform',
	'highlightBorderBlockStartWidth'  => '--jb-highlight-border-bs',
	'highlightBorderInlineEndWidth'   => '--jb-highlight-border-ie',
	'highlightBorderBlockEndWidth'    => '--jb-highlight-border-be',
	'highlightBorderInlineStartWidth' => '--jb-highlight-border-is',
	'highlightBorderStyle'            => '--jb-highlight-border-style',
	'highlightBorderColor'            => '--jb-highlight-border-color',
	'highlightBorderBlockStartColor'  => '--jb-highlight-border-bs-color',
	'highlightBorderInlineEndColor'   => '--jb-highlight-border-ie-color',
	'highlightBorderBlockEndColor'    => '--jb-highlight-border-be-color',
	'highlightBorderInlineStartColor' => '--jb-highlight-border-is-color',
	'highlightBorderBlockStartStyle'  => '--jb-highlight-border-bs-style',
	'highlightBorderInlineEndStyle'   => '--jb-highlight-border-ie-style',
	'highlightBorderBlockEndStyle'    => '--jb-highlight-border-be-style',
	'highlightBorderInlineStartStyle' => '--jb-highlight-border-is-style',
	'highlightBorderStartStartRadius' => '--jb-highlight-radius-ss',
	'highlightBorderStartEndRadius'   => '--jb-highlight-radius-se',
	'highlightBorderEndStartRadius'   => '--jb-highlight-radius-es',
	'highlightBorderEndEndRadius'     => '--jb-highlight-radius-ee',
	'highlightPaddingBlockStart'      => '--jb-highlight-pad-bs',
	'highlightPaddingBlockEnd'        => '--jb-highlight-pad-be',
	'highlightPaddingInlineStart'     => '--jb-highlight-pad-is',
	'highlightPaddingInlineEnd'       => '--jb-highlight-pad-ie',
);

// Background and Highlight+ background gradients (QA 2026-12-04), as the stylesheet reads them.
$jumpblocks_style_map += Gradient::style_map( 'background', 'jb-bg-grad' ) + Gradient::style_map( 'highlightBackground', 'jb-hlbg-grad' );

/*
 * The shadow is gated rather than derived from "is a color set".
 *
 * A toggle that merely hid the fields would have to clear them to turn the shadow off, throwing
 * away offsets the designer tuned. Keeping an explicit flag means switching it off is reversible,
 * which is the whole reason the attribute exists.
 */
/*
 * `underline-on-hover` is two states — no underline at rest, underline on hover — so it cannot be
 * a single `text-decoration` value. Normalized to `none` before the style map sees it, with a
 * marker attribute carrying the hover half to the stylesheet.
 *
 * Done here rather than in CSS because the resting value still has to flow through the normal
 * block → site → browser fallback chain, which is what keeps "unset" meaningful.
 */
$jumpblocks_hover_underline = 'underline-on-hover' === ( $attributes['linkStyle'] ?? '' );

/*
 * A local copy, because two settings need normalizing before the style map sees them and
 * `$attributes` is WordPress's variable rather than ours to rewrite.
 */
$jumpblocks_input = $attributes;

if ( $jumpblocks_hover_underline ) {
	$jumpblocks_input['linkStyle'] = 'none';
}

if ( empty( $jumpblocks_input['textShadowEnabled'] ) ) {
	unset(
		$jumpblocks_input['textShadowX'],
		$jumpblocks_input['textShadowY'],
		$jumpblocks_input['textShadowBlur'],
		$jumpblocks_input['textShadowColor']
	);
}

/*
 * Max width › Reading (ADR-123): the word `reading`, at any screen size, is the site's Reading width,
 * so it follows Styles › Widths. Never a default; the designer chooses it.
 */
if ( isset( $jumpblocks_input['maxWidth'] ) ) {
	$jumpblocks_reading           = static fn( $value ) => 'reading' === $value ? 'var(--jb--widths--content, 42rem)' : $value;
	$jumpblocks_input['maxWidth'] = is_array( $jumpblocks_input['maxWidth'] )
		? array_map( $jumpblocks_reading, $jumpblocks_input['maxWidth'] )
		: $jumpblocks_reading( $jumpblocks_input['maxWidth'] );
}

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/text', \JumpBlocks\Styles\BorderSides::resolve( $jumpblocks_input, array( '', 'highlight' ) ), $jumpblocks_style_map );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/*
 * `data-gradient` carries the gradient type *and* gates it: with the attribute absent, no rule in
 * style.css matches and there is no gradient. One stored value does both jobs, so switching a
 * gradient off leaves its stops and angle untouched.
 *
 * Allow-listed rather than interpolated — this reaches an HTML attribute, and the enum in
 * block.json is editor-side validation, which is not a security boundary.
 */
$jumpblocks_extra = array();
if ( in_array( $jumpblocks_attrs['textGradientType'] ?? '', array( 'linear', 'radial' ), true ) ) {
	$jumpblocks_extra['data-gradient'] = $jumpblocks_attrs['textGradientType'];
}

/*
 * The highlight's gradient, and either gradient's middle stop, gated the same way (ADR-096).
 *
 * CSS cannot leave out a stop whose variable is unset, so the three-stop rules key on a data
 * attribute written only when a middle color is stored. With none stored, the markup is
 * byte for byte what it was before the middle stop existed. The JS twin is `gradientVia()` in
 * index.js.
 */
if ( in_array( $jumpblocks_attrs['highlightGradientType'] ?? '', array( 'linear', 'radial' ), true ) ) {
	$jumpblocks_extra['data-highlight-gradient'] = $jumpblocks_attrs['highlightGradientType'];
}

foreach ( array(
	'text'      => 'data-gradient-via',
	'highlight' => 'data-highlight-gradient-via',
) as $jumpblocks_prefix => $jumpblocks_gate ) {
	$jumpblocks_via = $jumpblocks_attrs[ $jumpblocks_prefix . 'GradientVia' ] ?? null;
	if ( null !== $jumpblocks_via && '' !== $jumpblocks_via ) {
		$jumpblocks_extra[ $jumpblocks_gate ] = '1';
	}
}

$jumpblocks_extra += Gradient::gates( $jumpblocks_attrs, 'background', 'bg-gradient' )
	+ Gradient::gates( $jumpblocks_attrs, 'highlightBackground', 'highlight-bg-gradient' );

if ( $jumpblocks_hover_underline ) {
	$jumpblocks_extra['data-link-hover'] = 'underline';
}

$jumpblocks_allowed_tags = array( 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div' );
$jumpblocks_tag          = in_array( $jumpblocks_attrs['tagName'] ?? 'p', $jumpblocks_allowed_tags, true )
	? $jumpblocks_attrs['tagName']
	: 'p';

$jumpblocks_content = $jumpblocks_attrs['content'] ?? '';

/*
 * A text gradient paints the text run, not the block (ADR-106): the content gets the same
 * `jb-text__body` span the editor always draws, and the stylesheet sizes that span to the text, so
 * the stops land on the words rather than across the block's full width. Only with a gradient on,
 * so every other block's markup is unchanged.
 */
if ( ! empty( $jumpblocks_extra['data-gradient'] ) && '' !== $jumpblocks_content ) {
	$jumpblocks_content = '<span class="jb-text__body">' . $jumpblocks_content . '</span>';
}

/*
 * The inline icon. ADR-015.
 *
 * Placed *inside* the tag alongside the text rather than beside the block, so it sits on the text's
 * baseline and inherits its color by default — an icon in a heading is part of the heading.
 *
 * An unknown name renders nothing, and does so silently. Content outlives any particular icon set:
 * if a later Lucide release drops a name, or a site disables a third-party set, the page should
 * lose an icon rather than fatal. `Icons::render()` returns an empty string and this whole branch
 * collapses to nothing.
 */
/**
 * Filters the attributes of a Text block's icon.
 *
 * The seam JumpBlocks Pro uses to animate the icon on its own ("marker first" headings, ADR-102).
 * Only attributes `Icons::allowed_html()` keeps on an `<svg>` survive.
 *
 * @param array<string, string> $icon_attributes The icon's attributes.
 * @param array<string, mixed>  $attributes      The block's attributes.
 */
$jumpblocks_icon_attrs = (array) apply_filters( 'jumpblocks_text_icon_attributes', array( 'class' => 'jb-icon' ), $jumpblocks_attrs );

$jumpblocks_icon = Icons::render(
	$jumpblocks_attrs['iconName'] ?? null,
	(string) ( $jumpblocks_attrs['iconTitle'] ?? '' ),
	$jumpblocks_icon_attrs
);

/**
 * Filters attributes for the Text block's words as a part of their own.
 *
 * Empty (the default) leaves the words where they always were, directly in the tag. Any attribute
 * returned wraps them in `<span class="jb-text__label">`, which is how Pro gives the words the block's
 * entry animation when the icon has one of its own and plays first (ADR-102).
 *
 * @param array<string, string> $label_attributes Attributes for the words' wrapper.
 * @param array<string, mixed>  $attributes       The block's attributes.
 */
$jumpblocks_label_attrs = (array) apply_filters( 'jumpblocks_text_label_attributes', array(), $jumpblocks_attrs );

if ( '' !== $jumpblocks_icon && array() !== $jumpblocks_label_attrs ) {
	$jumpblocks_label_html = '';
	foreach ( $jumpblocks_label_attrs as $jumpblocks_name => $jumpblocks_value ) {
		if ( is_string( $jumpblocks_name ) && preg_match( '/^[a-z][a-z0-9-]*$/', $jumpblocks_name ) && 'class' !== $jumpblocks_name ) {
			$jumpblocks_label_html .= sprintf( ' %s="%s"', $jumpblocks_name, esc_attr( (string) $jumpblocks_value ) );
		}
	}
	$jumpblocks_content = '<span class="jb-text__label"' . $jumpblocks_label_html . '>' . $jumpblocks_content . '</span>';
}

if ( '' !== $jumpblocks_icon ) {
	$jumpblocks_icon_after = 'after' === ( $jumpblocks_attrs['iconPosition'] ?? 'before' );

	// Drives layout in style.css. Present in the editor too, or the two disagree about spacing.
	$jumpblocks_extra['data-jb-icon'] = $jumpblocks_icon_after ? 'after' : 'before';

	/*
	 * Beside: the icon hangs in its own column and a second line wraps beside it, not under it
	 * (client pilot, 2026-11-19: checklist items with an icon chip). The words become one box,
	 * because in a grid every inline element would otherwise be a cell of its own.
	 */
	if ( 'beside' === ( $jumpblocks_attrs['iconLayout'] ?? '' ) ) {
		$jumpblocks_extra['data-jb-icon-layout'] = 'beside';
		$jumpblocks_content                      = '<span class="jb-text__words">' . $jumpblocks_content . '</span>';
	}

	$jumpblocks_content = $jumpblocks_icon_after
		? $jumpblocks_content . $jumpblocks_icon
		: $jumpblocks_icon . $jumpblocks_content;
}

/*
 * The wrap link — the whole block's text as one link.
 *
 * **The tag wraps the anchor, never the reverse**: `<h2><a>…</a></h2>`, not `<a><h2>…</h2></a>`.
 * The second form is what most page builders emit and it breaks the document outline, because a
 * heading nested inside a phrasing-content element is not a heading as far as the parser is
 * concerned.
 *
 * It is **declined, not applied destructively, when the text already contains a link.** Nested
 * anchors are invalid HTML; browsers "recover" by closing the outer one early, which silently
 * produces a DOM nobody wrote and a link that stops where the inner one starts. The two honest
 * options are to strip the inner links or to skip the wrapper, and skipping is the one that does
 * not delete something the user typed. The editor says so in plain language rather than leaving
 * the setting looking applied.
 */
$jumpblocks_wrap_url = trim( (string) ( $jumpblocks_attrs['wrapLinkUrl'] ?? '' ) );
$jumpblocks_can_wrap = '' !== $jumpblocks_wrap_url && ! preg_match( '/<a[\s>]/i', $jumpblocks_content );

if ( $jumpblocks_can_wrap ) {
	// Marks the block as linked in *both* contexts. The editor has no real anchor to style — a
	// nested editable anchor fights RichText — so the appearance hangs off this attribute and the
	// front end gets the anchor as well, for the navigation.
	$jumpblocks_extra['data-jb-wrap-link'] = '1';

	$jumpblocks_rel = '';
	if ( ! empty( $jumpblocks_attrs['wrapLinkNewTab'] ) ) {
		// `noopener` is implied by `target="_blank"` in every browser we target, but stating it
		// costs nothing and survives the page being scraped into a context that does not.
		$jumpblocks_rel = ' target="_blank" rel="noopener"';
	}

	$jumpblocks_content = sprintf(
		'<a href="%s"%s>%s</a>',
		esc_url( $jumpblocks_wrap_url ),
		$jumpblocks_rel, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- literal.
		$jumpblocks_content
	);
}

if ( ! function_exists( 'jumpblocks_text_kses' ) ) {
	/**
	 * Filter Text+'s content: post tags plus the icon's SVG, and color functions in `style`.
	 *
	 * Core's text color writes `<mark style="background-color:rgba(0,0,0,0);color:#c00">`, and
	 * `safecss_filter_attr()` drops the `rgba()` — leaving a bare `<mark>`, which the browser paints
	 * **yellow**. Red words came out red-on-yellow on the page (2026-11-16). So, for this call only,
	 * a declaration whose value is nothing but numeric color functions is allowed through.
	 *
	 * @param string $content Content.
	 * @return string Filtered content.
	 */
	function jumpblocks_text_kses( string $content ): string {
		$allow_colors = static function ( bool $allow, string $css ): bool {
			$value = trim( (string) substr( $css, (int) strpos( $css, ':' ) + 1 ) );
			return $allow || 1 === preg_match( '/^(?:(?:rgba?|hsla?)\(\s*[\d.%\s,\/-]+\)\s*)+$/i', $value );
		};
		add_filter( 'safecss_filter_attr_allow_css', $allow_colors, 10, 2 );
		$clean = wp_kses( $content, Icons::allowed_html() );
		remove_filter( 'safecss_filter_attr_allow_css', $allow_colors, 10 );
		return $clean;
	}
}

printf(
	'<%1$s %2$s>%3$s</%1$s>',
	esc_attr( $jumpblocks_tag ),
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	/*
	 * `wp_kses_post()` strips `<svg>` outright, so the icon is merged into the allowed tags rather
	 * than the content going through unfiltered. The markup is ours — generated at build time from
	 * `lucide-static` — but the *content* around it is not, so it still has to be filtered.
	 */
	jumpblocks_text_kses( $jumpblocks_content ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses() with the post tags plus the icon's SVG, inside jumpblocks_text_kses().
);
