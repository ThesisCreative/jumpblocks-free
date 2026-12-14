/**
 * The drawer — what moves aside when the header collapses.
 *
 * ## In the canvas it is not a drawer
 *
 * `display: contents` on the front end at full width, and the same in the editor at every width.
 * The canvas is not the place to discover that half your header is behind a burger: a designer
 * needs to see and select everything, and the collapsed presentation is what the viewport switcher
 * and the front end are for.
 *
 * So this is, in the canvas, an invisible grouping whose children lay out as if it were not there.
 * Its presence shows up in the list view, which is exactly where a structural block should be
 * visible and nowhere else.
 *
 * ## Its two values apply only while it *is* a drawer
 *
 * At full width it draws no box, so it has no gap of its own and nothing to align — the header's
 * bar owns both. The inspector says so rather than leaving a designer to discover that two controls
 * do nothing at the width they are looking at.
 */

import { createBlock, registerBlockType } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	store as blockEditorStore,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { drawerLeft, drawerRight, menu as menuIcon, moreHorizontal } from '@wordpress/icons';

import { InspectorShell, resolve, toCss, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import { drawerPanels } from './panels.js';

/**
 * The custom properties the canvas sets, mirroring `render.php`'s style map.
 *
 * This block set **none** before today — `useBlockProps` was given a class and nothing else — so the
 * gap and the alignment reached the page and never the canvas. Two settings that worked on a
 * published site and did nothing in the editor, which is Principle 5's failure mode and exactly what
 * `style-parity.spec.js` exists to catch for the blocks it covers.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
export function drawerStyle( attributes, breakpoint ) {
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	attributes = resolveBorders( attributes, [ '' ] );

	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );

	return {
		'--jb-drawer-gap': at( 'gap' ),
		'--jb-drawer-justify': at( 'justifyContent' ),
		'--jb-drawer-width': at( 'width' ),
		'--jb-drawer-max-width': at( 'maxWidth' ),
		'--jb-drawer-offset': at( 'offset' ),
		'--jb-drawer-bg': at( 'background' ),
		// The panel's text color, as render.php writes it (disco-adv drawer-02).
		'--jb-drawer-text': at( 'textColor' ),

		/*
		 * `scrimColor` is not here: the scrim is a pseudo-element on the **header**, so the property
		 * has to be written there. It was written here until 2026-09-25, where nothing could read it.
		 * `shared/useDrawerSettings.js` has the whole story.
		 */

		'--jb-drawer-gradient-angle': at( 'backgroundGradientAngle' ),
		'--jb-drawer-gradient-from': at( 'backgroundGradientFrom' ),
		'--jb-drawer-gradient-to': at( 'backgroundGradientTo' ),
		'--jb-drawer-bg-size': at( 'backgroundSize' ),
		'--jb-drawer-bg-repeat': at( 'backgroundRepeat' ),
		'--jb-drawer-bg-x': at( 'backgroundPositionX' ),
		'--jb-drawer-bg-y': at( 'backgroundPositionY' ),

		/*
		 * The image, as a `url()` built from what the media picker stored.
		 *
		 * The canvas is the one place a stored **URL** is used: the page resolves the attachment *id*
		 * through `Styles\Background::image()`, because a URL is a composite value the style pipeline
		 * cannot allow-list by shape. Here it is going into an inline style on an element the editor
		 * already trusts, and the alternative is a preview that stays blank until the post is saved.
		 */
		'--jb-drawer-image':
			'image' === attributes.backgroundType && attributes.backgroundImageUrl
				? `url( "${ attributes.backgroundImageUrl.replace( /["\\]/g, '' ) }" )`
				: undefined,

		'--jb-drawer-overlay-color': at( 'overlayColor' ),
		'--jb-drawer-overlay-angle': at( 'overlayGradientAngle' ),
		'--jb-drawer-overlay-from': at( 'overlayGradientFrom' ),
		'--jb-drawer-overlay-to': at( 'overlayGradientTo' ),
		'--jb-drawer-overlay-opacity': at( 'overlayOpacity' ),
		'--jb-drawer-overlay-blend': at( 'overlayBlend' ),

		'--jb-drawer-shadow-x': at( 'shadowX' ),
		'--jb-drawer-shadow-y': at( 'shadowY' ),
		'--jb-drawer-shadow-blur': at( 'shadowBlur' ),
		'--jb-drawer-shadow-spread': at( 'shadowSpread' ),
		'--jb-drawer-shadow-color': at( 'shadowColor' ),

		'--jb-drawer-ease': at( 'transitionEasing' ),
		'--jb-drawer-speed': Number.isFinite( Number( attributes.transitionSpeed ) )
			? `${ Number( attributes.transitionSpeed ) }ms`
			: undefined,

		'--jb-drawer-radius-ss': at( 'radiusStartStart' ),
		'--jb-drawer-radius-se': at( 'radiusStartEnd' ),
		'--jb-drawer-radius-ee': at( 'radiusEndEnd' ),
		'--jb-drawer-radius-es': at( 'radiusEndStart' ),

		'--jb-drawer-border-bs': at( 'borderBlockStartWidth' ),
		'--jb-drawer-border-ie': at( 'borderInlineEndWidth' ),
		'--jb-drawer-border-be': at( 'borderBlockEndWidth' ),
		'--jb-drawer-border-is': at( 'borderInlineStartWidth' ),
		'--jb-drawer-border-style': at( 'borderStyle' ),
		'--jb-drawer-border-color': at( 'borderColor' ),
		'--jb-drawer-border-bs-color': at( 'borderBlockStartColor' ),
		'--jb-drawer-border-ie-color': at( 'borderInlineEndColor' ),
		'--jb-drawer-border-be-color': at( 'borderBlockEndColor' ),
		'--jb-drawer-border-is-color': at( 'borderInlineStartColor' ),
		'--jb-drawer-border-bs-style': at( 'borderBlockStartStyle' ),
		'--jb-drawer-border-ie-style': at( 'borderInlineEndStyle' ),
		'--jb-drawer-border-be-style': at( 'borderBlockEndStyle' ),
		'--jb-drawer-border-is-style': at( 'borderInlineStartStyle' ),
	};
}

