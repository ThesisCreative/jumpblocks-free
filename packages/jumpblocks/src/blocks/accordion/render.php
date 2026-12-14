<?php
/**
 * Accordion+ render callback. ADR-031.
 *
 * The parent owns every design decision and the panes own none, which is the same split List+
 * uses and the reason a twelve-pane accordion emits one stylesheet rule set rather than twelve.
 *
 * **No JavaScript is enqueued, deliberately.** Measured in Chromium 151 before this was written:
 * `<details name>` gives an exclusive group natively, `interpolate-size` and `::details-content`
 * animate the open, and the keyboard and ARIA come with the element. Locked Decision 3 expects a
 * behavioral block to ship a runtime; this one has nothing left for a runtime to do. See ADR-031,
 * which proposes the amendment that covers it.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Styles\Value;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order, which is what makes the generated
 * CSS deterministic regardless of how the editor serialized the attributes.
 *
 * Almost all of it travels as custom properties: the values are consumed by `style.css`, which
 * composes them onto the trigger, the title, the icon and the content — four elements the instance
 * rule cannot address on its own, because the instance class lands on the accordion.
 */
$jumpblocks_style_map = array(
	/*
	 * The block's own margin, as a custom property applied with `!important` in `style.css`
	 * (ADR-030). Every parent block carries one so a designer can separate it from its neighbors
	 * without a spacer, and every one of them has to survive a theme that styles the content area.
	 */
	'marginBlockStart'              => '--jb-acc-margin-block-start',
	'marginBlockEnd'                => '--jb-acc-margin-block-end',
	'marginInlineStart'             => '--jb-acc-margin-inline-start',
	'marginInlineEnd'               => '--jb-acc-margin-inline-end',

	'maxWidth'                      => '--jb-acc-max-width',
	'columnGap'                     => '--jb-acc-column-gap',
	'paneGap'                       => '--jb-acc-pane-gap',
	'contentMinHeight'              => '--jb-acc-content-min-height',

	'titleColor'                    => '--jb-acc-title-color',
	'titleBackground'               => '--jb-acc-title-bg',
	'iconColor'                     => '--jb-acc-icon-color',
	'titleBorderColor'              => '--jb-acc-title-border-color',
	'titleBorderBlockStartWidth'    => '--jb-acc-title-border-bs',
	'titleBorderInlineEndWidth'     => '--jb-acc-title-border-ie',
	'titleBorderBlockEndWidth'      => '--jb-acc-title-border-be',
	'titleBorderInlineStartWidth'   => '--jb-acc-title-border-is',
	'titleBorderStyle'              => '--jb-acc-title-border-style',
	'titleBorderBlockStartColor'    => '--jb-acc-title-border-bs-color',
	'titleBorderInlineEndColor'     => '--jb-acc-title-border-ie-color',
	'titleBorderBlockEndColor'      => '--jb-acc-title-border-be-color',
	'titleBorderInlineStartColor'   => '--jb-acc-title-border-is-color',
	'titleBorderBlockStartStyle'    => '--jb-acc-title-border-bs-style',
	'titleBorderInlineEndStyle'     => '--jb-acc-title-border-ie-style',
	'titleBorderBlockEndStyle'      => '--jb-acc-title-border-be-style',
	'titleBorderInlineStartStyle'   => '--jb-acc-title-border-is-style',
	'titleRadiusStartStart'         => '--jb-acc-title-radius-ss',
	'titleRadiusStartEnd'           => '--jb-acc-title-radius-se',
	'titleRadiusEndStart'           => '--jb-acc-title-radius-es',
	'titleRadiusEndEnd'             => '--jb-acc-title-radius-ee',

	'titleFontFamily'               => '--jb-acc-title-font-family',
	'titleFontSize'                 => '--jb-acc-title-font-size',
	'titleFontWeight'               => '--jb-acc-title-font-weight',
	'titleLineHeight'               => '--jb-acc-title-line-height',
	'titleLetterSpacing'            => '--jb-acc-title-letter-spacing',
	'titleTextTransform'            => '--jb-acc-title-text-transform',

	'titlePaddingBlockStart'        => '--jb-acc-title-pad-bs',
	'titlePaddingBlockEnd'          => '--jb-acc-title-pad-be',
	'titlePaddingInlineStart'       => '--jb-acc-title-pad-is',
	'titlePaddingInlineEnd'         => '--jb-acc-title-pad-ie',

	'iconSize'                      => '--jb-acc-icon-size',
	'iconGap'                       => '--jb-acc-icon-gap',

	'contentColor'                  => '--jb-acc-content-color',
	'contentLinkColor'              => '--jb-acc-content-link-color',
	'contentBackground'             => '--jb-acc-content-bg',
	'contentBorderColor'            => '--jb-acc-content-border-color',
	'contentBorderBlockStartWidth'  => '--jb-acc-content-border-bs',
	'contentBorderInlineEndWidth'   => '--jb-acc-content-border-ie',
	'contentBorderBlockEndWidth'    => '--jb-acc-content-border-be',
	'contentBorderInlineStartWidth' => '--jb-acc-content-border-is',
	'contentBorderStyle'            => '--jb-acc-content-border-style',
	'contentBorderBlockStartColor'  => '--jb-acc-content-border-bs-color',
	'contentBorderInlineEndColor'   => '--jb-acc-content-border-ie-color',
	'contentBorderBlockEndColor'    => '--jb-acc-content-border-be-color',
	'contentBorderInlineStartColor' => '--jb-acc-content-border-is-color',
	'contentBorderBlockStartStyle'  => '--jb-acc-content-border-bs-style',
	'contentBorderInlineEndStyle'   => '--jb-acc-content-border-ie-style',
	'contentBorderBlockEndStyle'    => '--jb-acc-content-border-be-style',
	'contentBorderInlineStartStyle' => '--jb-acc-content-border-is-style',
	'contentRadiusStartStart'       => '--jb-acc-content-radius-ss',
	'contentRadiusStartEnd'         => '--jb-acc-content-radius-se',
	'contentRadiusEndStart'         => '--jb-acc-content-radius-es',
	'contentRadiusEndEnd'           => '--jb-acc-content-radius-ee',
	'contentPaddingBlockStart'      => '--jb-acc-content-pad-bs',
	'contentPaddingBlockEnd'        => '--jb-acc-content-pad-be',
	'contentPaddingInlineStart'     => '--jb-acc-content-pad-is',
	'contentPaddingInlineEnd'       => '--jb-acc-content-pad-ie',
);

