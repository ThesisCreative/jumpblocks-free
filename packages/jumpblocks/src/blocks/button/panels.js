/**
 * The Button+ inspector, as data. ADR-023.
 *
 * ## The state scope
 *
 * Every control on the **Styles** tab writes into the interaction state currently selected, and
 * reads from it. That is why `state` is threaded through rather than read from a store: the shell
 * renders these descriptors, and a control that silently wrote to `default` while the switcher said
 * `hover` would be the exact lie Principle 5 exists to prevent.
 *
 * Layout and Advanced are **not** state-scoped, and that is deliberate rather than an oversight. A
 * button's padding does not change on hover in any design worth building, and an HTML anchor
 * certainly does not — offering the scope there would imply otherwise.
 */

import { __ } from '@wordpress/i18n';

import {
	UI,
	SHADOW_PRESETS,
	buttonPresets,
	DARK_SWATCH,
	sampleStyle,
	resolve,
	resolveState,
	setAtState,
	isSetAtState,
	setCustom,
} from '@jumpblocks/controls';

import { typeControls } from '../../shared/sections/typography.js';
import { iconControls } from '../../shared/sections/icon.js';
import { PADDING_SIDES, RADIUS_CORNERS } from '../../shared/boxAttributes.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { asPx } from '../../shared/sections/perSideBorder.js';
import {
	boxSetting,
	colorFromUi,
	colorSetting,
	colorToUi,
	durationSetting,
	easingSetting,
	gradientSetting,
	lengthSetting,
	shadowSetting,
	stateScoped,
	switchSetting,
	textSetting,
	trackSetting,
	upward,
	useColorLists,
} from '../../shared/ui.js';

/**
 * Read an attribute in the state being edited.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} name       Attribute name.
 * @param {string} state      Active state.
 * @return {*} The value that applies.
 */
export const atState = ( attributes, name, state ) => resolveState( attributes[ name ], state );

/**
 * Write an attribute in the state being edited.
 *
 * @param {Function} setAttributes Block attribute setter.
 * @param {Object}   attributes    Block attributes.
 * @param {string}   state         Active state.
 * @return {Function} `( name, value ) => void`.
 */
export const writeState =
	( setAttributes, attributes, state ) => ( name, value ) =>
		setAttributes( {
			[ name ]: setAtState( attributes[ name ], state, value ),
			/*
			 * The preset is **kept**. It used to be cleared here, because a preset was a snapshot and
			 * an edited button was no longer that snapshot. Now the preset is what the site means by
			 * Primary and the value is an override of it, so the tile stays lit and the button keeps
			 * following everything it has not overridden (ADR-024).
			 */
		} );

/**
 * Select a preset. ADR-024.
 *
 * **It writes the name and nothing else.** Until 2026-08-11 this copied a table of values onto the
 * block, on the reasoning that a preset should be a starting point rather than a mode. That was
 * right while presets were a local convenience and wrong the moment the *site* began defining them:
 * a button holding a copy is frozen at the values that existed when it was inserted, and a later
 * change to the site's Primary button reaches none of them — which is the entire purpose of a global
 * preset.
 *
 * The consequence worth noticing is that editing a value no longer deselects the tile. "This
 * Primary button, with a different background" is now a sentence the model can say, and it could
 * not before.
 *
 * @param {Function} setAttributes Block attribute setter.
 * @param {string[]} [clears]      Attributes to clear with it — see `presetClears()`.
 * @return {Function} `( preset ) => void`.
 */
export const applyPreset = ( setAttributes, clears = [] ) => ( preset ) =>
	setAttributes( {
		preset: preset.name,
		/*
		 * Choosing a preset also clears every style set by hand (Michael, 2026-11-15), so the button
		 * becomes exactly that preset: "reset to Primary" is one click, and clicking the tile that is
		 * already lit does it too. One `setAttributes`, so a single Undo brings the overrides back.
		 */
		...Object.fromEntries( clears.map( ( name ) => [ name, undefined ] ) ),
	} );

/**
 * What a preset click clears: every attribute a Styles-tab control owns, except the preset itself
 * and the icon's markup (which icon, where, and its title), which are content rather than style.
 *
 * @param {Object[]} sections The button's sections.
 * @return {string[]} Attribute names.
 */