/**
 * The `data-*` gates, identical in both contexts.
 *
 * `side` and `scrim` fall back to the header's own values through block context, because a page
 * saved before these settings moved still has them on the header — see `render.php` for why PHP
 * cannot carry them down at render and this can.
 *
 * @param {Object} attributes Block attributes.
 * @param {Object} context    Block context from the header.
 * @return {Object} Data attributes.
 */
export function drawerGates( attributes, context = {} ) {
	const inherited = ( own, from ) =>
		undefined === attributes[ own ] || null === attributes[ own ]
			? context[ from ]
			: attributes[ own ];

	const side = inherited( 'side', 'jumpblocks/headerDrawerSide' );
	const allowed = ( value, list ) => ( list.includes( value ) ? value : list[ 0 ] );

	const gates = {
		'data-jb-side': allowed( side, [ 'right', 'left', 'top' ] ),
		'data-jb-width': allowed( attributes.widthMode, [ 'custom', 'full', 'auto' ] ),
		'data-jb-transition': allowed( attributes.transitionType, [ 'slide', 'fade', 'slide-fade', 'reveal' ] ),
		'data-jb-bg': allowed( attributes.backgroundType, [ 'color', 'gradient', 'image' ] ),
	};

	if ( 'gradient' === attributes.backgroundType && 'radial' === attributes.backgroundGradientType ) {
		gates[ 'data-jb-gradient' ] = 'radial';
	}

	if ( false === ( attributes.coversHeader ?? true ) ) {
		gates[ 'data-jb-covers' ] = 'no';
	}

	if ( false !== inherited( 'scrim', 'jumpblocks/headerDrawerScrim' ) ) {
		gates[ 'data-jb-scrim' ] = '1';
	}

	if ( Number( attributes.blurStrength ) > 0 ) {
		gates[ 'data-jb-blur' ] = '1';
	}

	if ( [ 'color', 'gradient' ].includes( attributes.overlayType ) ) {
		gates[ 'data-jb-overlay' ] = attributes.overlayType;
	}

	return gates;
}
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, toolbarIcon } from '../../shared/toolbar/index.js';
import { triggerGate } from '../../shared/triggers.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { resolveBorders } from '../../shared/borderSides.js';
import { brandedCore } from '../../shared/icons.js';

const SCHEMA_VERSION = 1;

