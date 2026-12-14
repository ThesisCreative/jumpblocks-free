/**
 * The Accordion+ inspector, as data. ADR-031.
 *
 * ## One state track, not three
 *
 * Kadence repeats Normal/Hover/Active above Pane Title Colors, again above Pane Title Border, and
 * again inside Icon — three trackers for one decision, which can silently disagree and cost three
 * times the vertical space. Here the track sits **once**, in its own row above the Styles tab, and
 * every field under it reads the state being edited. Same arrangement as the Button+'s scope row,
 * which is where this was settled.
 *
 * **Initial · Hover · Opened** (QA 2026-11-20). Opened is an open pane's title, Kadence's "Active";
 * it replaced Focus, which was drawn on the wrapper and never matched. Keyboard focus is the ring
 * from Styles › Focus. Each state is that title's own (render.php's state selectors).
 *
 * ## Padding is not an escape hatch
 *
 * Kadence files pane padding and content padding under Advanced, beside the HTML anchor. Padding is
 * a decision every user of this block makes; an HTML anchor is not. So the two box controls move to
 * Layout beside Column Layout, which is also spatial, and Advanced keeps only what is genuinely
 * secondary — the schema toggle and the standard anchor and class fields.
 */

import { __ } from '@wordpress/i18n';

import { UI, resolveState, setAtState } from '@jumpblocks/controls';

import { InitiallyOpenList } from './InitiallyOpenList.js';
import { MARGIN_SIDES } from '../../shared/boxAttributes.js';
import { marginBox } from '../../shared/sections/margin.js';
import { typeControls } from '../../shared/sections/typography.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { borderSetting, boxSetting, colorSetting, countSetting, dropdownSetting, lengthSetting, stateScoped, switchSetting, trackSetting } from '../../shared/ui.js';

/*
 * Part id => attribute, for the box controls. This block prefixes its attributes because it styles
 * two boxes, the trigger and the content.
 */
const TITLE_PADDING = {
	top: 'titlePaddingBlockStart',
	right: 'titlePaddingInlineEnd',
	bottom: 'titlePaddingBlockEnd',
	left: 'titlePaddingInlineStart',
};

const CONTENT_PADDING = {
	top: 'contentPaddingBlockStart',
	right: 'contentPaddingInlineEnd',
	bottom: 'contentPaddingBlockEnd',
	left: 'contentPaddingInlineStart',
};

const TITLE_RADIUS = {
	'top-left': 'titleRadiusStartStart',
	'top-right': 'titleRadiusStartEnd',
	'bottom-right': 'titleRadiusEndEnd',
	'bottom-left': 'titleRadiusEndStart',
};

const CONTENT_RADIUS = {
	'top-left': 'contentRadiusStartStart',
	'top-right': 'contentRadiusStartEnd',
	'bottom-right': 'contentRadiusEndEnd',
	'bottom-left': 'contentRadiusEndStart',
};

const HEADING_TAGS = [
	{ value: 'h2', label: __( 'Heading 2', 'jumpblocks' ) },
	{ value: 'h3', label: __( 'Heading 3', 'jumpblocks' ) },
	{ value: 'h4', label: __( 'Heading 4', 'jumpblocks' ) },
	{ value: 'h5', label: __( 'Heading 5', 'jumpblocks' ) },
	{ value: 'h6', label: __( 'Heading 6', 'jumpblocks' ) },
	{ value: 'div', label: __( 'Div (no heading)', 'jumpblocks' ) },
];

/**
 * More than one column at any breakpoint (F67's two settings only apply then).
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when some breakpoint has columns.
 */
const multiColumn = ( attributes ) => {
	const columns = attributes.columns ?? 1;
	return 'object' === typeof columns
		? Object.values( columns ).some( ( value ) => Number( value ) > 1 )
		: Number( columns ) > 1;
};

const hasIcon = ( attributes ) => 'none' !== ( attributes.iconStyle ?? 'chevron' );

/**
 * The Accordion's panel on the settings UI library (Phase 3). The state track above the Styles tab
 * scopes the title's colors and border and the icon color; help lines moved to the docs.
 *
 * @param {Object} options               Options.
 * @param {string} options.state         The interaction state being edited.
 * @param {string} options.clientId      The accordion's client id, for reaching its panes.
 * @param {Array}  [options.themeColors] The host theme's palette, offered beside ours.
 * @return {Array} Panel sections.
 */
