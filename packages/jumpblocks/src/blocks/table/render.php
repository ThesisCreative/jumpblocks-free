<?php
/**
 * Table+ render callback. ADR-039.
 *
 * ## The grid is data, not blocks
 *
 * Kadence builds a table from three nested block types, so a ten-by-five table serializes as
 * sixty-one blocks and generates sixty-one instance rule sets. Here the whole grid is one `rows`
 * attribute — an array of rows, each an array of rich-text cells — rendered by this file into one
 * `<table>` with one rule set.
 *
 * That is also the shape a machine writer wants. `rows: [["Plan","Price"],["Pro","$20"]]` is the
 * data model a Figma import or a prompt-to-page generator already has; nested blocks would make it
 * re-derive a grid from a tree (Principle 4).
 *
 * ## It is a real table, so it says so
 *
 * `<th scope>`, `<caption>`, `<thead>`/`<tbody>`/`<tfoot>`. A screen reader announces a cell with
 * its row and column headers only when the markup declares them, and a grid of `<div>`s announces
 * nothing at all — which is why the header row and header column are structural attributes rather
 * than styling ones.
 *
 * ## Widths are inline, and not responsive, deliberately
 *
 * Column widths reach the page as `style` on `<col>`, which the editor writes identically. The
 * alternative — per-breakpoint widths — would need `nth-child` rules inside media queries, and
 * generated instance CSS exists on the page and nowhere in the canvas (the split that shipped
 * Highlight+ looking wrong in the editor). Below the point where columns stop fitting the table
 * scrolls, so a second set of widths would have little to do.
 *
 * @var array    $attributes Block attributes.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Styles\Value;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order, which keeps the generated CSS
 * deterministic however the editor serialized the attributes.
 *
 * All of it travels as custom properties consumed by `style.css`, never as descendant rules: the
 * instance class lands on the wrapper, and these values are needed on cells, header cells and rows.
 * `Renderer::prepare()`'s `$parts` could reach them and must not — see the note in that file.
 */
$jumpblocks_style_map = array(
	'marginBlockStart'       => '--jb-table-margin-block-start',
	'marginBlockEnd'         => '--jb-table-margin-block-end',
	'marginInlineStart'      => '--jb-table-margin-inline-start',
	'marginInlineEnd'        => '--jb-table-margin-inline-end',

	'maxWidth'               => '--jb-table-max-width',
	'cellVerticalAlign'      => '--jb-table-cell-valign',
	'maxHeight'              => '--jb-table-max-height',

	'stripeColor'            => '--jb-table-stripe-color',
	'rowHoverColor'          => '--jb-table-row-hover-color',
	'headerBackground'       => '--jb-table-header-bg',
	'headerColor'            => '--jb-table-header-color',
	'cellColor'              => '--jb-table-cell-color',
	'cellLinkColor'          => '--jb-table-cell-link-color',

	'borderWidth'            => '--jb-table-border-width',
	'borderStyle'            => '--jb-table-border-style',
	'borderColor'            => '--jb-table-border-color',

	'cellPaddingBlockStart'  => '--jb-table-cell-pad-bs',
	'cellPaddingBlockEnd'    => '--jb-table-cell-pad-be',
	'cellPaddingInlineStart' => '--jb-table-cell-pad-is',
	'cellPaddingInlineEnd'   => '--jb-table-cell-pad-ie',

	'fontFamily'             => '--jb-table-font-family',
	'fontSize'               => '--jb-table-font-size',
	'lineHeight'             => '--jb-table-line-height',
	'letterSpacing'          => '--jb-table-letter-spacing',

	'headerFontSize'         => '--jb-table-header-font-size',
	'headerFontWeight'       => '--jb-table-header-font-weight',
	'headerTextTransform'    => '--jb-table-header-text-transform',

	'radiusStartStart'       => '--jb-table-radius-ss',
	'radiusStartEnd'         => '--jb-table-radius-se',
	'radiusEndStart'         => '--jb-table-radius-es',
	'radiusEndEnd'           => '--jb-table-radius-ee',
);

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/table', $attributes, $jumpblocks_style_map );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/**
 * The grid, reduced to a rectangle of strings.
 *
 * Stored content is not trusted input: `rows` is whatever was in the post, so a row that is not an
 * array and a cell that is not a string are dropped rather than interpolated. `wp_kses_post` on each
 * cell is what allows a cell to carry a link or a bold run without allowing it to carry a `<script>`.
 */