/** The opt-in child that is always in the tray (ADR-120). */
const EXTRAS = 'jumpblocks/header-drawer-extras';

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @param {Object}   props.context       Block context from the enclosing header.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId, context } ) {
	// The open button's state the panel is editing (QA 2026-11-20).
	const [ buttonState, setButtonState ] = useState( 'default' );
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	// Destructured: `useBreakpoint()` returns `[ breakpoint, setBreakpoint ]`, and assigning the pair
	// makes every responsive value resolve against an array — the mistake this block's neighbours
	// each made once.
	const [ breakpoint ] = useBreakpoint();
	const themeColors = usePaletteColors();

	/*
	 * Drawer extras (ADR-120), switched from this block's settings rather than the inserter. Always
	 * the last child, so the tray reads in the order the page does: what moved in, then the extras.
	 */
	const { extrasId, childCount } = useSelect(
		( select ) => {
			const children = select( blockEditorStore ).getBlocks( clientId );
			return {
				extrasId: children.find( ( block ) => EXTRAS === block.name )?.clientId ?? null,
				childCount: children.length,
			};
		},
		[ clientId ],
	);
	const { insertBlock, removeBlock } = useDispatch( blockEditorStore );
	const extras = {
		on: null !== extrasId,
		set: ( next ) => {
			if ( next && ! extrasId ) {
				insertBlock(
					createBlock( EXTRAS, {}, [
						createBlock( 'jumpblocks/navigation', { label: __( 'More', 'jumpblocks' ) } ),
					] ),
					childCount,
					clientId,
					false,
				);
			} else if ( ! next && extrasId ) {
				removeBlock( extrasId, false );
			}
		},
	};

	const blockProps = useBlockProps( {
		className: 'jb-header__drawer',
		style: drawerStyle( attributes, breakpoint ),
		...drawerGates( attributes, context ),
	} );

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		// Anything a header can hold. The drawer is a position, not a category.
		templateLock: false,
		orientation: 'horizontal',
		renderAppender: InnerBlocks.ButtonBlockAppender,
	} );

	// The toolbar offers four of the sidebar's designs and two of its sides; any other value keeps a
	// fixed toggle icon rather than showing one it is not.
	const trigger = triggerGate( attributes.triggerStyle );
	const side = drawerGates( attributes, context )[ 'data-jb-side' ];
	const triggerOptions = [
		{ value: 'hamburger', label: __( 'Hamburger', 'jumpblocks' ), icon: menuIcon },
		{ value: 'ellipses', label: __( 'Ellipses', 'jumpblocks' ), icon: moreHorizontal },
		{ value: 'diagonal', label: __( 'Diagonal', 'jumpblocks' ), icon: toolbarIcon( 'diagonal' ) },
		{ value: 'plus', label: __( 'Plus', 'jumpblocks' ), icon: toolbarIcon( 'kit:plus' ) },
	];
	const sideOptions = [
		{ value: 'left', label: __( 'Left', 'jumpblocks' ), icon: drawerLeft },
		{ value: 'right', label: __( 'Right', 'jumpblocks' ), icon: drawerRight },
	];

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Trigger icon', 'jumpblocks' ) }
						value={ trigger }
						icon={ triggerOptions.some( ( o ) => o.value === trigger ) ? undefined : menuIcon }
						onChange={ ( triggerStyle ) => setAttributes( { triggerStyle } ) }
						options={ triggerOptions }
					/>
					<ToolbarChoice
						label={ __( 'Opens from', 'jumpblocks' ) }
						value={ side }
						icon={ sideOptions.some( ( o ) => o.value === side ) ? undefined : drawerRight }
						onChange={ ( next ) => setAttributes( { side: next } ) }
						options={ sideOptions }
					/>
				</ToolbarGroup>
				<StyleClipboardMenu
					blockName={ metadata.name }
					blockTitle={ metadata.title }
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</BlockControls>

			<InspectorControls>
				<InspectorShell
					// The header names the block from it (breadcrumb, icon, title).
					clientId={ clientId }
					attributes={ attributes }
					setAttributes={ setAttributes }
					panels={ drawerPanels( { themeColors, extras, buttonState, setButtonState } ) }
					defaultTab="layout"
				/>
			</InspectorControls>

			<div { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'header-drawer', menuIcon ),
	edit: Edit,
	save: () => <InnerBlocks.Content />,
	__experimentalLabel: () => __( 'Drawer', 'jumpblocks' ),
} );
