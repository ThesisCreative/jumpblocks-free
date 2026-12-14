/**
 * Navigation — one tree, two presentations.
 *
 * ## The canvas draws what the page draws, with one forced difference
 *
 * `render.php` emits `<nav class="jb-nav" data-jb-collapse … >` and so does this, written the same
 * way, because those gates are what `style.css` keys off. The one departure is the drawer: the
 * editor adds `is-editing`, which pins the list open and static. A canvas that hid the menu behind
 * a burger at the editor's own iframe width would be a canvas nobody could edit.
 *
 * ## Two inner-block sources, two components
 *
 * A navigation either holds its items itself or points at a `wp_navigation` post. Those need
 * different hooks — `useInnerBlocksProps` alone versus `useEntityBlockEditor` feeding it — and a
 * hook cannot be called conditionally, so the two live in two components with the choice made by
 * the parent. Core's navigation is arranged the same way and for the same reason.
 *
 * Editing a referenced menu edits **the menu**, not this page: the changes save to the
 * `wp_navigation` post and appear in every navigation pointing at it. That is the point of a saved
 * menu, and it is also the surprise, so the inspector says which one is in use.
 */

import { createBlock, registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	store as blockEditorStore,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { useEntityBlockEditor, store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { Spinner } from '@wordpress/components';
import { menu as menuIcon } from '@wordpress/icons';

import { useSplitLayout } from './splitLayout.js';

import { InspectorShell, StateSwitcher, toCss, resolve, resolveStateAt, setAt, useBreakpoint } from '@jumpblocks/controls';

/*
 * The stylesheet is imported, not merely declared.
 *
 * `block.json`'s `style` field names the *built* file; wp-scripts only emits CSS that JavaScript
 * imports, so a declared-but-unimported stylesheet compiles to nothing and the block renders
 * unstyled while every gate still passes. This project has shipped that bug three times.
 */
import './style.css';

import metadata from './block.json';
import deprecated from './deprecated/index.js';
import { collapsesInCanvas, useCanvasTray } from '../../shared/useCanvasTray.js';
import { navigationPanels } from './panels.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarAdd, ToolbarChoice, ToolbarGroup, addText, toolbarIcon } from '../../shared/toolbar/index.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { brandedCore } from '../../shared/icons.js';

const SCHEMA_VERSION = 2;

const ALLOWED = [ 'jumpblocks/nav-item' ];

const TEMPLATE = [
	[ 'jumpblocks/nav-item', { label: __( 'Home', 'jumpblocks' ), url: '/' } ],
	[ 'jumpblocks/nav-item', { label: __( 'About', 'jumpblocks' ) } ],
	[ 'jumpblocks/nav-item', { label: __( 'Contact', 'jumpblocks' ) } ],
];

/**
 * The custom properties the canvas sets, mirroring `render.php`'s style map.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} state      The interaction state being previewed.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
export function navigationStyle( attributes, state, breakpoint ) {
	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );

	// State-scoped values are read at the state being *edited*, so switching the track to Hover
	// shows the hover colors in the canvas rather than describing them in a sidebar.
	const atS = ( name ) => toCss( resolveStateAt( attributes[ name ], state, breakpoint ) );

	return {
		'--jb-nav-margin-block-start': at( 'marginBlockStart' ),
		'--jb-nav-margin-block-end': at( 'marginBlockEnd' ),

		'--jb-nav-gap': at( 'gap' ),
		'--jb-nav-justify': at( 'justifyContent' ),

		'--jb-nav-drawer-width': at( 'drawerWidth' ),
		'--jb-nav-drawer-bg': at( 'drawerBackground' ),
		'--jb-nav-drawer-item-color': atS( 'drawerItemColor' ),

		'--jb-nav-item-color': atS( 'itemColor' ),
		'--jb-nav-item-bg': atS( 'itemBackground' ),
		'--jb-nav-item-current-color': at( 'itemCurrentColor' ),
		'--jb-nav-item-current-bg': at( 'itemCurrentBackground' ),
		'--jb-nav-item-open-color': at( 'itemOpenColor' ),
		'--jb-nav-item-open-bg': at( 'itemOpenBackground' ),
		'--jb-nav-indicator-color': at( 'indicatorColor' ),
		'--jb-nav-indicator-height': at( 'indicatorHeight' ),
		'--jb-nav-separator-color': at( 'separatorColor' ),
		'--jb-nav-separator-width': at( 'separatorWidth' ),
		'--jb-nav-badge-color': at( 'badgeColor' ),
		'--jb-nav-badge-bg': at( 'badgeBackground' ),
		'--jb-nav-item-radius-ss': at( 'itemRadiusStartStart' ),
		'--jb-nav-item-radius-se': at( 'itemRadiusStartEnd' ),
		'--jb-nav-item-radius-ee': at( 'itemRadiusEndEnd' ),
		'--jb-nav-item-radius-es': at( 'itemRadiusEndStart' ),
		'--jb-nav-item-pad-bs': at( 'itemPaddingBlockStart' ),
		'--jb-nav-item-pad-be': at( 'itemPaddingBlockEnd' ),
		'--jb-nav-item-pad-is': at( 'itemPaddingInlineStart' ),
		'--jb-nav-item-pad-ie': at( 'itemPaddingInlineEnd' ),

		'--jb-nav-font-family': at( 'fontFamily' ),
		'--jb-nav-font-size': at( 'fontSize' ),
		'--jb-nav-font-weight': at( 'fontWeight' ),
		'--jb-nav-line-height': at( 'lineHeight' ),
		'--jb-nav-letter-spacing': at( 'letterSpacing' ),
		'--jb-nav-text-transform': at( 'textTransform' ),

		'--jb-nav-panel-bg': at( 'panelBackground' ),
		'--jb-nav-panel-color': at( 'panelTextColor' ),
		'--jb-nav-panel-border-color': at( 'panelBorderColor' ),
		'--jb-nav-panel-border-bs': at( 'panelBorderBlockStartWidth' ),
		'--jb-nav-panel-border-ie': at( 'panelBorderInlineEndWidth' ),
		'--jb-nav-panel-border-be': at( 'panelBorderBlockEndWidth' ),
		'--jb-nav-panel-border-is': at( 'panelBorderInlineStartWidth' ),
		'--jb-nav-panel-border-style': at( 'panelBorderStyle' ),
		'--jb-nav-panel-radius-ss': at( 'panelRadiusStartStart' ),
		'--jb-nav-panel-radius-se': at( 'panelRadiusStartEnd' ),
		'--jb-nav-panel-radius-ee': at( 'panelRadiusEndEnd' ),
		'--jb-nav-panel-radius-es': at( 'panelRadiusEndStart' ),
		'--jb-nav-panel-pad-bs': at( 'panelPaddingBlockStart' ),
		'--jb-nav-panel-pad-ie': at( 'panelPaddingInlineEnd' ),
		'--jb-nav-panel-pad-be': at( 'panelPaddingBlockEnd' ),
		'--jb-nav-panel-pad-is': at( 'panelPaddingInlineStart' ),

		'--jb-nav-panel-item-font-family': at( 'panelItemFontFamily' ),
		'--jb-nav-panel-item-font-size': at( 'panelItemFontSize' ),
		'--jb-nav-panel-item-font-weight': at( 'panelItemFontWeight' ),
		'--jb-nav-panel-item-line-height': at( 'panelItemLineHeight' ),
		'--jb-nav-panel-description-color': at( 'panelDescriptionColor' ),
		'--jb-nav-panel-description-size': at( 'panelDescriptionFontSize' ),
		'--jb-nav-panel-item-pad-bs': at( 'panelItemPaddingBlockStart' ),
		'--jb-nav-panel-item-pad-ie': at( 'panelItemPaddingInlineEnd' ),
		'--jb-nav-panel-item-pad-be': at( 'panelItemPaddingBlockEnd' ),
		'--jb-nav-panel-item-pad-is': at( 'panelItemPaddingInlineStart' ),
		'--jb-nav-panel-item-radius-ss': at( 'panelItemRadiusStartStart' ),
		'--jb-nav-panel-item-radius-se': at( 'panelItemRadiusStartEnd' ),
		'--jb-nav-panel-item-radius-ee': at( 'panelItemRadiusEndEnd' ),
		'--jb-nav-panel-item-radius-es': at( 'panelItemRadiusEndStart' ),
		'--jb-nav-panel-item-bg': at( 'panelItemBackground' ),
		'--jb-nav-panel-item-hover-bg': at( 'panelItemHoverBackground' ),
		'--jb-nav-panel-item-color': atS( 'panelItemColor' ),
		'--jb-nav-panel-shadow-x': at( 'panelShadowX' ),
		'--jb-nav-panel-shadow-y': at( 'panelShadowY' ),
		'--jb-nav-panel-shadow-blur': at( 'panelShadowBlur' ),
		'--jb-nav-panel-shadow-spread': at( 'panelShadowSpread' ),
		'--jb-nav-panel-shadow-color': at( 'panelShadowColor' ),
		'--jb-nav-panel-width': at( 'panelWidth' ),
	};
}

/** Attributes that turn a panel item into a box. Mirrors the list in `render.php`. */
const PANEL_ITEM_BOX = [
	'panelItemPaddingBlockStart',
	'panelItemPaddingInlineEnd',
	'panelItemPaddingBlockEnd',
	'panelItemPaddingInlineStart',
	'panelItemRadiusStartStart',
	'panelItemRadiusStartEnd',
	'panelItemRadiusEndEnd',
	'panelItemRadiusEndStart',
	'panelItemBackground',
	'panelItemHoverBackground',
];

/**
 * The `data-*` gates, identical in both contexts.
 *
 * @param {Object}           attributes       Block attributes.
 * @param {string|undefined} headerCollapseAt The enclosing header's collapse point, if any.
 * @return {Object} Data attributes.
 */
/**
 * Every value a header's `collapseAt` can hold.
 *
 * Read as "is there a header above me", not "which widths does it collapse at" — a header set to
 * `never` still owns the decision. Declared once because it was written out three times, and when
 * `fit` joined the header only one of the three knew: the menu decided no header was present, took
 * `mobile` for itself, and built its own drawer inside the header's. That is the two-burger bug
 * ADR-060 exists to prevent, reintroduced by a list that was copied rather than shared.
 */
const IN_HEADER = [ 'never', 'tablet', 'mobile', 'fit', 'always' ];

export function navigationGates( attributes, headerCollapseAt ) {
	/*
	 * `inherit` means the header owns the reflow — see `render.php` for the two-burger bug that
	 * made it the default. Resolved identically in both contexts, because a canvas that collapsed
	 * when the page did not would be the parity defect this project keeps finding.
	 */
	let collapse = attributes.collapseAt ?? 'inherit';

	if ( 'inherit' === collapse ) {
		collapse = IN_HEADER.includes( headerCollapseAt ) ? 'never' : 'mobile';
	}

	return {
		'data-jb-collapse': [ 'never', 'tablet', 'mobile', 'fit' ].includes( collapse ) ? collapse : 'mobile',
		'data-jb-side': 'left' === attributes.drawerSide ? 'left' : 'right',
		'data-jb-open': 'hover' === attributes.submenuOpenOn ? 'hover' : 'click',

		/*
		 * Emitted here too, and it was not.
		 *
		 * `render.php` has written this since `nestedPanels` shipped and the editor never did, so in
		 * the canvas neither `[ data-jb-nested='inline' ]` nor `[ data-jb-nested='flyout' ]` matched
		 * anything. A third level fell through to the generic panel rule and drew a floating card
		 * over its parent's siblings, while the page expanded it in place and pushed them down.
		 *
		 * The docblock above this function has said "identical in both contexts" the whole time. A
		 * gate on one surface and not the other is this project's most repeated defect, and the
		 * parity check in `navigation.spec.js` now compares the two sets rather than trusting the
		 * sentence.
		 */
		'data-jb-nested': 'inline' === attributes.nestedPanels ? 'inline' : 'flyout',

		// Validated against the list, like the page does: a value that matches no rule is a setting
		// that looks stored and does nothing.
		'data-submenu-motion': [ 'fade', 'slide', 'zoom' ].includes( attributes.submenuMotion )
			? attributes.submenuMotion
			: 'none',

		// The three gates `render.php` adds (2026-11-14), each present only when it applies.
		'data-jb-panel-items': PANEL_ITEM_BOX.some(
			( name ) => undefined !== attributes[ name ] && '' !== attributes[ name ],
		)
			? ''
			: undefined,
		'data-jb-panel-description': attributes.panelDescriptionColor ? '' : undefined,
		// Panel and drawer link colors (client pilot), as `render.php` writes them.
		'data-jb-panel-item-color': attributes.panelItemColor ? '' : undefined,
		'data-jb-drawer-item-color': attributes.drawerItemColor ? '' : undefined,
		'data-jb-drawer-submenus': 'expanded' === attributes.drawerSubmenus ? 'expanded' : undefined,
		// Where the separator draws (F58), as `render.php` writes it.
		'data-jb-separators': [ 'bar', 'drawer' ].includes( attributes.separatorScope )
			? attributes.separatorScope
			: undefined,
		'data-jb-draw-icons': attributes.drawerIconsDraw ? '' : undefined,
	};
}

/**
 * Items stored in this block, saved with the page.
 *
 * @param {Object} props           Component props.
 * @param {Object} props.listProps Props for the `<ul>`.
 * @return {Element} The list.
 */
function OwnItems( { listProps } ) {
	const innerBlocksProps = useInnerBlocksProps( listProps, {
		allowedBlocks: ALLOWED,
		template: TEMPLATE,
		templateLock: false,
		orientation: 'horizontal',
	} );

	return <ul { ...innerBlocksProps } />;
}

/**
 * Items stored in a `wp_navigation` post, saved with the menu.
 *
 * `useEntityBlockEditor` gives the controlled-inner-blocks triple that `useInnerBlocksProps`
 * accepts directly, so editing here writes to the menu entity and the page's own content is
 * untouched. The save is the editor's ordinary multi-entity save; nothing here writes on its own.
 *
 * @param {Object} props           Component props.
 * @param {number} props.id        The menu's post id.
 * @param {Object} props.listProps Props for the `<ul>`.
 * @return {Element} The list.
 */
function MenuItems( { id, listProps } ) {
	const [ blocks, onInput, onChange ] = useEntityBlockEditor( 'postType', 'wp_navigation', { id } );

	/*
	 * `blocks` is `[]` both while the entity is loading and when the menu is genuinely empty, and
	 * those need different screens — one says wait, the other says there is nothing here. The
	 * resolution status is what tells them apart; without it the empty message flashes on every
	 * load, which reads as the menu having been lost.
	 */
	const loading = useSelect(
		( select ) =>
			! select( coreStore ).hasFinishedResolution( 'getEntityRecord', [
				'postType',
				'wp_navigation',
				id,
			] ),
		[ id ],
	);

	const innerBlocksProps = useInnerBlocksProps( listProps, {
		value: blocks,
		onInput,
		onChange,
		allowedBlocks: ALLOWED,
		templateLock: false,
		orientation: 'horizontal',
		// No `template`. A saved menu that is genuinely empty must stay empty — seeding it with
		// Home/About/Contact would write three items into somebody else's menu as a side effect
		// of opening a page that happens to show it.
	} );

	if ( loading ) {
		return (
			<div className="jb-nav__loading">
				<Spinner />
			</div>
		);
	}

	return <ul { ...innerBlocksProps } />;
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @param {Object}   props.context       Block context — the enclosing header's collapse point.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId, context } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const [ state, setState ] = useState( 'default' );
	// Destructured: `useBreakpoint()` returns `[ breakpoint, setBreakpoint ]`, and assigning the
	// pair made every responsive value on this block resolve against an array — so it returned
	// undefined and the canvas drew nothing, while the page was correct all along.
	const [ breakpoint ] = useBreakpoint();
	const themeColors = usePaletteColors();
	const { insertBlock } = useDispatch( blockEditorStore );

	const gates = navigationGates( attributes, context?.[ 'jumpblocks/headerCollapseAt' ] );

	/*
	 * Only a menu that owns its own drawer sets the property.
	 *
	 * `never` means an enclosing header owns the reflow (ADR-060), and the header sets
	 * `--jb-header-collapsed` — from which the derived rule further up this stylesheet already gives
	 * this menu its `--jb-nav-collapsed`. Setting it here as well would be a second answer to a
	 * question already answered, and the one that wins would depend on which block re-rendered last.
	 */
	const ownsDrawer = 'never' !== gates[ 'data-jb-collapse' ];
	const collapsed = ownsDrawer && collapsesInCanvas( gates[ 'data-jb-collapse' ], breakpoint );
	const [ trayOpen, toggleTray ] = useCanvasTray( { clientId, breakpoint, collapsed } );

	const blockProps = useBlockProps( {
		className: [ 'jb-nav', 'is-editing', collapsed && trayOpen ? 'is-open' : '' ]
			.filter( Boolean )
			.join( ' ' ),
		style: {
			...navigationStyle( attributes, state, breakpoint ),
			/*
			 * Both branches, so the selected viewport beats the iframe's width in each direction —
			 * see `header/index.js` for the Desktop-on-a-laptop case that makes `0` matter. Only
			 * when this menu owns the drawer: inside a header, `never` leaves the property to the
			 * derived rule, and writing `0` here would cancel the header's own collapse.
			 */
			...( ownsDrawer ? { '--jb-nav-collapsed': collapsed ? '1' : '0' } : {} ),
		},
		...gates,
	} );

	// Split around a centered logo (2026-11-23): one editable list, placed to match the page's halves.
	const split = 'center' === context?.[ 'jumpblocks/headerLogoPosition' ] && !! context?.[ 'jumpblocks/headerSplitMenu' ];
	const splitAfter = Number( context?.[ 'jumpblocks/headerSplitAfter' ] ?? 0 );
	const splitRef = useSplitLayout( split, splitAfter );
	const listProps = { className: 'jb-nav__list', ref: splitRef, ...( split ? { 'data-jb-split-at': String( splitAfter ) } : {} ) };

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Justify', 'jumpblocks' ) }
						responsive
						value={ resolve( attributes.justifyContent, breakpoint ) }
						fallback="flex-start"
						onChange={ ( next ) => setAttributes( { justifyContent: setAt( attributes.justifyContent, breakpoint, next ) } ) }
						options={ [
							{ value: 'flex-start', label: __( 'Left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
							{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
							{ value: 'flex-end', label: __( 'Right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
							{ value: 'space-between', label: __( 'Spread', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignSpread' ) },
						] }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarAdd
						label={ __( 'Add menu item', 'jumpblocks' ) }
						text={ addText( __( 'Item', 'jumpblocks' ) ) }
						// Appends to this block's list; with a `ref` that list is the menu entity's.
						onClick={ () => insertBlock( createBlock( 'jumpblocks/nav-item', { label: '' } ), undefined, clientId, true ) }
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
					panels={ navigationPanels( {
						state,
						themeColors,
						inHeader: IN_HEADER.includes( context?.[ 'jumpblocks/headerCollapseAt' ] ),
					} ) }
					defaultTab="layout"
					scope={ {
						tab: 'styles',
						strip: (
							<StateSwitcher
								value={ state }
								onChange={ setState }
								// Initial · Hover · Active (QA 2026-11-20): Active is the current page and an open parent.
								states={ [ 'default', 'hover', 'active' ] }
								attributes={ attributes }
								label={ __( 'State', 'jumpblocks' ) }
							/>
						),
					} }
				/>
			</InspectorControls>

			<nav { ...blockProps }>
				{ /*
				 * The toggle, and in the canvas it works.
				 *
				 * It was decorative — `aria-hidden`, out of the tab order — because the canvas never
				 * collapsed and a control for a drawer that cannot exist is noise. Now that the
				 * canvas collapses from the selected viewport, the burger is how a designer opens
				 * and shuts the tray, which is the same thing it means on the page.
				 *
				 * The stylesheet still decides whether it is drawn at all: `display: none` until the
				 * style query turns it on, and never at all inside a header's tray, where the header
				 * owns the one burger.
				 */ }
				<button
					className="jb-nav__toggle"
					type="button"
					aria-expanded={ trayOpen }
					onClick={ toggleTray }
				>
					<span className="jb-nav__toggle-bar" aria-hidden="true" />
					<span className="screen-reader-text">
						{ trayOpen
							? __( 'Close the drawer preview', 'jumpblocks' )
							: __( 'Open the drawer preview', 'jumpblocks' ) }
					</span>
				</button>

				{ attributes.ref ? (
					<MenuItems id={ attributes.ref } listProps={ listProps } />
				) : (
					<OwnItems listProps={ listProps } />
				) }
			</nav>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'navigation', menuIcon ),
	edit: Edit,
	deprecated,
	/*
	 * `InnerBlocks.Content`, not `null`.
	 *
	 * The block is dynamic, so it is tempting to save nothing — but the *children* are stored in
	 * the parent's serialized markup, and a `null` save drops them. Every other block here that
	 * holds children does the same thing for the same reason.
	 *
	 * With a `ref` set there are no children to save: the controlled inner blocks belong to the
	 * menu entity, and `InnerBlocks.Content` correctly writes nothing. Both cases are this one
	 * line.
	 */
	save: () => <InnerBlocks.Content />,
} );
