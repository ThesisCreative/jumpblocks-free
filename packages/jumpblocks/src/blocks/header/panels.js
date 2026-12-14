/**
 * The header inspector, as data.
 *
 * ## One state track, three states, and two of them are not interaction states
 *
 * Kadence gives Normal, Sticky and Transparent a full color set each, in three separate accordions.
 * Here the track sits **once**, above the Styles tab, and every color under it reads the state
 * being edited — the same arrangement as the Button+ and the accordion, settled there.
 *
 * The states are `default | sticky | transparent` (ADR-060). Hover is deliberately absent: a header
 * is not a control, and offering a state nobody styles is a segment that dilutes the two that
 * matter.
 *
 * ## Behavior is not a style, and lives on Layout
 *
 * *Whether* a header sticks is structural — a CSS rule cannot toggle it, and `attributes.md` §4 is
 * explicit that only style values carry a state axis. So `sticky`, `revealOnScrollUp` and
 * `transparentOn` sit under Layout with the reflow, and what a stuck header *looks like* sits under
 * Styles behind the state track. The line is the same one the schema draws: structure versus value.
 */

import { __, _n, sprintf } from '@wordpress/i18n';

import { SHADOW_PRESETS, UI, resolveState, setAtState } from '@jumpblocks/controls';

import { marginBox } from '../../shared/sections/margin.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { typeControls } from '../../shared/sections/typography.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { boxSetting, colorSetting, dropdownSetting, elsewhereNote, lengthSetting, lineSetting, shadowSetting, stateScoped, switchSetting, trackSetting } from '../../shared/ui.js';

/**
 * The typography a header sets for everything inside it: six of the nine `typeControls` offers, the
 * same six the Navigation block exposes, and exactly the six `block.json` declares.
 */
