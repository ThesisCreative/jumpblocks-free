/**
 * The Chart's panel (ADR-126), on the settings UI library. The data is edited in the canvas with
 * the Table's grid; this is everything about how it is drawn.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { colorSetting, fillSetting, gradientSetting, lengthSetting, switchSetting, textSetting, trackSetting } from '../../shared/ui.js';
import { typeControls } from '../../shared/sections/typography.js';
import { gradientNames } from '../../shared/gradientParts.js';
import { marginBox } from '../../shared/sections/margin.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';

const isLine = ( attributes ) => 'line' === attributes.chartType;
const isDot = ( attributes ) => 'dot' === attributes.chartType;
const isBar = ( attributes ) => ! isLine( attributes ) && ! isDot( attributes );
const formats = ( attributes ) => !! attributes.formatNumbers;

/**
 * One text part's section: family, size and weight from the shared type set, then its color.
 *
 * @param {string}   id          Section id.
 * @param {string}   title       Section title.
 * @param {string}   prefix      Attribute prefix.
 * @param {string}   keywords    Search words.
 * @param {Array}    themeColors Our palette.
 * @param {Object[]} [more]      Controls after the color.
 * @return {Object} Section.
 */
const textPart = ( id, title, prefix, keywords, themeColors, more = [] ) => ( {
	id,
	tab: 'styles',
	title,
	controls: [
		...typeControls( { prefix, only: [ 'fontFamily', 'fontSize', 'fontWeight' ], keywords } ),
		colorSetting( { id: `${ prefix }Color`, label: __( 'Color', 'jumpblocks' ), keywords: `${ keywords } color`, themeColors } ),
		...more,
	],
} );

/**
 * @param {Object} options             Options.
 * @param {Array}  options.themeColors Our palette.
 * @param {number} options.series      How many series the data has.
 * @return {Object[]} Sections.
 */
