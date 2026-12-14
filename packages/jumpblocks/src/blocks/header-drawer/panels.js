/**
 * The drawer's inspector.
 *
 * Two controls, and both of them are honest about when they apply: at full width this block draws
 * no box, so it has no gap and nothing to align — its children are flex items of the header's bar,
 * which owns both. These take effect only once the header collapses.
 *
 * Saying that is the whole reason this panel has help text. Two controls that silently do nothing
 * at the width the designer is looking at is Principle 5's failure in miniature.
 */

import { __ } from '@wordpress/i18n';

import { SHADOW_PRESETS, UI } from '@jumpblocks/controls';

import { MediaField } from '../../shared/MediaField.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { overlayControls } from '../../shared/sections/overlay.js';
import { CLOSE_ICONS, THICKNESS, TRIGGER_STYLES } from '../../shared/triggers.js';
import { BurgerChooser } from '../../shared/BurgerChooser.js';
import {
	borderSetting,
	boxSetting,
	colorSetting,
	countSetting,
	dropdownSetting,
	durationSetting,
	easingSetting,
	elsewhereNote,
	gradientSetting,
	lengthSetting,
	shadowSetting,
	switchSetting,
	textSetting,
	trackSetting,
} from '../../shared/ui.js';

/** The tray's easings, mapped onto the shared names (stored values unchanged). */
const EASING = [
	{ value: 'linear', label: __( 'Linear', 'jumpblocks' ) },
	{ value: 'ease', label: __( 'Smooth', 'jumpblocks' ) },
	{ value: 'ease-out', label: __( 'Ease out', 'jumpblocks' ) },
	{ value: 'ease-in-out', label: __( 'Ease in out', 'jumpblocks' ) },
	{ value: 'cubic-bezier(0.34, 1.56, 0.64, 1)', label: __( 'Bounce', 'jumpblocks' ) },
];

/** Physical side => the button's own attribute, for the three box controls it has. */
const BUTTON_PADDING = {
	top: 'buttonPaddingBlockStart',
	right: 'buttonPaddingInlineEnd',
	bottom: 'buttonPaddingBlockEnd',
	left: 'buttonPaddingInlineStart',
};

const BUTTON_MARGIN = {
	top: 'buttonMarginBlockStart',
	right: 'buttonMarginInlineEnd',
	bottom: 'buttonMarginBlockEnd',
	left: 'buttonMarginInlineStart',
};

const BUTTON_RADIUS = {
	'top-left': 'buttonRadiusStartStart',
	'top-right': 'buttonRadiusStartEnd',
	'bottom-right': 'buttonRadiusEndEnd',
	'bottom-left': 'buttonRadiusEndStart',
};

/** Physical corner => the tray's radius attribute, clockwise from the top left. */
const RADIUS = {
	'top-left': 'radiusStartStart',
	'top-right': 'radiusStartEnd',
	'bottom-right': 'radiusEndEnd',
	'bottom-left': 'radiusEndStart',
};

const isType = ( type ) => ( attributes ) => type === ( attributes.backgroundType ?? 'color' );

/**
 * An existing picture control kept inside a library row (QA: BurgerChooser, MediaField).
 *
 * @param {Object}   descriptor Descriptor (id, label, keywords, attributes, when).
 * @param {Function} render     `( ctx ) => Element`.
 * @return {Object} Descriptor.
 */
const wrapped = ( descriptor, render ) => ( {
	...descriptor,
	library: true,
	render: ( ctx ) => (
		<UI.Row label={ descriptor.label } state={ ctx.state } onReset={ ctx.reset }>
			{ render( ctx ) }
		</UI.Row>
	),
} );

/**
 * The Drawer panel on the settings UI library (Phase 3). Help lines moved to the docs; the
 * "collapse point is on the Header" note stays as one sentence with a link.
 *
 * @param {Object} options             Options.
 * @param {Array}  options.themeColors The host theme's palette.
 * @param {Object} options.extras      `{ on, set }` for the Drawer extras child block.
 * @return {Object[]} Panels.
 */
