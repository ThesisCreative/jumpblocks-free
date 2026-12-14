/**
 * Stat+'s sidebar (ADR-112).
 *
 * Layout says what the stat is: its type, the numbers, the icon, how they sit. Styles says how it
 * looks. Settings that don't apply are hidden (`when`), not disabled: a ring color with no ring is a
 * question nobody asked.
 *
 * Trend was removed in schema v2 (Michael, QA 2026-12-04): a Text+ label with an icon does it with
 * more freedom.
 *
 * The count settings show only with JumpBlocks Pro active, because only Pro plays them.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { ICON_CATEGORIES, ICON_SET } from '../../shared/icon-index.js';
import { pickerCategories, pickerIcons } from '../../shared/IconMark.js';
import { marginBox } from '../../shared/sections/margin.js';
import { typeControls } from '../../shared/sections/typography.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { colorSetting, countSetting, fillSetting, gradientSetting, lengthSetting, switchSetting, textSetting, trackSetting } from '../../shared/ui.js';
import { gradientNames } from '../../shared/gradientParts.js';

const hasVisual = ( attributes ) => [ 'ring', 'bar' ].includes( attributes.visual );
const isRing = ( attributes ) => 'ring' === attributes.visual;
const isBar = ( attributes ) => 'bar' === attributes.visual;
const hasIcon = ( attributes ) => !! attributes.iconName && ! isRing( attributes );
const hasValueGradient = ( attributes ) => !! attributes.valueGradientType;
const hasFillGradient = ( attributes ) => !! attributes.fillGradientType;

/**
 * A pick-one track from `[ value, label ]` pairs.
 *
 * @param {string}   id           Attribute.
 * @param {string}   label        Label.
 * @param {string}   keywords     Search words.
 * @param {Array}    pairs        `[ value, label ]`.
 * @param {*}        defaultValue What applies when unset.
 * @param {Function} when         Show only when.
 * @return {Object} Descriptor.
 */
const pick = ( id, label, keywords, pairs, defaultValue, when ) =>
	trackSetting( { id, label, keywords, defaultValue, when, options: pairs.map( ( [ value, text ] ) => ( { value, label: text } ) ) } );

/**
 * The Stat's panel on the settings UI library (Phase 3). Help lines moved to the docs.
 *
 * @param {Object} [options]             Options.
 * @param {Object} [options.themeColors] Our palette.
 * @return {Object[]} Panels.
 */
