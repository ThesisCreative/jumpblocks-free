/**
 * Gallery — a grid of images with a lightbox. ADR-051.
 *
 * ## The images are an attribute, not blocks
 *
 * Core's gallery holds `core/image` children; ours holds an array of ids, which is the answer the
 * Table+ already gave for the same reason — a twelve-image gallery should not be twelve blocks,
 * any more than a ten-by-five table should be sixty-one (ADR-039). It also makes the treatment
 * gallery-wide by construction: one crop, one radius, one filter across the set, which is what a
 * gallery *is*. Per-image variation is what a Row of Image Pros is for.
 *
 * Only the **id** is stored. Url, alt and caption are re-read from the media library at render, so
 * an image re-described in the library is re-described everywhere it appears — the alternative
 * freezes a copy and produces the bug where fixing alt text in one place fixes it nowhere.
 */

import { registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	MediaPlaceholder,
	MediaUpload,
	MediaUploadCheck,
	useBlockProps,
} from '@wordpress/block-editor';
import { ToolbarButton } from '@wordpress/components';
import { grid as gridIcon } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';

import { InspectorShell, resolve, setAt, toCss, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import './style.css';
import { galleryPanels } from './panels.js';
import { GALLERY_STYLE_MAP } from './styles.js';
import { galleryIcon } from '../../shared/icons.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, columnsIcon, toolbarIcon } from '../../shared/toolbar/index.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import deprecated from './deprecated.js';
import { useUniqueId } from '../../shared/useUniqueId.js';

const TOOLBAR_ARRANGEMENTS = [
	{ value: 'grid', label: __( 'Grid', 'jumpblocks' ), icon: gridIcon },
	{ value: 'masonry', label: __( 'Masonry', 'jumpblocks' ), icon: toolbarIcon( 'masonry' ) },
	{ value: 'tiles', label: __( 'Tiles', 'jumpblocks' ), icon: toolbarIcon( 'tiles' ) },
	{ value: 'carousel', label: __( 'Carousel', 'jumpblocks' ), icon: toolbarIcon( 'carousel' ) },
];

// 1–6 on the bar; the sidebar's count goes to 8.
const TOOLBAR_COLUMNS = [ 1, 2, 3, 4, 5, 6 ].map( ( count ) => ( {
	value: count,
	label: count,
	icon: columnsIcon( count ),
} ) );

// No `default` on schemaVersion in block.json: core omits an attribute equal to its default, so every
// gallery saved without one and the audit called it v1 (disco blkai-13; see useSchemaVersion.js).
const SCHEMA_VERSION = 2;

/**
 * The canvas style, driven by the shared map so the preview cannot drift from the page.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Current breakpoint.
 * @return {Object} Inline style.
 */
function gridStyle( attributes, breakpoint ) {
	const style = {};

	for ( const [ name, property ] of Object.entries( GALLERY_STYLE_MAP ) ) {
		const value = toCss( resolve( attributes[ name ], breakpoint ) );

		// An unset attribute must emit nothing. An empty string *defines* the property as empty,
		// which skips the `var()` fallback in `style.css` and collapses the declaration.
		if ( undefined !== value && null !== value && '' !== value ) {
			style[ property ] = value;
		}
	}

	return style;
}

/**
 * Keep only what the block stores: the id, and the url the canvas needs to draw a preview.
 *
 * @param {Object[]} media Attachment objects from the media modal.
 * @return {Object[]} Stored entries.
 */
const toEntries = ( media ) =>
	( media ?? [] )
		.filter( ( item ) => item?.id )
		.map( ( item ) => ( { id: item.id, url: item.sizes?.large?.url ?? item.url } ) );

/**
 * The stored entries, each with a url to preview. An entry written by id alone (a pattern, the REST
 * API, an AI writer: `render.php` trusts only the id) takes its url from the media library, or the
 * canvas drew zero-height images (QA 2026-12-04).
 *
 * @param {Object[]} stored Stored entries.
 * @return {Object[]} Entries with urls where the library has them.
 */
function useResolvedImages( stored ) {
	// A string, so useSelect compares by value and the component does not re-render on every store change.
	const found = useSelect(
		( select ) =>
			JSON.stringify(
				Object.fromEntries(
					stored
						.filter( ( item ) => item?.id && ! item.url )
						.map( ( item ) => {
							const media = select( coreStore ).getMedia( item.id, { context: 'view' } );
							return [ item.id, media?.media_details?.sizes?.large?.source_url ?? media?.source_url ];
						} ),
				),
			),
		[ stored ],
	);
	const urls = JSON.parse( found );
	return stored.map( ( item ) => ( item?.url || ! urls[ item?.id ] ? item : { ...item, url: urls[ item.id ] } ) );
}

/**
 * Put the tiles in whatever the arrangement needs around them.
 *
 * Only the carousel needs anything: grid, masonry and tiles *are* the tiles, arranged by CSS on the
 * wrapper. The carousel is a scroller with controls beside it, and the canvas draws the same
 * structure so the slide widths, the peek and the pagination row are the ones that will ship.
 *
 * The controls are inert here, and `aria-hidden`. They are drawn because their height is part of
 * the layout a designer is judging; they are unwired because the runtime is a front-end script, and
 * a carousel advancing inside the canvas would fight the block selection it sits in.
 *
 * @param {string}    arrangement The arrangement.
 * @param {Object}    attributes  Block attributes.
 * @param {Element[]} tiles       The rendered tiles.
 * @return {Element|Element[]} The tiles, wrapped if they need to be.
 */
function wrap( arrangement, attributes, tiles ) {
	if ( 'carousel' !== arrangement ) {
		return tiles;
	}

	const pagination = attributes.pagination ?? 'dots';
	const thumbs = 'thumbnails' === pagination;

	return (
		<>
			<div className="jb-gallery__viewport">
				<div className="jb-gallery__track">{ tiles }</div>
				{ 'none' !== ( attributes.arrows ?? 'over' ) && (
					<>
						<span aria-hidden="true" className="jb-gallery__arrow is-prev" />
						<span aria-hidden="true" className="jb-gallery__arrow is-next" />
					</>
				) }
			</div>
			{ 'none' !== pagination && (
				<div aria-hidden="true" className={ thumbs ? 'jb-gallery__thumbs' : 'jb-gallery__dots' }>
					{ ( attributes.images ?? [] ).map( ( item, position ) => (
						<span
							key={ item.id ?? position }
							className={ `${ thumbs ? 'jb-gallery__thumb' : 'jb-gallery__dot' }${
								0 === position ? ' is-active' : ''
							}` }
						>
							{ thumbs && <img className="jb-gallery__thumb-image" src={ item.url } alt="" /> }
						</span>
					) ) }
				</div>
			) }
		</>
	);
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @return {Element} The edit view.
 */
function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( {
		version: SCHEMA_VERSION,
		attributes,
		setAttributes,
	} );

	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();
	// The state the arrow colors are edited in; the canvas previews it.
	const [ arrowState, setArrowState ] = useState( 'default' );

	const images = useResolvedImages( attributes.images ?? [] );
	const hasImages = images.length > 0;

	/*
	 * Mirrors `render.php`, including its refusal to emit a ratio under masonry — the canvas has to
	 * make the same decision, or a gallery switched to masonry keeps its cropped tiles here and
	 * loses them on the page. The Icon block shipped with exactly that gap.
	 */
	const arrangement = attributes.arrangement || 'grid';

	const blockProps = useBlockProps( {
		className: hasImages ? 'jb-gallery' : undefined,
		'data-arrangement': hasImages && 'grid' !== arrangement ? arrangement : undefined,
		/*
		 * The peek changes the slide width, so leaving it off the canvas showed 216px slides against
		 * the page's 200px — measured, not theorized. An empty string renders as a bare attribute,
		 * which is what the CSS selector matches.
		 */
		'data-peek': hasImages && 'carousel' === arrangement && attributes.peek ? '' : undefined,
		'data-arrows':
			hasImages && 'carousel' === arrangement && 'over' !== ( attributes.arrows ?? 'over' )
				? attributes.arrows
				: undefined,
		// The controls' look, as render.php gates it (QA 2026-11-20).
		'data-arrow-icon': hasImages && 'carousel' === arrangement && 'arrow' === attributes.arrowIcon ? 'arrow' : undefined,
		'data-arrow-shape': hasImages && 'carousel' === arrangement && [ 'square', 'none' ].includes( attributes.arrowShape ) ? attributes.arrowShape : undefined,
		'data-dot-style': hasImages && 'carousel' === arrangement && 'bars' === attributes.dotStyle ? 'bars' : undefined,
		'data-jb-preview-state': 'hover' === arrowState ? 'hover' : undefined,
		'data-ratio':
			hasImages && 'masonry' !== arrangement ? attributes.ratio || undefined : undefined,
		'data-filter':
			hasImages && attributes.filterPreset && 'none' !== attributes.filterPreset
				? attributes.filterPreset
				: undefined,
		style: gridStyle( attributes, breakpoint ),
	} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Arrangement', 'jumpblocks' ) }
						options={ TOOLBAR_ARRANGEMENTS }
						value={ arrangement }
						onChange={ ( next ) => setAttributes( { arrangement: next } ) }
					/>
					<ToolbarChoice
						label={ __( 'Columns', 'jumpblocks' ) }
						options={ TOOLBAR_COLUMNS }
						// The toggle draws the real count, including 7–8 set in the sidebar.
						icon={ columnsIcon( Number( resolve( attributes.columns, breakpoint ) ?? 3 ) ) }
						value={ Number( resolve( attributes.columns, breakpoint ) ?? 3 ) }
						responsive
						onChange={ ( next ) => setAttributes( { columns: setAt( attributes.columns, breakpoint, next ) } ) }
					/>
				</ToolbarGroup>

				{ hasImages && (
					<ToolbarGroup>
						<MediaUploadCheck>
							<MediaUpload
								multiple
								gallery
								addToGallery
								allowedTypes={ [ 'image' ] }
								value={ images.map( ( item ) => item.id ) }
								onSelect={ ( next ) => setAttributes( { images: toEntries( next ) } ) }
								render={ ( { open } ) => (
									<ToolbarButton onClick={ open }>
										{ __( 'Edit gallery', 'jumpblocks' ) }
									</ToolbarButton>
								) }
							/>
						</MediaUploadCheck>
					</ToolbarGroup>
				) }

				<StyleClipboardMenu
					blockName={ metadata.name }
					blockTitle={ metadata.title }
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</BlockControls>

			<InspectorControls>
				<InspectorShell
					panels={ galleryPanels( { themeColors, arrowState, setArrowState } ) }
					// Layout opens: the first decision on a grid is its shape.
					defaultTab="layout"
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<div { ...blockProps }>
				{ hasImages ? (
					wrap(
						arrangement,
						{ ...attributes, images },
						images.map( ( item, position ) => (
							<figure key={ item.id ?? position } className="jb-gallery__item">
								{ /*
							   * A plain `<img>`, not the trigger button the page renders: a button
							   * inside the canvas would swallow the click that selects the block.
							   * The lightbox is not previewable in the editor anyway — opening a
							   * modal over the canvas would trap focus inside the thing being
							   * edited. The panel says what it does instead.
							   */ }
								<img className="jb-gallery__image" src={ item.url } alt="" />
							</figure>
						) ),
					)
				) : (
					<MediaPlaceholder
						icon={ galleryIcon.src }
						labels={ {
							title: __( 'Gallery', 'jumpblocks' ),
							instructions: __(
								'Pick several images. They share one crop and one treatment — for images styled apart, use a Row of Image blocks.',
								'jumpblocks',
							),
						} }
						multiple
						gallery
						allowedTypes={ [ 'image' ] }
						onSelect={ ( next ) => setAttributes( { images: toEntries( next ) } ) }
					/>
				) }
			</div>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: galleryIcon,
	edit: Edit,
	// Dynamic, and the images are an attribute — so there is genuinely nothing to save.
	save: () => null,
	deprecated,
} );
