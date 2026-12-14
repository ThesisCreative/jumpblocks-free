/**
 * The Tabs+ inspector, as data. ADR-038.
 *
 * ## "Active" means something here that it does not mean in the accordion
 *
 * Accordion+ maps Kadence's Normal/Hover/Active onto our state envelope and reads Active as
 * Focus, on the argument that whether a pane is open is state of the *content* and the browser
 * already shows it by turning the icon over. That argument does not carry to tabs. The whole visual
 * language of a tabs block is which tab is selected, and a designer who cannot color the selected
 * tab differently has no tabs — only a row of buttons.
 *
 * So Active here is the selected tab, `details[open]`, and it is a **separate attribute** rather
 * than a third key in the state envelope. `Styles\States` reserves `active` for the `:active`
 * pseudo-class — a control being pressed — and `Renderer` builds state rules by appending a
 * pseudo-class suffix, which cannot express a structural selector. Reusing the word would put two
 * meanings on one schema key, and Locked Decision 4 says a name describes exactly what it does.
 *
 * The panel still shows one Normal/Hover/Active track, because that is the right *interface*; it
 * just writes to `titleColor`, `titleColorHover` and `titleColorActive` rather than into an
 * envelope. The canvas previews whichever is selected, so choosing Hover shows the hover colors on
 * the tabs instead of describing them in a sidebar.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { InitialTabList } from './InitialTabList.js';
import { MARGIN_SIDES } from '../../shared/boxAttributes.js';
import { marginBox } from '../../shared/sections/margin.js';
import { typeControls } from '../../shared/sections/typography.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { borderSetting, boxSetting, colorSetting, dropdownSetting, lengthSetting, switchSetting, trackSetting } from '../../shared/ui.js';

const PRESETS = [
	{ value: 'boxed', label: __( 'Boxed', 'jumpblocks' ) },
	{ value: 'bar', label: __( 'Bar', 'jumpblocks' ) },
	{ value: 'underline', label: __( 'Underline', 'jumpblocks' ) },
	{ value: 'minimal', label: __( 'Minimal', 'jumpblocks' ) },
];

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

/**
 * The suffix each state writes to. `default` is the bare attribute name, exactly as the responsive
 * envelope treats desktop — the unmarked case is the base one.
 */
const STATE_SUFFIX = {
	default: '',
	hover: 'Hover',
	active: 'Active',
};

/** The tab title states, in track order. "Active" is the open tab (`details[open]`). */
const TITLE_STATES = [
	{ value: 'default', label: __( 'Initial', 'jumpblocks' ), icon: 'initial' },
	{ value: 'hover', label: __( 'Hover', 'jumpblocks' ), icon: 'hover' },
	{ value: 'active', label: __( 'Active', 'jumpblocks' ), icon: 'cursor' },
];

/** The attributes with per-state spellings (`…Hover`, `…Active`). */
const STATED = [ 'titleColor', 'titleBackground', 'titleBorderColor' ];

/**
 * The Tabs panel on the settings UI library (Phase 3). The Tab surface section carries its own state
 * track (Initial · Hover · Active) because the states are separate attributes, not an envelope.
 *
 * @param {Object}   options               Options.
 * @param {string}   options.titleState    The tab state being edited.
 * @param {Function} options.setTitleState Change it.
 * @param {string}   options.clientId      The block, for reaching its panes.
 * @param {Array}    [options.themeColors] The host theme's palette.
 * @return {Array} Panel sections.
 */