export function statPanels( { themeColors } = {} ) {
	return [
		{
			id: 'visual',
			tab: 'layout',
			title: __( 'Stat type', 'jumpblocks' ),
			controls: [
				pick( 'visual', __( 'Show', 'jumpblocks' ), 'visual ring bar progress meter goal circle', [ [ 'none', __( 'Number', 'jumpblocks' ) ], [ 'ring', __( 'Ring', 'jumpblocks' ) ], [ 'bar', __( 'Bar', 'jumpblocks' ) ] ], 'none' ),
				lengthSetting( { id: 'ringSize', label: __( 'Ring size', 'jumpblocks' ), keywords: 'ring size diameter circle', placeholder: '160', units: [ 'px', 'rem' ], when: isRing } ),
				countSetting( { id: 'ringThickness', label: __( 'Ring thickness', 'jumpblocks' ), keywords: 'ring thickness stroke width', min: 2, max: 30, defaultValue: 10, when: isRing } ),
				lengthSetting( { id: 'barHeight', label: __( 'Bar height', 'jumpblocks' ), keywords: 'bar height thickness', placeholder: '8', units: [ 'px' ], when: isBar } ),
				lengthSetting( { id: 'barRadius', label: __( 'Bar corners', 'jumpblocks' ), keywords: 'bar radius corners round', steps: UI.RADIUS_STEPS, units: [ 'px' ], when: isBar } ),
			],
		},
		{
			id: 'number',
			tab: 'layout',
			title: __( 'Numbers', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'value', label: __( 'Value', 'jumpblocks' ), keywords: 'value number figure amount stat', placeholder: '1200' } ),
				textSetting( { id: 'goal', label: __( 'Goal', 'jumpblocks' ), keywords: 'goal target max total out of', placeholder: '100', when: hasVisual } ),
				textSetting( { id: 'prefix', label: __( 'Before', 'jumpblocks' ), keywords: 'prefix before currency dollar', placeholder: '$' } ),
				textSetting( { id: 'suffix', label: __( 'After', 'jumpblocks' ), keywords: 'suffix after plus percent unit', placeholder: '+' } ),
				pick( 'abbreviate', __( 'Shorten', 'jumpblocks' ), 'abbreviate shorten thousands millions billions k m b', [ [ 'none', __( 'No', 'jumpblocks' ) ], [ 'auto', __( 'Auto', 'jumpblocks' ) ], [ 'thousands', 'K' ], [ 'millions', 'M' ], [ 'billions', 'B' ] ], 'none' ),
				{
					// Auto is unset; 0–2 are stored as numbers.
					id: 'decimals',
					library: true,
					label: __( 'Decimals', 'jumpblocks' ),
					keywords: 'decimals places rounding fraction',
					render: ( ctx ) => (
						<UI.Row label={ __( 'Decimals', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<UI.Track
								label={ __( 'Decimals', 'jumpblocks' ) }
								state={ ctx.state }
								defaultValue="auto"
								value={ undefined === ctx.attributes.decimals || null === ctx.attributes.decimals ? undefined : String( ctx.attributes.decimals ) }
								options={ [ [ 'auto', __( 'Auto', 'jumpblocks' ) ], [ '0', '0' ], [ '1', '1' ], [ '2', '2' ] ].map( ( [ value, label ] ) => ( { value, label } ) ) }
								onChange={ ( next ) => ctx.setAttributes( { decimals: 'auto' === next ? undefined : Number( next ) } ) }
							/>
						</UI.Row>
					),
				},
				switchSetting( { id: 'grouping', label: __( 'Thousands separators', 'jumpblocks' ), keywords: 'grouping separators commas thousands', defaultOn: true } ),
			],
		},
		{
			id: 'icon',
			tab: 'layout',
			title: __( 'Icon', 'jumpblocks' ),
			controls: [
				{
					id: 'iconName',
					library: true,
					label: __( 'Icon', 'jumpblocks' ),
					keywords: 'icon symbol glyph',
					when: ( attributes ) => ! isRing( attributes ),
					render: ( ctx ) => (
						<UI.Row label={ __( 'Icon', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<UI.IconField value={ ctx.attributes.iconName } onChange={ ( next ) => ctx.setAttributes( { iconName: next } ) } icons={ pickerIcons() } categories={ pickerCategories( ICON_CATEGORIES ) } set={ ICON_SET } state={ ctx.state } />
						</UI.Row>
					),
				},
				pick( 'iconPosition', __( 'Position', 'jumpblocks' ), 'icon position above beside start', [ [ 'above', __( 'Above', 'jumpblocks' ) ], [ 'start', __( 'Beside', 'jumpblocks' ) ] ], 'above', hasIcon ),
			],
		},
		{
			id: 'arrangement',
			tab: 'layout',
			title: __( 'Arrangement', 'jumpblocks' ),
			controls: [
				pick( 'layout', __( 'Label', 'jumpblocks' ), 'layout stacked beside label position', [ [ 'stacked', __( 'Below', 'jumpblocks' ) ], [ 'beside', __( 'Beside', 'jumpblocks' ) ] ], 'stacked' ),
				trackSetting( {
					id: 'textAlign',
					label: __( 'Text alignment', 'jumpblocks' ),
					keywords: 'align alignment left center right',
					responsive: true,
					iconOnly: true,
					defaultValue: 'start',
					options: [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
					],
				} ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [ marginBox( undefined, 'margin top bottom above below outside gap space' ) ],
		},
		{
			id: 'numberStyles',
			tab: 'styles',
			title: __( 'Number', 'jumpblocks' ),
			controls: [
				...typeControls( { prefix: 'value', only: [ 'fontFamily', 'fontSize', 'fontWeight' ], responsive: [ 'fontWeight' ], keywords: 'number value' } ),
				// Color or Gradient, as Text+'s fill (Michael, QA 2026-12-04).
				fillSetting( { id: 'valueGradientType', typeName: 'valueGradientType', label: __( 'Fill', 'jumpblocks' ), keywords: 'number value' } ),
				gradientSetting( { id: 'valueGradient', names: gradientNames( 'value' ), role: 'text', themeColors, keywords: 'number value', when: hasValueGradient } ),
				colorSetting( { id: 'valueColor', label: __( 'Color', 'jumpblocks' ), keywords: 'number text', themeColors, when: ( attributes ) => ! hasValueGradient( attributes ) } ),
			],
		},
		{
			id: 'visualStyles',
			tab: 'styles',
			title: __( 'Ring or bar', 'jumpblocks' ),
			controls: [
				fillSetting( { id: 'fillGradientType', typeName: 'fillGradientType', label: __( 'Fill', 'jumpblocks' ), keywords: 'progress ring bar', when: hasVisual } ),
				gradientSetting( { id: 'fillGradient', names: gradientNames( 'fill' ), role: 'background', themeColors, keywords: 'fill progress ring bar', when: ( attributes ) => hasVisual( attributes ) && hasFillGradient( attributes ) } ),
				colorSetting( { id: 'fillColor', label: __( 'Fill color', 'jumpblocks' ), keywords: 'fill progress ring bar', themeColors, when: ( attributes ) => hasVisual( attributes ) && ! hasFillGradient( attributes ) } ),
				colorSetting( { id: 'trackColor', label: __( 'Track', 'jumpblocks' ), keywords: 'track background ring bar', themeColors, when: hasVisual } ),
			],
		},
		{
			id: 'iconStyles',
			tab: 'styles',
			title: __( 'Icon', 'jumpblocks' ),
			controls: [
				lengthSetting( { id: 'iconSize', label: __( 'Size', 'jumpblocks' ), keywords: 'icon size', placeholder: '32', units: [ 'px', 'em', 'rem' ], when: hasIcon } ),
				colorSetting( { id: 'iconColor', label: __( 'Color', 'jumpblocks' ), keywords: 'icon', themeColors, when: hasIcon } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}