export function accordionPanels( { state, clientId, themeColors } ) {
	const read = ( attributes, name ) => resolveState( attributes[ name ], state );
	const write = ( setAttributes, attributes ) => ( name, value ) => setAttributes( { [ name ]: setAtState( attributes[ name ], state, value ) } );
	const titleBorder = borderSetting( { prefix: 'title', keywords: 'title trigger', themeColors, read, write } );
	const stateful = [ 'titleColor', 'titleBackground', 'iconColor', ...titleBorder.attributes ];

	return [
		{
			id: 'behavior',
			tab: 'layout',
			title: __( 'Behavior', 'jumpblocks' ),
			controls: [
				switchSetting( { id: 'exclusive', label: __( 'One pane at a time', 'jumpblocks' ), keywords: 'exclusive single accordion close others only one' } ),
				switchSetting( { id: 'startCollapsed', label: __( 'Start all closed', 'jumpblocks' ), keywords: 'collapsed closed initial start default open' } ),
				{
					// The value lives on each pane; this row reaches them through the editor store, so it
					// owns no attribute and is absent from In Use. The existing list, in a library row.
					id: 'initiallyOpen',
					attributes: [],
					library: true,
					label: __( 'Initially open', 'jumpblocks' ),
					keywords: 'open initial default expanded start which pane',
					render: ( ctx ) => (
						<UI.Row label={ __( 'Initially open', 'jumpblocks' ) } state="default">
							<InitiallyOpenList clientId={ clientId } exclusive={ !! ctx.attributes.exclusive } />
						</UI.Row>
					),
				},
			],
		},
		{
			id: 'columns',
			tab: 'layout',
			title: __( 'Structure', 'jumpblocks' ),
			controls: [
				countSetting( { id: 'columns', label: __( 'Columns', 'jumpblocks' ), keywords: 'columns grid multi column arrangement', min: 1, max: 3, defaultValue: 1, responsive: true } ),
				lengthSetting( { id: 'columnGap', label: __( 'Column gap', 'jumpblocks' ), keywords: 'gap column spacing between', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ], when: multiColumn } ),
				// F67: items 1–4 down the first column, 5–8 down the second.
				trackSetting( {
					id: 'columnFlow',
					label: __( 'Order', 'jumpblocks' ),
					keywords: 'columns order flow down across reading',
					defaultValue: 'across',
					options: [
						{ value: 'across', label: __( 'Across', 'jumpblocks' ) },
						{ value: 'down', label: __( 'Down', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'across' === value ? undefined : value } ),
					when: multiColumn,
				} ),
				switchSetting( { id: 'columnTopRule', label: __( 'Rule above each column', 'jumpblocks' ), keywords: 'rule line border top first item column', when: multiColumn } ),
				dropdownSetting( {
					id: 'titleTag',
					label: __( 'Title level', 'jumpblocks' ),
					keywords: 'heading level tag h2 h3 semantic accessibility',
					placeholder: __( 'Heading 3', 'jumpblocks' ),
					inline: true,
					items: HEADING_TAGS,
				} ),
			],
		},
		{
			id: 'structure',
			tab: 'layout',
			title: __( 'Sizing', 'jumpblocks' ),
			controls: [
				lengthSetting( { id: 'contentMinHeight', label: __( 'Content min height', 'jumpblocks' ), keywords: 'min height content structure', placeholder: __( 'Auto', 'jumpblocks' ) } ),
				lengthSetting( { id: 'maxWidth', label: __( 'Max width', 'jumpblocks' ), keywords: 'max width measure constrain', placeholder: __( 'Layout', 'jumpblocks' ) } ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'titlePadding', label: __( 'Title padding', 'jumpblocks' ), keywords: 'padding title trigger space inset', map: TITLE_PADDING, steps: UI.SPACING_STEPS } ),
				lengthSetting( { id: 'paneGap', label: __( 'Space between panes', 'jumpblocks' ), keywords: 'gap space between panes rhythm', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
				boxSetting( { id: 'contentPadding', label: __( 'Content padding', 'jumpblocks' ), keywords: 'padding content inner space inset', map: CONTENT_PADDING, steps: UI.SPACING_STEPS } ),
				// Side margins were rendered and AI-only (disco-adv accordion-03).
				marginBox( MARGIN_SIDES ),
			],
		},
		{
			id: 'titleColors',
			tab: 'styles',
			title: __( 'Pane title', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'titleColor', label: __( 'Text color', 'jumpblocks' ), keywords: 'title color text trigger', themeColors, read, write } ),
				colorSetting( { id: 'titleBackground', label: __( 'Background', 'jumpblocks' ), keywords: 'title background fill trigger', themeColors, read, write } ),
				titleBorder,
				// The width is written for every state (ui.js BorderRow), so say so where a state is chosen (disco accordion-01).
				{
					id: 'titleBorderStatesNote',
					attributes: [],
					library: true,
					label: __( 'Border width in every state', 'jumpblocks' ),
					when: () => 'default' !== state,
					render: () => <p className="jb-panel-hint">{ __( 'The border width applies to every state. Its color and style can change here.', 'jumpblocks' ) }</p>,
				},
				boxSetting( { id: 'titleRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner rounded title', map: TITLE_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
			],
		},
		{
			id: 'titleType',
			tab: 'styles',
			title: __( 'Typography', 'jumpblocks' ),
			controls: typeControls( { prefix: 'title', only: [ 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform' ], responsive: [ 'fontFamily', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform' ], keywords: 'title' } ),
		},
		{
			id: 'icon',
			tab: 'styles',
			title: __( 'Expand icon', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'iconStyle',
					label: __( 'Expand icon', 'jumpblocks' ),
					keywords: 'expand icon glyph chevron plus arrow marker trigger',
					defaultValue: 'chevron',
					iconOnly: true,
					options: [
						{ value: 'chevron', label: __( 'Chevron', 'jumpblocks' ), icon: 'chevronDown' },
						{ value: 'plus', label: __( 'Plus and minus', 'jumpblocks' ), icon: 'plus' },
						{ value: 'arrow', label: __( 'Arrow', 'jumpblocks' ), icon: 'arrowRight' },
						{ value: 'none', label: __( 'None', 'jumpblocks' ), icon: 'dash' },
					],
				} ),
				trackSetting( {
					id: 'iconSide',
					label: __( 'Side', 'jumpblocks' ),
					keywords: 'icon side left right start end position',
					defaultValue: 'end',
					options: [
						{ value: 'start', label: __( 'Start', 'jumpblocks' ) },
						{ value: 'end', label: __( 'End', 'jumpblocks' ) },
					],
					when: hasIcon,
				} ),
				colorSetting( { id: 'iconColor', label: __( 'Color', 'jumpblocks' ), keywords: 'icon color glyph', themeColors, read, write, when: hasIcon } ),
				lengthSetting( { id: 'iconSize', label: __( 'Size', 'jumpblocks' ), keywords: 'icon size glyph', units: [ 'px', 'em', 'rem' ], placeholder: '1em', when: hasIcon } ),
				lengthSetting( { id: 'iconGap', label: __( 'Gap', 'jumpblocks' ), keywords: 'icon gap spacing', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ], when: hasIcon } ),
			],
		},
		{
			id: 'content',
			tab: 'styles',
			title: __( 'Inner content', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'contentColor', label: __( 'Text color', 'jumpblocks' ), keywords: 'content text color inner', themeColors } ),
				colorSetting( { id: 'contentLinkColor', label: __( 'Link color', 'jumpblocks' ), keywords: 'content link color anchor', themeColors } ),
				colorSetting( { id: 'contentBackground', label: __( 'Background', 'jumpblocks' ), keywords: 'content background fill pane', themeColors } ),
				borderSetting( { prefix: 'content', keywords: 'content pane', themeColors } ),
				boxSetting( { id: 'contentRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner rounded content', map: CONTENT_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
			],
		},
		{
			id: 'schema',
			tab: 'advanced',
			title: __( 'FAQ schema', 'jumpblocks' ),
			controls: [ switchSetting( { id: 'faqSchema', label: __( 'Output FAQ schema', 'jumpblocks' ), keywords: 'faq schema structured data seo json-ld rich result' } ) ],
		},
		visibilitySection(),
		customCssSection(),
	].map( ( section ) => ( 'styles' === section?.tab ? { ...section, controls: section.controls.map( ( d ) => stateScoped( d, state, stateful ) ) } : section ) );
}

export default accordionPanels;