const CASCADING_TYPE = [ 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform' ];

/** The states this block offers. Reserved keys are wider; a block names its own (ADR-060). */
export const HEADER_STATES = [ 'default', 'sticky', 'transparent' ];

/** Every attribute the Styles tab writes through the state envelope. */
const STATE_SCOPED = [
	'backgroundColor',
	'textColor',
	'shadowPreset',
	'shadowX',
	'shadowY',
	'shadowBlur',
	'shadowSpread',
	'shadowColor',
	'borderBlockEndWidth',
	'borderBlockEndColor',
];

const PADDING = {
	top: 'paddingBlockStart',
	right: 'paddingInlineEnd',
	bottom: 'paddingBlockEnd',
	left: 'paddingInlineStart',
};

/** Where the transparent state applies. Page types, not URLs — a URL list goes stale. */
const TRANSPARENT_ON = [
	{ value: 'front', label: __( 'Front page', 'jumpblocks' ) },
	{ value: 'singular', label: __( 'Posts and pages', 'jumpblocks' ) },
	{ value: 'archive', label: __( 'Archives and the blog', 'jumpblocks' ) },
];

/**
 * One switch per page type, all writing the `transparentOn` list.
 *
 * @param {Object} option `{ value, label }`.
 * @return {Object} Descriptor.
 */
const transparentSwitch = ( option ) => ( {
	...switchSetting( {
		id: `transparentOn-${ option.value }`,
		label: option.label,
		keywords: 'transparent overlay hero front page clear',
		read: ( attributes ) => ( attributes.transparentOn ?? [] ).includes( option.value ),
		write: ( setAttributes, attributes ) => ( name, next ) => {
			const on = attributes.transparentOn ?? [];
			// The first page type turned on also pads the first section, unless the person already chose (disco feedback 3).
			const pad = next && ! on.length && undefined === attributes.transparentPad ? { transparentPad: true } : {};
			setAttributes( { transparentOn: next ? [ ...on, option.value ] : on.filter( ( v ) => v !== option.value ), ...pad } );
		},
	} ),
	attributes: [ 'transparentOn' ],
	// Each row owns one entry of the list: its own dot, and a reset that removes only that entry.
	stateOf: ( attributes ) => ( ( attributes.transparentOn ?? [] ).includes( option.value ) ? 'set' : 'default' ),
	resetOf: ( attributes ) => ( { transparentOn: ( attributes.transparentOn ?? [] ).filter( ( v ) => v !== option.value ) } ),
} );

/**
 * The header's panel on the settings UI library (Phase 3). The state track above the Styles tab
 * (Initial · Stuck · Transparent) scopes every Styles row; help lines moved to the docs.
 *
 * @param {Object} options               Options.
 * @param {string} options.state         The appearance state being edited.
 * @param {Array}  [options.themeColors] The host theme's palette, offered beside ours.
 * @return {Array} Panel sections.
 */
export function headerPanels( { state, themeColors } ) {
	const read = ( attributes, name ) => resolveState( attributes[ name ], state );
	const write = ( setAttributes, attributes ) => ( name, value ) => setAttributes( { [ name ]: setAtState( attributes[ name ], state, value ) } );
	const sticksAtAll = ( attributes ) => 'off' !== ( attributes.sticky ?? 'off' );

	return [
		{
			id: 'structure',
			tab: 'layout',
			title: __( 'Structure', 'jumpblocks' ),
			controls: [
				{
					...trackSetting( {
						id: 'width',
						label: __( 'Width', 'jumpblocks' ),
						keywords: 'width content wide full container measure',
						defaultValue: 'full',
						options: [
							// The site's Reading width (Styles › Widths), the name Row and Text use (disco header-06).
							{ value: 'content', label: __( 'Reading', 'jumpblocks' ) },
							{ value: 'wide', label: __( 'Wide', 'jumpblocks' ) },
							{ value: 'full', label: __( 'Full', 'jumpblocks' ) },
						],
						// A width chosen now lines up with Rows: the old measure goes with the old width (ADR-144).
						write: ( setAttributes, attributes ) => ( name, value ) => {
							if ( ( value ?? 'full' ) !== ( attributes.width ?? 'full' ) ) {
								setAttributes( { width: value, widthIncludesPadding: undefined } );
							}
						},
					} ),
					// Reset clears both.
					attributes: [ 'width', 'widthIncludesPadding' ],
				},
				lengthSetting( { id: 'minHeight', label: __( 'Min. height', 'jumpblocks' ), keywords: 'height tall min', units: [ 'px', 'rem', 'em', 'vh' ], placeholder: __( 'Auto', 'jumpblocks' ) } ),
				lengthSetting( { id: 'gap', label: __( 'Space between items', 'jumpblocks' ), keywords: 'gap space between items', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
				trackSetting( {
					id: 'logoPosition',
					label: __( 'Logo', 'jumpblocks' ),
					keywords: 'logo position center centered middle left start stacked below second row',
					defaultValue: 'start',
					options: [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ) },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ) },
						// The menu on a row of its own under the centered logo (Michael, 2026-11-24).
						{ value: 'stacked', label: __( 'Menu below', 'jumpblocks' ) },
					],
				} ),
				// A centered logo keeps the menu on its side and sends every other block to the end side (disco site-05, Menu position 2026-12-10).
				{
					id: 'logoCenterNote',
					attributes: [],
					library: true,
					label: __( 'Menu position', 'jumpblocks' ),
					keywords: 'logo center menu position nav navigation button right end side',
					when: ( attributes ) => 'center' === attributes.logoPosition || 'stacked' === attributes.logoPosition,
					render: ( { attributes } ) => (
						<p className="jb-panel-hint">
							{ 'stacked' === attributes.logoPosition
								? __( 'The menu sits on its own row under the logo. Everything else sits right of the logo.', 'jumpblocks' )
								: __( 'The menu sits left of the logo, everything else right of it.', 'jumpblocks' ) }
						</p>
					),
				},
				// One menu, split around the centered logo (2026-11-23): half before it, the rest after.
				switchSetting( {
					id: 'splitMenu',
					label: __( 'Split the menu around it', 'jumpblocks' ),
					offNote: __( 'Only with Logo: Center.', 'jumpblocks' ),
					keywords: 'split menu logo center both sides left right',
					when: ( attributes ) => 'center' === attributes.logoPosition,
				} ),
				dropdownSetting( {
					id: 'splitAfter',
					label: __( 'Split after', 'jumpblocks' ),
					keywords: 'split after item count menu',
					placeholder: __( 'The middle', 'jumpblocks' ),
					items: [
						{ value: '', label: __( 'The middle', 'jumpblocks' ) },
						...[ 1, 2, 3, 4, 5, 6 ].map( ( n ) => ( {
							value: n,
							/* translators: %d: number of menu items before the logo. */
							label: sprintf( _n( '%d item', '%d items', n, 'jumpblocks' ), n ),
						} ) ),
					],
					inline: true,
					when: ( attributes ) => 'center' === attributes.logoPosition && !! attributes.splitMenu,
				} ),
				trackSetting( {
					id: 'justifyContent',
					// A centered logo arranges the bar itself (ADR-129), so Menu position has nothing to do.
					when: ( attributes ) => 'center' !== attributes.logoPosition && 'stacked' !== attributes.logoPosition,
					// Only the menu moves (Michael 2026-12-10, "Arrangement could become Nav position"): everything
					// after it sits at the bar's end in all three.
					label: __( 'Menu position', 'jumpblocks' ),
					offNote: __( 'Not used while Logo is Center or Menu below: the menu sits beside or under the logo.', 'jumpblocks' ),
					keywords: 'menu position nav navigation main menu arrangement align alignment justify layout left center centered middle right spread split',
					defaultValue: 'end',
					// A value render.php does not know (11 starters stored "space-between") renders as end, so show it as
					// Right (disco site-04); Spread (`between`) is retired and renders as Center, so show it as Center.
					read: ( { justifyContent: value } ) => {
						if ( 'between' === value ) {
							return 'menu-center';
						}
						return 'string' === typeof value && ! [ 'start', 'center', 'end', 'menu-center' ].includes( value ) ? 'end' : value;
					},
					// One row of three. Center is the menu in the middle of the bar (`menu-center`); the old grouped
					// `center` is no longer offered, but a header that stores it still renders it and shows it here as
					// a fourth choice, Grouped, until it is changed (disco feedback 1).
					options: ( { justifyContent: value } ) => [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ) },
						{ value: 'menu-center', label: __( 'Center', 'jumpblocks' ) },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ) },
						...( 'center' === value ? [ { value: 'center', label: __( 'Grouped', 'jumpblocks' ) } ] : [] ),
					],
				} ),
				// How the bar's blocks line up vertically: rendered (`--jb-header-align`) and AI-only until now
				// (disco-adv header-04). Per screen, as the attribute always allowed.
				trackSetting( {
					id: 'verticalAlignment',
					label: __( 'Vertical', 'jumpblocks' ),
					keywords: 'vertical align alignment top middle bottom stretch items',
					defaultValue: 'center',
					responsive: true,
					options: [
						{ value: 'flex-start', label: __( 'Top', 'jumpblocks' ) },
						{ value: 'center', label: __( 'Middle', 'jumpblocks' ) },
						{ value: 'flex-end', label: __( 'Bottom', 'jumpblocks' ) },
						{ value: 'stretch', label: __( 'Stretch', 'jumpblocks' ) },
					],
				} ),
				{
					id: 'arrangementNote',
					attributes: [],
					library: true,
					label: __( 'Split menu', 'jumpblocks' ),
					keywords: 'split menu logo center both sides buttons search icons right end',
					when: ( attributes ) => 'center' !== attributes.logoPosition && 'stacked' !== attributes.logoPosition,
					render: () => <p className="jb-panel-hint">{ __( 'Blocks after the menu (buttons, search, icons) always sit at the right. For menu links on both sides of the logo, set Logo to Center, then turn on Split the menu around it.', 'jumpblocks' ) }</p>,
				},
			],
		},
		{
			// Its own panel, as on every other block (Michael, 2026-11-23).
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'padding', label: __( 'Padding', 'jumpblocks' ), keywords: 'padding inside space', map: PADDING, steps: UI.SPACING_STEPS } ),
				// Block axis only (ADR-030). An inline margin on a header fights whatever placed it.
				marginBox(),
			],
		},
		{
			id: 'reflow',
			tab: 'layout',
			title: __( 'Reflow', 'jumpblocks' ),
			controls: [
				dropdownSetting( {
					id: 'collapseAt',
					label: __( 'Collapse at', 'jumpblocks' ),
					keywords: 'collapse drawer mobile tablet burger breakpoint reflow auto fit always',
					placeholder: __( 'Mobile', 'jumpblocks' ),
					items: [
						{ value: 'never', label: __( 'Never', 'jumpblocks' ) },
						{ value: 'tablet', label: __( 'Tablet', 'jumpblocks' ) },
						{ value: 'mobile', label: __( 'Mobile', 'jumpblocks' ) },
						// Not a width: as soon as the contents stop fitting on one line, and always on
						// phones (2026-11-23).
						{ value: 'fit', label: __( 'Auto detect', 'jumpblocks' ) },
						// The drawer at every width: logo and button only (ADR-120).
						{ value: 'always', label: __( 'Always', 'jumpblocks' ) },
					],
				} ),
				// Per size (Michael, 2026-11-24): a centered logo with a button on the right can keep its menu
				// button on the left on desktop and on the right on phones.
				dropdownSetting( {
					id: 'toggleSide',
					label: __( 'Menu button side', 'jumpblocks' ),
					keywords: 'menu button burger hamburger toggle side left right start end position order',
					placeholder: __( 'Automatic', 'jumpblocks' ),
					items: [
						{ value: '', label: __( 'Automatic', 'jumpblocks' ) },
						{ value: 'start', label: __( 'Left', 'jumpblocks' ) },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ) },
					],
					responsive: true,
				} ),
				// Kept (PHASE2-EXCEPTIONS §1): without it a missing drawer setting reads as a bug.
				elsewhereNote( {
					id: 'drawerNote',
					text: __( 'The drawer’s side, size and button are set on the Drawer block.', 'jumpblocks' ),
					block: 'jumpblocks/header-drawer',
					link: __( 'Select the Drawer', 'jumpblocks' ),
					keywords: 'drawer side width background dim scrim opens from menu button style icon burger hamburger trigger close',
				} ),
			],
		},
		{
			id: 'behavior',
			tab: 'layout',
			title: __( 'Sticky and transparent', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'sticky',
					label: __( 'Sticky', 'jumpblocks' ),
					keywords: 'sticky fixed pinned scroll follow',
					defaultValue: 'off',
					options: [
						{ value: 'off', label: __( 'Off', 'jumpblocks' ) },
						{ value: 'on', label: __( 'Always', 'jumpblocks' ) },
						{ value: 'after-scroll', label: __( 'On scroll', 'jumpblocks' ) },
					],
				} ),
				lengthSetting( { id: 'stickyShrink', label: __( 'Height when stuck', 'jumpblocks' ), keywords: 'shrink height stuck', units: [ 'px', 'rem', 'em' ], placeholder: __( 'Same', 'jumpblocks' ), when: sticksAtAll } ),
				// `next || undefined`, as before: off stores nothing.
				switchSetting( { id: 'revealOnScrollUp', label: __( 'Hide going down, show going up', 'jumpblocks' ), keywords: 'reveal hide scroll up down auto', when: sticksAtAll } ),
				{ id: 'groupTransparent', label: __( 'Transparent on', 'jumpblocks' ), heading: true, attributes: [] },
				...TRANSPARENT_ON.map( transparentSwitch ),
				// The header lies over the first section; this moves that section's content clear of it (disco feedback 3, site-06).
				switchSetting( {
					id: 'transparentPad',
					label: __( 'Auto-pad first page element?', 'jumpblocks' ),
					keywords: 'transparent overlay hero padding first section push down clear header height',
					when: ( attributes ) => ( attributes.transparentOn ?? [] ).length > 0,
					// Off stores false: an unset value is what the first page type switched on reads as "not chosen yet".
					write: ( setAttributes ) => ( name, next ) => setAttributes( { transparentPad: !! next } ),
				} ),
				{
					id: 'transparentNote',
					attributes: [],
					library: true,
					label: __( 'Transparent', 'jumpblocks' ),
					keywords: 'transparent overlay hero padding cover first section colors',
					when: ( attributes ) => ( attributes.transparentOn ?? [] ).length > 0,
					render: ( { attributes } ) => (
						<p className="jb-panel-hint">
							{ attributes.transparentPad
								? __( 'This adds extra padding matching the header’s height so no content starts under a transparent header. Set its see-through colors on the Styles tab, under Transparent.', 'jumpblocks' )
								: __( 'The header lies over the first section. Give that section top padding at least the header’s height, and set its see-through colors on the Styles tab, under Transparent.', 'jumpblocks' ) }
						</p>
					),
				},
			],
		},
		{
			id: 'appearance',
			tab: 'styles',
			title: __( 'Bar', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'backgroundColor', label: __( 'Background', 'jumpblocks' ), keywords: 'background color fill bar', themeColors, read, write } ),
				colorSetting( { id: 'textColor', label: __( 'Text', 'jumpblocks' ), keywords: 'text color foreground', themeColors, read, write } ),
				shadowSetting( {
					id: 'shadow',
					label: __( 'Shadow', 'jumpblocks' ),
					names: { preset: 'shadowPreset', color: 'shadowColor', x: 'shadowX', y: 'shadowY', blur: 'shadowBlur', spread: 'shadowSpread' },
					presets: SHADOW_PRESETS,
					themeColors,
					scope: state,
					responsive: false,
					// The stylesheet paints an unset color transparent (so a header can have no shadow at
					// rest and one once stuck); a preset picked here writes a color so it shows.
					seedColor: 'rgb(20 22 26 / 22%)',
					read,
					write,
				} ),
				lineSetting( { id: 'border', label: __( 'Bottom border', 'jumpblocks' ), names: { width: 'borderBlockEndWidth', color: 'borderBlockEndColor' }, keywords: 'bottom rule edge', themeColors, read, write } ),
			],
		},
		{
			id: 'typography',
			tab: 'styles',
			title: __( 'Typography', 'jumpblocks' ),
			controls: typeControls( { only: CASCADING_TYPE } ),
		},
		visibilitySection(),
		customCssSection(),
	].map( ( section ) => ( 'styles' === section?.tab ? { ...section, controls: section.controls.map( ( d ) => stateScoped( d, state, STATE_SCOPED ) ) } : section ) );
}
