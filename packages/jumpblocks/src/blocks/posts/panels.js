/**
 * The Posts inspector, as data. ADR-028 / ADR-047.
 *
 * ## The query leads, because nothing else means anything without it
 *
 * On every other block the first decision is how something looks. Here it is *what this is a list
 * of* — change the post type and every card changes, change the count and the grid changes shape.
 * So Query opens, and the styling sections sit behind it.
 *
 * ## Toggles rather than a template
 *
 * Each part of a card is a switch: image, category, author, date, excerpt, read more. That is the
 * shape this block was asked for, and it is the one core's query loop deliberately does not have —
 * core makes the card out of blocks. The trade is real and worth naming: toggles are faster for the
 * common card and cannot express an uncommon one. The escape hatch is that these are our blocks, so
 * an uncommon card is a Row of primitives rather than a fight with this panel.
 */

import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';

import { UI } from '@jumpblocks/controls';

import { MARGIN_SIDES } from '../../shared/boxAttributes.js';
import { typeControls } from '../../shared/sections/typography.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { carouselControlsSection, carouselSection, isCarousel } from '../../shared/sections/carousel.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { cardSurfaceSection } from '../../shared/sections/card.js';
import {
	boxSetting,
	colorSetting,
	countSetting,
	dropdownSetting,
	lengthSetting,
	switchSetting,
	textSetting,
	trackSetting,
} from '../../shared/ui.js';

/** The image's four corners (the old row wrote an undeclared `imageRadius`, which never saved). */
const IMAGE_RADIUS = {
	'top-left': 'imageRadiusStartStart',
	'top-right': 'imageRadiusStartEnd',
	'bottom-right': 'imageRadiusEndEnd',
	'bottom-left': 'imageRadiusEndStart',
};

/**
 * The term filter: which taxonomy, which terms (the approved tag field), and keep or leave out.
 * A component, because the term list is fetched.
 *
 * @param {Object} props     Props.
 * @param {Object} props.ctx Row context.
 * @return {Element} The rows.
 */
function TermRows( { ctx } ) {
	const { attributes, setAttributes } = ctx;
	const taxonomy = attributes.taxonomy ?? 'category';
	const selected = attributes.terms ?? [];
	const records = useSelect(
		( select ) => select( coreStore ).getEntityRecords( 'taxonomy', taxonomy, { per_page: 100, _fields: 'id,name' } ),
		[ taxonomy ],
	);
	return (
		<>
			<UI.Row label={ __( 'Filter by', 'jumpblocks' ) } state={ attributes.taxonomy ? 'set' : 'default' }>
				<UI.Track
					label={ __( 'Filter by', 'jumpblocks' ) }
					value={ attributes.taxonomy }
					defaultValue="category"
					options={ [
						{ value: 'category', label: __( 'Categories', 'jumpblocks' ) },
						{ value: 'post_tag', label: __( 'Tags', 'jumpblocks' ) },
					] }
					// The chosen terms belong to the old taxonomy, so they go with it.
					onChange={ ( next ) => setAttributes( { taxonomy: next, terms: [] } ) }
				/>
			</UI.Row>
			<UI.Row label={ __( 'Terms', 'jumpblocks' ) } state={ selected.length ? 'set' : 'default' } onReset={ () => setAttributes( { terms: [] } ) }>
				<UI.TagField
					label={ __( 'Terms', 'jumpblocks' ) }
					placeholder={ __( 'All', 'jumpblocks' ) }
					state={ selected.length ? 'set' : 'default' }
					options={ ( records ?? [] ).map( ( term ) => ( { value: term.id, label: term.name } ) ) }
					value={ selected }
					onChange={ ( next ) => setAttributes( { terms: next } ) }
				/>
			</UI.Row>
			{ selected.length > 0 && (
				<UI.Row label={ __( 'Matching posts', 'jumpblocks' ) } state={ attributes.termRelation ? 'set' : 'default' }>
					<UI.Track
						label={ __( 'Matching posts', 'jumpblocks' ) }
						value={ attributes.termRelation }
						defaultValue="include"
						options={ [
							{ value: 'include', label: __( 'Include', 'jumpblocks' ) },
							{ value: 'exclude', label: __( 'Exclude', 'jumpblocks' ) },
						] }
						onChange={ ( next ) => setAttributes( { termRelation: next } ) }
					/>
				</UI.Row>
			) }
		</>
	);
}