$jumpblocks_rows = array();
foreach ( (array) ( $jumpblocks_attrs['rows'] ?? array() ) as $jumpblocks_row ) {
	if ( ! is_array( $jumpblocks_row ) ) {
		continue;
	}

	$jumpblocks_cells = array();
	foreach ( $jumpblocks_row as $jumpblocks_cell ) {
		$jumpblocks_cells[] = is_string( $jumpblocks_cell ) ? wp_kses_post( $jumpblocks_cell ) : '';
	}

	$jumpblocks_rows[] = $jumpblocks_cells;
}

// Nothing to draw, and an empty `<table>` is invalid markup as well as pointless.
if ( array() === $jumpblocks_rows ) {
	return;
}

$jumpblocks_width = 0;
foreach ( $jumpblocks_rows as $jumpblocks_row ) {
	$jumpblocks_width = max( $jumpblocks_width, count( $jumpblocks_row ) );
}

/*
 * Per-column alignment, allow-listed and mapped to CSS. It reaches each cell as an inline `style`
 * rather than `<col>`, because `text-align` is not one of the four properties a `<col>` can pass to
 * the cells in its column — a `<col>` carries width, background, border and visibility, and nothing
 * else. Measured rather than assumed: the first attempt styled the column and moved no text.
 */
$jumpblocks_align_css = array(
	'start'  => 'start',
	'center' => 'center',
	'end'    => 'end',
);
$jumpblocks_aligns    = array();
foreach ( (array) ( $jumpblocks_attrs['columnAlign'] ?? array() ) as $jumpblocks_index => $jumpblocks_align ) {
	if ( is_string( $jumpblocks_align ) && isset( $jumpblocks_align_css[ $jumpblocks_align ] ) ) {
		$jumpblocks_aligns[ (int) $jumpblocks_index ] = $jumpblocks_align_css[ $jumpblocks_align ];
	}
}

/**
 * One cell.
 *
 * @param string $content Already-sanitized cell markup.
 * @param string $tag     `th` or `td`.
 * @param string $scope   Scope attribute for a `th`, or ''.
 * @param int    $column  Zero-based column index.
 * @return string Cell markup.
 */
$jumpblocks_cell_markup = static function ( string $content, string $tag, string $scope, int $column ) use ( $jumpblocks_aligns ): string {
	$attr = '';
	if ( '' !== $scope ) {
		$attr .= sprintf( ' scope="%s"', esc_attr( $scope ) );
	}
	if ( isset( $jumpblocks_aligns[ $column ] ) ) {
		$attr .= sprintf( ' style="text-align:%s"', esc_attr( $jumpblocks_aligns[ $column ] ) );
	}

	return sprintf( '<%1$s%2$s>%3$s</%1$s>', $tag, $attr, $content );
};

$jumpblocks_header_row    = ! empty( $jumpblocks_attrs['headerRow'] );
$jumpblocks_header_column = ! empty( $jumpblocks_attrs['headerColumn'] );

/*
 * A footer needs a row that is not already the header. With one row and both switched on, the
 * header wins — a single row is a heading, and rendering it as a footer as well would emit it twice.
 */
$jumpblocks_footer_row = ! empty( $jumpblocks_attrs['footerRow'] )
	&& count( $jumpblocks_rows ) > ( $jumpblocks_header_row ? 1 : 0 );

