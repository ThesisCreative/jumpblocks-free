/**
 * Timeline+'s panel (ADR-125), on the settings UI library.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { colorSetting, countSetting, dropdownSetting, lengthSetting, lineSetting, trackSetting } from '../../shared/ui.js';
import { iconSetting } from '../../shared/sections/titleIcon.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';

export { iconSetting };

const horizontal = ( attributes ) => 'horizontal' === attributes.orientation;

/**
 * @param {Object} options             Options.
 * @param {Array}  options.themeColors Our palette.
 * @return {Object[]} Sections.
 */
export function timelinePanels( { themeColors } ) {
	return [
		{
			id: 'layout',
			tab: 'layout',
			title: __( 'Layout', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'orientation',
					label: __( 'Direction', 'jumpblocks' ),
					keywords: 'vertical horizontal across down orientation',
					defaultValue: 'vertical',
					options: [
						{ value: 'vertical', label: __( 'Down', 'jumpblocks' ) },
						{ value: 'horizontal', label: __( 'Across', 'jumpblocks' ) },
					],
				} ),
				trackSetting( {
					id: 'stackAt',
					label: __( 'Stack on', 'jumpblocks' ),
					keywords: 'stack vertical mobile tablet phone collapse',
					defaultValue: 'tablet',
					when: horizontal,
					options: [
						{ value: 'never', label: __( 'Never', 'jumpblocks' ) },
						{ value: 'tablet', label: __( 'Tablet', 'jumpblocks' ) },
						{ value: 'mobile', label: __( 'Phone', 'jumpblocks' ) },
					],
				} ),
				trackSetting( {
					id: 'contentAlign',
					label: __( 'Align to marker', 'jumpblocks' ),
					keywords: 'align vertical center middle title marker',
					defaultValue: 'title',
					when: ( attributes ) => ! horizontal( attributes ),
					options: [
						{ value: 'title', label: __( 'Title', 'jumpblocks' ) },
						{ value: 'center', label: __( 'Whole step', 'jumpblocks' ) },
					],
				} ),
				lengthSetting( { id: 'stepGap', label: __( 'Between steps', 'jumpblocks' ), keywords: 'gap space between steps', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
				lengthSetting( { id: 'contentGap', label: __( 'Marker to content', 'jumpblocks' ), keywords: 'gap space marker content', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
			],
		},
		{
			id: 'sizing',
			tab: 'layout',
			title: __( 'Sizing', 'jumpblocks' ),
			controls: [ lengthSetting( { id: 'maxWidth', label: __( 'Max width', 'jumpblocks' ), keywords: 'max width measure constrain', placeholder: __( 'Layout', 'jumpblocks' ) } ) ],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				lengthSetting( { id: 'marginBlockStart', label: __( 'Space above', 'jumpblocks' ), keywords: 'margin top above', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
				lengthSetting( { id: 'marginBlockEnd', label: __( 'Space below', 'jumpblocks' ), keywords: 'margin bottom below', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
			],
		},
		{
			id: 'markers',
			tab: 'styles',
			title: __( 'Markers', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'markerType',
					label: __( 'Marker', 'jumpblocks' ),
					keywords: 'marker number icon dot circle',
					defaultValue: 'number',
					options: [
						{ value: 'number', label: __( 'Number', 'jumpblocks' ) },
						{ value: 'icon', label: __( 'Icon', 'jumpblocks' ) },
						{ value: 'dot', label: __( 'Dot', 'jumpblocks' ) },
					],
				} ),
				iconSetting( { id: 'markerIcon', label: __( 'Icon', 'jumpblocks' ), when: ( attributes ) => 'icon' === attributes.markerType } ),
				countSetting( { id: 'numberStart', label: __( 'Start at', 'jumpblocks' ), keywords: 'number start first count', min: 0, max: 999, defaultValue: 1, when: ( attributes ) => 'number' === ( attributes.markerType ?? 'number' ) } ),
				trackSetting( {
					id: 'markerStyle',
					label: __( 'Style', 'jumpblocks' ),
					keywords: 'marker filled outline hollow border ring',
					defaultValue: 'filled',
					options: [
						{ value: 'filled', label: __( 'Filled', 'jumpblocks' ) },
						{ value: 'outline', label: __( 'Outline', 'jumpblocks' ) },
					],
				} ),
				dropdownSetting( {
					id: 'markerShape',
					label: __( 'Shape', 'jumpblocks' ),
					keywords: 'marker shape circle square rounded hexagon diamond',
					placeholder: __( 'Circle', 'jumpblocks' ),
					items: [
						{ value: 'circle', label: __( 'Circle', 'jumpblocks' ) },
						{ value: 'rounded', label: __( 'Rounded square', 'jumpblocks' ) },
						{ value: 'square', label: __( 'Square', 'jumpblocks' ) },
						{ value: 'hexagon', label: __( 'Hexagon', 'jumpblocks' ) },
						{ value: 'diamond', label: __( 'Diamond', 'jumpblocks' ) },
					],
				} ),
				lengthSetting( { id: 'markerBorderWidth', label: __( 'Border width', 'jumpblocks' ), keywords: 'marker outline border width thickness', units: [ 'px' ], placeholder: '2', when: ( attributes ) => 'outline' === attributes.markerStyle } ),
				lengthSetting( { id: 'markerSize', label: __( 'Size', 'jumpblocks' ), keywords: 'marker size circle', units: [ 'px', 'rem', 'em' ], placeholder: '40' } ),
				colorSetting( { id: 'markerColor', label: __( 'Color', 'jumpblocks' ), keywords: 'marker fill background', themeColors } ),
				colorSetting( { id: 'markerTextColor', label: __( 'Number and icon color', 'jumpblocks' ), keywords: 'marker text number icon', themeColors, when: ( attributes ) => 'dot' !== attributes.markerType } ),
			],
		},
		{
			id: 'line',
			tab: 'styles',
			title: __( 'Line', 'jumpblocks' ),
			controls: [
				lineSetting( { id: 'line', label: __( 'Line', 'jumpblocks' ), names: { width: 'lineWidth', style: 'lineStyle', color: 'lineColor' }, keywords: 'line connector rule', themeColors } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}
