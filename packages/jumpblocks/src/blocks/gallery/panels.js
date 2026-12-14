/**
 * The Gallery inspector, as data. ADR-028 / ADR-051.
 *
 * Kadence's equivalent carries 82 attributes and **36 of them are carousel chrome** — arrows, dots,
 * autoplay, thumbnails. The grid itself is five. This panel is the grid, the treatment and the
 * lightbox; the carousel is a separate decision, deferred with its runtime.
 */

import { __ } from '@wordpress/i18n';
import { UI } from '@jumpblocks/controls';

import { MARGIN_SIDES } from '../../shared/boxAttributes.js';
import { marginBox } from '../../shared/sections/margin.js';

import { typeControls } from '../../shared/sections/typography.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { carouselControlsSection, carouselSection, isCarousel } from '../../shared/sections/carousel.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { boxSetting, colorSetting, countSetting, dropdownSetting, lengthSetting, switchSetting, trackSetting } from '../../shared/ui.js';

/** Physical corner => the gallery's own radius attribute, clockwise from the top left. */
const RADIUS_CORNERS = {
	'top-left': 'radiusStartStart',
	'top-right': 'radiusStartEnd',
	'bottom-right': 'radiusEndEnd',
	'bottom-left': 'radiusEndStart',
};

/** The same five Image+ offers, by the same names. */
const RATIOS = [ '16/9', '4/3', '1/1', '3/4', '9/16' ];

/** The same four filters Image+ offers, so a treatment learned once is learned everywhere. */
const FILTERS = [
	[ 'none', __( 'None', 'jumpblocks' ) ],
	[ 'mono', __( 'Mono', 'jumpblocks' ) ],
	[ 'warm', __( 'Warm', 'jumpblocks' ) ],
	[ 'vivid', __( 'Vivid', 'jumpblocks' ) ],
];

/**
 * The three arrangements, and the reason there are three rather than Kadence's seven.
 *
 * Theirs conflates two axes — how a set is arranged (grid, masonry, tiles) with how it is sequenced
 * (their four carousel variants, which are one carousel and three settings). These are the
 * arrangement axis, and every one of them is CSS with no runtime behind it.
 */
const ARRANGEMENTS = [
	[ 'grid', __( 'Grid', 'jumpblocks' ), __( 'Equal cells, in order.', 'jumpblocks' ) ],
	[
		'masonry',
		__( 'Masonry', 'jumpblocks' ),
		__( 'Natural heights, packed into columns. Fills down each column, so the order reads top to bottom rather than left to right.', 'jumpblocks' ),
	],
	[
		'tiles',
		__( 'Tiles', 'jumpblocks' ),
		__( 'One tile in seven is twice the size, and the rest backfill around it.', 'jumpblocks' ),
	],
	[
		'carousel',
		__( 'Carousel', 'jumpblocks' ),
		__( 'A row that scrolls sideways. Set the count to one for a slider.', 'jumpblocks' ),
	],
];

const options = ( list ) => list.map( ( [ value, label ] ) => ( { value, label } ) );

const captions = ( attributes ) => Boolean( attributes.showCaption );

/**
 * The Gallery's panel on the settings UI library (Phase 3). Help lines moved to the docs.
 * `autoplayInterval` is milliseconds since schema v2 (QA 2026-11-20), so it is a Duration row.
 *
 * @param {Object}   [options]               Options.
 * @param {Object[]} [options.themeColors]   Our palette.
 * @param {string}   [options.arrowState]    The arrow state being edited (Initial · Hover).
 * @param {Function} [options.setArrowState] Change it.
 * @return {Object[]} Panels.
 */