/**
 * One part of the card, as its own section with its typography inside, always shown (BRIEF §1,
 * option C): Title, Category, Meta, Excerpt, Read more.
 *
 * @param {string}   id       Section id.
 * @param {string}   title    Section title.
 * @param {Object[]} controls Descriptors.
 * @return {Object} Section.
 */
const part = ( id, title, controls ) => ( { id, tab: 'styles', title, controls } );

/**
 * @param {Object}   [options]               Options.
 * @param {Object[]} [options.themeColors]   Our palette.
 * @param {string}   [options.arrowState]    The arrow state being edited (Initial · Hover).
 * @param {Function} [options.setArrowState] Change it.
 * @return {Object[]} Panels.
 */
export function postsPanels( { themeColors, arrowState, setArrowState } = {} ) {
	// The show* switches default to on (block.json), so unset is shown.
	const shows = ( name ) => ( attributes ) => false !== attributes[ name ];
	return [
		{
			id: 'query',
			tab: 'layout',
			title: __( 'Query', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'postType',
					label: __( 'Post type', 'jumpblocks' ),
					keywords: 'post type content',
					defaultValue: 'post',
					options: [
						{ value: 'post', label: __( 'Posts', 'jumpblocks' ) },
						{ value: 'page', label: __( 'Pages', 'jumpblocks' ) },
					],
				} ),
				dropdownSetting( {
					id: 'orderBy',
					label: __( 'Order by', 'jumpblocks' ),
					keywords: 'sort order newest oldest',
					placeholder: __( 'Newest to oldest', 'jumpblocks' ),
					items: [
						{ value: 'date-desc', label: __( 'Newest to oldest', 'jumpblocks' ) },
						{ value: 'date-asc', label: __( 'Oldest to newest', 'jumpblocks' ) },
						{ value: 'title-asc', label: __( 'Title A–Z', 'jumpblocks' ) },
						{ value: 'title-desc', label: __( 'Title Z–A', 'jumpblocks' ) },
						{ value: 'menu-order', label: __( 'Menu order', 'jumpblocks' ) },
						{ value: 'random', label: __( 'Random', 'jumpblocks' ) },
					],
				} ),
				countSetting( { id: 'perPage', label: __( 'Number of items', 'jumpblocks' ), keywords: 'count how many posts', min: 1, max: 24, defaultValue: 6 } ),
				countSetting( { id: 'offset', label: __( 'Skip first', 'jumpblocks' ), keywords: 'offset skip start', min: 0, max: 50, defaultValue: 0 } ),
				switchSetting( { id: 'excludeShown', label: __( 'Skip posts shown above', 'jumpblocks' ), keywords: 'show unique duplicate exclude already shown above earlier' } ),
				switchSetting( { id: 'allowSticky', label: __( 'Allow sticky posts', 'jumpblocks' ), keywords: 'sticky featured' } ),
				{
					id: 'terms',
					attributes: [ 'taxonomy', 'terms', 'termRelation' ],
					library: true,
					label: __( 'Terms', 'jumpblocks' ),
					keywords: 'category tag term taxonomy filter',
					render: ( ctx ) => <TermRows ctx={ ctx } />,
				},
			],
		},
		{
			id: 'grid',
			tab: 'layout',
			// Holds Grid and Carousel alike (disco loop-01). Id unchanged.
			title: __( 'Arrangement', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'arrangement',
					label: __( 'Arrangement', 'jumpblocks' ),
					keywords: 'arrangement layout grid carousel slider type',
					defaultValue: 'grid',
					options: [
						{ value: 'grid', label: __( 'Grid', 'jumpblocks' ) },
						{ value: 'carousel', label: __( 'Carousel', 'jumpblocks' ) },
					],
				} ),
				{
					// The word changes with the arrangement; the stored value does not (as in the Gallery).
					...countSetting( { id: 'columns', label: __( 'Columns', 'jumpblocks' ), keywords: 'columns grid across slides in view', min: 1, max: 6, defaultValue: 3, responsive: true } ),
					render: ( ctx ) => countSetting( {
						id: 'columns',
						label: isCarousel( ctx.attributes ) ? __( 'Posts in view', 'jumpblocks' ) : __( 'Columns', 'jumpblocks' ),
						min: 1,
						max: 6,
						defaultValue: 3,
						responsive: true,
					} ).render( ctx ),
				},
				{
					// One gap in a carousel; in a grid the gap across, and Row gap the gap down, as Loop+ (disco-adv posts-02).
					...lengthSetting( { id: 'gap', label: __( 'Gap', 'jumpblocks' ), keywords: 'gap gutter spacing between column across', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
					render: ( ctx ) => lengthSetting( {
						id: 'gap',
						label: isCarousel( ctx.attributes ) ? __( 'Gap', 'jumpblocks' ) : __( 'Column gap', 'jumpblocks' ),
						steps: UI.SPACING_STEPS,
						units: [ 'px', 'rem', 'em' ],
					} ).render( ctx ),
				},
				lengthSetting( { id: 'rowGap', label: __( 'Row gap', 'jumpblocks' ), keywords: 'gap gutter spacing between rows down vertical', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ], when: ( attributes ) => ! isCarousel( attributes ) } ),
				trackSetting( {
					id: 'cardStyle',
					label: __( 'Card', 'jumpblocks' ),
					keywords: 'boxed plain card surface',
					defaultValue: 'boxed',
					options: [
						{ value: 'boxed', label: __( 'Boxed', 'jumpblocks' ) },
						{ value: 'plain', label: __( 'Plain', 'jumpblocks' ) },
					],
				} ),
			],
		},
		carouselSection( { peekLabel: __( 'Peek at the next post', 'jumpblocks' ) } ),
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [ boxSetting( { id: 'margin', label: __( 'Margin', 'jumpblocks' ), keywords: 'margin outer space around', map: MARGIN_SIDES, steps: UI.SPACING_STEPS } ) ],
		},
		cardSurfaceSection( { themeColors } ),
		carouselControlsSection( { themeColors, arrowState, setArrowState } ),
		part( 'cardImage', __( 'Image', 'jumpblocks' ), [
			switchSetting( { id: 'showImage', defaultOn: true, label: __( 'Show image', 'jumpblocks' ), keywords: 'image thumbnail featured' } ),
			trackSetting( {
				id: 'imageRatio',
				label: __( 'Ratio', 'jumpblocks' ),
				keywords: 'ratio aspect crop image',
				defaultValue: '3-2',
				options: [ [ '3-2', '3:2' ], [ '4-3', '4:3' ], [ '1-1', '1:1' ], [ '16-9', '16:9' ], [ '3-4', '3:4' ] ].map( ( [ value, label ] ) => ( { value, label } ) ),
				when: shows( 'showImage' ),
			} ),
			dropdownSetting( {
				id: 'imageSize',
				label: __( 'File size', 'jumpblocks' ),
				keywords: 'size resolution thumbnail quality image',
				placeholder: __( 'Medium large', 'jumpblocks' ),
				items: [
					{ value: 'thumbnail', label: __( 'Thumbnail', 'jumpblocks' ) },
					{ value: 'medium', label: __( 'Medium', 'jumpblocks' ) },
					{ value: 'medium_large', label: __( 'Medium large', 'jumpblocks' ) },
					{ value: 'large', label: __( 'Large', 'jumpblocks' ) },
					{ value: 'full', label: __( 'Full', 'jumpblocks' ) },
				],
				when: shows( 'showImage' ),
			} ),
			boxSetting( { id: 'imageRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round image', map: IMAGE_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS, when: shows( 'showImage' ) } ),
		] ),
		part( 'cardTitle', __( 'Title', 'jumpblocks' ), [
			trackSetting( {
				id: 'titleTag',
				label: __( 'Heading level', 'jumpblocks' ),
				keywords: 'heading level tag h2 h3 semantics title',
				defaultValue: 'h2',
				options: [ 'h2', 'h3', 'h4', 'h5', 'h6' ].map( ( tag ) => ( { value: tag, label: tag.toUpperCase() } ) ),
			} ),
			colorSetting( { id: 'titleColor', label: __( 'Color', 'jumpblocks' ), keywords: 'title heading', themeColors } ),
			...typeControls( { prefix: 'title', only: [ 'fontSize', 'fontWeight', 'lineHeight', 'textTransform' ], keywords: 'title heading' } ),
		] ),
		part( 'cardCategory', __( 'Category', 'jumpblocks' ), [
			switchSetting( { id: 'showCategory', defaultOn: true, label: __( 'Show category', 'jumpblocks' ), keywords: 'category term taxonomy' } ),
			textSetting( { id: 'categoryDivider', label: __( 'Separator', 'jumpblocks' ), keywords: 'separator divider between categories', placeholder: '|', when: shows( 'showCategory' ) } ),
			colorSetting( { id: 'categoryColor', label: __( 'Color', 'jumpblocks' ), keywords: 'category', themeColors, when: shows( 'showCategory' ) } ),
			...typeControls( { prefix: 'category', only: [ 'fontSize' ], keywords: 'category' } ).map( ( d ) => ( { ...d, when: shows( 'showCategory' ) } ) ),
		] ),
		part( 'cardMeta', __( 'Meta', 'jumpblocks' ), [
			switchSetting( { id: 'showMeta', defaultOn: true, label: __( 'Show meta line', 'jumpblocks' ), keywords: 'meta author date byline' } ),
			switchSetting( { id: 'showAuthor', defaultOn: true, label: __( 'Author', 'jumpblocks' ), keywords: 'author byline who', when: shows( 'showMeta' ) } ),
			textSetting( { id: 'authorLabel', label: __( 'Author label', 'jumpblocks' ), keywords: 'author label by', placeholder: __( 'By', 'jumpblocks' ), when: ( a ) => false !== a.showMeta && false !== a.showAuthor } ),
			switchSetting( { id: 'showDate', defaultOn: true, label: __( 'Date', 'jumpblocks' ), keywords: 'date published when', when: shows( 'showMeta' ) } ),
			colorSetting( { id: 'metaColor', label: __( 'Color', 'jumpblocks' ), keywords: 'meta author date', themeColors, when: shows( 'showMeta' ) } ),
			...typeControls( { prefix: 'meta', only: [ 'fontSize' ], keywords: 'meta author date' } ).map( ( d ) => ( { ...d, when: shows( 'showMeta' ) } ) ),
		] ),
		part( 'cardExcerpt', __( 'Excerpt', 'jumpblocks' ), [
			switchSetting( { id: 'showExcerpt', defaultOn: true, label: __( 'Show excerpt', 'jumpblocks' ), keywords: 'excerpt summary text' } ),
			countSetting( { id: 'excerptWords', label: __( 'Words', 'jumpblocks' ), keywords: 'excerpt length words trim', min: 5, max: 100, defaultValue: 30, when: shows( 'showExcerpt' ) } ),
			colorSetting( { id: 'excerptColor', label: __( 'Color', 'jumpblocks' ), keywords: 'excerpt text', themeColors, when: shows( 'showExcerpt' ) } ),
			...typeControls( { prefix: 'excerpt', only: [ 'fontSize' ], keywords: 'excerpt text' } ).map( ( d ) => ( { ...d, when: shows( 'showExcerpt' ) } ) ),
		] ),
		part( 'cardMore', __( 'Read more', 'jumpblocks' ), [
			switchSetting( { id: 'showReadMore', defaultOn: true, label: __( 'Show read more', 'jumpblocks' ), keywords: 'read more link cta' } ),
			textSetting( { id: 'readMoreText', label: __( 'Text', 'jumpblocks' ), keywords: 'read more label', placeholder: __( 'Read more', 'jumpblocks' ), when: shows( 'showReadMore' ) } ),
			colorSetting( { id: 'moreColor', label: __( 'Color', 'jumpblocks' ), keywords: 'read more link', themeColors, when: shows( 'showReadMore' ) } ),
			...typeControls( { prefix: 'more', only: [ 'fontSize' ], keywords: 'read more' } ).map( ( d ) => ( { ...d, when: shows( 'showReadMore' ) } ) ),
		] ),

		visibilitySection(),
		customCssSection(),
	];
}

export default postsPanels;
