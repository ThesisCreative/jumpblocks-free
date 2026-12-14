/**
 * The Table+ inspector, as data. ADR-039.
 *
 * ## Structure is not styling, and is filed accordingly
 *
 * The header row, the header column and the footer change the *markup* — `<th scope>`, `<tfoot>` —
 * and therefore change what a screen reader announces. They are not a look, so they sit in Layout
 * beside the column list rather than under a color heading, and their help text says what they do
 * to the table rather than what they do to the border.
 *
 * ## What is missing on purpose
 *
 * There is no "enable horizontal scroll" toggle. Kadence has one, and a user who switches it off
 * gets a table that runs off the side of a phone — a setting whose only function is to break the
 * page. The scroller is always there and does nothing until it is needed.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { ColumnList } from './ColumnList.js';
import { lineWords } from './grid.js';
import { typeControls } from '../../shared/sections/typography.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { boxSetting, colorSetting, lengthSetting, lineSetting, switchSetting, trackSetting } from '../../shared/ui.js';

const CELL_PADDING = {
	top: 'cellPaddingBlockStart',
	right: 'cellPaddingInlineEnd',
	bottom: 'cellPaddingBlockEnd',
	left: 'cellPaddingInlineStart',
};

const MARGIN_BLOCK = { top: 'marginBlockStart', bottom: 'marginBlockEnd' };

const RADIUS = {
	'top-left': 'radiusStartStart',
	'top-right': 'radiusStartEnd',
	'bottom-right': 'radiusEndEnd',
	'bottom-left': 'radiusEndStart',
};

const heading = ( id, label ) => ( { id, label, heading: true, attributes: [] } );
const hasHeader = ( attributes ) => false !== attributes.headerRow || !! attributes.headerColumn;

/** The three line kinds, in the order a combination is stored. */
const LINE_KINDS = [
	{ value: 'outer', label: __( 'Outside', 'jumpblocks' ), icon: 'linesOuter' },
	{ value: 'rows', label: __( 'Rows', 'jumpblocks' ), icon: 'linesRows' },
	{ value: 'columns', label: __( 'Columns', 'jumpblocks' ), icon: 'linesColumns' },
];

/**
 * The stored name for a set of line kinds: `all`, `none`, or the kinds in order joined with `-`.
 *
 * @param {string[]} kinds Chosen kinds.
 * @return {string} `borderMode`.
 */
const lineMode = ( kinds ) => {
	const chosen = LINE_KINDS.map( ( k ) => k.value ).filter( ( k ) => kinds.includes( k ) );
	if ( 3 === chosen.length ) {
		return 'all';
	}
	return chosen.length ? chosen.join( '-' ) : 'none';
};

/**
 * The Table's panel on the settings UI library (Phase 3). Help lines moved to the docs.
 *
 * @param {Object} options             Options.
 * @param {Object} options.themeColors Our palette.
 * @return {Object[]} Panels.
 */