/** The open button's states (QA 2026-11-20). */
const BUTTON_STATES = [
	{ value: 'default', label: __( 'Initial', 'jumpblocks' ), icon: 'initial' },
	{ value: 'hover', label: __( 'Hover', 'jumpblocks' ), icon: 'hover' },
	{ value: 'active', label: __( 'Click', 'jumpblocks' ), icon: 'cursor' },
];

/** What each state owns, for the track's dots. */
const STATE_ATTRIBUTES = {
	hover: [ 'buttonColorHover', 'buttonBackgroundHover' ],
	active: [ 'buttonColorActive', 'buttonBackgroundActive', 'buttonPress' ],
};

export function drawerPanels( { themeColors, extras, buttonState = 'default', setButtonState = () => {} } = {} ) {
	// Initial · Hover · Click for the open button (QA 2026-11-20): Hover and Click show their own
	// colors (and Click its press effect); everything else is Initial's.
	const at = ( name ) => () => name === buttonState;
	return [
		{
			id: 'tray',
			tab: 'layout',
			title: __( 'Behavior', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'side',
					label: __( 'Opens from', 'jumpblocks' ),
					keywords: 'side left right drawer slide direction enters',
					defaultValue: 'right',
					options: [
						{ value: 'left', label: __( 'Left', 'jumpblocks' ) },
						{ value: 'right', label: __( 'Right', 'jumpblocks' ) },
						{ value: 'top', label: __( 'Top', 'jumpblocks' ) },
					],
				} ),
				{
					// Not an attribute: the switch adds or removes the extras child block (ADR-120).
					id: 'drawerExtras',
					attributes: [],
					library: true,
					label: __( 'Drawer extras', 'jumpblocks' ),
					keywords: 'extras secondary more menu always tray desktop button',
					render: () => (
						<UI.Row label={ __( 'Drawer extras', 'jumpblocks' ) } state={ extras?.on ? 'set' : 'default' } layout="inline">
							<UI.Switch label={ __( 'Drawer extras', 'jumpblocks' ) } checked={ Boolean( extras?.on ) } onChange={ ( next ) => extras?.set( next ) } state={ extras ? 'default' : 'locked' } />
						</UI.Row>
					),
				},
				// A named pair; the attribute stays a boolean (false = under).
				trackSetting( {
					id: 'coversHeader',
					label: __( 'Coverage', 'jumpblocks' ),
					keywords: 'cover coverage over under bar header overlay',
					defaultValue: 'over',
					options: [
						{ value: 'over', label: __( 'Over header', 'jumpblocks' ) },
						{ value: 'under', label: __( 'Under header', 'jumpblocks' ) },
					],
					read: ( attributes ) => ( false === attributes.coversHeader ? 'under' : undefined ),
					write: ( setAttributes ) => ( name, value ) => setAttributes( { coversHeader: 'under' === value ? false : undefined } ),
				} ),
				// A named pair; the attribute is a boolean (true = pinned). See `pinLast` in docs/schema.
				trackSetting( {
					id: 'pinLast',
					label: __( 'Last block', 'jumpblocks' ),
					keywords: 'pin pinned bottom sticky footer last cta stick',
					defaultValue: 'flow',
					options: [
						{ value: 'flow', label: __( 'In flow', 'jumpblocks' ) },
						{ value: 'pinned', label: __( 'Pinned to bottom', 'jumpblocks' ) },
					],
					read: ( attributes ) => ( true === attributes.pinLast ? 'pinned' : undefined ),
					write: ( setAttributes ) => ( name, value ) => setAttributes( { pinLast: 'pinned' === value ? true : undefined } ),
				} ),
				trackSetting( {
					id: 'widthMode',
					label: __( 'Width', 'jumpblocks' ),
					keywords: 'width full auto custom size fit stretch',
					defaultValue: 'custom',
					options: [
						{ value: 'full', label: __( 'Full', 'jumpblocks' ) },
						{ value: 'auto', label: __( 'Auto', 'jumpblocks' ) },
						{ value: 'custom', label: __( 'Custom', 'jumpblocks' ) },
					],
				} ),
				lengthSetting( { id: 'width', label: __( 'Custom width', 'jumpblocks' ), keywords: 'drawer width size custom', units: [ 'px', '%', 'vw', 'rem' ], placeholder: __( 'Auto', 'jumpblocks' ), when: ( attributes ) => 'custom' === ( attributes.widthMode ?? 'custom' ) } ),
				lengthSetting( { id: 'maxWidth', label: __( 'Max width', 'jumpblocks' ), keywords: 'drawer maximum width ceiling cap', units: [ 'px', '%', 'vw', 'rem' ], placeholder: __( 'None', 'jumpblocks' ), when: ( attributes ) => 'full' !== ( attributes.widthMode ?? 'custom' ) } ),
				lengthSetting( { id: 'offset', label: __( 'Edge offset', 'jumpblocks' ), keywords: 'offset inset margin edge float gap', units: [ 'px', 'rem', 'vw' ], placeholder: '0' } ),
				trackSetting( {
					id: 'transitionType',
					label: __( 'Transition', 'jumpblocks' ),
					keywords: 'transition slide fade animation motion arrive reveal',
					defaultValue: 'slide',
					options: [
						{ value: 'slide', label: __( 'Slide', 'jumpblocks' ) },
						{ value: 'fade', label: __( 'Fade', 'jumpblocks' ) },
						{ value: 'slide-fade', label: __( 'Both', 'jumpblocks' ) },
						{ value: 'reveal', label: __( 'Reveal', 'jumpblocks' ) },
					],
				} ),
				// Zero is instant; reduced motion is always instant.
				durationSetting( { id: 'transitionSpeed', label: __( 'Duration', 'jumpblocks' ), keywords: 'transition speed drawer', defaultValue: 240, none: true } ),
				easingSetting( { id: 'transitionEasing', keywords: 'transition drawer', items: EASING } ),
			],
		},
		{
			id: 'trayStyles',
			tab: 'styles',
			title: __( 'Drawer styles', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'backgroundType',
					label: __( 'Background', 'jumpblocks' ),
					keywords: 'color fill gradient image photo picture background type',
					defaultValue: 'color',
					options: [
						{ value: 'color', label: __( 'Color', 'jumpblocks' ), icon: 'bgColor' },
						{ value: 'gradient', label: __( 'Gradient', 'jumpblocks' ), icon: 'bgGradient' },
						{ value: 'image', label: __( 'Image', 'jumpblocks' ), icon: 'bgImage' },
					],
				} ),
				// Shown for every type: it is what shows while an image loads.
				colorSetting( { id: 'background', label: __( 'Color', 'jumpblocks' ), keywords: 'drawer background color panel fill', themeColors } ),
				// Rendered and AI-only until now (disco-adv drawer-02): the open panel's text.
				colorSetting( { id: 'textColor', label: __( 'Text', 'jumpblocks' ), keywords: 'drawer text color panel foreground links', themeColors } ),
				gradientSetting( {
					id: 'backgroundGradient',
					names: { type: 'backgroundGradientType', from: 'backgroundGradientFrom', to: 'backgroundGradientTo', angle: 'backgroundGradientAngle' },
					themeColors,
					role: 'background',
					when: isType( 'gradient' ),
				} ),
				wrapped( { id: 'backgroundImage', attributes: [ 'backgroundImageId', 'backgroundImageUrl' ], label: __( 'Image', 'jumpblocks' ), keywords: 'photo picture media upload focal', when: isType( 'image' ) }, ( { attributes, setAttributes } ) => (
					<MediaField
						id={ attributes.backgroundImageId }
						url={ attributes.backgroundImageUrl }
						x={ attributes.backgroundPositionX }
						y={ attributes.backgroundPositionY }
						onSelect={ ( media ) => setAttributes( { backgroundImageId: media.id, backgroundImageUrl: media.url } ) }
						onClear={ () => setAttributes( { backgroundImageId: undefined, backgroundImageUrl: undefined } ) }
						onFocal={ ( focal ) => setAttributes( { backgroundPositionX: focal.x, backgroundPositionY: focal.y } ) }
					/>
				) ),
				dropdownSetting( {
					id: 'backgroundSize',
					label: __( 'Image size', 'jumpblocks' ),
					keywords: 'cover contain fit scale',
					placeholder: __( 'Cover', 'jumpblocks' ),
					inline: true,
					responsive: true,
					items: [
						{ value: 'cover', label: __( 'Cover', 'jumpblocks' ) },
						{ value: 'contain', label: __( 'Contain', 'jumpblocks' ) },
						{ value: 'auto', label: __( 'Actual size', 'jumpblocks' ) },
					],
					when: isType( 'image' ),
				} ),
				dropdownSetting( {
					id: 'backgroundRepeat',
					label: __( 'Repeat', 'jumpblocks' ),
					keywords: 'tile repeat pattern',
					placeholder: __( 'No repeat', 'jumpblocks' ),
					inline: true,
					responsive: true,
					items: [
						{ value: 'no-repeat', label: __( 'No repeat', 'jumpblocks' ) },
						{ value: 'repeat', label: __( 'Repeat', 'jumpblocks' ) },
						{ value: 'repeat-x', label: __( 'Repeat across', 'jumpblocks' ) },
						{ value: 'repeat-y', label: __( 'Repeat down', 'jumpblocks' ) },
					],
					when: isType( 'image' ),
				} ),
				...overlayControls( { themeColors } ),
				boxSetting( { id: 'radius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round drawer', map: RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				borderSetting( { keywords: 'drawer', themeColors } ),
			],
		},
		{
			/*
			 * Everything about the open and close buttons, on Styles (QA 2026-11-20): which design,
			 * its text, how fast it morphs, then its surface. It used to be split, the choice on
			 * Layout. Configured here, drawn by the header (`includes/Blocks/Drawer.php`).
			 */
			id: 'buttonStyles',
			tab: 'styles',
			title: __( 'Menu button', 'jumpblocks' ),
			controls: [
				{
					id: 'buttonState',
					attributes: [],
					library: true,
					label: __( 'State', 'jumpblocks' ),
					keywords: 'button state initial hover click press',
					render: ( ctx ) => (
						<UI.StateTrack
							states={ BUTTON_STATES }
							value={ buttonState }
							onChange={ setButtonState }
							withValues={ BUTTON_STATES.map( ( s ) => s.value ).filter( ( s ) => ( STATE_ATTRIBUTES[ s ] ?? [] ).some( ( name ) => undefined !== ctx.attributes[ name ] ) ) }
						/>
					),
				},
				colorSetting( { id: 'buttonColorHover', label: __( 'Button color', 'jumpblocks' ), keywords: 'button color hover', themeColors, when: at( 'hover' ) } ),
				colorSetting( { id: 'buttonBackgroundHover', label: __( 'Button background', 'jumpblocks' ), keywords: 'button background hover', themeColors, when: at( 'hover' ) } ),
				colorSetting( { id: 'buttonColorActive', label: __( 'Button color', 'jumpblocks' ), keywords: 'button color click press', themeColors, when: at( 'active' ) } ),
				colorSetting( { id: 'buttonBackgroundActive', label: __( 'Button background', 'jumpblocks' ), keywords: 'button background click press', themeColors, when: at( 'active' ) } ),
				trackSetting( {
					id: 'buttonPress',
					label: __( 'Press effect', 'jumpblocks' ),
					keywords: 'press click effect grow shrink turn rotate scale motion',
					defaultValue: 'none',
					options: [
						{ value: 'none', label: __( 'None', 'jumpblocks' ) },
						{ value: 'grow', label: __( 'Grow', 'jumpblocks' ) },
						{ value: 'shrink', label: __( 'Shrink', 'jumpblocks' ) },
						{ value: 'turn', label: __( 'Turn', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'none' === value ? undefined : value } ),
					when: at( 'active' ),
				} ),
				...[
					wrapped( { id: 'triggerStyle', label: __( 'Menu button', 'jumpblocks' ), keywords: 'burger hamburger trigger menu button lines dots design style open' }, ( ctx ) => (
						<BurgerChooser label={ __( 'Menu button', 'jumpblocks' ) } value={ ctx.attributes.triggerStyle ?? 'hamburger' } options={ TRIGGER_STYLES } onChange={ ( next ) => ctx.setAttributes( { triggerStyle: next } ) } settings={ ctx.attributes } hideLabel />
					) ),
					// Visible, and the button's name: replaces the hidden "Menu" (2026-11-14).
					textSetting( { id: 'triggerLabel', label: __( 'Button text', 'jumpblocks' ), keywords: 'menu label text word trigger button open', placeholder: __( 'Menu', 'jumpblocks' ) } ),
					trackSetting( {
						id: 'triggerIcon',
						label: __( 'Icon beside the text', 'jumpblocks' ),
						keywords: 'menu label icon position before after none',
						defaultValue: 'before',
						options: [
							{ value: 'before', label: __( 'Before', 'jumpblocks' ) },
							{ value: 'after', label: __( 'After', 'jumpblocks' ) },
							{ value: 'none', label: __( 'None', 'jumpblocks' ) },
						],
						write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'before' === value ? undefined : value } ),
						when: ( attributes ) => Boolean( attributes.triggerLabel?.trim() ),
					} ),
					durationSetting( { id: 'buttonTransitionSpeed', label: __( 'Button duration', 'jumpblocks' ), keywords: 'transition speed animation morph button', defaultValue: 240, none: true } ),
					// One number for every design; for a dot it is the whole dot.
					countSetting( { id: 'lineThickness', label: __( 'Line thickness', 'jumpblocks' ), keywords: 'thickness weight stroke line thin thick heavy dot size', min: THICKNESS.min, max: THICKNESS.max, defaultValue: THICKNESS.default } ),
					trackSetting( {
						id: 'lineCaps',
						label: __( 'Line caps', 'jumpblocks' ),
						keywords: 'caps rounded square butt ends corners dots circle',
						defaultValue: 'butt',
						options: [
							{ value: 'butt', label: __( 'Square', 'jumpblocks' ) },
							{ value: 'round', label: __( 'Rounded', 'jumpblocks' ) },
						],
					} ),
					lengthSetting( { id: 'buttonSize', label: __( 'Button size', 'jumpblocks' ), keywords: 'button size square box tap target', units: [ 'px', 'rem', 'em' ], placeholder: __( 'Auto', 'jumpblocks' ) } ),
					colorSetting( { id: 'buttonColor', label: __( 'Button color', 'jumpblocks' ), keywords: 'button color stroke line ink burger', themeColors } ),
					colorSetting( { id: 'buttonBackground', label: __( 'Button background', 'jumpblocks' ), keywords: 'button background fill behind burger', themeColors } ),
					// A rule on the button's leading edge; off until a width is set.
					lengthSetting( { id: 'buttonDividerWidth', label: __( 'Divider', 'jumpblocks' ), keywords: 'divider rule line separator hamburger edge weight thickness', units: [ 'px' ], placeholder: '0', responsive: false } ),
					colorSetting( { id: 'buttonDividerColor', label: __( 'Divider color', 'jumpblocks' ), keywords: 'divider rule line separator color', themeColors, when: ( attributes ) => Boolean( attributes.buttonDividerWidth ) } ),
					boxSetting( { id: 'buttonPadding', label: __( 'Button padding', 'jumpblocks' ), keywords: 'button padding inset space inside', map: BUTTON_PADDING, steps: UI.SPACING_STEPS } ),
					boxSetting( { id: 'buttonMargin', label: __( 'Button margin', 'jumpblocks' ), keywords: 'button margin space outside edge gap sibling', map: BUTTON_MARGIN, steps: UI.SPACING_STEPS } ),
					boxSetting( { id: 'buttonRadius', label: __( 'Button corners', 'jumpblocks' ), keywords: 'button radius corner round pill circle', map: BUTTON_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
					borderSetting( { prefix: 'button', label: __( 'Button border', 'jumpblocks' ), keywords: 'button frame', themeColors } ),
					{ id: 'groupClose', label: __( 'Close button', 'jumpblocks' ), heading: true, attributes: [] },
					wrapped( { id: 'closeIcon', label: __( 'Close button', 'jumpblocks' ), keywords: 'close exit dismiss x cross arrow burger hamburger icon drawer' }, ( ctx ) => (
						<BurgerChooser label={ __( 'Close button', 'jumpblocks' ) } value={ ctx.attributes.closeIcon ?? 'x' } options={ CLOSE_ICONS } onChange={ ( next ) => ctx.setAttributes( { closeIcon: next } ) } settings={ ctx.attributes } isOpen hideLabel />
					) ),
					// Unset, it keeps the bar's color, which may vanish against the tray.
					colorSetting( { id: 'closeColor', label: __( 'Color', 'jumpblocks' ), keywords: 'close color open drawer stroke contrast over tray', themeColors } ),
					colorSetting( { id: 'closeBackground', label: __( 'Background', 'jumpblocks' ), keywords: 'close background open drawer fill', themeColors } ),
					borderSetting( { prefix: 'close', label: __( 'Border', 'jumpblocks' ), keywords: 'close open frame', themeColors } ),
				].map( ( d ) => ( { ...d, when: ( attributes ) => 'default' === buttonState && ( 'function' !== typeof d.when || d.when( attributes ) ) } ) ),
			],
		},
		{
			// What the drawer does to the page behind it.
			id: 'effects',
			tab: 'styles',
			title: __( 'Page overlay', 'jumpblocks' ),
			controls: [
				switchSetting( {
					id: 'scrim',
					label: __( 'Overlay the page behind', 'jumpblocks' ),
					keywords: 'scrim dim overlay behind shade backdrop darken',
					defaultOn: true,
					write: ( setAttributes ) => ( name, value ) => setAttributes( { scrim: value ? undefined : false } ),
				} ),
				colorSetting( { id: 'scrimColor', label: __( 'Overlay color', 'jumpblocks' ), keywords: 'scrim dim overlay color shade tint', themeColors, when: ( attributes ) => false !== ( attributes.scrim ?? true ) } ),
				// Independent of the overlay: a frosted page without a dark one.
				countSetting( {
					id: 'blurStrength',
					label: __( 'Blur (px)', 'jumpblocks' ),
					keywords: 'blur frosted backdrop glass behind focus',
					min: 0,
					max: 40,
					defaultValue: 0,
					write: ( setAttributes ) => ( name, value ) => setAttributes( { blurStrength: value || undefined } ),
				} ),
				shadowSetting( {
					id: 'shadow',
					label: __( 'Drawer shadow', 'jumpblocks' ),
					names: { color: 'shadowColor', x: 'shadowX', y: 'shadowY', blur: 'shadowBlur', spread: 'shadowSpread' },
					presets: SHADOW_PRESETS,
					themeColors,
					responsive: false,
					// An unset color is transparent in the stylesheet.
					seedColor: 'rgb(20 22 26 / 22%)',
				} ),
			],
		},
		{
			id: 'drawer',
			tab: 'layout',
			title: __( 'Drawer contents', 'jumpblocks' ),
			controls: [
				// Applies once the header collapses; at full width the bar owns the spacing.
				lengthSetting( { id: 'gap', label: __( 'Space between items', 'jumpblocks' ), keywords: 'gap space between items drawer stack', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
				trackSetting( {
					id: 'justifyContent',
					label: __( 'Alignment', 'jumpblocks' ),
					keywords: 'align justify start center end drawer top middle bottom',
					defaultValue: 'flex-start',
					responsive: true,
					options: [
						{ value: 'flex-start', label: __( 'Top', 'jumpblocks' ), icon: 'alignTop' },
						{ value: 'center', label: __( 'Middle', 'jumpblocks' ), icon: 'alignMiddle' },
						{ value: 'flex-end', label: __( 'Bottom', 'jumpblocks' ), icon: 'alignBottom' },
					],
				} ),
				elsewhereNote( {
					id: 'collapseNote',
					text: __( 'When this drawer appears is set on the Header block.', 'jumpblocks' ),
					block: 'jumpblocks/header',
					link: __( 'Select the Header', 'jumpblocks' ),
					keywords: 'collapse at breakpoint tablet mobile when width burger reflow',
				} ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}