export function galleryPanels( { themeColors, arrowState = 'default', setArrowState = () => {} } = {} ) {
	const thumbsOn = ( attributes ) => isCarousel( attributes ) && 'thumbnails' === attributes.pagination;
	const thumbnailRows = [
		{ id: 'groupThumbs', label: __( 'Thumbnails', 'jumpblocks' ), heading: true, attributes: [], when: thumbsOn },
		lengthSetting( { id: 'thumbSize', label: __( 'Size', 'jumpblocks' ), keywords: 'thumbnail size width', steps: [ 48, 64, 80, 96 ].map( ( px ) => ( { value: `${ px }px`, label: String( px ) } ) ), units: [ 'px' ], when: thumbsOn } ),
		lengthSetting( { id: 'thumbGap', label: __( 'Gap', 'jumpblocks' ), keywords: 'thumbnail gap space between', steps: UI.SPACING_STEPS, units: [ 'px', 'rem' ], when: thumbsOn } ),
		colorSetting( { id: 'thumbActiveColor', label: __( 'Current ring', 'jumpblocks' ), keywords: 'thumbnail active current ring border color', themeColors, when: thumbsOn } ),
		lengthSetting( { responsive: false, id: 'thumbOpacity', label: __( 'Others', 'jumpblocks' ), keywords: 'thumbnail inactive opacity fade others', steps: [ 25, 50, 75, 100 ].map( ( n ) => ( { value: `${ n }%`, label: `${ n }%` } ) ), units: [ '%' ], when: thumbsOn } ),
	];

	return [
		{
			// The id stays `grid` so a saved panel-open state survives.
			id: 'grid',
			tab: 'layout',
			title: __( 'Structure', 'jumpblocks' ),
			controls: [
				trackSetting( { id: 'arrangement', label: __( 'Arrangement', 'jumpblocks' ), keywords: 'arrangement layout grid masonry tiles mosaic type carousel slider', defaultValue: 'grid', options: options( ARRANGEMENTS ) } ),
				// One attribute, one question: how many images across the visible area.
				{
					// The word changes with the arrangement; the stored value does not.
					...countSetting( { id: 'columns', label: __( 'Columns', 'jumpblocks' ), keywords: 'columns grid across slides in view per view', min: 1, max: 8, defaultValue: 3, responsive: true } ),
					render: ( ctx ) => countSetting( {
						id: 'columns',
						label: isCarousel( ctx.attributes ) ? __( 'Images in view', 'jumpblocks' ) : __( 'Columns', 'jumpblocks' ),
						min: 1,
						max: 8,
						defaultValue: 3,
						responsive: true,
					} ).render( ctx ),
				},
				lengthSetting( { id: 'gap', label: __( 'Gap', 'jumpblocks' ), keywords: 'gap gutter spacing between', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
			],
		},
		carouselSection( { peekLabel: __( 'Peek at the next image', 'jumpblocks' ), thumbnails: true } ),
		carouselControlsSection( { themeColors, arrowState, setArrowState, extra: thumbnailRows } ),
		{
			id: 'sizing',
			tab: 'layout',
			title: __( 'Sizing', 'jumpblocks' ),
			controls: [ lengthSetting( { id: 'maxWidth', label: __( 'Max width', 'jumpblocks' ), keywords: 'max width measure constrain', placeholder: __( 'Layout', 'jumpblocks' ) } ) ],
		},
		// The four margins were rendered and AI-only (disco-adv gallery-01); same row as Image+.
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [ marginBox( MARGIN_SIDES, 'margin outer space above below' ) ],
		},
		{
			id: 'treatment',
			tab: 'styles',
			title: __( 'Images', 'jumpblocks' ),
			controls: [
				// Masonry exists because the heights differ; render.php drops the crop there, so the
				// row hides there too (Principle 5).
				dropdownSetting( {
					id: 'ratio',
					label: __( 'Crop', 'jumpblocks' ),
					keywords: 'ratio aspect crop shape',
					placeholder: __( 'Original', 'jumpblocks' ),
					items: [ { value: '', label: __( 'Original', 'jumpblocks' ) }, ...RATIOS.map( ( r ) => ( { value: r, label: r } ) ) ],
					when: ( attributes ) => 'masonry' !== ( attributes.arrangement ?? 'grid' ),
				} ),
				trackSetting( { id: 'filterPreset', label: __( 'Filter', 'jumpblocks' ), keywords: 'filter mono grayscale sepia warm vivid', defaultValue: 'none', options: options( FILTERS ) } ),
				boxSetting( { id: 'radius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round', map: RADIUS_CORNERS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				dropdownSetting( {
					id: 'sizeSlug',
					label: __( 'File served', 'jumpblocks' ),
					keywords: 'size resolution file quality bandwidth',
					placeholder: __( 'Large', 'jumpblocks' ),
					items: [
						{ value: 'thumbnail', label: __( 'Thumbnail', 'jumpblocks' ) },
						{ value: 'medium', label: __( 'Medium', 'jumpblocks' ) },
						{ value: 'medium_large', label: __( 'Medium large', 'jumpblocks' ) },
						{ value: 'large', label: __( 'Large', 'jumpblocks' ) },
						{ value: 'full', label: __( 'Full', 'jumpblocks' ) },
					],
				} ),
			],
		},
		{
			id: 'captions',
			tab: 'styles',
			title: __( 'Captions', 'jumpblocks' ),
			controls: [
				switchSetting( { id: 'showCaption', label: __( 'Show captions', 'jumpblocks' ), keywords: 'caption text label' } ),
				colorSetting( { id: 'captionColor', label: __( 'Color', 'jumpblocks' ), keywords: 'caption color', themeColors, when: captions } ),
				...typeControls( { prefix: 'caption', only: [ 'fontSize' ], keywords: 'caption' } ).map( ( d ) => ( { ...d, when: captions } ) ),
				trackSetting( {
					id: 'captionAlign',
					label: __( 'Alignment', 'jumpblocks' ),
					keywords: 'caption align left center right',
					defaultValue: 'start',
					options: [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
					],
					iconOnly: true,
					when: captions,
				} ),
			],
		},
		{
			id: 'behavior',
			tab: 'advanced',
			title: __( 'On click', 'jumpblocks' ),
			controls: [
				switchSetting( { id: 'lightbox', label: __( 'Open in a lightbox', 'jumpblocks' ), keywords: 'lightbox enlarge zoom modal popup', defaultOn: true } ),
				// A link wins over the lightbox (docs).
				dropdownSetting( {
					id: 'linkTo',
					label: __( 'Or link to', 'jumpblocks' ),
					keywords: 'link media attachment file',
					placeholder: __( 'Nothing', 'jumpblocks' ),
					items: [
						{ value: 'none', label: __( 'Nothing', 'jumpblocks' ) },
						{ value: 'media', label: __( 'The image file', 'jumpblocks' ) },
						{ value: 'attachment', label: __( 'The attachment page', 'jumpblocks' ) },
					],
				} ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}

export default galleryPanels;