/**
 * One row, as `<tr>`.
 *
 * @param array $cells    Sanitized cells.
 * @param bool  $is_head  Whether this row is the header row.
 * @return string Row markup.
 */
$jumpblocks_emphasized = array_map( 'intval', array_filter( (array) ( $jumpblocks_attrs['emphasizedRows'] ?? array() ), 'is_numeric' ) );

$jumpblocks_row_markup = static function (
	array $cells,
	bool $is_head,
	int $index = -1
) use (
	$jumpblocks_cell_markup,
	$jumpblocks_header_column,
	$jumpblocks_width,
	$jumpblocks_emphasized
): string {
	$out = '';
	for ( $column = 0; $column < $jumpblocks_width; $column++ ) {
		// Short rows are padded, so every row has the same number of cells. A ragged `<tr>` makes
		// the browser reflow the column widths and puts a hole in the grid.
		$content = $cells[ $column ] ?? '';

		if ( $is_head ) {
			$out .= $jumpblocks_cell_markup( $content, 'th', 'col', $column );
			continue;
		}

		if ( $jumpblocks_header_column && 0 === $column ) {
			$out .= $jumpblocks_cell_markup( $content, 'th', 'row', $column );
			continue;
		}

		$out .= $jumpblocks_cell_markup( $content, 'td', '', $column );
	}

	// An emphasized row (F66): one the designer marked, by its index in `rows`.
	return ( in_array( $index, $jumpblocks_emphasized, true ) ? '<tr class="is-emphasized">' : '<tr>' ) . $out . '</tr>';
};

$jumpblocks_body = $jumpblocks_rows;
$jumpblocks_head = $jumpblocks_header_row ? array_shift( $jumpblocks_body ) : null;
$jumpblocks_foot = $jumpblocks_footer_row ? array_pop( $jumpblocks_body ) : null;

/*
 * `<colgroup>`, carrying the widths. Every width is validated through `Styles\Value`, which
 * allow-lists by shape — these are interpolated into a `style` attribute and arrive from stored
 * content, so the allow-list is a security boundary rather than a formatting rule.
 */
$jumpblocks_colgroup = '';
$jumpblocks_widths   = (array) ( $jumpblocks_attrs['columnWidths'] ?? array() );
for ( $jumpblocks_i = 0; $jumpblocks_i < $jumpblocks_width; $jumpblocks_i++ ) {
	$jumpblocks_w         = Value::to_css( $jumpblocks_widths[ $jumpblocks_i ] ?? null );
	$jumpblocks_colgroup .= null === $jumpblocks_w
		? '<col />'
		: sprintf( '<col style="width:%s" />', esc_attr( $jumpblocks_w ) );
}

$jumpblocks_markup = '<colgroup>' . $jumpblocks_colgroup . '</colgroup>';

$jumpblocks_caption = trim( wp_kses_post( (string) ( $jumpblocks_attrs['caption'] ?? '' ) ) );
if ( '' !== $jumpblocks_caption ) {
	// `<caption>` must be the table's first child, before `<colgroup>`, or it is not a caption.
	// Hidden (F66): still the table's name for a screen reader, just not drawn.
	$jumpblocks_markup = sprintf(
		'<caption class="jb-table__caption%s">%s</caption>',
		empty( $jumpblocks_attrs['captionHidden'] ) ? '' : ' jb-sr-only',
		$jumpblocks_caption
	) . $jumpblocks_markup;
}

if ( null !== $jumpblocks_head ) {
	$jumpblocks_markup .= '<thead>' . $jumpblocks_row_markup( $jumpblocks_head, true ) . '</thead>';
}

$jumpblocks_tbody = '';
foreach ( $jumpblocks_body as $jumpblocks_offset => $jumpblocks_row ) {
	$jumpblocks_tbody .= $jumpblocks_row_markup( $jumpblocks_row, false, $jumpblocks_offset + ( null === $jumpblocks_head ? 0 : 1 ) );
}
$jumpblocks_markup .= '<tbody>' . $jumpblocks_tbody . '</tbody>';

