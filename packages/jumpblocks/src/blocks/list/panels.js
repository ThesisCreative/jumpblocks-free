/**
 * The List+ inspector, as data. ADR-028.
 *
 * ## Layout leads, and the panel opens there
 *
 * Convention puts Styles first. The first decision on a list is nearly always *stack or inline, one
 * column or three* — it changes what every other setting means, and inline mode hides `columns`
 * outright. So Arrangement is the section that opens.
 *
 * ## The settings interact badly in pairs, and the panel is where that is resolved
 *
 * This block has few settings and several of them contradict each other. Most of the work here is
 * making the bad pairs **impossible** rather than merely discouraged:
 *
 * | Pair | Resolution |
 * | --- | --- |
 * | Stripe + divider | one control, three options |
 * | Divider + multi-column | the separator hides above one column |
 * | Bullet + icon | a branch selector; one visible at a time |
 * | Centered marker + wrapping item | both kept, `first-line` default, **no warning** |
 *
 * The last one is the exception that proves the rule: it is visible the instant it happens and it is
 * a taste call, so it gets a default rather than a guard.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { typeControls } from '../../shared/sections/typography.js';
import { MARGIN_SIDES } from '../../shared/boxAttributes.js';
import { marginBox } from '../../shared/sections/margin.js';
import { ICON_CATEGORIES, ICON_SET } from '../../shared/icon-index.js';
import { pickerCategories, pickerIcons } from '../../shared/IconMark.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { boxSetting, colorSetting, countSetting, lengthSetting, lineSetting, switchSetting, trackSetting } from '../../shared/ui.js';
import { siteMarker } from './siteMarker.js';

/** Physical side => the item's own padding attribute. */
const ITEM_PADDING = {
	top: 'itemPaddingBlockStart',
	right: 'itemPaddingInlineEnd',
	bottom: 'itemPaddingBlockEnd',
	left: 'itemPaddingInlineStart',
};

/** Physical corner => the item's own radius attribute, clockwise from the top left. */
const ITEM_RADIUS = {
	'top-left': 'itemRadiusStartStart',
	'top-right': 'itemRadiusStartEnd',
	'bottom-right': 'itemRadiusEndEnd',
	'bottom-left': 'itemRadiusEndStart',
};

/** The six numeral systems, drawn as what they produce rather than named. */
const NUMERALS = [
	{ value: 'decimal', label: '1.' },
	{ value: 'decimal-leading-zero', label: '01.' },
	{ value: 'lower-alpha', label: 'a.' },
	{ value: 'upper-alpha', label: 'A.' },
	{ value: 'lower-roman', label: 'i.' },
	{ value: 'upper-roman', label: 'I.' },
];

/** The bullet shapes, drawn rather than named. Arrow added QA 2026-11-20. */
export const BULLETS = [
	{ value: 'disc', label: '●' },
	{ value: 'circle', label: '○' },
	{ value: 'square', label: '■' },
	{ value: 'arrow', label: '→' },
	{ value: 'dash', label: '—' },
];

const ordered = ( attributes ) => 'ordered' === ( attributes.listType ?? 'unordered' );
const markerOf = ( attributes ) => attributes.markerStyle ?? siteMarker();
const bulleted = ( attributes ) => ! ordered( attributes ) && ! [ 'icon', 'none' ].includes( markerOf( attributes ) );

/**
 * The List panel on the settings UI library (Phase 3). Help lines and the "dividers do not apply
 * across columns" note moved to the docs; the marker font is two plain rows rather than a reveal.
 *
 * @param {Object} options             Options.
 * @param {Array}  options.themeColors The host theme's palette.
 * @return {Object[]} Panels.
 */