/*
 * A title's states are its own (QA 2026-11-20): Hover is that title under the pointer, Opened is
 * its pane open. They were the wrapper's `:hover` and `:focus-visible`, so hovering anywhere in an
 * accordion recolored every title, and Focus (the wrapper is never focused) never drew at all.
 * Keyboard focus is the ring from Styles › Focus.
 */
$jumpblocks_states   = array(
	'hover'  => ' .jb-accordion__trigger:hover',
	'active' => ' .jb-accordion__pane[open] > .jb-accordion__trigger',
);
$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/accordion', \JumpBlocks\Styles\BorderSides::resolve( $attributes, array( 'title', 'content' ) ), $jumpblocks_style_map, array(), null, $jumpblocks_states );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/*
 * `data-*` gates. Each selects a rule in `style.css` rather than carrying a value, so a gate is
 * either present and meaningful or absent — there is no half-configured state to render.
 *
 * Allow-listed rather than interpolated: these reach HTML attributes, and `block.json` enums are
 * editor-side validation, which is not a security boundary.
 */
$jumpblocks_extra = array( 'class' => 'jb-accordion' );

$jumpblocks_icon = $jumpblocks_attrs['iconStyle'] ?? 'chevron';
if ( in_array( $jumpblocks_icon, array( 'chevron', 'plus', 'arrow', 'none' ), true ) ) {
	$jumpblocks_extra['data-icon'] = $jumpblocks_icon;
}

if ( 'start' === ( $jumpblocks_attrs['iconSide'] ?? 'end' ) ) {
	$jumpblocks_extra['data-icon-side'] = 'start';
}

/*
 * Columns flow **across then down** — a CSS grid, not `column-count`.
 *
 * `column-count` fills the first column top to bottom, so the visual order and the DOM order stop
 * agreeing and a screen reader steps through the panes in an order nobody sees. The same reasoning
 * as List+'s columns, and the reason this is a grid even though `column-count` is fewer lines.
 */
