/**
 * The Icon inspector, as data. ADR-028 / ADR-050.
 *
 * The block is one icon, so the panel is short on purpose. Kadence's equivalent carries 31
 * attributes across icon, style, colors, borders, spacing, link and a tooltip; this one leaves out
 * the tooltip — a hover-only label is unreachable on touch and duplicates the accessible name the
 * block already has — and folds its four `style` presets into the border and background controls
 * that produce them.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { ICON_CATEGORIES, ICON_SET } from '../../shared/icon-index.js';
import { pickerCategories, pickerIcons } from '../../shared/IconMark.js';
import { MARGIN_SIDES } from '../../shared/boxAttributes.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { borderSetting, boxSetting, colorSetting, durationSetting, easingSetting, isOwn, lengthSetting, switchSetting, textSetting, trackSetting, upward } from '../../shared/ui.js';

const PADDING_SIDES = {
	top: 'paddingBlockStart',
	right: 'paddingInlineEnd',
	bottom: 'paddingBlockEnd',
	left: 'paddingInlineStart',
};

const RADIUS_CORNERS = {
	'top-left': 'borderRadiusStartStart',
	'top-right': 'borderRadiusStartEnd',
	'bottom-right': 'borderRadiusEndEnd',
	'bottom-left': 'borderRadiusEndStart',
};

/** Icon size steps, stored as plain px (as Text's icon). */
const SIZE_STEPS = [ 16, 24, 32, 48, 64 ].map( ( px ) => ( { value: `${ px }px`, label: String( px ) } ) );

/** Stroke weight steps (the old slider's 0.5–3). */
const WEIGHT_STEPS = [
	{ value: '1', label: __( 'Thin', 'jumpblocks' ) },
	{ value: '1.5', label: __( 'Light', 'jumpblocks' ) },
	{ value: '2', label: __( 'Regular', 'jumpblocks' ) },
	{ value: '2.5', label: __( 'Bold', 'jumpblocks' ) },
];

/** The states the Colors section edits (QA 2026-11-20). */
const STATES = [
	{ value: 'default', label: __( 'Initial', 'jumpblocks' ), icon: 'initial' },
	{ value: 'hover', label: __( 'Hover', 'jumpblocks' ), icon: 'hover' },
];

/** What Hover owns: its colors and the lift. */
const HOVER = [ 'hoverColor', 'hoverBackground', 'hoverBorderColor', 'translateY' ];

/**
 * The Icon block's panel on the settings UI library. Colors carry an Initial · Hover state track
 * (QA 2026-11-20): Initial is the icon and background colors; Hover its own colors, the border's
 * hover color and Lift. The states are separate attributes, as on Tabs, so the track switches
 * which rows show; search still finds every one.
 *
 * @param {Object}   [options]              Options.
 * @param {Object}   [options.themeColors]  Our palette.
 * @param {string}   [options.iconState]    The state being edited.
 * @param {Function} [options.setIconState] Change it.
 * @return {Object[]} Panels.
 */
