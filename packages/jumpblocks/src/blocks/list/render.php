<?php
/**
 * List+ render callback. ADR-028.
 *
 * **The structure never changes.** `<ul>` or `<ol>` with `<li>` children, always — the marker is what
 * varies. That is the accessibility non-negotiable from the brief, and it is also what lets the two
 * marker engines be an implementation detail rather than a fork in the markup.
 *
 * `role="list"` is emitted **unconditionally**, on both engines. Safari is documented to drop list
 * semantics under `list-style: none`, and that claim could not be measured here — Playwright's
 * `ariaSnapshot` computes roles from the DOM rather than reading the browser's accessibility tree,
 * so it returned byte-identical output in WebKit and Chromium. Rather than carry the unknown, the
 * role is always present: redundant on a `<ul>`, valid ARIA, a few bytes, and correct whichever way
 * the unknown resolves. ADR-028 §2.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Styles\Breakpoints;
use JumpBlocks\Styles\Value;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order, which keeps generated CSS
 * deterministic regardless of how the editor serialized the attributes.
 *
 * Composites are absent on purpose — the marker column, the separator and the grid are assembled by
 * `style.css` from the simple properties below, because `Styles\Value` allow-lists by shape and
 * refuses anything it cannot judge.
 */
$jumpblocks_style_map = array(
	'columns'                => '--jb-list-columns',
	'columnGap'              => '--jb-list-column-gap',
	'itemGap'                => '--jb-list-item-gap',

	/*
	 * Marker size and gap are **em**, not px (ADR-028). A px marker decouples from the text and
	 * breaks at every responsive font size; in em the marker column and its gap track the type
	 * without the responsive axis having to be used at all.
	 */
	'markerSize'             => '--jb-list-marker-size',
	'markerGap'              => '--jb-list-marker-gap',
	'listIndent'             => '--jb-list-indent',
	'numeralStyle'           => '--jb-list-numerals',
	'markerColor'            => '--jb-list-marker-color',
	'markerFontFamily'       => '--jb-list-marker-font-family',
	'markerFontWeight'       => '--jb-list-marker-font-weight',

	'dividerWidth'           => '--jb-list-divider-width',
	'dividerColor'           => '--jb-list-divider-color',
	'dividerStyle'           => '--jb-list-divider-style',
	'stripeBackground'       => '--jb-list-stripe-bg',
	'itemBackground'         => '--jb-list-item-bg',

	'itemPaddingBlockStart'  => '--jb-list-item-pad-bs',
	'itemPaddingBlockEnd'    => '--jb-list-item-pad-be',
	'itemPaddingInlineStart' => '--jb-list-item-pad-is',
	'itemPaddingInlineEnd'   => '--jb-list-item-pad-ie',
	'itemRadiusStartStart'   => '--jb-list-item-radius-ss',
	'itemRadiusStartEnd'     => '--jb-list-item-radius-se',
	'itemRadiusEndStart'     => '--jb-list-item-radius-es',
	'itemRadiusEndEnd'       => '--jb-list-item-radius-ee',

	/*
	 * The block's **own** outer spacing, which is what lets a list sit away from what comes before
	 * and after it without a spacer block in between. Distinct from `itemPadding`, which is inside
	 * each row — the two are never the same decision.
	 */
	/*
	 * Custom properties, read by `style.css` from a rule the page cannot out-specify (ADR-030).
	 *
	 * These were real longhands on the instance rule, and the reasoning was sound as far as it went:
	 * core's `:root :where( .is-layout-constrained ) > *` is **(0,1,0)** — a *tie* with a single
	 * class, not a loss — and ties go to source order, where the instance stylesheet prints after
	 * core's layout CSS. That won the tie, on a block theme.
	 *
	 * It was calibrated to a page that has core's layout CSS on it. A classic or hybrid theme does
	 * not: measured under Kadence, `.is-layout-constrained` matches **zero** elements and core's
	 * first-child rule is not present at all. What is present is
	 * `.single-content ul, .single-content ol` at **(0,1,1)**, which beats a single class outright —
	 * so every configured margin was discarded and a list with `48px / 32px` set computed exactly
	 * like a list with nothing set.
	 *
	 * No selector is reliably above an arbitrary theme's, so the value travels as a property the
	 * theme cannot assign and is applied once, with `!important`. Same shape as the row's width
	 * (ADR-029), for the same reason.
	 */
	'marginBlockStart'       => '--jb-list-margin-block-start',
	'marginBlockEnd'         => '--jb-list-margin-block-end',
	'marginInlineStart'      => '--jb-list-margin-inline-start',
	'marginInlineEnd'        => '--jb-list-margin-inline-end',

	'fontFamily'             => 'font-family',
	'fontSize'               => 'font-size',
	'fontWeight'             => 'font-weight',
	'lineHeight'             => 'line-height',
	'letterSpacing'          => 'letter-spacing',
	'textTransform'          => 'text-transform',
	'fontStyle'              => 'font-style',
	'textDecoration'         => 'text-decoration',
	'textColor'              => 'color',
);

