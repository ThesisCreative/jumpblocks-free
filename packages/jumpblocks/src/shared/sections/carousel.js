/**
 * The carousel's settings, shared by every block that has one (Gallery, Posts). ADR-053.
 *
 * The same rows, names and defaults everywhere, so a carousel learned on one block is learned on all of them.
 * The thumbnail strip is the Gallery's alone; it adds those rows itself.
 */

import { __ } from '@wordpress/i18n';
import { UI } from '@jumpblocks/controls';

import { colorSetting, durationSetting, lengthSetting, switchSetting, trackSetting } from '../ui.js';

/** Where the arrows sit, and whether there are any. */
const ARROWS = [
	[ 'over', __( 'Over', 'jumpblocks' ) ],
	[ 'outside', __( 'Outside', 'jumpblocks' ) ],
	[ 'none', __( 'None', 'jumpblocks' ) ],
];

/** The pagination row under a carousel. */
const PAGINATION = [
	[ 'dots', __( 'Dots', 'jumpblocks' ) ],
	[ 'thumbnails', __( 'Thumbnails', 'jumpblocks' ) ],
	[ 'none', __( 'None', 'jumpblocks' ) ],
];

/** The states the arrows' colors are edited in (QA 2026-11-20). */
const ARROW_STATES = [
	{ value: 'default', label: __( 'Initial', 'jumpblocks' ), icon: 'initial' },
	{ value: 'hover', label: __( 'Hover', 'jumpblocks' ), icon: 'hover' },
];

const options = ( list ) => list.map( ( [ value, label ] ) => ( { value, label } ) );

/**
 * Whether the arrangement is the sequenced one.
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True for a carousel.
 */
export const isCarousel = ( attributes ) => 'carousel' === ( attributes.arrangement ?? 'grid' );

/**
 * How it moves. Every row is hidden in a grid, so the section disappears there (InspectorShell drops a section
 * left with no rows).
 *
 * @param {Object}  options            Options.
 * @param {string}  options.peekLabel  The peek switch's label, which names what the slides are.
 * @param {boolean} options.thumbnails Whether the block has a thumbnail strip.
 * @return {Object} Section.
 */
export const carouselSection = ( { peekLabel, thumbnails = false } ) => ( {
	id: 'carousel',
	tab: 'layout',
	title: __( 'Carousel', 'jumpblocks' ),
	controls: [
		trackSetting( { id: 'arrows', label: __( 'Arrows', 'jumpblocks' ), keywords: 'arrows previous next controls position outside over inside', defaultValue: 'over', options: options( ARROWS ), when: isCarousel } ),
		trackSetting( { id: 'pagination', label: __( 'Pagination', 'jumpblocks' ), keywords: 'dots thumbnails pagination markers', defaultValue: 'dots', options: options( thumbnails ? PAGINATION : PAGINATION.filter( ( [ value ] ) => 'thumbnails' !== value ) ), when: isCarousel } ),
		switchSetting( { id: 'peek', label: peekLabel, keywords: 'peek fluid partial next preview', when: isCarousel } ),
		switchSetting( { id: 'autoplay', label: __( 'Move on its own', 'jumpblocks' ), keywords: 'autoplay automatic slideshow rotate', when: isCarousel } ),
		// Milliseconds since schema v2 (QA 2026-11-20), on the shared Duration row's seconds steps.
		durationSetting( { id: 'autoplayInterval', label: __( 'Time between', 'jumpblocks' ), keywords: 'autoplay speed interval delay seconds milliseconds', defaultValue: 5000, seconds: true, max: 30000, when: ( attributes ) => isCarousel( attributes ) && Boolean( attributes.autoplay ) } ),
	],
} );

/**
 * How the controls look (QA 2026-11-20): the arrows, with an Initial · Hover track for their colors, then the dots.
 *
 * @param {Object}   args               Options.
 * @param {Object[]} args.themeColors   Our palette.
 * @param {string}   args.arrowState    The arrow state being edited.
 * @param {Function} args.setArrowState Change it.
 * @param {Object[]} args.extra         Rows the block adds at the end.
 * @return {Object} Section.
 */