export function iconPanels( { themeColors, iconState = 'default', setIconState = () => {} } = {} ) {
	const initial = () => 'hover' !== iconState;
	const hover = () => 'hover' === iconState;

	return [
		{
			id: 'icon',
			tab: 'layout',
			title: __( 'Placement', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'alignment',
					label: __( 'Horizontal', 'jumpblocks' ),
					keywords: 'align placement left center right horizontal',
					defaultValue: 'flex-start',
					// Per screen (disco button-04): block.json, render.php and the canvas already took an envelope.
					responsive: true,
					options: [
						{ value: 'flex-start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'flex-end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
					],
				} ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'padding', label: __( 'Padding', 'jumpblocks' ), keywords: 'padding inside space', map: PADDING_SIDES, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'margin', label: __( 'Margin', 'jumpblocks' ), keywords: 'margin outer space around', map: MARGIN_SIDES, steps: UI.SPACING_STEPS } ),
			],
		},
		{
			id: 'iconStyles',
			tab: 'styles',
			title: __( 'Icon', 'jumpblocks' ),
			controls: [
				{
					id: 'iconName',
					library: true,
					label: __( 'Icon', 'jumpblocks' ),
					keywords: 'icon symbol glyph svg lucide',
					render: ( ctx ) => (
						<UI.Row label={ __( 'Icon', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<UI.IconField
								value={ ctx.attributes.iconName }
								onChange={ ( next ) => ctx.setAttributes( { iconName: next } ) }
								icons={ pickerIcons() }
								categories={ pickerCategories( ICON_CATEGORIES ) }
								set={ ICON_SET }
								state={ ctx.state }
							/>
						</UI.Row>
					),
				},
				lengthSetting( { id: 'size', label: __( 'Size', 'jumpblocks' ), keywords: 'icon size scale big small', steps: SIZE_STEPS, units: [ 'px', 'em', 'rem' ] } ),
				{
					id: 'strokeWidth',
					library: true,
					label: __( 'Weight', 'jumpblocks' ),
					keywords: 'stroke weight thickness line',
					// Stored as the number the old slider wrote.
					render: ( ctx ) => (
						<UI.Size
							label={ __( 'Weight', 'jumpblocks' ) }
							steps={ WEIGHT_STEPS }
							units={ [ '' ] }
							defaultValue="2"
							own={ isOwn( ctx, 'strokeWidth', { responsive: false } ) }
							value={ undefined === ctx.attributes.strokeWidth ? undefined : String( ctx.attributes.strokeWidth ) }
							state={ ctx.state }
							onReset={ ctx.reset }
							onChange={ ( next ) => ctx.setAttributes( { strokeWidth: undefined === next || '' === next ? undefined : Number( next ) } ) }
						/>
					),
				},
			],
		},
		{
			id: 'colors',
			tab: 'styles',
			title: __( 'Colors', 'jumpblocks' ),
			controls: [
				{
					id: 'iconState',
					attributes: [],
					library: true,
					label: __( 'State', 'jumpblocks' ),
					keywords: 'initial normal hover state',
					render: ( ctx ) => (
						<UI.StateTrack
							states={ STATES }
							value={ iconState }
							onChange={ setIconState }
							withValues={ HOVER.some( ( name ) => undefined !== ctx.attributes[ name ] ) ? [ 'hover' ] : [] }
						/>
					),
				},
				colorSetting( { id: 'color', label: __( 'Icon', 'jumpblocks' ), keywords: 'icon stroke', themeColors, when: initial } ),
				colorSetting( { id: 'background', label: __( 'Background', 'jumpblocks' ), keywords: 'background fill', themeColors, when: initial } ),
				colorSetting( { id: 'hoverColor', label: __( 'Icon', 'jumpblocks' ), keywords: 'icon hover', themeColors, when: hover } ),
				colorSetting( { id: 'hoverBackground', label: __( 'Background', 'jumpblocks' ), keywords: 'background hover fill', themeColors, when: hover } ),
				colorSetting( { id: 'hoverBorderColor', label: __( 'Border', 'jumpblocks' ), keywords: 'border hover', themeColors, when: hover } ),
				// Up is positive in the row; stored as the Button's lift, a negative translateY.
				lengthSetting( { responsive: false, id: 'translateY', label: __( 'Lift', 'jumpblocks' ), keywords: 'motion lift move translate hover raise', units: [ 'px', 'em', 'rem' ], placeholder: '0', when: hover, ...upward() } ),
				// The hover's speed and curve: rendered and AI-only until now (disco-adv icon-01). Stored as "Nms" text.
				durationSetting( { id: 'transition', label: __( 'Transition', 'jumpblocks' ), keywords: 'motion transition duration speed hover', defaultValue: 150, text: true, when: hover } ),
				easingSetting( {
					id: 'easing',
					keywords: 'motion transition ease curve hover',
					items: [
						{ value: 'linear', label: __( 'Linear', 'jumpblocks' ) },
						{ value: 'ease', label: __( 'Smooth', 'jumpblocks' ) },
						{ value: 'ease-in', label: __( 'Ease in', 'jumpblocks' ) },
						{ value: 'ease-out', label: __( 'Ease out', 'jumpblocks' ) },
						{ value: 'ease-in-out', label: __( 'Ease in out', 'jumpblocks' ) },
					],
					when: hover,
				} ),
			],
		},
		{
			id: 'frame',
			tab: 'styles',
			title: __( 'Frame', 'jumpblocks' ),
			controls: [
				borderSetting( { keywords: 'stroke outline rule frame', themeColors } ),
				boxSetting( { id: 'borderRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round circle', map: RADIUS_CORNERS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
			],
		},
		{
			id: 'link',
			tab: 'advanced',
			title: __( 'Link', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'linkUrl', label: __( 'Link', 'jumpblocks' ), keywords: 'link url href destination', long: true, type: 'url', placeholder: 'https://' } ),
				switchSetting( { id: 'linkTarget', label: __( 'Open in a new tab', 'jumpblocks' ), keywords: 'target blank new tab window', when: ( attributes ) => Boolean( attributes.linkUrl ) } ),
				// Rendered since launch, AI-only until now (disco-adv button-07). Same row as Image+.
				textSetting( { id: 'rel', label: __( 'Link relationship', 'jumpblocks' ), keywords: 'rel nofollow sponsored noopener', placeholder: 'nofollow', when: ( attributes ) => Boolean( attributes.linkUrl ) } ),
			],
		},
		{
			id: 'accessibility',
			tab: 'advanced',
			title: __( 'Accessibility', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'iconTitle', label: __( 'Label', 'jumpblocks' ), keywords: 'accessible name label alt screen reader aria decorative', placeholder: __( 'Decorative', 'jumpblocks' ) } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}

export default iconPanels;