export function listPanels( { themeColors } ) {
	return [
		{
			id: 'arrangement',
			tab: 'layout',
			title: __( 'Arrangement', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'layout',
					label: __( 'Direction', 'jumpblocks' ),
					keywords: 'direction stack inline horizontal vertical row',
					defaultValue: 'stack',
					responsive: true,
					options: [
						{ value: 'stack', label: __( 'Stack', 'jumpblocks' ) },
						{ value: 'inline', label: __( 'Inline', 'jumpblocks' ) },
					],
				} ),
				countSetting( { id: 'columns', label: __( 'Columns', 'jumpblocks' ), keywords: 'columns multi column grid', min: 1, max: 4, defaultValue: 1, responsive: true, when: ( attributes ) => 'inline' !== ( attributes.layout ?? 'stack' ) } ),
				// The two axes of one `gap` declaration (rows, columns); stored as before.
				lengthSetting( { id: 'itemGap', label: __( 'Row gap', 'jumpblocks' ), keywords: 'gap space between items rows rhythm', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
				lengthSetting( { id: 'columnGap', label: __( 'Column gap', 'jumpblocks' ), keywords: 'gap space between columns', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [ marginBox( MARGIN_SIDES, 'margin outer space around separation between blocks' ) ],
		},
		{
			id: 'markers',
			tab: 'styles',
			title: __( 'Markers', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'listType',
					label: __( 'List type', 'jumpblocks' ),
					keywords: 'list type bulleted numbered ordered unordered',
					defaultValue: 'unordered',
					options: [
						{ value: 'unordered', label: __( 'Bulleted', 'jumpblocks' ) },
						{ value: 'ordered', label: __( 'Numbered', 'jumpblocks' ) },
					],
				} ),
				// Bullet, icon or none. A hidden branch keeps its values: back to Bullet restores the shape.
				trackSetting( {
					id: 'markerStyle',
					label: __( 'Marker', 'jumpblocks' ),
					keywords: 'marker bullet icon none shape',
					defaultValue: 'bullet',
					options: [
						{ value: 'bullet', label: __( 'Bullet', 'jumpblocks' ) },
						{ value: 'icon', label: __( 'Icon', 'jumpblocks' ) },
						{ value: 'none', label: __( 'None', 'jumpblocks' ) },
					],
					read: ( attributes ) => {
						const marker = markerOf( attributes );
						return 'icon' === marker || 'none' === marker ? marker : 'bullet';
					},
					write: ( setAttributes, attributes ) => ( name, next ) =>
						setAttributes( { markerStyle: 'bullet' === next || undefined === next ? attributes.markerShape ?? 'disc' : next } ),
					when: ( attributes ) => ! ordered( attributes ),
				} ),
				{
					...trackSetting( {
						id: 'bulletShape',
						label: __( 'Bullet', 'jumpblocks' ),
						keywords: 'bullet disc circle square dash shape',
						defaultValue: 'disc',
						options: BULLETS,
						read: ( attributes ) => markerOf( attributes ),
						write: ( setAttributes ) => ( name, next ) => setAttributes( { markerStyle: next ?? 'disc', markerShape: next ?? 'disc' } ),
						when: bulleted,
					} ),
					attributes: [ 'markerShape' ],
				},
				{
					id: 'markerIcon',
					library: true,
					label: __( 'Icon', 'jumpblocks' ),
					keywords: 'icon symbol glyph svg lucide marker',
					when: ( attributes ) => ! ordered( attributes ) && 'icon' === markerOf( attributes ),
					render: ( ctx ) => (
						<UI.Row label={ __( 'Icon', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<UI.IconField
								value={ ctx.attributes.markerIcon }
								onChange={ ( next ) => ctx.setAttributes( { markerIcon: next } ) }
								icons={ pickerIcons() }
								categories={ pickerCategories( ICON_CATEGORIES ) }
								set={ ICON_SET }
								state={ ctx.state }
							/>
						</UI.Row>
					),
				},
				trackSetting( { id: 'numeralStyle', label: __( 'Numerals', 'jumpblocks' ), keywords: 'numeral decimal roman alpha numbering', defaultValue: 'decimal', options: NUMERALS, when: ordered } ),
				// Four names, never four strings: the stylesheet owns the quoted CSS strings.
				trackSetting( {
					id: 'numeralSuffix',
					label: __( 'Suffix', 'jumpblocks' ),
					keywords: 'suffix period dot parenthesis dash after number',
					defaultValue: 'period',
					options: [
						{ value: 'period', label: '1.' },
						{ value: 'paren', label: '1)' },
						{ value: 'dash', label: '1 —' },
						{ value: 'none', label: '1' },
					],
					when: ordered,
				} ),
				countSetting( { id: 'start', label: __( 'Start at', 'jumpblocks' ), keywords: 'start number begin first', min: 0, max: 9999, defaultValue: 1, when: ordered } ),
				switchSetting( { id: 'reversed', label: __( 'Count down', 'jumpblocks' ), keywords: 'reversed reverse descending count down order', when: ordered } ),
				colorSetting( { id: 'markerColor', label: __( 'Marker color', 'jumpblocks' ), keywords: 'marker color bullet icon number', themeColors } ),
				lengthSetting( { id: 'markerSize', label: __( 'Marker size', 'jumpblocks' ), keywords: 'marker size scale big small', units: [ 'px', 'em', 'rem' ], placeholder: __( 'Auto', 'jumpblocks' ) } ),
				lengthSetting( { id: 'markerGap', label: __( 'Gap to text', 'jumpblocks' ), keywords: 'gap marker text space between', units: [ 'em', 'px', 'rem' ], placeholder: __( 'Auto', 'jumpblocks' ) } ),
				// The list's own indent, before the markers (QA 2026-11-20). Gap to text is after them.
				lengthSetting( { id: 'listIndent', label: __( 'Indent', 'jumpblocks' ), keywords: 'indent inset left space before marker', steps: UI.SPACING_STEPS, units: [ 'px', 'em', 'rem' ], placeholder: '0' } ),
				trackSetting( {
					id: 'markerAlign',
					label: __( 'Vertical align', 'jumpblocks' ),
					keywords: 'marker align vertical first line center middle',
					defaultValue: 'first-line',
					options: [
						{ value: 'first-line', label: __( 'First line', 'jumpblocks' ) },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ) },
					],
				} ),
				// Follow the list's typography unless set.
				{ id: 'groupMarkerFont', label: __( 'Marker font', 'jumpblocks' ), heading: true, attributes: [] },
				// The family only for numbers: a drawn bullet has no font (QA 2026-11-20).
				...typeControls( { prefix: 'marker', only: [ 'fontFamily', 'fontWeight' ], keywords: 'marker override' } ).map( ( control ) =>
					/family/i.test( control.id ) ? { ...control, when: ordered } : control,
				),
			],
		},
		{
			id: 'items',
			tab: 'styles',
			title: __( 'Items', 'jumpblocks' ),
			controls: [
				// One control, three answers (ADR-028 §3).
				trackSetting( {
					id: 'itemSeparator',
					label: __( 'Separate items with', 'jumpblocks' ),
					keywords: 'separator divider stripe rule line between items',
					defaultValue: 'none',
					options: [
						{ value: 'none', label: __( 'Nothing', 'jumpblocks' ) },
						{ value: 'divider', label: __( 'Divider', 'jumpblocks' ) },
						{ value: 'stripe', label: __( 'Stripe', 'jumpblocks' ) },
					],
				} ),
				// In columns, a rule between rows (QA 2026-11-20).
				lineSetting( { id: 'divider', label: __( 'Divider', 'jumpblocks' ), names: { width: 'dividerWidth', style: 'dividerStyle', color: 'dividerColor' }, keywords: 'divider rule', themeColors, when: ( attributes ) => 'divider' === attributes.itemSeparator } ),
				colorSetting( { id: 'stripeBackground', label: __( 'Stripe color', 'jumpblocks' ), keywords: 'stripe color alternate', themeColors, when: ( attributes ) => 'stripe' === attributes.itemSeparator } ),
				colorSetting( { id: 'itemBackground', label: __( 'Item background', 'jumpblocks' ), keywords: 'item background color fill', themeColors } ),
				boxSetting( { id: 'itemPadding', label: __( 'Item padding', 'jumpblocks' ), keywords: 'padding item inset space', map: ITEM_PADDING, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'itemRadius', label: __( 'Item corners', 'jumpblocks' ), keywords: 'radius corner round item', map: ITEM_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
			],
		},
		{
			id: 'typography',
			tab: 'styles',
			title: __( 'Typography', 'jumpblocks' ),
			controls: [
				// Line height and letter spacing per screen, like Font size (disco-adv text-01).
				...typeControls( { responsive: [ 'lineHeight', 'letterSpacing' ] } ),
				colorSetting( { id: 'textColor', label: __( 'Text color', 'jumpblocks' ), keywords: 'text color type', themeColors } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}

export default listPanels;