export function tablePanels( { themeColors } ) {
	return [
		{
			id: 'structure',
			tab: 'layout',
			title: __( 'Structure', 'jumpblocks' ),
			controls: [
				switchSetting( { id: 'headerRow', label: __( 'First row is a header', 'jumpblocks' ), keywords: 'header row heading th first top', defaultOn: true } ),
				switchSetting( { id: 'headerColumn', label: __( 'First column is a header', 'jumpblocks' ), keywords: 'header column heading th first left row scope' } ),
				switchSetting( { id: 'footerRow', label: __( 'Last row is a footer', 'jumpblocks' ), keywords: 'footer last row totals tfoot summary' } ),
				switchSetting( { id: 'footerSpan', label: __( 'Footer spans all columns', 'jumpblocks' ), keywords: 'footer span colspan note full width merge', when: ( attributes ) => !! attributes.footerRow } ),
				switchSetting( { id: 'captionHidden', label: __( 'Hide the caption', 'jumpblocks' ), keywords: 'caption hide hidden visually screen reader accessible name', when: ( attributes ) => !! attributes.caption } ),
			],
		},
		{
			id: 'columns',
			tab: 'layout',
			title: __( 'Columns', 'jumpblocks' ),
			controls: [
				{
					// The per-column list keeps its existing control inside a library row for now.
					id: 'columnWidths',
					attributes: [ 'columnWidths', 'columnAlign' ],
					library: true,
					label: __( 'Width and alignment', 'jumpblocks' ),
					keywords: 'column width alignment align size percent left right center numbers',
					render: ( ctx ) => (
						<UI.Row label={ __( 'Width and alignment', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<ColumnList attributes={ ctx.attributes } setAttributes={ ctx.setAttributes } />
						</UI.Row>
					),
				},
				trackSetting( {
					id: 'cellVerticalAlign',
					label: __( 'Vertical', 'jumpblocks' ),
					keywords: 'vertical align middle top bottom cell',
					defaultValue: 'top',
					options: [
						{ value: 'top', label: __( 'Top', 'jumpblocks' ), icon: 'alignTop' },
						{ value: 'middle', label: __( 'Middle', 'jumpblocks' ), icon: 'alignMiddle' },
						{ value: 'bottom', label: __( 'Bottom', 'jumpblocks' ), icon: 'alignBottom' },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'top' === value ? undefined : value } ),
				} ),
			],
		},
		{
			id: 'scrolling',
			tab: 'layout',
			title: __( 'Scrolling', 'jumpblocks' ),
			controls: [
				lengthSetting( { id: 'maxHeight', label: __( 'Maximum height', 'jumpblocks' ), keywords: 'max height scroll tall long body', placeholder: __( 'None', 'jumpblocks' ) } ),
				switchSetting( { id: 'stickyHeader', label: __( 'Keep the header visible', 'jumpblocks' ), keywords: 'sticky header freeze pin scroll', when: ( attributes ) => false !== attributes.headerRow } ),
				switchSetting( { id: 'stickyColumn', label: __( 'Keep the first column visible', 'jumpblocks' ), keywords: 'sticky column freeze pin scroll horizontal', when: ( attributes ) => !! attributes.headerColumn } ),
			],
		},
		{
			id: 'sizing',
			tab: 'layout',
			title: __( 'Sizing', 'jumpblocks' ),
			controls: [ lengthSetting( { id: 'maxWidth', label: __( 'Max width', 'jumpblocks' ), keywords: 'max width measure constrain', placeholder: __( 'Layout', 'jumpblocks' ) } ) ],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'cellPadding', label: __( 'Cell padding', 'jumpblocks' ), keywords: 'padding cell inside space inset', map: CELL_PADDING, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'margin', label: __( 'Margin', 'jumpblocks' ), keywords: 'margin outside space neighbors separation', map: MARGIN_BLOCK, steps: UI.SPACING_STEPS } ),
			],
		},
		{
			id: 'colors',
			tab: 'styles',
			title: __( 'Colors', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'headerBackground', label: __( 'Header background', 'jumpblocks' ), keywords: 'header background fill', themeColors } ),
				colorSetting( { id: 'headerColor', label: __( 'Header text', 'jumpblocks' ), keywords: 'header text', themeColors } ),
				colorSetting( { id: 'cellColor', label: __( 'Cell text', 'jumpblocks' ), keywords: 'cell text body', themeColors } ),
				colorSetting( { id: 'cellLinkColor', label: __( 'Link color', 'jumpblocks' ), keywords: 'link anchor href', themeColors } ),
				trackSetting( {
					id: 'stripes',
					label: __( 'Striped rows', 'jumpblocks' ),
					keywords: 'stripes zebra alternating rows banded striped',
					defaultValue: 'none',
					options: [
						{ value: 'none', label: __( 'None', 'jumpblocks' ) },
						{ value: 'even', label: __( 'Even', 'jumpblocks' ) },
						{ value: 'odd', label: __( 'Odd', 'jumpblocks' ) },
					],
				} ),
				colorSetting( { id: 'stripeColor', label: __( 'Stripe color', 'jumpblocks' ), keywords: 'stripe zebra band', themeColors, when: ( attributes ) => 'none' !== ( attributes.stripes ?? 'none' ) } ),
				colorSetting( { id: 'rowHoverColor', label: __( 'Row on hover', 'jumpblocks' ), keywords: 'hover row highlight', themeColors } ),
			],
		},
		{
			id: 'borders',
			tab: 'styles',
			title: __( 'Borders', 'jumpblocks' ),
			controls: [
				/*
				 * Lines: Outside, Rows, Columns, any combination (QA 2026-11-20). The library's
				 * multi-select; `borderMode` stores the combination by name (`all` for the three,
				 * `none` for nothing), so every saved table reads as it did.
				 */
				{
					id: 'borderMode',
					library: true,
					label: __( 'Lines', 'jumpblocks' ),
					keywords: 'border lines grid rules outer outside rows columns none',
					render: ( ctx ) => (
						<UI.Row label={ __( 'Lines', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<UI.ToggleButtons
								label={ __( 'Lines', 'jumpblocks' ) }
								state={ ctx.state }
								options={ LINE_KINDS }
								value={ lineWords( ctx.attributes.borderMode ?? 'all' ).split( ' ' ).filter( Boolean ) }
								onChange={ ( next ) => ctx.setAttributes( { borderMode: lineMode( next ) } ) }
							/>
						</UI.Row>
					),
				},
				lineSetting( { id: 'border', label: __( 'Line', 'jumpblocks' ), names: { width: 'borderWidth', style: 'borderStyle', color: 'borderColor' }, themeColors, when: ( attributes ) => 'none' !== ( attributes.borderMode ?? 'all' ) } ),
				boxSetting( { id: 'radius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner rounded', map: RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
			],
		},
		{
			id: 'type',
			tab: 'styles',
			title: __( 'Typography', 'jumpblocks' ),
			controls: [
				heading( 'groupBody', __( 'Cells', 'jumpblocks' ) ),
				...typeControls( { only: [ 'fontFamily', 'fontSize', 'lineHeight', 'letterSpacing' ], responsive: [ 'lineHeight', 'letterSpacing' ] } ),
				heading( 'groupHeader', __( 'Header', 'jumpblocks' ) ),
				...typeControls( { prefix: 'header', only: [ 'fontSize', 'fontWeight', 'textTransform' ], responsive: [ 'fontWeight', 'textTransform' ], keywords: 'header heading' } ).map( ( d ) => ( { ...d, when: hasHeader } ) ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}

export default tablePanels;