export function chartPanels( { themeColors, series = 1 } ) {
	// A switch that reads "shown" over an attribute stored as `hide…: true`, unset meaning shown.
	const shown = {
		read: ( attributes, name ) => ( attributes[ name ] ? false : undefined ),
		write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: false === value ? true : undefined } ),
	};

	return [
		{
			id: 'chart',
			tab: 'layout',
			title: __( 'Chart', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'chartType',
					label: __( 'Chart type', 'jumpblocks' ),
					keywords: 'type bars dots line lollipop dot plot graph',
					defaultValue: 'bar',
					options: [
						{ value: 'bar', label: __( 'Bars', 'jumpblocks' ) },
						{ value: 'dot', label: __( 'Dots', 'jumpblocks' ) },
						{ value: 'line', label: __( 'Line', 'jumpblocks' ) },
					],
				} ),
				trackSetting( {
					id: 'orientation',
					label: __( 'Direction', 'jumpblocks' ),
					keywords: 'orientation vertical horizontal columns bars direction',
					defaultValue: 'vertical',
					options: [
						{ value: 'vertical', label: __( 'Columns', 'jumpblocks' ) },
						{ value: 'horizontal', label: __( 'Bars', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'horizontal' === value ? value : undefined } ),
					when: ( attributes ) => ! isLine( attributes ),
				} ),
				lengthSetting( { id: 'height', label: __( 'Height', 'jumpblocks' ), keywords: 'height tall plot size', units: [ 'px', 'rem', 'vh' ], placeholder: '300', when: ( attributes ) => isLine( attributes ) || 'horizontal' !== attributes.orientation } ),
				lengthSetting( { id: 'barThickness', label: __( 'Thickness', 'jumpblocks' ), keywords: 'bar thickness width column height dot size', units: [ 'px', 'rem' ], placeholder: __( 'Auto', 'jumpblocks' ) } ),
				switchSetting( { id: 'showStems', label: __( 'Stems', 'jumpblocks' ), keywords: 'stems lollipop line axis dot', when: isDot } ),
				textSetting( { id: 'maxValue', label: __( 'Max value', 'jumpblocks' ), keywords: 'maximum scale top axis limit', placeholder: __( 'Auto', 'jumpblocks' ) } ),
			],
		},
		{
			id: 'numbers',
			tab: 'layout',
			title: __( 'Numbers', 'jumpblocks' ),
			controls: [
				switchSetting( { id: 'showValues', label: __( 'Show values', 'jumpblocks' ), keywords: 'values numbers labels on bars' } ),
				textSetting( { id: 'valuePrefix', label: __( 'Before values', 'jumpblocks' ), keywords: 'prefix currency dollar before', placeholder: '$' } ),
				textSetting( { id: 'valueSuffix', label: __( 'After values', 'jumpblocks' ), keywords: 'suffix percent unit after', placeholder: '%' } ),
				trackSetting( {
					id: 'formatNumbers',
					label: __( 'Number format', 'jumpblocks' ),
					keywords: 'format numbers typed thousands separators decimals shorten',
					defaultValue: 'typed',
					options: [
						{ value: 'typed', label: __( 'As typed', 'jumpblocks' ) },
						{ value: 'formatted', label: __( 'Formatted', 'jumpblocks' ) },
					],
					read: ( attributes ) => ( attributes.formatNumbers ? 'formatted' : undefined ),
					write: ( setAttributes ) => ( name, value ) => setAttributes( { formatNumbers: 'formatted' === value ? true : undefined } ),
				} ),
				trackSetting( {
					id: 'abbreviate',
					label: __( 'Shorten', 'jumpblocks' ),
					keywords: 'abbreviate shorten thousands millions billions k m b',
					defaultValue: 'none',
					when: formats,
					options: [ [ 'none', __( 'No', 'jumpblocks' ) ], [ 'auto', __( 'Auto', 'jumpblocks' ) ], [ 'thousands', 'K' ], [ 'millions', 'M' ], [ 'billions', 'B' ] ].map( ( [ value, label ] ) => ( { value, label } ) ),
				} ),
				trackSetting( {
					id: 'decimals',
					label: __( 'Decimals', 'jumpblocks' ),
					keywords: 'decimals places rounding fraction',
					defaultValue: 'auto',
					when: formats,
					options: [ [ 'auto', __( 'Auto', 'jumpblocks' ) ], [ '0', '0' ], [ '1', '1' ], [ '2', '2' ] ].map( ( [ value, label ] ) => ( { value, label } ) ),
					read: ( attributes ) => ( undefined === attributes.decimals || null === attributes.decimals ? undefined : String( attributes.decimals ) ),
					write: ( setAttributes ) => ( name, value ) => setAttributes( { decimals: undefined === value || 'auto' === value ? undefined : Number( value ) } ),
				} ),
				switchSetting( { id: 'grouping', label: __( 'Thousands separators', 'jumpblocks' ), keywords: 'grouping separators commas thousands', defaultOn: true, when: formats } ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [ marginBox( undefined, 'margin top bottom above below space' ) ],
		},
		{
			id: 'bars',
			tab: 'styles',
			title: __( 'Bars and dots', 'jumpblocks' ),
			controls: [
				...[ 1, 2, 3, 4 ].slice( 0, Math.min( 4, series ) ).map( ( n ) =>
					colorSetting( {
						id: `seriesColor${ n }`,
						label: 1 === series ? __( 'Color', 'jumpblocks' ) : `${ __( 'Series', 'jumpblocks' ) } ${ n }`,
						keywords: 'bar series color fill',
						themeColors,
					} ),
				),
				// One series takes a gradient; more keep a color each so the legend can tell them apart.
				...( 1 === series
					? [
						fillSetting( { id: 'barGradientType', typeName: 'barGradientType', label: __( 'Fill', 'jumpblocks' ), keywords: 'bar dot fill gradient' } ),
						gradientSetting( { id: 'barGradient', names: gradientNames( 'bar' ), role: 'background', themeColors, keywords: 'bar dot fill', when: ( attributes ) => !! attributes.barGradientType } ),
					]
					: [] ),
				lengthSetting( { id: 'barRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round bar', steps: UI.RADIUS_STEPS, units: [ 'px' ], when: isBar } ),
			],
		},
		textPart( 'titleText', __( 'Title', 'jumpblocks' ), 'title', 'title caption heading', themeColors ),
		textPart( 'labelText', __( 'Category labels', 'jumpblocks' ), 'label', 'category labels x axis names', themeColors ),
		textPart( 'tickText', __( 'Scale', 'jumpblocks' ), 'tick', 'scale y axis ticks grid numbers', themeColors ),
		{
			...textPart( 'valueText', __( 'Value labels', 'jumpblocks' ), 'value', 'values numbers labels', themeColors, [
				fillSetting( { id: 'valueGradientType', typeName: 'valueGradientType', label: __( 'Fill', 'jumpblocks' ), keywords: 'values numbers labels gradient' } ),
				gradientSetting( { id: 'valueGradient', names: gradientNames( 'value' ), role: 'text', themeColors, keywords: 'values numbers labels', when: ( attributes ) => !! attributes.valueGradientType } ),
			] ),
			when: ( attributes ) => !! attributes.showValues,
		},
		{
			id: 'axes',
			tab: 'styles',
			title: __( 'Grid and labels', 'jumpblocks' ),
			controls: [
				switchSetting( { id: 'hideGrid', label: __( 'Grid lines', 'jumpblocks' ), keywords: 'grid lines axis ticks scale', defaultOn: true, ...shown } ),
				switchSetting( { id: 'hideLegend', label: __( 'Legend', 'jumpblocks' ), keywords: 'legend key series names', defaultOn: true, ...shown, when: () => series > 1 } ),
				// Each text part has its own color now; this shows only where a chart already set it, so it can be cleared.
				colorSetting( { id: 'textColor', label: __( 'All text', 'jumpblocks' ), keywords: 'text label color', themeColors, when: ( attributes ) => undefined !== attributes.textColor } ),
				colorSetting( { id: 'gridColor', label: __( 'Grid lines', 'jumpblocks' ), keywords: 'grid line color', themeColors } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}