$jumpblocks_content = $content;
$jumpblocks_columns = (int) ( Value::at( $jumpblocks_attrs['columns'] ?? null, 'desktop' ) ?? 1 );
if ( $jumpblocks_columns > 1 ) {
	$jumpblocks_extra['data-columns'] = (string) min( 3, $jumpblocks_columns );

	/*
	 * Down, then across (F67, stress test 2026-11-18): items 1 to 4 in the first column, 5 to 8 in
	 * the second, as Corporate's design reads. Real columns, one wrapper each, so opening a pane
	 * grows its own column and leaves no hole beside it, and the reading order is the visual order
	 * down each column. Below the tablet step the wrappers are `display: contents`: one column, in
	 * order. Opt-in; across-then-down stays the default.
	 */
	if ( 'down' === ( $jumpblocks_attrs['columnFlow'] ?? null ) ) {
		$jumpblocks_extra['data-flow'] = 'down';

		$jumpblocks_panes = array();
		foreach ( $block->inner_blocks as $jumpblocks_inner ) {
			$jumpblocks_panes[] = $jumpblocks_inner->render();
		}
		$jumpblocks_per     = (int) ceil( count( $jumpblocks_panes ) / min( 3, $jumpblocks_columns ) );
		$jumpblocks_content = '';
		foreach ( array_chunk( $jumpblocks_panes, max( 1, $jumpblocks_per ) ) as $jumpblocks_chunk ) {
			$jumpblocks_content .= '<div class="jb-accordion__column">' . implode( '', $jumpblocks_chunk ) . '</div>';
		}
	}

	if ( ! empty( $jumpblocks_attrs['columnTopRule'] ) ) {
		$jumpblocks_extra['data-column-rule'] = '';
	}
}

/*
 * FAQ schema, emitted only when it can be valid.
 *
 * The toggle used to store a boolean nothing read — switching it on did literally nothing, which is
 * the same shape of dead setting the margin bug was. It is emitted here rather than in `wp_head`
 * because at `wp_head` nothing has rendered and the pane titles and answers are not known yet; the
 * same reasoning `Runtime\Motion` gives for enqueuing after render.
 *
 * **Schema needs plain answers.** Google reads `acceptedAnswer.text` as text, and a pane holding an
 * image, a button or a nested block has no honest text to give. Rather than emit markup describing
 * content that is not there, a pane whose answer strips to nothing is left out — and if that empties
 * the list, no script is printed at all. Invalid structured data is worse than none: it is a
 * penalty rather than an omission.
 */
if ( ! empty( $jumpblocks_attrs['faqSchema'] ) ) {
	$jumpblocks_entries = array();

	foreach ( $block->inner_blocks as $jumpblocks_pane ) {
		if ( 'jumpblocks/accordion-pane' !== $jumpblocks_pane->name ) {
			continue;
		}

		$jumpblocks_question = trim( wp_strip_all_tags( (string) ( $jumpblocks_pane->attributes['title'] ?? '' ) ) );

		/*
		 * The answer is the pane's *children*, not the pane.
		 *
		 * `$pane->render()` returns the whole `<details>`, summary included, so stripping its tags
		 * produced an answer that began by repeating the question — measured:
		 * "What are your hours?Nine to five, weekdays." Rendering the inner blocks alone is the
		 * content a reader would call the answer.
		 */
		$jumpblocks_answer = '';
		foreach ( $jumpblocks_pane->inner_blocks as $jumpblocks_child ) {
			$jumpblocks_answer .= $jumpblocks_child->render();
		}
		$jumpblocks_answer = trim( wp_strip_all_tags( $jumpblocks_answer ) );

		// The question is the pane title; an untitled pane is not a question and cannot be one.
		if ( '' === $jumpblocks_question || '' === $jumpblocks_answer ) {
			continue;
		}

		$jumpblocks_entries[] = array(
			'@type'          => 'Question',
			'name'           => $jumpblocks_question,
			'acceptedAnswer' => array(
				'@type' => 'Answer',
				'text'  => $jumpblocks_answer,
			),
		);
	}

	if ( array() !== $jumpblocks_entries ) {
		printf(
			'<script type="application/ld+json">%s</script>',
			wp_json_encode(
				array(
					'@context'   => 'https://schema.org',
					'@type'      => 'FAQPage',
					'mainEntity' => $jumpblocks_entries,
				),
				// HEX_TAG writes every < and > as \u003C / \u003E, so no text can close this <script>,
				// whatever tag stripping above might miss (release security pass, 2026-11-16).
				JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG
			) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_json_encode with JSON_HEX_TAG: safe inside <script>.
		);
	}
}

printf(
	'<div %1$s>%2$s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
);
