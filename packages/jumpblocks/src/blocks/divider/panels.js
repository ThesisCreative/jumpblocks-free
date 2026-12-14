/**
 * Divider+ panels. ADR-035.
 *
 * Two sections, matching the two things the block is: a measured gap, and an optional line inside it.
 * Everything about the line is hidden while the line is off, because a disabled row of five controls
 * is five things to read past — the same rule the Row's gradient stops follow.
 */

import { __ } from '@wordpress/i18n';

import { marginBox } from '../../shared/sections/margin.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { colorSetting, fillSetting, gradientSetting, lengthSetting, switchSetting, trackSetting } from '../../shared/ui.js';

/**
 * The Divider's panel on the settings UI library (Phase 3).
 *
 * @param {Object} options             Options.
 * @param {Object} options.themeColors Our palette.
 * @return {Object[]} Panels.
 */
export function dividerPanels( { themeColors } ) {
	const lineOn = ( attributes ) => false !== ( attributes.dividerEnabled ?? true );
	return [
		{
			id: 'space',
			tab: 'layout',
			title: __( 'Sizing', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'orientation',
					label: __( 'Orientation', 'jumpblocks' ),
					keywords: 'orientation vertical horizontal direction header separator',
					defaultValue: 'horizontal',
					options: [
						{ value: 'horizontal', label: __( 'Horizontal', 'jumpblocks' ) },
						{ value: 'vertical', label: __( 'Vertical', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'vertical' === value ? 'vertical' : undefined } ),
				} ),
				trackSetting( {
					id: 'width',
					label: __( 'Container width', 'jumpblocks' ),
					keywords: 'width content wide full container measure align',
					defaultValue: 'content',
					options: [
						{ value: 'content', label: __( 'Content', 'jumpblocks' ) },
						{ value: 'wide', label: __( 'Wide', 'jumpblocks' ) },
						{ value: 'full', label: __( 'Full', 'jumpblocks' ) },
					],
					when: ( attributes ) => 'vertical' !== attributes.orientation,
				} ),
				lengthSetting( { id: 'height', label: __( 'Height', 'jumpblocks' ), keywords: 'height space gap spacer size tall', placeholder: __( 'Auto', 'jumpblocks' ) } ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [ marginBox( undefined, 'margin top bottom above below outside gap space' ) ],
		},
		{
			id: 'line',
			tab: 'styles',
			title: __( 'Line', 'jumpblocks' ),
			controls: [
				switchSetting( { id: 'dividerEnabled', label: __( 'Show a line', 'jumpblocks' ), keywords: 'divider line rule hr separator show enable', defaultOn: true } ),
				trackSetting( {
					id: 'dividerStyle',
					label: __( 'Style', 'jumpblocks' ),
					keywords: 'solid dashed dotted double line style stroke',
					defaultValue: 'solid',
					options: [
						{ value: 'solid', label: __( 'Solid', 'jumpblocks' ) },
						{ value: 'dashed', label: __( 'Dashed', 'jumpblocks' ) },
						{ value: 'dotted', label: __( 'Dotted', 'jumpblocks' ) },
						{ value: 'double', label: __( 'Double', 'jumpblocks' ) },
					],
					// A gradient line is always solid.
					when: ( attributes ) => lineOn( attributes ) && ! attributes.dividerGradientType,
				} ),
				// Color or a gradient (C2): the fill track, then the color row or the gradient row.
				{ ...fillSetting( { id: 'dividerGradientType', typeName: 'dividerGradientType', label: __( 'Fill', 'jumpblocks' ), keywords: 'divider line' } ), when: lineOn },
				colorSetting( { id: 'dividerColor', label: __( 'Color', 'jumpblocks' ), keywords: 'line divider rule', themeColors, when: ( attributes ) => lineOn( attributes ) && ! attributes.dividerGradientType } ),
				gradientSetting( {
					id: 'dividerGradient',
					names: {
						from: 'dividerGradientFrom',
						via: 'dividerGradientVia',
						to: 'dividerGradientTo',
						angle: 'dividerGradientAngle',
						fromPosition: 'dividerGradientFromPosition',
						viaPosition: 'dividerGradientViaPosition',
						toPosition: 'dividerGradientToPosition',
					},
					themeColors,
					when: ( attributes ) => lineOn( attributes ) && Boolean( attributes.dividerGradientType ),
				} ),
				lengthSetting( { id: 'dividerThickness', label: __( 'Thickness', 'jumpblocks' ), keywords: 'thickness weight height stroke line width heavy thin', placeholder: '1', units: [ 'px' ], when: lineOn } ),
				lengthSetting( { id: 'dividerWidth', label: __( 'Width', 'jumpblocks' ), keywords: 'width length across percent short long', placeholder: '80', units: [ '%', 'px' ], when: lineOn } ),
				// Vertical only: where across the container the rule stands (QA 2026-11-20).
				lengthSetting( {
					id: 'dividerPosition',
					label: __( 'Position', 'jumpblocks' ),
					keywords: 'position place left right across vertical offset percent',
					steps: [ 0, 25, 50, 75, 100 ].map( ( n ) => ( { value: `${ n }%`, label: String( n ) } ) ),
					units: [ '%' ],
					placeholder: '50',
					when: ( attributes ) => lineOn( attributes ) && 'vertical' === attributes.orientation,
				} ),
				trackSetting( {
					id: 'dividerAlign',
					label: __( 'Horizontal', 'jumpblocks' ),
					keywords: 'align left center right position line',
					responsive: true,
					defaultValue: 'center',
					options: [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
					],
					when: ( attributes ) => lineOn( attributes ) && 'vertical' !== attributes.orientation && '100%' !== ( attributes.dividerWidth ?? '80%' ),
				} ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}

export default dividerPanels;