export function carouselControlsSection( { themeColors, arrowState = 'default', setArrowState = () => {}, extra = [] } ) {
	const hover = () => 'hover' === arrowState;
	const initial = () => ! hover();
	const arrowsOn = ( attributes ) => isCarousel( attributes ) && 'none' !== ( attributes.arrows ?? 'over' );
	const dotsOn = ( attributes ) => isCarousel( attributes ) && 'dots' === ( attributes.pagination ?? 'dots' );
	return {
		id: 'carouselControls',
		tab: 'styles',
		title: __( 'Carousel controls', 'jumpblocks' ),
		controls: [
			{ id: 'groupArrows', label: __( 'Arrows', 'jumpblocks' ), heading: true, attributes: [], when: arrowsOn },
			trackSetting( { id: 'arrowIcon', label: __( 'Icon', 'jumpblocks' ), keywords: 'arrow icon chevron', defaultValue: 'chevron', options: options( [ [ 'chevron', __( 'Chevron', 'jumpblocks' ) ], [ 'arrow', __( 'Arrow', 'jumpblocks' ) ] ] ), when: arrowsOn } ),
			trackSetting( { id: 'arrowShape', label: __( 'Shape', 'jumpblocks' ), keywords: 'arrow shape circle square none button', defaultValue: 'circle', options: options( [ [ 'circle', __( 'Circle', 'jumpblocks' ) ], [ 'square', __( 'Square', 'jumpblocks' ) ], [ 'none', __( 'None', 'jumpblocks' ) ] ] ), when: arrowsOn } ),
			lengthSetting( { id: 'arrowSize', label: __( 'Size', 'jumpblocks' ), keywords: 'arrow size button', steps: [ [ 32, 'S' ], [ 40, 'M' ], [ 44, 'L' ], [ 56, 'XL' ] ].map( ( [ px, label ] ) => ( { value: `${ px }px`, label } ) ), units: [ 'px' ], when: arrowsOn } ),
			{
				id: 'arrowState',
				attributes: [],
				library: true,
				label: __( 'State', 'jumpblocks' ),
				keywords: 'arrow initial hover state',
				when: arrowsOn,
				render: ( ctx ) => (
					<UI.StateTrack
						states={ ARROW_STATES }
						value={ arrowState }
						onChange={ setArrowState }
						withValues={ [ 'arrowColorHover', 'arrowBackgroundHover' ].some( ( name ) => undefined !== ctx.attributes[ name ] ) ? [ 'hover' ] : [] }
					/>
				),
			},
			colorSetting( { id: 'arrowColor', label: __( 'Icon color', 'jumpblocks' ), keywords: 'arrow color icon', themeColors, when: ( a ) => arrowsOn( a ) && initial() } ),
			colorSetting( { id: 'arrowBackground', label: __( 'Background', 'jumpblocks' ), keywords: 'arrow background fill', themeColors, when: ( a ) => arrowsOn( a ) && initial() && 'none' !== a.arrowShape } ),
			colorSetting( { id: 'arrowColorHover', label: __( 'Icon color', 'jumpblocks' ), keywords: 'arrow color icon hover', themeColors, when: ( a ) => arrowsOn( a ) && hover() } ),
			colorSetting( { id: 'arrowBackgroundHover', label: __( 'Background', 'jumpblocks' ), keywords: 'arrow background fill hover', themeColors, when: ( a ) => arrowsOn( a ) && hover() && 'none' !== a.arrowShape } ),

			{ id: 'groupDots', label: __( 'Dots', 'jumpblocks' ), heading: true, attributes: [], when: dotsOn },
			trackSetting( { id: 'dotStyle', label: __( 'Style', 'jumpblocks' ), keywords: 'dots bars pagination style', defaultValue: 'dots', options: options( [ [ 'dots', __( 'Dots', 'jumpblocks' ) ], [ 'bars', __( 'Bars', 'jumpblocks' ) ] ] ), when: dotsOn } ),
			lengthSetting( { id: 'dotSize', label: __( 'Size', 'jumpblocks' ), keywords: 'dot size pagination', steps: [ 6, 8, 10, 12 ].map( ( px ) => ( { value: `${ px }px`, label: String( px ) } ) ), units: [ 'px' ], when: dotsOn } ),
			colorSetting( { id: 'dotColor', label: __( 'Color', 'jumpblocks' ), keywords: 'dot color pagination', themeColors, when: dotsOn } ),
			colorSetting( { id: 'dotActiveColor', label: __( 'Current', 'jumpblocks' ), keywords: 'dot active current color pagination', themeColors, when: dotsOn } ),

			...extra,
		],
	};
}
