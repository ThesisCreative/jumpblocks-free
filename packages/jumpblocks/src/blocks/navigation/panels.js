/**
 * The navigation inspector, as data.
 *
 * ## One state track, as everywhere else
 *
 * Item color and item background are the two values that differ on hover, so they read the state
 * selected in the scope row above the Styles tab rather than carrying their own Normal/Hover
 * tracker. Same arrangement as the Button+ and the accordion, settled there.
 *
 * ## What is *not* offered, and why
 *
 * **No "mobile menu" section.** There is one menu. Kadence's header has a whole second tree with
 * its own items, its own styling and its own everything, and reproducing that here would give away
 * the single thing this block is for. What the drawer gets is the two decisions that are genuinely
 * about the drawer and cannot be inferred — which side it comes from, and how wide it is.
 *
 * **No submenu indent, no submenu animation, no submenu arrow style.** Not because they are bad
 * settings, but because none of them has been asked for by a real header yet and each one is a row
 * a designer reads past forever. They are cheap to add when a site needs one; a panel is not cheap
 * to un-clutter.
 */

import { __ } from '@wordpress/i18n';

import { UI, resolveState, setAtState } from '@jumpblocks/controls';

import { MenuPicker } from './MenuPicker.js';
import { typeControls } from '../../shared/sections/typography.js';
import { marginBox } from '../../shared/sections/margin.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { boxSetting, colorSetting, dropdownSetting, elsewhereNote, lengthSetting, stateScoped, switchSetting, textSetting, trackSetting } from '../../shared/ui.js';

/** Physical corner => the item's radius attribute, clockwise from the top left. */
const ITEM_RADIUS = {
	'top-left': 'itemRadiusStartStart',
	'top-right': 'itemRadiusStartEnd',
	'bottom-right': 'itemRadiusEndEnd',
	'bottom-left': 'itemRadiusEndStart',
};

/** Physical side => the panel's padding attribute. */
const PANEL_PADDING = {
	top: 'panelPaddingBlockStart',
	right: 'panelPaddingInlineEnd',
	bottom: 'panelPaddingBlockEnd',
	left: 'panelPaddingInlineStart',
};

/** Physical corner => the panel's radius attribute. */
/** A panel item's box (2026-11-14). Same corner and side names as the bar's items. */
const PANEL_ITEM_PADDING = {
	top: 'panelItemPaddingBlockStart',
	right: 'panelItemPaddingInlineEnd',
	bottom: 'panelItemPaddingBlockEnd',
	left: 'panelItemPaddingInlineStart',
};

const PANEL_ITEM_RADIUS = {
	'top-left': 'panelItemRadiusStartStart',
	'top-right': 'panelItemRadiusStartEnd',
	'bottom-right': 'panelItemRadiusEndEnd',
	'bottom-left': 'panelItemRadiusEndStart',
};

/**
 * `typeControls()` writes `fontFamily`; a panel item's are `panelItemFontFamily`.
 *
 * @param {string} name A type attribute name.
 * @return {string} The panel item's attribute name.
 */

const PANEL_RADIUS = {
	'top-left': 'panelRadiusStartStart',
	'top-right': 'panelRadiusStartEnd',
	'bottom-right': 'panelRadiusEndEnd',
	'bottom-left': 'panelRadiusEndStart',
};

/**
 * Physical side => the panel's border width.
 *
 * Width only. Style and color stay single values, which is the decision recorded in
 * `docs/schema/proposal-per-side-2026-09-24.md`: the cases that actually occur are a rule on one
 * edge and an accent on another, and a one-sided border's shared color *is* that side's color.
 */
const PANEL_BORDER_SIDES = {
	top: 'panelBorderBlockStartWidth',
	right: 'panelBorderInlineEndWidth',
	bottom: 'panelBorderBlockEndWidth',
	left: 'panelBorderInlineStartWidth',
};

const ITEM_PADDING = {
	top: 'itemPaddingBlockStart',
	right: 'itemPaddingInlineEnd',
	bottom: 'itemPaddingBlockEnd',
	left: 'itemPaddingInlineStart',
};

/**
 * Where the items sit along the bar.
 *
 * Four rather than the Row's six: `space-around` and `space-evenly` produce a navigation whose
 * items drift apart as the window widens, which nobody has ever wanted from a menu.
 */