export const presetClears = ( sections ) => {
	const keep = new Set( [ 'preset', 'iconName', 'iconPosition', 'iconTitle' ] );
	return [
		...new Set(
			sections
				.filter( ( section ) => section && 'styles' === section.tab )
				.flatMap( ( section ) => section.controls )
				.filter( Boolean )
				.flatMap( ( control ) => control.attributes ?? [ control.id ] ),
		),
	].filter( ( name ) => ! keep.has( name ) );
};

/**
 * Which attributes vary by state.
 *
 * The state switcher's per-state dot asks "does the block set anything here", and this is the list
 * it asks about. Layout and Advanced attributes are absent because they are not state-scoped —
 * including them would light the Hover dot because someone set a padding.
 */
export const STATEFUL = [
	'backgroundColor',
	'textColor',
	'borderColor',
	'borderStyle',
	'borderWidth',
	// Typography and the icon's style values joined the scope with the shared sections (ADR-023).
	// A dot reading "nothing set here" over a hover color someone had just picked would be the
	// same lie in miniature that the dot exists to prevent.
	'fontFamily',
	'fontSize',
	'fontWeight',
	'lineHeight',
	'letterSpacing',
	'textTransform',
	'fontStyle',
	'textDecoration',
	'iconSize',
	'iconColor',
	'iconGap',
	// The gradient *stops* only. Its type and angle are structural and carry no state.
	'backgroundGradientFrom',
	'backgroundGradientVia',
	'backgroundGradientTo',
	// The shadow and the hover motion were always read and written in the state (they are what a
	// hover usually changes), so the state dot asks about them too.
	'shadowX',
	'shadowY',
	'shadowBlur',
	'shadowSpread',
	'shadowColor',
	'translateY',
	'scale',
];

/**
 * Does the block set anything at all in this state?
 *
 * @param {Object} attributes Block attributes.
 * @param {string} state      State name.
 * @return {boolean} True when something is set here.
 */
export function hasStateValues( attributes, state ) {
	return STATEFUL.some( ( name ) => isSetAtState( attributes[ name ], state ) );
}

/**
 * Bind a Styles-tab descriptor to the interaction state being edited (ADR-023): its row reads as set
 * in this state, inherited from Initial, or default, and its reset clears only this state's value
 * (on Initial, everything the row owns). Descriptors that own no state-scoped attribute pass through.
 *
 * @param {Object} descriptor Descriptor.
 * @param {string} state      Active state.
 * @return {Object} Descriptor.
 */
const scoped = ( descriptor, state ) => stateScoped( descriptor, state, STATEFUL );

/**
 * The button's single border row (no sides): color · style · width, in the state being edited.
 *
 * @param {Object} props             Props.
 * @param {Object} props.ctx         Row context.
 * @param {string} props.state       Active state.
 * @param {Object} props.themeColors Our palette.
 * @return {Element} The compound.
 */
function ButtonBorder( { ctx, state, themeColors } ) {
	const { site, theme } = useColorLists( themeColors );
	const { attributes, setAttributes } = ctx;
	const at = ( name ) => atState( attributes, name, state );
	const px = asPx( resolve( at( 'borderWidth' ), ctx.breakpoint ) );
	const value = { linked: true, color: colorToUi( at( 'borderColor' ) ), style: at( 'borderStyle' ), width: undefined === px ? undefined : parseFloat( px ) };
	const hex = ( c ) => ( String( c ).startsWith( 'color.' ) ? site.find( ( x ) => `color.${ x.slug }` === c )?.color ?? '' : c );
	const w = writeState( setAttributes, attributes, state );
	return (
		<UI.Border
			sides={ false }
			value={ value }
			state={ ctx.state }
			onReset={ ctx.reset }
			siteColors={ site }
			themeColors={ theme }
			resolveColor={ hex }
			onChange={ ( next ) => {
				if ( next.color !== value.color ) {
					w( 'borderColor', colorFromUi( at( 'borderColor' ), next.color ) );
				}
				if ( next.style !== value.style ) {
					w( 'borderStyle', next.style );
				}
				if ( next.width !== value.width ) {
					w( 'borderWidth', undefined === next.width ? undefined : setCustom( at( 'borderWidth' ), `${ next.width }px` ) );
				}
			} }
		/>
	);
}

/**
 * The Button+'s inspector sections, every row a settings UI library setting (Phase 3).
 *
 * @param {Object} options               Options.
 * @param {string} options.state         Active interaction state.
 * @param {Object} options.themeColors   Resolved palette.
 * @param {Object} options.buttonGlobals The site's resolved preset values, for the samples.
 * @return {Object[]} Sections.
 */