/*
 * Dividers in columns (QA 2026-11-20): a rule between rows, so the first row of items draws none.
 * How many items make a row depends on the columns at each breakpoint, which a stylesheet cannot
 * read, so the reset is written per breakpoint here: the first N items without a rule, the rest with.
 */
$jumpblocks_divider_rows = static function ( string $selector ) use ( $attributes ): string {
	if ( 'divider' !== ( $attributes['itemSeparator'] ?? 'none' ) ) {
		return '';
	}
	$css   = '';
	$count = 1;
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $breakpoint ) {
		$set = Value::at( $attributes['columns'] ?? null, $breakpoint );
		if ( null !== $set && '' !== $set ) {
			$count = max( 1, (int) $set );
		}
		$item  = $selector . '[data-separator]:not([data-layout]) > .jb-list__item.jb-list__item';
		$rules = sprintf(
			'%1$s:nth-child(-n+%2$d){border-block-start:0;padding-block-start:var(--jb-list-item-pad-bs,0)}'
			. '%1$s:nth-child(n+%3$d){border-block-start:var(--jb-list-divider-width,1px) var(--jb-list-divider-style,solid) var(--jb-list-divider-color,var(--jb--color--neutral-500,currentColor));padding-block-start:var(--jb-list-item-pad-bs,var(--jb--spacing--xxs,0.5rem))}',
			$item,
			$count,
			$count + 1
		);
		$query = Breakpoints::media_query( $breakpoint );
		$css  .= null === $query ? $rules : sprintf( '@media %s{%s}', $query, $rules );
	}
	return $css;
};

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/list', $attributes, $jumpblocks_style_map, array(), $jumpblocks_divider_rows );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

$jumpblocks_ordered = 'ordered' === ( $jumpblocks_attrs['listType'] ?? 'unordered' );
$jumpblocks_tag     = $jumpblocks_ordered ? 'ol' : 'ul';

/*
 * `data-*` gates. Each both selects a rule in style.css and switches a feature on, so turning a
 * separator off clears one attribute and leaves everything it was configured with.
 *
 * Allow-listed rather than interpolated: these reach HTML attributes, and `block.json` enums are
 * editor-side validation, which is not a security boundary.
 */
$jumpblocks_extra = array(
	'class' => 'jb-list',
	'role'  => 'list',
);

/*
 * The marker kind, which is also the engine boundary.
 *
 * A bullet or a numeral can stay on native `::marker`; an icon cannot, and neither can a marker gap
 * — `::marker` takes no margin or padding, measured. The stylesheet reads this one gate and picks
 * the engine, so the choice never reaches the designer as a word.
 */
$jumpblocks_marker = $jumpblocks_ordered
	? 'numeral'
	: ( $jumpblocks_attrs['markerStyle'] ?? \JumpBlocks\Blocks\ListDefaults::marker() );

if ( in_array( $jumpblocks_marker, array( 'disc', 'circle', 'square', 'arrow', 'dash', 'icon', 'none', 'numeral' ), true ) ) {
	$jumpblocks_extra['data-marker'] = $jumpblocks_marker;
}

/*
 * Marker alignment is a **rule, not a setting** (ADR-028 §1).
 *
 * Measured: native `::marker` puts `I.` and `VIII.` on one text edge, a flex `::before` leaves them
 * ragged by 18.4px. Since the engine switches invisibly, the same list would change layout because
 * someone set a marker gap. A fixed-width column with numerals right-aligned and icons centered makes
 * both engines agree, and costs one declaration rather than an attribute nobody asked for.
 */