if ( null !== $jumpblocks_foot ) {
	/*
	 * A spanning footer (F66): one cell across every column, holding the first cell's content, for
	 * a note or a total that is a sentence rather than a row of values. A `td`, so it reads in the
	 * body's type rather than as a header cell. Mirrors `EditableGrid.js`.
	 */
	$jumpblocks_markup .= empty( $jumpblocks_attrs['footerSpan'] )
		? '<tfoot>' . $jumpblocks_row_markup( $jumpblocks_foot, false, count( $jumpblocks_rows ) - 1 ) . '</tfoot>'
		: sprintf(
			'<tfoot><tr%s><td colspan="%d">%s</td></tr></tfoot>',
			in_array( count( $jumpblocks_rows ) - 1, $jumpblocks_emphasized, true ) ? ' class="is-emphasized"' : '',
			$jumpblocks_width,
			$jumpblocks_foot[0] ?? ''
		);
}

/*
 * `data-*` gates. Each selects a rule in `style.css` rather than carrying a value, so a gate is
 * either present and meaningful or absent. Allow-listed because they reach HTML attributes, and
 * `block.json` defaults are editor-side validation rather than a security boundary.
 */
$jumpblocks_extra = array( 'class' => 'jb-table' );

/*
 * Lines: Outside, Rows and Columns in any combination (QA 2026-11-20). `borderMode` names the
 * combination; `data-lines` spells it as words the stylesheet matches one at a time.
 */
$jumpblocks_line_modes = array(
	'all'           => 'outer rows columns',
	'none'          => '',
	'outer'         => 'outer',
	'rows'          => 'rows',
	'columns'       => 'columns',
	'outer-rows'    => 'outer rows',
	'outer-columns' => 'outer columns',
	'rows-columns'  => 'rows columns',
);
$jumpblocks_borders    = $jumpblocks_attrs['borderMode'] ?? 'all';
if ( isset( $jumpblocks_line_modes[ $jumpblocks_borders ] ) ) {
	$jumpblocks_extra['data-borders'] = $jumpblocks_borders;
	$jumpblocks_extra['data-lines']   = $jumpblocks_line_modes[ $jumpblocks_borders ];
}

$jumpblocks_stripes = $jumpblocks_attrs['stripes'] ?? 'none';
if ( in_array( $jumpblocks_stripes, array( 'even', 'odd' ), true ) ) {
	$jumpblocks_extra['data-stripes'] = $jumpblocks_stripes;
}

if ( $jumpblocks_header_row && ! empty( $jumpblocks_attrs['stickyHeader'] ) ) {
	$jumpblocks_extra['data-sticky-header'] = 'true';
}

if ( $jumpblocks_header_column && ! empty( $jumpblocks_attrs['stickyColumn'] ) ) {
	$jumpblocks_extra['data-sticky-column'] = 'true';
}

// Any column width set: the designer sizes the columns, and the auto balance stands aside (F66).
if ( array() !== array_filter( (array) ( $jumpblocks_attrs['columnWidths'] ?? array() ) ) ) {
	$jumpblocks_extra['data-widths'] = 'set';
}

/*
 * The scroller is a separate element from the block, because it has to be the element with
 * `overflow`, and the block has to be the element with the margin and the max-width. Chromium makes
 * a scrollable box keyboard-focusable on its own, so a table wide enough to scroll is reachable by
 * Tab and a table that fits is not — measured, and the reason no `tabindex` is added here. Adding
 * one would make every table a tab stop, including the ones with nothing to scroll.
 */
printf(
	'<div %1$s><div class="jb-table__scroller"><table class="jb-table__table">%2$s</table></div></div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_markup // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Cells pass through wp_kses_post above; every attribute is escaped or allow-listed.
);