export function buttonPanels( { state, themeColors, buttonGlobals } ) {
	const scopedRead = ( attributes, name ) => atState( attributes, name, state );
	const scopedWrite = ( setAttributes, attributes ) => writeState( setAttributes, attributes, state );
	const presetOf = ( attributes ) => buttonGlobals?.[ attributes.preset ?? 'primary' ] ?? {};
	const atRest = ( v ) => ( v && 'object' === typeof v && 'default' in v ? v.default : v );

	const sections = [
		{
			id: 'preset',
			tab: 'styles',
			title: __( 'Preset', 'jumpblocks' ),
			controls: [
				{
					id: 'preset',
					library: true,
					label: __( 'Preset', 'jumpblocks' ),
					keywords: 'preset style primary outline soft link fill treatment ghost white light dark background',
					// Live buttons, 2 across (BRIEF §3). Choosing one writes its name and clears every
					// style set by hand (ADR-024); the samples are the site's presets.
					render: ( ctx ) => (
						<UI.Row label={ __( 'Preset', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<UI.Tiles
								label={ __( 'Preset', 'jumpblocks' ) }
								columns={ 2 }
								state={ ctx.state }
								value={ ctx.attributes.preset ?? 'primary' }
								defaultValue="primary"
								options={ buttonPresets().map( ( p ) => ( {
									value: p.name,
									label: p.label,
									picture: (
										<span style={ p.dark ? DARK_SWATCH : undefined }>
											<span className="jb-button-preset__sample" style={ sampleStyle( p.name, buttonGlobals, themeColors ) }>
												{ __( 'Button', 'jumpblocks' ) }
											</span>
										</span>
									),
								} ) ) }
								onChange={ ( name ) => applyPreset( ctx.setAttributes, presetClears( sections ) )( { name } ) }
							/>
						</UI.Row>
					),
				},
			],
		},

		{
			id: 'colors',
			tab: 'styles',
			title: __( 'Colors', 'jumpblocks' ),
			controls: [
				// Not state-scoped: the type decides which CSS layer paints the button (see ADR-023).
				trackSetting( {
					id: 'backgroundType',
					label: __( 'Background', 'jumpblocks' ),
					keywords: 'background solid gradient none fill type',
					defaultValue: 'solid',
					options: [
						{ value: 'solid', label: __( 'Color', 'jumpblocks' ), icon: 'bgColor' },
						{ value: 'gradient', label: __( 'Gradient', 'jumpblocks' ), icon: 'bgGradient' },
						{ value: 'none', label: __( 'None', 'jumpblocks' ), icon: 'dash' },
					],
				} ),
				colorSetting( {
					id: 'backgroundColor',
					label: __( 'Background color', 'jumpblocks' ),
					keywords: 'hover focus state',
					themeColors,
					when: ( attributes ) => 'solid' === ( attributes.backgroundType ?? 'solid' ),
					read: scopedRead,
					write: scopedWrite,
				} ),
				gradientSetting( {
					id: 'backgroundGradient',
					label: __( 'Gradient', 'jumpblocks' ),
					names: {
						type: 'backgroundGradientType',
						from: 'backgroundGradientFrom',
						via: 'backgroundGradientVia',
						to: 'backgroundGradientTo',
						angle: 'backgroundGradientAngle',
						fromPosition: 'backgroundGradientFromPosition',
						viaPosition: 'backgroundGradientViaPosition',
						toPosition: 'backgroundGradientToPosition',
					},
					themeColors,
					role: 'button',
					// An unset button gradient follows its preset's, then the site's Buttons gradient. The
					// preset arrives under Styles' field names (`gradientFrom`), not the block's
					// (`backgroundGradientFrom`); reading the block's names found nothing, so this fell
					// through to the generic gradient until 2026-11-23.
					fallback: ( attributes ) => {
						const p = presetOf( attributes );
						return {
							type: atRest( p.gradientType ),
							angle: atRest( p.gradientAngle ),
							from: atRest( p.gradientFrom ),
							to: atRest( p.gradientTo ),
							fromPosition: atRest( p.gradientFromPosition ),
							toPosition: atRest( p.gradientToPosition ),
						};
					},
					when: ( attributes ) => 'gradient' === attributes.backgroundType,
					read: scopedRead,
					write: scopedWrite,
				} ),
				colorSetting( { id: 'textColor', label: __( 'Text color', 'jumpblocks' ), keywords: 'hover focus state', themeColors, read: scopedRead, write: scopedWrite } ),
			],
		},

		{
			id: 'border',
			tab: 'styles',
			title: __( 'Borders & shadows', 'jumpblocks' ),
			controls: [
				{
					id: 'border',
					attributes: [ 'borderWidth', 'borderStyle', 'borderColor' ],
					library: true,
					label: __( 'Border', 'jumpblocks' ),
					keywords: 'border outline stroke width style color',
					render: ( ctx ) => <ButtonBorder ctx={ ctx } state={ state } themeColors={ themeColors } />,
				},
				// Not state-scoped: a button that changes shape on hover is an effect nobody asks for.
				boxSetting( { id: 'radius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round rounded', map: RADIUS_CORNERS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				// The nine presets as tiles (Michael, 2026-11-19); the shadow color is the last cell,
				// and hover's shadow follows the state switcher (BRIEF §1).
				shadowSetting( {
					id: 'shadow',
					label: __( 'Shadow', 'jumpblocks' ),
					names: { color: 'shadowColor', x: 'shadowX', y: 'shadowY', blur: 'shadowBlur', spread: 'shadowSpread' },
					presets: SHADOW_PRESETS,
					themeColors,
					scope: state,
					read: scopedRead,
					write: scopedWrite,
				} ),
			],
		},

		{
			id: 'focusRing',
			tab: 'styles',
			title: __( 'Focus ring', 'jumpblocks' ),
			// No state: the ring *is* the focus state (ADR-026 §1). Its old note moved to the docs.
			controls: [
				colorSetting( { id: 'outlineColor', label: __( 'Ring color', 'jumpblocks' ), keywords: 'focus ring outline keyboard accessibility', themeColors } ),
				lengthSetting( { responsive: false, id: 'outlineWidth', label: __( 'Ring thickness', 'jumpblocks' ), keywords: 'focus ring outline width thickness', units: [ 'px' ], placeholder: '2' } ),
				lengthSetting( { responsive: false, id: 'outlineOffset', label: __( 'Ring gap', 'jumpblocks' ), keywords: 'focus ring outline offset gap distance', units: [ 'px' ], placeholder: '2' } ),
				trackSetting( {
					id: 'outlineStyle',
					label: __( 'Ring style', 'jumpblocks' ),
					keywords: 'focus ring outline style solid dashed dotted',
					options: [
						{ value: 'solid', label: __( 'Solid', 'jumpblocks' ) },
						{ value: 'dashed', label: __( 'Dashed', 'jumpblocks' ) },
						{ value: 'dotted', label: __( 'Dotted', 'jumpblocks' ) },
						{ value: 'double', label: __( 'Double', 'jumpblocks' ) },
					],
				} ),
			],
		},

		{
			id: 'motion',
			tab: 'styles',
			title: __( 'Motion on hover', 'jumpblocks' ),
			controls: [
				// A number of ms since v5 (BRIEF §2).
				durationSetting( { id: 'transition', label: __( 'Transition', 'jumpblocks' ), keywords: 'motion transition duration speed', defaultValue: 150 } ),
				easingSetting( {
					id: 'easing',
					keywords: 'motion transition ease',
					items: [
						{ value: 'linear', label: __( 'Linear', 'jumpblocks' ) },
						{ value: 'ease', label: __( 'Smooth', 'jumpblocks' ) },
						{ value: 'ease-in', label: __( 'Ease in', 'jumpblocks' ) },
						{ value: 'ease-out', label: __( 'Ease out', 'jumpblocks' ) },
						{ value: 'ease-in-out', label: __( 'Ease in out', 'jumpblocks' ) },
					],
				} ),
				// State-scoped and per screen, as before. Up reads positive in the panel; stored as
				// before (a negative translateY raises the button).
				lengthSetting( { id: 'translateY', label: __( 'Lift', 'jumpblocks' ), keywords: 'motion lift move translate hover raise', units: [ 'px', 'em', 'rem' ], placeholder: '0', ...upward( { read: scopedRead, write: scopedWrite } ) } ),
				textSetting( { id: 'scale', label: __( 'Scale', 'jumpblocks' ), keywords: 'motion scale grow shrink hover zoom', placeholder: '1', read: scopedRead, write: scopedWrite } ),
			],
		},

		{
			id: 'typography',
			tab: 'styles',
			title: __( 'Typography', 'jumpblocks' ),
			// Line height and letter spacing per screen, like Font size (disco-adv text-01).
			controls: typeControls( { read: scopedRead, write: scopedWrite, responsive: [ 'lineHeight', 'letterSpacing' ] } ),
		},

		{
			id: 'icon',
			tab: 'styles',
			title: __( 'Icon', 'jumpblocks' ),
			controls: iconControls( { themeColors, read: scopedRead, write: scopedWrite, above: true } ),
		},

		{
			id: 'size',
			tab: 'layout',
			title: __( 'Size', 'jumpblocks' ),
			controls: [
				// Auto/Fixed/Full stay a track with the length under it when Fixed (BRIEF §5).
				trackSetting( {
					id: 'width',
					label: __( 'Width', 'jumpblocks' ),
					keywords: 'width auto fixed full size stretch per screen mobile',
					defaultValue: 'auto',
					// Per screen (disco button-02, client review JB-9): hug on desktop, full on phones.
					responsive: true,
					options: [
						{ value: 'auto', label: __( 'Auto', 'jumpblocks' ) },
						{ value: 'fixed', label: __( 'Fixed', 'jumpblocks' ) },
						{ value: 'full', label: __( 'Full', 'jumpblocks' ) },
					],
				} ),
				lengthSetting( { id: 'fixedWidth', label: __( 'Fixed width', 'jumpblocks' ), keywords: 'width number fixed exact', placeholder: '200', when: ( attributes ) => 'fixed' === attributes.width || Object.values( Object( attributes.width ) ).includes( 'fixed' ) } ),
				{
					id: 'alignment',
					library: true,
					label: __( 'Horizontal', 'jumpblocks' ),
					keywords: 'align alignment left right center position horizontal',
					// Per screen (disco button-04): the attribute and render.php always took an envelope.
					responsive: true,
					render: ( ctx ) => (
						<UI.Alignment
							kind="horizontal"
							values={ [ 'start', 'center', 'end' ] }
							value={ ctx.at( ctx.attributes.alignment ) }
							state={ ctx.state }
							onReset={ ctx.reset }
							onChange={ ( next ) => ctx.setAttributes( { alignment: ctx.put( ctx.attributes.alignment, next ) } ) }
						/>
					),
				},
			],
		},

		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'padding', label: __( 'Padding', 'jumpblocks' ), keywords: 'padding inner space', map: PADDING_SIDES, steps: UI.SPACING_STEPS } ),
				lengthSetting( { id: 'minHeight', label: __( 'Min. height', 'jumpblocks' ), keywords: 'height minimum target size tap touch accessibility', placeholder: '44' } ),
			],
		},

		{
			id: 'accessibility',
			tab: 'advanced',
			title: __( 'Accessibility', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'ariaLabel', label: __( 'Accessible name', 'jumpblocks' ), keywords: 'aria label screen reader accessibility name', long: true, placeholder: __( 'The button text', 'jumpblocks' ) } ),
				trackSetting( {
					id: 'buttonRole',
					label: __( 'Role', 'jumpblocks' ),
					keywords: 'role button link semantics accessibility',
					defaultValue: 'link',
					options: [
						{ value: 'link', label: __( 'Link', 'jumpblocks' ) },
						{ value: 'button', label: __( 'Button', 'jumpblocks' ) },
					],
					// Link is the default and was never stored.
					read: ( attributes ) => attributes.buttonRole || undefined,
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'button' === value ? 'button' : undefined } ),
				} ),
			],
		},

		/*
		 * The link, as Image+ and Icon+ show it (disco-adv button-07): `rel` was rendered and AI-only, and
		 * the toolbar popover is the only other way in. Same attributes the popover writes. After Accessibility,
		 * so the sections that open by default stay the same.
		 */
		{
			id: 'link',
			tab: 'advanced',
			title: __( 'Link', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'url', label: __( 'Link', 'jumpblocks' ), keywords: 'link url href destination', long: true, type: 'url', placeholder: 'https://' } ),
				switchSetting( { id: 'linkTarget', label: __( 'Open in a new tab', 'jumpblocks' ), keywords: 'target blank new tab window', on: '_blank', when: ( attributes ) => Boolean( attributes.url ) } ),
				textSetting( { id: 'rel', label: __( 'Link relationship', 'jumpblocks' ), keywords: 'rel nofollow sponsored noopener', placeholder: 'nofollow', when: ( attributes ) => Boolean( attributes.url ) } ),
			],
		},

		visibilitySection(),
		customCssSection(),
	].map( ( section ) => ( 'styles' === section?.tab ? { ...section, controls: section.controls.map( ( d ) => scoped( d, state ) ) } : section ) );

	return sections;
}
