/**
 * Image+ — an image with a frame, a crop and a focal point. ADR-025.
 *
 * ## The canvas draws what the page draws
 *
 * `render.php` builds `<figure><span class="jb-image__frame"><img></span><figcaption></figure>`, and
 * so does this. The `<img>` differs by necessity — the page gets `wp_get_attachment_image()` with its
 * `srcset`, the editor has only the URL the picker handed back — but every *gate* and every custom
 * property is written identically, because those are what `style.css` keys off and a gate present in
 * one context and absent in the other is how the last several parity bugs started.
 *
 * ## The caption is content
 *
 * It is written on the canvas through `RichText`, not typed into a sidebar field. A caption describes
 * the picture it sits under, and editing it three panels away is why captions on other image blocks
 * feel detached from the image they describe. Only its styling lives in the panel.
 */

import { registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InspectorControls,
	MediaPlaceholder,
	MediaReplaceFlow,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { image as imageIcon } from '@wordpress/icons';

import { InspectorShell, toCss, resolve, setAt, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import { fallbackSave, withFallback } from '../../shared/fallbackSave.js';
import deprecated from './deprecated/index.js';
import { imagePanels, RATIOS } from './panels.js';
import { enterSplit } from '../../shared/enterSplit.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, ToolbarLink, ratioIcon, toolbarIcon } from '../../shared/toolbar/index.js';
import './style.css';
import { resolveBorders } from '../../shared/borderSides.js';
import { brandedCore } from '../../shared/icons.js';

/** The toolbar's ratios: the sidebar's, drawn to scale; Natural is unset. */
const TOOLBAR_RATIOS = [
	{ value: undefined, label: __( 'Natural', 'jumpblocks' ), icon: toolbarIcon( 'kit:bgImage' ) },
	...RATIOS.map( ( ratio ) => ( { value: ratio, label: ratio.replace( '/', ':' ), icon: ratioIcon( ...ratio.split( '/' ).map( Number ) ) } ) ),
];

const TOOLBAR_ALIGN = [
	{ value: 'start', label: __( 'Align left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
	{ value: 'center', label: __( 'Align center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
	{ value: 'end', label: __( 'Align right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
];

const SCHEMA_VERSION = 2;

/**
 * The block's inline style, at the breakpoint being edited.
 *
 * Every property here has a counterpart in `render.php`'s style map. A parity spec walks both, so a
 * property added to one and forgotten in the other fails rather than drifting.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
function imageStyle( attributes, breakpoint ) {
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	attributes = resolveBorders( attributes, [ '' ] );

	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );

	return {
		'--jb-image-width': at( 'displayWidth' ),
		'--jb-image-fit': at( 'objectFit' ),
		'--jb-image-focal-x': at( 'focalX' ),
		'--jb-image-focal-y': at( 'focalY' ),

		'--jb-image-bg': at( 'backgroundColor' ),
		'--jb-image-border-color': at( 'borderColor' ),
		'--jb-image-border-style': at( 'borderStyle' ),
		'--jb-image-border-bs-color': at( 'borderBlockStartColor' ),
		'--jb-image-border-ie-color': at( 'borderInlineEndColor' ),
		'--jb-image-border-be-color': at( 'borderBlockEndColor' ),
		'--jb-image-border-is-color': at( 'borderInlineStartColor' ),
		'--jb-image-border-bs-style': at( 'borderBlockStartStyle' ),
		'--jb-image-border-ie-style': at( 'borderInlineEndStyle' ),
		'--jb-image-border-be-style': at( 'borderBlockEndStyle' ),
		'--jb-image-border-is-style': at( 'borderInlineStartStyle' ),
		'--jb-image-border-bs': at( 'borderBlockStartWidth' ),
		'--jb-image-border-ie': at( 'borderInlineEndWidth' ),
		'--jb-image-border-be': at( 'borderBlockEndWidth' ),
		'--jb-image-border-is': at( 'borderInlineStartWidth' ),
		'--jb-image-radius-ss': at( 'borderStartStartRadius' ),
		'--jb-image-radius-se': at( 'borderStartEndRadius' ),
		'--jb-image-radius-es': at( 'borderEndStartRadius' ),
		'--jb-image-radius-ee': at( 'borderEndEndRadius' ),

		'--jb-image-shadow-x': at( 'shadowX' ),
		'--jb-image-shadow-y': at( 'shadowY' ),
		'--jb-image-shadow-blur': at( 'shadowBlur' ),
		'--jb-image-shadow-spread': at( 'shadowSpread' ),
		'--jb-image-shadow-color': at( 'shadowColor' ),

		'--jb-image-filter-strength': at( 'filterStrength' ),
		'--jb-image-slant': at( 'maskSlant' ),
		'--jb-image-overlay': at( 'overlayColor' ),
		'--jb-image-overlay-blend': at( 'overlayBlend' ),

		'--jb-image-caption-color': at( 'captionColor' ),
		'--jb-image-caption-size': at( 'captionFontSize' ),
		'--jb-image-caption-align': at( 'captionAlign' ),

		paddingBlockStart: at( 'paddingBlockStart' ),
		paddingBlockEnd: at( 'paddingBlockEnd' ),
		paddingInlineStart: at( 'paddingInlineStart' ),
		paddingInlineEnd: at( 'paddingInlineEnd' ),
		marginBlockStart: at( 'marginBlockStart' ),
		marginBlockEnd: at( 'marginBlockEnd' ),
		marginInlineStart: at( 'marginInlineStart' ),
		marginInlineEnd: at( 'marginInlineEnd' ),
	};
}

/**
 * The URL of the size the page serves, from the attachment record.
 *
 * @param {Object|undefined} media Attachment record.
 * @param {string|undefined} slug  File served; `large` when unset, as render.php reads it.
 * @return {string|undefined} URL, or undefined before the record loads.
 */
const servedUrl = ( media, slug ) => {
	if ( ! media ) {
		return undefined;
	}
	const size = slug ?? 'large';
	return media.media_details?.sizes?.[ size ]?.source_url ?? ( 'full' === size ? media.source_url : media.media_details?.sizes?.large?.source_url );
};

/**
 * Whether a length is set at desktop, the breakpoint `Value::to_css()` reads in render.php.
 *
 * @param {*} value Stored value.
 * @return {boolean} True when set.
 */
const hasDesktop = ( value ) => {
	const v = value && 'object' === typeof value && ! ( 'token' in value ) && ! ( 'custom' in value ) ? value.desktop : value;
	return undefined !== v && null !== v && '' !== v;
};

/**
 * The `data-*` gates, identical in both contexts.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Data attributes.
 */
export function imageGates( attributes ) {
	const shadow = attributes.shadowType ?? 'none';
	const filter = attributes.filterPreset ?? 'none';
	const align = attributes.alignment ?? 'start';

	return {
		'data-shadow': [ 'box', 'shape' ].includes( shadow ) ? shadow : undefined,
		'data-filter': [ 'mono', 'warm', 'vivid' ].includes( filter ) ? filter : undefined,
		'data-overlay': attributes.overlayColor ? 'on' : undefined,
		'data-mask': attributes.maskShape || undefined,
		'data-mask-flip':
			'slant' === attributes.maskShape && attributes.maskSlantFlip ? '' : undefined,
		'data-align': [ 'center', 'end' ].includes( align ) ? align : undefined,
		// A set Display width is applied over the theme's content measure, as render.php marks it.
		'data-width': hasDesktop( attributes.displayWidth ) ? '' : undefined,
	};
}

/**
 * @param {Object}   props                   Component props.
 * @param {Object}   props.attributes        Block attributes.
 * @param {Function} props.setAttributes     Attribute writer.
 * @param {string}   props.clientId          Block client id.
 * @param {Function} props.insertBlocksAfter Editor-provided; Enter in the caption starts a
 *                                           block below the figure with it.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId, insertBlocksAfter } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();

	/*
	 * The attachment record, for the panel's size list and the oversize warning.
	 *
	 * Read here rather than in the panel so one subscription serves both, and so the warning can be
	 * computed from the same record the size control offers — two lookups would eventually disagree
	 * about which sizes exist.
	 */
	const media = useSelect(
		( select ) =>
			attributes.imageId
				? select( coreStore ).getMedia( attributes.imageId, { context: 'view' } )
				: null,
		[ attributes.imageId ],
	);

	const blockProps = useBlockProps( {
		className: 'jb-image',
		style: imageStyle( attributes, breakpoint ),
		...imageGates( attributes ),
	} );

	/*
	 * Linked to a field (a Loop card's featured image): each post supplies the picture, so there is
	 * nothing to upload. It takes the full edit path (its settings, its frame) with a labelled stand-in
	 * where the picture goes (QA 2026-11-20); before, it showed an upload box and no settings at all.
	 */
	const bound = Boolean( attributes.metadata?.bindings?.imageId || attributes.metadata?.bindings?.imageUrl );

	const onSelectImage = ( next ) =>
		setAttributes( {
			imageId: next.id,
			// Stored for the editor's own preview only. `render.php` never reads it —
			// it resolves the id, so a deleted attachment loses the image rather than
			// leaving a broken link (ADR-025 §2).
			imageUrl: next.url,
			alt: attributes.alt ?? next.alt ?? '',
		} );

	if ( ! attributes.imageId && ! bound ) {
		/*
		 * Core's placeholder, not one of ours. It carries the media library, drag-and-drop and the
		 * upload permission check, and a hand-built empty state would be a worse version of all three
		 * — infrastructure, which Principle 2 says to build on.
		 */
		return (
			<figure { ...blockProps }>
				<MediaPlaceholder
					icon={ imageIcon }
					labels={ { title: __( 'Image+', 'jumpblocks' ) } }
					accept="image/*"
					allowedTypes={ [ 'image' ] }
					onSelect={ onSelectImage }
				/>
			</figure>
		);
	}

	return (
		<>
			<BlockControls>
				{ /*
				   * Core's replace menu: library and upload, and the image stays until a new one is
				   * picked. No "from URL": `render.php` renders the attachment id, never a bare URL.
				   * A field-linked image has nothing to replace.
				   */ }
				{ ! bound && (
					<ToolbarGroup>
						<MediaReplaceFlow
							name={ __( 'Replace', 'jumpblocks' ) }
							mediaId={ attributes.imageId }
							mediaURL={ attributes.imageUrl }
							allowedTypes={ [ 'image' ] }
							accept="image/*"
							onSelect={ onSelectImage }
							onReset={ () => setAttributes( { imageId: undefined, imageUrl: undefined } ) }
						/>
					</ToolbarGroup>
				) }
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Aspect ratio', 'jumpblocks' ) }
						options={ TOOLBAR_RATIOS }
						value={ resolve( attributes.aspectRatio, breakpoint ) || undefined }
						responsive
						onChange={ ( next ) => setAttributes( { aspectRatio: setAt( attributes.aspectRatio, breakpoint, next ) } ) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Align', 'jumpblocks' ) }
						options={ TOOLBAR_ALIGN }
						value={ attributes.alignment }
						fallback="start"
						onChange={ ( next ) => setAttributes( { alignment: next } ) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarLink
						url={ attributes.linkUrl }
						opensInNewTab={ '_blank' === attributes.linkTarget }
						onChange={ ( { url, opensInNewTab } ) => setAttributes( { linkUrl: url, linkTarget: opensInNewTab ? '_blank' : undefined } ) }
					/>
				</ToolbarGroup>
				{ /*
				   * `blockName` is not optional. Without it the clipboard is written with an
				   * undefined name, `readStyles()` rejects its own payload as invalid, and paste
				   * silently never works — which is how this block shipped.
				   */ }
				<StyleClipboardMenu
					blockName={ metadata.name }
					blockTitle={ metadata.title }
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</BlockControls>

			<InspectorControls>
				<InspectorShell
					panels={ imagePanels( { themeColors, media } ) }
					/*
					 * Layout holds an alignment and a spacing box; Styles holds the source, the
					 * display width, the ratio, the crop, the frame, the filter, the mask and the
					 * caption. Opening on Layout puts two sections in front of the six a designer
					 * selected the image to change.
					 */
					defaultTab="styles"
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<figure { ...blockProps }>
				<span className="jb-image__frame">
					{ /*
					   * The editor draws the file the page serves: File served's size from the
					   * attachment, `large` when unset as render.php does, the picked URL until the
					   * record loads. Drawing the original whatever was chosen made File served look
					   * broken in the canvas (QA 2026-11-20). The page adds a `srcset`; nothing else
					   * that `style.css` can see differs.
					   */ }
					{ bound && ! attributes.imageUrl ? (
						<span className="jb-image__img jb-image__bound" style={ { aspectRatio: toCss( resolve( attributes.aspectRatio, breakpoint ) ) ?? '3 / 2' } }>
							{ __( 'Featured image, from each post', 'jumpblocks' ) }
						</span>
					) : (
						<img
							className="jb-image__img"
							src={ servedUrl( media, attributes.sizeSlug ) ?? attributes.imageUrl }
							alt={ attributes.alt ?? '' }
							/*
						 * The crop rides on the picture, matching `render.php`'s part rather
						 * than the root style. Written here rather than in `style.css` so an
						 * unset ratio emits nothing at all — `aspect-ratio: auto` would
						 * replace the UA's intrinsic ratio and cost the image its placeholder.
						 */
							style={ {
								aspectRatio: toCss( resolve( attributes.aspectRatio, breakpoint ) ),
							} }
						/>
					) }
				</span>

				{ /*
				   * Shown once there is something to show, or once someone starts typing. An always-on
				   * empty caption field under every image is a permanent invitation to fill in a field
				   * most images do not want.
				   */ }
				<RichText
					tagName="figcaption"
					className="jb-image__caption"
					value={ attributes.caption ?? '' }
					onChange={ ( next ) => setAttributes( { caption: next } ) }
					placeholder={ __( 'Add a caption…', 'jumpblocks' ) }
					allowedFormats={ [ 'core/bold', 'core/italic', 'core/link' ] }
					/*
					 * Enter moves on without splitting anything: half an image is meaningless, so a
					 * caption's "next" is a new block below the figure rather than a second picture.
					 */
					{ ...enterSplit( {
						name: metadata.name,
						clientId,
						attributes,
						insertBlocksAfter,
						identifier: 'caption',
						continues: 'after',
					} ) }
				/>
			</figure>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'image', imageIcon ),
	edit: Edit,
	save: fallbackSave( 'jumpblocks/image' ),
	deprecated: withFallback( metadata, deprecated ),
} );