$jumpblocks_extra['data-align'] = $jumpblocks_ordered ? 'end' : 'center';

// Vertical alignment against the first line box, which is the one that survives a wrapping item.
if ( 'center' === ( $jumpblocks_attrs['markerAlign'] ?? 'first-line' ) ) {
	$jumpblocks_extra['data-marker-align'] = 'center';
}

/*
 * One separator, three answers.
 *
 * `itemSeparator` replaced `stripe` + `dividerStyle: none` (ADR-028 §3): a boolean and an enum that
 * could contradict each other about one question. Dividers additionally go away above one column — a
 * horizontal rule inside a grid cell reads as a random underline rather than as a separator.
 */
$jumpblocks_separator = $jumpblocks_attrs['itemSeparator'] ?? 'none';

// In columns too since QA 2026-11-20: a rule between rows, written per breakpoint above.
if ( in_array( $jumpblocks_separator, array( 'stripe', 'divider' ), true ) ) {
	$jumpblocks_extra['data-separator'] = $jumpblocks_separator;
}

// Inline is the horizontal mode — tags, meta rows, breadcrumbs — and it makes columns meaningless.
if ( 'inline' === ( Value::at( $jumpblocks_attrs['layout'] ?? null, 'desktop' ) ?? 'stack' ) ) {
	$jumpblocks_extra['data-layout'] = 'inline';
}

/*
 * Numbering. `start` and `reversed` are HTML attributes on `<ol>` rather than styles, because they
 * change the *content* of the markers and screen readers read them from the element.
 */
if ( $jumpblocks_ordered ) {
	$jumpblocks_numerals = $jumpblocks_attrs['numeralStyle'] ?? 'decimal';
	$jumpblocks_allowed  = array(
		'decimal',
		'decimal-leading-zero',
		'lower-alpha',
		'upper-alpha',
		'lower-roman',
		'upper-roman',
	);

	if ( in_array( $jumpblocks_numerals, $jumpblocks_allowed, true ) ) {
		$jumpblocks_extra['data-numerals'] = $jumpblocks_numerals;
	}

	/*
	 * The suffix after the numeral.
	 *
	 * A **gate, not a value**. The rendered form is a quoted CSS string — `'.'`, `')'` — and
	 * `Styles\Value` allow-lists by shape and would refuse one, correctly: a quoted string reaching
	 * generated CSS is exactly the injection surface that allow-list exists to close. So the choice
	 * travels as one of four names and the stylesheet owns the strings.
	 *
	 * Absent by default, which leaves the **native** marker rendering its own `1.` — setting
	 * `content` at all replaces the numeral, so an unset suffix must set nothing.
	 */
	$jumpblocks_suffix = $jumpblocks_attrs['numeralSuffix'] ?? '';
	if ( in_array( $jumpblocks_suffix, array( 'period', 'paren', 'dash', 'none' ), true ) ) {
		$jumpblocks_extra['data-suffix'] = $jumpblocks_suffix;
	}

	$jumpblocks_start = $jumpblocks_attrs['start'] ?? null;
	if ( is_numeric( $jumpblocks_start ) && 1 !== (int) $jumpblocks_start ) {
		$jumpblocks_extra['start'] = (string) (int) $jumpblocks_start;
	}

	if ( ! empty( $jumpblocks_attrs['reversed'] ) ) {
		$jumpblocks_extra['reversed'] = 'reversed';

		/*
		 * The drawn numbers read the `list-item` counter, and a reversed list's implicit reset counts
		 * its `list-item` children, of which a grid item is not one. So the reset is explicit: the
		 * first number plus one, which the first item's decrement brings to the first number.
		 */
		$jumpblocks_first          = is_numeric( $jumpblocks_start ) ? (int) $jumpblocks_start : count( $block->inner_blocks );
		$jumpblocks_extra['style'] = 'counter-reset:list-item ' . ( $jumpblocks_first + 1 );
	}
}

printf(
	'<%1$s %2$s>%3$s</%1$s>',
	esc_attr( $jumpblocks_tag ),
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	\JumpBlocks\Schema\Fallback::children( $content, $block ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped; the saved fallback around them is dropped (ADR-139).
);
