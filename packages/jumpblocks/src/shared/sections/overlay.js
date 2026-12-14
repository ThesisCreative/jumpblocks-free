/**
 * The overlay — a tint between a background and the content on top of it.
 *
 * Moved out of the Row verbatim when the Drawer needed the same thing. Nothing here is Row-shaped:
 * the attribute names are generic, the reasoning is about photographs and legibility, and the only
 * thing either block supplies is its palette. A second copy on the Drawer would have been eight
 * controls and two hundred lines of the same argument, and the two would have drifted the first time
 * one of them gained a blend mode.
 *
 * The attributes are the same names on both blocks, which is what makes this a move rather than a
 * parameterization: `overlayType`, `overlayColor`, `overlayGradient*`, `overlayOpacity`,
 * `overlayBlend`. A machine writer that has learned the Row's overlay has learned the Drawer's.
 */

import { __ } from '@wordpress/i18n';

import { colorSetting, dropdownSetting, gradientSetting, lengthSetting, trackSetting } from '../ui.js';

const BLEND_MODES = [
	{ value: 'normal', label: __( 'Normal', 'jumpblocks' ) },
	{ value: 'multiply', label: __( 'Multiply', 'jumpblocks' ) },
	{ value: 'screen', label: __( 'Screen', 'jumpblocks' ) },
	{ value: 'overlay', label: __( 'Overlay', 'jumpblocks' ) },
	{ value: 'darken', label: __( 'Darken', 'jumpblocks' ) },
	{ value: 'lighten', label: __( 'Lighten', 'jumpblocks' ) },
	{ value: 'soft-light', label: __( 'Soft light', 'jumpblocks' ) },
	{ value: 'hard-light', label: __( 'Hard light', 'jumpblocks' ) },
];

/** Opacity steps (screen 05): stored as the "50%" the old slider wrote. */
const OPACITY_STEPS = [ 0, 25, 50, 75, 90 ].map( ( n ) => ( { value: `${ n }%`, label: String( n ) } ) );

const isOn = ( attributes ) => undefined !== attributes.overlayType;
const isColor = ( attributes ) => 'color' === attributes.overlayType;
const isGradient = ( attributes ) => 'gradient' === attributes.overlayType;

/**
 * The overlay: a fill track (Color · Gradient · None; BRIEF §1), then the color or the boxed
 * gradient, opacity steps and the blend mode. Stored attributes are unchanged; the old note moved
 * to the docs.
 *
 * @param {Object}  options             Options.
 * @param {Object}  options.themeColors Our palette.
 * @param {boolean} options.positions   The block stores gradient stop positions.
 * @return {Object[]} Control descriptors.
 */
export function overlayControls( { themeColors, positions = false } = {} ) {
	return [
		trackSetting( {
			id: 'overlayType',
			label: __( 'Overlay', 'jumpblocks' ),
			keywords: 'tint scrim wash overlay fill',
			defaultValue: 'none',
			options: [
				{ value: 'color', label: __( 'Color', 'jumpblocks' ), icon: 'bgColor' },
				{ value: 'gradient', label: __( 'Gradient', 'jumpblocks' ), icon: 'bgGradient' },
				{ value: 'none', label: __( 'None', 'jumpblocks' ), icon: 'dash' },
			],
			write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'none' === value ? undefined : value } ),
		} ),
		colorSetting( { id: 'overlayColor', label: __( 'Color', 'jumpblocks' ), keywords: 'tint overlay', themeColors, when: isColor } ),
		gradientSetting( {
			id: 'overlayGradient',
			names: {
				from: 'overlayGradientFrom',
				to: 'overlayGradientTo',
				angle: 'overlayGradientAngle',
				...( positions ? { fromPosition: 'overlayGradientFromPosition', toPosition: 'overlayGradientToPosition' } : {} ),
			},
			themeColors,
			role: 'overlay',
			keywords: 'overlay tint',
			when: isGradient,
		} ),
		lengthSetting( { id: 'overlayOpacity', label: __( 'Opacity', 'jumpblocks' ), keywords: 'transparency alpha strength overlay', steps: OPACITY_STEPS, units: [ '%' ], defaultValue: '100%', when: isOn } ),
		dropdownSetting( { id: 'overlayBlend', label: __( 'Blend mode', 'jumpblocks' ), keywords: 'multiply screen blend mix overlay', items: BLEND_MODES, placeholder: __( 'Normal', 'jumpblocks' ), when: isOn } ),
	];
}

/**
 * The overlay on hover: its color or gradient and opacity. One or two hover settings stay as
 * "… on hover" rows (BRIEF §4); the old note moved to the docs.
 *
 * @param {Object} options             Options.
 * @param {Object} options.themeColors Our palette.
 * @return {Object[]} Control descriptors.
 */
export function overlayHoverControls( { themeColors } = {} ) {
	return [
		colorSetting( { id: 'overlayColorHover', label: __( 'Color on hover', 'jumpblocks' ), keywords: 'tint hover overlay', themeColors, when: isColor } ),
		gradientSetting( {
			id: 'overlayGradientHover',
			label: __( 'Gradient on hover', 'jumpblocks' ),
			names: {
				from: 'overlayGradientFromHover',
				to: 'overlayGradientToHover',
				fromPosition: 'overlayGradientFromPositionHover',
				toPosition: 'overlayGradientToPositionHover',
			},
			themeColors,
			keywords: 'overlay tint hover',
			when: isGradient,
		} ),
		lengthSetting( { id: 'overlayOpacityHover', label: __( 'Opacity on hover', 'jumpblocks' ), keywords: 'transparency alpha strength hover overlay', steps: OPACITY_STEPS, units: [ '%' ], when: isOn } ),
	];
}