export function tabsPanels( { titleState, setTitleState, clientId, themeColors } ) {
	const stated = ( base ) => `${ base }${ STATE_SUFFIX[ titleState ] ?? '' }`;
	const inState = ( name ) => ( STATED.includes( name ) ? stated( name ) : name );
	// Hover and Active show Initial's value until they have their own (inherited).
	const read = ( attributes, name ) => attributes[ inState( name ) ] ?? ( STATED.includes( name ) ? attributes[ name ] : undefined );
	const write = ( setAttributes ) => ( name, value ) => setAttributes( { [ inState( name ) ]: value } );

	/**
	 * Bind a Tab surface row to the state track: its own state's value is "set", Initial's is
	 * "inherited", and reset clears only the state being edited.
	 *
	 * @param {Object} descriptor Descriptor.
	 * @return {Object} Descriptor.
	 */
	const scoped = ( descriptor ) => {
		const owned = ( descriptor.attributes ?? [ descriptor.id ] ).filter( ( name ) => STATED.includes( name ) );
		if ( ! owned.length ) {
			return descriptor;
		}
		const all = owned.flatMap( ( name ) => [ name, `${ name }Hover`, `${ name }Active` ] );
		return {
			...descriptor,
			attributes: [ ...new Set( [ ...( descriptor.attributes ?? [ descriptor.id ] ), ...all ] ) ],
			stateOf: ( attributes ) => {
				if ( owned.some( ( name ) => undefined !== attributes[ stated( name ) ] ) ) {
					return 'set';
				}
				return 'default' !== titleState && owned.some( ( name ) => undefined !== attributes[ name ] ) ? 'inherited' : 'default';
			},
			resetOf: ( attributes ) => {
				if ( 'default' !== titleState ) {
					return Object.fromEntries( owned.map( ( name ) => [ stated( name ), undefined ] ) );
				}
				return Object.fromEntries( ( descriptor.attributes ?? [ descriptor.id ] ).filter( ( name ) => undefined !== attributes[ name ] ).map( ( name ) => [ name, undefined ] ) );
			},
		};
	};

	const hasValues = ( attributes, state ) =>
		STATED.some( ( name ) => undefined !== attributes[ `${ name }${ STATE_SUFFIX[ state ] }` ] );

	return [
		{
			id: 'arrangement',
			tab: 'layout',
			title: __( 'Arrangement', 'jumpblocks' ),
			controls: [
				// A starting point; anything set below wins over it.
				dropdownSetting( { id: 'presetStyle', label: __( 'Style', 'jumpblocks' ), keywords: 'style preset look boxed bar underline minimal theme', placeholder: __( 'Boxed', 'jumpblocks' ), items: PRESETS } ),
				trackSetting( {
					id: 'layout',
					label: __( 'Direction', 'jumpblocks' ),
					keywords: 'layout direction horizontal vertical side stacked across top down',
					defaultValue: 'horizontal',
					options: [
						{ value: 'horizontal', label: __( 'Across the top', 'jumpblocks' ) },
						{ value: 'vertical', label: __( 'Down the side', 'jumpblocks' ) },
					],
				} ),
				// Meaningless down the side, where every tab is already the column's width.
				trackSetting( {
					id: 'tabAlign',
					label: __( 'Tab alignment', 'jumpblocks' ),
					keywords: 'align left center right fill stretch position row',
					defaultValue: 'start',
					iconOnly: true,
					options: [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
						{ value: 'stretch', label: __( 'Fill', 'jumpblocks' ), icon: 'alignStretch' },
					],
					when: ( attributes ) => 'vertical' !== ( attributes.layout ?? 'horizontal' ),
				} ),
				dropdownSetting( {
					id: 'collapse',
					label: __( 'Stack on small screens', 'jumpblocks' ),
					keywords: 'collapse stack mobile tablet responsive accordion small',
					placeholder: __( 'Mobile only', 'jumpblocks' ),
					items: [
						{ value: 'none', label: __( 'Never', 'jumpblocks' ) },
						{ value: 'tablet', label: __( 'Tablet and below', 'jumpblocks' ) },
						{ value: 'mobile', label: __( 'Mobile only', 'jumpblocks' ) },
					],
				} ),
				// Switching on hover (Header Setup's Category tabs mega menu, 2026-12-04). Row only: a stack is an accordion.
				switchSetting( { id: 'openOnHover', label: __( 'Switch on hover', 'jumpblocks' ), keywords: 'hover pointer mouse switch open tab mega menu category' } ),
				switchSetting( { id: 'stackedAccordion', label: __( 'Accordion when stacked', 'jumpblocks' ), keywords: 'accordion stacked mobile collapse close closed none open toggle', defaultOn: true, when: ( attributes ) => 'none' !== ( attributes.collapse ?? 'mobile' ) } ),
				{
					// The existing per-pane list, in a library row; it also writes `startClosed`.
					id: 'initiallyOpen',
					attributes: [ 'startClosed' ],
					library: true,
					label: __( 'Open on load', 'jumpblocks' ),
					keywords: 'initial open first default selected tab load',
					render: ( ctx ) => (
						<UI.Row label={ __( 'Open on load', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<InitialTabList
								clientId={ clientId }
								startClosed={ Boolean( ctx.attributes.startClosed ) }
								setStartClosed={ ( next ) => ctx.setAttributes( { startClosed: next || undefined } ) }
								stacks={ [ 'tablet', 'mobile' ].includes( ctx.attributes.collapse ?? 'mobile' ) && false !== ctx.attributes.stackedAccordion }
							/>
						</UI.Row>
					),
				},
				dropdownSetting( {
					id: 'titleTag',
					label: __( 'Label heading level', 'jumpblocks' ),
					keywords: 'heading tag level h2 h3 h4 semantics outline accessibility',
					placeholder: 'H3',
					items: [
						{ value: 'h2', label: 'H2' },
						{ value: 'h3', label: 'H3' },
						{ value: 'h4', label: 'H4' },
						{ value: 'h5', label: 'H5' },
						{ value: 'h6', label: 'H6' },
						{ value: 'div', label: __( 'No heading', 'jumpblocks' ) },
					],
				} ),
				lengthSetting( { id: 'tabGap', label: __( 'Gap between tabs', 'jumpblocks' ), keywords: 'gap space between tabs separation', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
			],
		},
		{
			// The id stays `size` so a saved panel-open state survives.
			id: 'size',
			tab: 'layout',
			title: __( 'Sizing', 'jumpblocks' ),
			controls: [
				lengthSetting( { id: 'maxWidth', label: __( 'Max width', 'jumpblocks' ), keywords: 'max width measure constrain', placeholder: __( 'Layout', 'jumpblocks' ) } ),
				lengthSetting( { id: 'contentMinHeight', label: __( 'Content min height', 'jumpblocks' ), keywords: 'min height content tall jump shift', placeholder: __( 'Auto', 'jumpblocks' ) } ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'titlePadding', label: __( 'Tab padding', 'jumpblocks' ), keywords: 'padding tab title inside space', map: TITLE_PADDING, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'contentPadding', label: __( 'Content padding', 'jumpblocks' ), keywords: 'padding content inside space', map: CONTENT_PADDING, steps: UI.SPACING_STEPS } ),
				// Side margins were rendered and AI-only (disco-adv accordion-03).
				marginBox( MARGIN_SIDES ),
			],
		},
		{
			// The id stays `tabStyle` so a saved panel-open state survives.
			id: 'tabStyle',
			tab: 'styles',
			title: __( 'Tab surface', 'jumpblocks' ),
			controls: [
				{
					id: 'titleState',
					attributes: [],
					library: true,
					label: __( 'State', 'jumpblocks' ),
					keywords: 'normal hover active selected state',
					render: ( ctx ) => (
						<UI.StateTrack
							states={ TITLE_STATES }
							value={ titleState }
							onChange={ setTitleState }
							withValues={ TITLE_STATES.map( ( s ) => s.value ).filter( ( s ) => hasValues( ctx.attributes, s ) ) }
						/>
					),
				},
				...[
					colorSetting( { id: 'titleColor', label: __( 'Label color', 'jumpblocks' ), keywords: 'color label text tab title', themeColors, read, write } ),
					colorSetting( { id: 'titleBackground', label: __( 'Tab background', 'jumpblocks' ), keywords: 'background fill color tab', themeColors, read, write } ),
					// Only the color has per-state spellings; the width and style do not.
					borderSetting( { prefix: 'title', keywords: 'tab title', themeColors, read: ( attributes, name ) => read( attributes, name ), write } ),
				].map( scoped ),
				// Said in the panel, not only above (disco accordion-01): a Hover width edit changes every state.
				{
					id: 'titleBorderStatesNote',
					attributes: [],
					library: true,
					label: __( 'Border width and style in every state', 'jumpblocks' ),
					when: () => 'default' !== titleState,
					render: () => <p className="jb-panel-hint">{ __( 'Only the border color changes per state. Its width and style apply to every state.', 'jumpblocks' ) }</p>,
				},
				boxSetting( { id: 'titleRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner rounded tab', map: TITLE_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
			],
		},
		{
			id: 'tabType',
			tab: 'styles',
			title: __( 'Tab label type', 'jumpblocks' ),
			controls: typeControls( { prefix: 'title', only: [ 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform' ], responsive: [ 'fontFamily', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform' ], keywords: 'tab label title' } ), // fontFamily per screen as on Accordion+ (disco-adv tabs-02)
		},
		{
			id: 'contentStyle',
			tab: 'styles',
			title: __( 'Content', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'contentColor', label: __( 'Text color', 'jumpblocks' ), keywords: 'color text content', themeColors } ),
				colorSetting( { id: 'contentLinkColor', label: __( 'Link color', 'jumpblocks' ), keywords: 'link color anchor href', themeColors } ),
				colorSetting( { id: 'contentBackground', label: __( 'Background', 'jumpblocks' ), keywords: 'background fill color content panel', themeColors } ),
				borderSetting( { prefix: 'content', keywords: 'content panel', themeColors } ),
				boxSetting( { id: 'contentRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner rounded content', map: CONTENT_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}

export default tabsPanels;