/** Border widths as steps, so the per-side Box reads in pixels. */
const BORDER_WIDTH_STEPS = [ 0, 1, 2, 3, 4, 6 ].map( ( px ) => ( { value: `${ px }px`, label: String( px ), px } ) );

/** The colors on the state track (Initial · Hover · Focus). */
const STATE_SCOPED = [ 'itemColor', 'itemBackground', 'panelItemColor', 'drawerItemColor' ];

/**
 * The Navigation panel on the settings UI library (Phase 3). Help lines moved to the docs; inside a
 * header the "set on the Header" note stays as one sentence with a link (PHASE2-EXCEPTIONS §1).
 *
 * @param {Object}  options             Options.
 * @param {string}  options.state       The interaction state being edited.
 * @param {Array}   options.themeColors The host theme's palette.
 * @param {boolean} options.inHeader    The menu sits in a header that collapses it.
 * @return {Object[]} Panels.
 */
export function navigationPanels( { state, themeColors, inHeader = false } ) {
	const read = ( attributes, name ) => resolveState( attributes[ name ], state );
	const write = ( setAttributes, attributes ) => ( name, value ) => setAttributes( { [ name ]: setAtState( attributes[ name ], state, value ) } );
	const color = ( id, label, keywords, scoped = false, when ) => colorSetting( { id, label, keywords, themeColors, when, ...( scoped ? { read, write } : {} ) } );
	// Active edits the current-page and open-parent colors; the Initial · Hover rows step aside.
	const active = () => 'active' === state;
	const notInActive = ( d ) =>
		( d.attributes ?? [ d.id ] ).some( ( name ) => STATE_SCOPED.includes( name ) )
			? { ...d, when: ( attributes ) => ! active() && ( 'function' !== typeof d.when || d.when( attributes ) ) }
			: d;
	// `inherit` is not a width: inside a header it resolves to "never".
	const collapses = ( attributes ) => {
		const at = attributes.collapseAt ?? 'inherit';
		return 'inherit' === at ? ! inHeader : 'never' !== at;
	};

	return [
		{
			id: 'menu',
			tab: 'layout',
			title: __( 'Menu', 'jumpblocks' ),
			controls: [
				{
					// The existing menu picker (a `wp_navigation` post), in a library row.
					id: 'ref',
					library: true,
					label: __( 'Menu', 'jumpblocks' ),
					keywords: 'menu navigation saved reusable shared source',
					render: ( ctx ) => (
						<UI.Row label={ __( 'Menu', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<MenuPicker value={ ctx.attributes.ref } onChange={ ( next ) => ctx.setAttributes( { ref: next } ) } />
						</UI.Row>
					),
				},
			],
		},
		{
			id: 'bar',
			tab: 'layout',
			title: __( 'Bar', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'justifyContent',
					label: __( 'Alignment', 'jumpblocks' ),
					keywords: 'align justify left center right spread distribute',
					defaultValue: 'flex-start',
					responsive: true,
					iconOnly: true,
					options: [
						{ value: 'flex-start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'flex-end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
						{ value: 'space-between', label: __( 'Spread', 'jumpblocks' ), icon: 'alignSpread' },
					],
				} ),
				lengthSetting( { id: 'gap', label: __( 'Space between items', 'jumpblocks' ), keywords: 'gap space between items', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
				// Block axis only (ADR-030).
				marginBox(),
				boxSetting( { id: 'itemPadding', label: __( 'Item padding', 'jumpblocks' ), keywords: 'padding item inside space target size tap', map: ITEM_PADDING, steps: UI.SPACING_STEPS } ),
				trackSetting( {
					id: 'submenuOpenOn',
					label: __( 'Submenus open on', 'jumpblocks' ),
					keywords: 'submenu dropdown open hover click tap',
					defaultValue: 'click',
					options: [
						{ value: 'click', label: __( 'Click', 'jumpblocks' ) },
						{ value: 'hover', label: __( 'Hover', 'jumpblocks' ) },
					],
				} ),
				// Four appearances, chosen rather than configured; None stores nothing.
				trackSetting( {
					id: 'submenuMotion',
					label: __( 'Submenus arrive', 'jumpblocks' ),
					keywords: 'submenu motion animation transition fade slide zoom none appear',
					defaultValue: 'none',
					options: [
						{ value: 'none', label: __( 'None', 'jumpblocks' ) },
						{ value: 'fade', label: __( 'Fade', 'jumpblocks' ) },
						{ value: 'slide', label: __( 'Slide', 'jumpblocks' ) },
						{ value: 'zoom', label: __( 'Zoom', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'none' === value ? undefined : value } ),
				} ),
				trackSetting( {
					id: 'nestedPanels',
					label: __( 'Third level opens', 'jumpblocks' ),
					keywords: 'third level nested submenu flyout inline sub-submenu depth',
					defaultValue: 'flyout',
					options: [
						{ value: 'flyout', label: __( 'Beside', 'jumpblocks' ) },
						{ value: 'inline', label: __( 'Inline', 'jumpblocks' ) },
					],
				} ),
			],
		},
		{
			id: 'drawer',
			tab: 'layout',
			title: __( 'Drawer', 'jumpblocks' ),
			controls: [
				// Gated, not removed: a standalone menu still collapses on its own.
				dropdownSetting( {
					id: 'collapseAt',
					label: __( 'Collapse at', 'jumpblocks' ),
					keywords: 'collapse drawer mobile tablet burger hamburger breakpoint',
					// Shown only outside a header, where `inherit` means Mobile. "Auto" sat beside "Auto detect" (disco nav-01).
					placeholder: __( 'Default (Mobile)', 'jumpblocks' ),
					items: [
						{ value: 'inherit', label: __( 'Default (Mobile)', 'jumpblocks' ) },
						{ value: 'never', label: __( 'Never', 'jumpblocks' ) },
						{ value: 'tablet', label: __( 'Tablet', 'jumpblocks' ) },
						{ value: 'mobile', label: __( 'Mobile', 'jumpblocks' ) },
						{ value: 'fit', label: __( 'Auto detect', 'jumpblocks' ) },
					],
					when: () => ! inHeader,
				} ),
				elsewhereNote( {
					id: 'inHeaderNote',
					text: __( 'The header around this menu decides when it collapses.', 'jumpblocks' ),
					block: 'jumpblocks/header',
					link: __( 'Select the Header', 'jumpblocks' ),
					keywords: 'collapse header drawer when breakpoint reflow burger',
					when: () => inHeader,
				} ),
				trackSetting( {
					id: 'drawerSide',
					label: __( 'Opens from', 'jumpblocks' ),
					keywords: 'side left right drawer slide direction',
					defaultValue: 'right',
					options: [
						{ value: 'left', label: __( 'Left', 'jumpblocks' ) },
						{ value: 'right', label: __( 'Right', 'jumpblocks' ) },
					],
					when: collapses,
				} ),
				lengthSetting( { id: 'drawerWidth', label: __( 'Drawer width', 'jumpblocks' ), keywords: 'drawer width size', units: [ 'px', '%', 'vw', 'rem' ], placeholder: __( 'Auto', 'jumpblocks' ), when: collapses } ),
				// Also applies in a header's tray (2026-11-14).
				trackSetting( {
					id: 'drawerSubmenus',
					label: __( 'Submenus in the drawer', 'jumpblocks' ),
					keywords: 'drawer submenu expanded open collapsed caret indent mobile phone',
					defaultValue: 'collapsed',
					options: [
						{ value: 'collapsed', label: __( 'Behind a caret', 'jumpblocks' ) },
						{ value: 'expanded', label: __( 'Listed open', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'expanded' === value ? value : undefined } ),
				} ),
				switchSetting( { id: 'drawerIconsDraw', label: __( 'Draw item icons in sequence', 'jumpblocks' ), keywords: 'drawer icon draw animate sequence open bar' } ),
			],
		},
		{
			id: 'items',
			tab: 'styles',
			title: __( 'Items', 'jumpblocks' ),
			controls: [
				color( 'itemColor', __( 'Text', 'jumpblocks' ), 'item link text color', true ),
				color( 'itemBackground', __( 'Background', 'jumpblocks' ), 'item link background color fill', true ),
				boxSetting( { id: 'itemRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round item', map: ITEM_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				// The Active colors only appear on the state track's Active: say where they are (disco nav-04).
				{
					id: 'activeColorsNote',
					attributes: [],
					library: true,
					label: __( 'Current page colors', 'jumpblocks' ),
					keywords: 'current page active open parent colors',
					when: () => ! active(),
					render: () => <p className="jb-panel-hint">{ __( 'Current page and open parent colors: choose Active above.', 'jumpblocks' ) }</p>,
				},
				// Active (QA 2026-11-20): the current page and an open parent, on the state track in
				// Focus's place. Their own attributes, as before; keyboard focus is the site ring.
				{ id: 'groupCurrent', label: __( 'Current page', 'jumpblocks' ), heading: true, attributes: [], when: active },
				color( 'itemCurrentColor', __( 'Text', 'jumpblocks' ), 'current active page here you are text color', false, active ),
				color( 'itemCurrentBackground', __( 'Background', 'jumpblocks' ), 'current active page here you are background', false, active ),
				color( 'itemAncestorColor', __( 'Ancestor text', 'jumpblocks' ), 'ancestor parent inside here current section trail text color', false, active ),
				{ id: 'groupOpen', label: __( 'Open parent', 'jumpblocks' ), heading: true, attributes: [], when: active },
				color( 'itemOpenColor', __( 'Text', 'jumpblocks' ), 'open expanded showing parent dropdown text color', false, active ),
				color( 'itemOpenBackground', __( 'Background', 'jumpblocks' ), 'open expanded showing parent dropdown background fill', false, active ),
			],
		},
		{
			id: 'badges',
			tab: 'styles',
			title: __( 'Badges', 'jumpblocks' ),
			controls: [
				color( 'badgeColor', __( 'Text', 'jumpblocks' ), 'badge pill new label text color' ),
				color( 'badgeBackground', __( 'Background', 'jumpblocks' ), 'badge pill new label background' ),
			],
		},
		{
			id: 'indicator',
			tab: 'styles',
			title: __( 'Indicator', 'jumpblocks' ),
			controls: [
				lengthSetting( { id: 'indicatorHeight', label: __( 'Thickness', 'jumpblocks' ), keywords: 'indicator underline bar marker height thickness', units: [ 'px' ], placeholder: '0' } ),
				color( 'indicatorColor', __( 'Color', 'jumpblocks' ), 'indicator underline bar marker color' ),
			],
		},
		{
			id: 'separator',
			tab: 'styles',
			title: __( 'Separator', 'jumpblocks' ),
			controls: [
				lengthSetting( { id: 'separatorWidth', label: __( 'Thickness', 'jumpblocks' ), keywords: 'separator divider rule between items width', units: [ 'px' ], placeholder: '0' } ),
				color( 'separatorColor', __( 'Color', 'jumpblocks' ), 'separator divider rule between items color' ),
				trackSetting( {
					id: 'separatorScope',
					label: __( 'Show in', 'jumpblocks' ),
					keywords: 'separator scope bar drawer tray both where',
					defaultValue: 'both',
					options: [
						{ value: 'both', label: __( 'Both', 'jumpblocks' ) },
						{ value: 'bar', label: __( 'Bar', 'jumpblocks' ) },
						{ value: 'drawer', label: __( 'Drawer', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'both' === value ? undefined : value } ),
				} ),
			],
		},
		{
			id: 'typography',
			tab: 'styles',
			title: __( 'Typography', 'jumpblocks' ),
			controls: typeControls(),
		},
		{
			id: 'panels',
			tab: 'styles',
			title: __( 'Submenu panels', 'jumpblocks' ),
			controls: [
				color( 'panelBackground', __( 'Background', 'jumpblocks' ), 'submenu panel dropdown background color' ),
				color( 'panelTextColor', __( 'Text', 'jumpblocks' ), 'submenu panel dropdown text color foreground' ),
				lengthSetting( { id: 'panelWidth', label: __( 'Width', 'jumpblocks' ), keywords: 'submenu panel dropdown width size fixed', units: [ 'px', 'rem', 'vw' ], placeholder: __( 'Fit', 'jumpblocks' ) } ),
				// The stylesheet draws a shadow when these are unset (0 12 32), so plain rows
				// showing those numbers rather than shadow tiles that would read None.
				lengthSetting( { id: 'panelShadowX', label: __( 'Shadow X', 'jumpblocks' ), keywords: 'submenu panel shadow offset', units: [ 'px' ], placeholder: '0', responsive: false } ),
				lengthSetting( { id: 'panelShadowY', label: __( 'Shadow Y', 'jumpblocks' ), keywords: 'submenu panel shadow offset', units: [ 'px' ], placeholder: '12', responsive: false } ),
				lengthSetting( { id: 'panelShadowBlur', label: __( 'Shadow blur', 'jumpblocks' ), keywords: 'submenu panel shadow blur depth', units: [ 'px' ], placeholder: '32', responsive: false } ),
				lengthSetting( { id: 'panelShadowSpread', label: __( 'Shadow spread', 'jumpblocks' ), keywords: 'submenu panel shadow spread', units: [ 'px' ], placeholder: '0', responsive: false } ),
				color( 'panelShadowColor', __( 'Shadow color', 'jumpblocks' ), 'submenu panel dropdown shadow color' ),
				boxSetting( { id: 'panelPadding', label: __( 'Padding', 'jumpblocks' ), keywords: 'submenu panel dropdown padding inside space', map: PANEL_PADDING, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'panelRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'submenu panel dropdown radius corner round', map: PANEL_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				// Per-side widths with one style and one color, as stored.
				boxSetting( { id: 'panelBorderWidth', label: __( 'Border width', 'jumpblocks' ), keywords: 'submenu panel dropdown border outline edge width thickness rule', map: PANEL_BORDER_SIDES, steps: BORDER_WIDTH_STEPS } ),
				dropdownSetting( {
					id: 'panelBorderStyle',
					label: __( 'Border style', 'jumpblocks' ),
					keywords: 'submenu panel dropdown border style solid dashed dotted',
					placeholder: __( 'Solid', 'jumpblocks' ),
					inline: true,
					items: [
						{ value: 'solid', label: __( 'Solid', 'jumpblocks' ) },
						{ value: 'dashed', label: __( 'Dashed', 'jumpblocks' ) },
						{ value: 'dotted', label: __( 'Dotted', 'jumpblocks' ) },
						{ value: 'double', label: __( 'Double', 'jumpblocks' ) },
					],
				} ),
				color( 'panelBorderColor', __( 'Border color', 'jumpblocks' ), 'submenu panel dropdown border color' ),
			],
		},
		{
			// A dropdown's items apart from the bar's (2026-11-14). The box applies while a bar.
			id: 'panelItems',
			tab: 'styles',
			title: __( 'Submenu items', 'jumpblocks' ),
			controls: [
				...typeControls( { prefix: 'panelItem', only: [ 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight' ], keywords: 'submenu dropdown item title' } ),
				color( 'panelItemColor', __( 'Item text', 'jumpblocks' ), 'submenu dropdown panel item link text color hover', true ),
				color( 'panelItemBackground', __( 'Item background', 'jumpblocks' ), 'submenu dropdown item background color' ),
				color( 'panelItemHoverBackground', __( 'Item hover background', 'jumpblocks' ), 'submenu dropdown item hover background color' ),
				boxSetting( { id: 'panelItemPadding', label: __( 'Item padding', 'jumpblocks' ), keywords: 'submenu dropdown item padding space box', map: PANEL_ITEM_PADDING, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'panelItemRadius', label: __( 'Item corners', 'jumpblocks' ), keywords: 'submenu dropdown item radius corner round', map: PANEL_ITEM_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				color( 'panelDescriptionColor', __( 'Description color', 'jumpblocks' ), 'submenu dropdown item description subtitle color' ),
				lengthSetting( { id: 'panelDescriptionFontSize', label: __( 'Description size', 'jumpblocks' ), keywords: 'submenu dropdown item description subtitle font size', units: [ 'px', 'rem', 'em' ], placeholder: __( 'Auto', 'jumpblocks' ) } ),
			],
		},
		{
			id: 'drawerPanel',
			tab: 'styles',
			title: __( 'Drawer panel', 'jumpblocks' ),
			controls: [
				color( 'drawerBackground', __( 'Drawer background', 'jumpblocks' ), 'drawer background color panel', false, collapses ),
				color( 'drawerItemColor', __( 'Drawer links', 'jumpblocks' ), 'drawer item link text color hover mobile', true, ( attributes ) => inHeader || collapses( attributes ) ),
			],
		},
		{
			id: 'accessibility',
			tab: 'advanced',
			title: __( 'Accessibility', 'jumpblocks' ),
			controls: [
				// Give each navigation on a page a different name (docs).
				textSetting( { id: 'label', label: __( 'Accessible name', 'jumpblocks' ), keywords: 'aria label name accessible screen reader landmark', placeholder: __( 'Main', 'jumpblocks' ) } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	].map( ( section ) => ( 'styles' === section?.tab ? { ...section, controls: section.controls.map( ( d ) => notInActive( stateScoped( d, state, STATE_SCOPED ) ) ) } : section ) );
}
