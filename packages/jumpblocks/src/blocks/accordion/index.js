/**
 * Accordion+ — panes that open and close. ADR-031.
 *
 * ## The browser is the runtime
 *
 * This block was picked to prove Locked Decision 3's conditionally-enqueued JS runtime and proved
 * instead that it does not need one. `<details name>` is an exclusive accordion natively;
 * `interpolate-size` and `::details-content` animate the open; the keyboard and the ARIA come with
 * the element. Measured in Chromium 151 before a line was written. There is no `runtime/` file here
 * and nothing is enqueued.
 *
 * ## The canvas draws what the page draws, with one forced difference
 *
 * `render.php` emits `<div class="jb-accordion" data-icon … >` and so does this, written the same
 * way, because those gates are what `style.css` keys off. The one departure is in the *pane*: the
 * editor holds every pane open so its inner blocks stay reachable. See `accordion-pane/index.js`.
 */

import { createBlock, registerBlockType } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useState } from '@wordpress/element';
import { chevronDown } from '@wordpress/icons';

import { InspectorShell, StateSwitcher, toCss, resolve, resolveStateAt, useBreakpoint } from '@jumpblocks/controls';

/*
 * The stylesheet is imported, not merely declared.
 *
 * `block.json`'s `style` field names the *built* file; wp-scripts only emits CSS that JavaScript
 * imports, so a declared-but-unimported stylesheet compiles to nothing and the block renders
 * unstyled while every gate still passes. This project has now shipped that bug three times — twice
 * before, and once here, where the accordion ran with no styles at all through a full spec suite
 * because its behavior comes from the browser and its values come from the instance rule.
 */
import './style.css';

import metadata from './block.json';
import deprecated from './deprecated/index.js';
import { accordionPanels } from './panels.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarAdd, ToolbarChoice, ToolbarGroup, ToolbarSwitch, addText, toolbarIcon } from '../../shared/toolbar/index.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { resolveBorders } from '../../shared/borderSides.js';
import { brandedCore } from '../../shared/icons.js';

const SCHEMA_VERSION = 3;

/**
 * The custom properties the canvas sets, mirroring `render.php`'s style map.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} state      The interaction state being previewed.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
export function accordionStyle( attributes, state, breakpoint ) {
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	attributes = resolveBorders( attributes, [ 'title', 'content' ] );

	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );

	/*
	 * State-scoped values are read at the state being *edited*, so switching the track to Hover
	 * shows the hover colors in the canvas rather than describing them in a sidebar. Same as the
	 * Button+.
	 */
	const atS = ( name ) => toCss( resolveStateAt( attributes[ name ], state, breakpoint ) );

	return {
		'--jb-acc-max-width': at( 'maxWidth' ),
		'--jb-acc-column-gap': at( 'columnGap' ),
		'--jb-acc-pane-gap': at( 'paneGap' ),
		'--jb-acc-content-min-height': at( 'contentMinHeight' ),

		'--jb-acc-margin-block-start': at( 'marginBlockStart' ),
		'--jb-acc-margin-block-end': at( 'marginBlockEnd' ),
		'--jb-acc-margin-inline-start': at( 'marginInlineStart' ),
		'--jb-acc-margin-inline-end': at( 'marginInlineEnd' ),

		'--jb-acc-title-color': atS( 'titleColor' ),
		'--jb-acc-title-bg': atS( 'titleBackground' ),
		'--jb-acc-icon-color': atS( 'iconColor' ),
		'--jb-acc-title-border-color': atS( 'titleBorderColor' ),
		'--jb-acc-title-border-bs': atS( 'titleBorderBlockStartWidth' ),
		'--jb-acc-title-border-ie': atS( 'titleBorderInlineEndWidth' ),
		'--jb-acc-title-border-be': atS( 'titleBorderBlockEndWidth' ),
		'--jb-acc-title-border-is': atS( 'titleBorderInlineStartWidth' ),
		'--jb-acc-title-border-style': atS( 'titleBorderStyle' ),
		'--jb-acc-title-border-bs-color': atS( 'titleBorderBlockStartColor' ),
		'--jb-acc-title-border-ie-color': atS( 'titleBorderInlineEndColor' ),
		'--jb-acc-title-border-be-color': atS( 'titleBorderBlockEndColor' ),
		'--jb-acc-title-border-is-color': atS( 'titleBorderInlineStartColor' ),
		'--jb-acc-title-border-bs-style': atS( 'titleBorderBlockStartStyle' ),
		'--jb-acc-title-border-ie-style': atS( 'titleBorderInlineEndStyle' ),
		'--jb-acc-title-border-be-style': atS( 'titleBorderBlockEndStyle' ),
		'--jb-acc-title-border-is-style': atS( 'titleBorderInlineStartStyle' ),
		'--jb-acc-title-radius-ss': at( 'titleRadiusStartStart' ),
		'--jb-acc-title-radius-se': at( 'titleRadiusStartEnd' ),
		'--jb-acc-title-radius-es': at( 'titleRadiusEndStart' ),
		'--jb-acc-title-radius-ee': at( 'titleRadiusEndEnd' ),

		'--jb-acc-title-font-family': at( 'titleFontFamily' ),
		'--jb-acc-title-font-size': at( 'titleFontSize' ),
		'--jb-acc-title-font-weight': at( 'titleFontWeight' ),
		'--jb-acc-title-line-height': at( 'titleLineHeight' ),
		'--jb-acc-title-letter-spacing': at( 'titleLetterSpacing' ),
		'--jb-acc-title-text-transform': at( 'titleTextTransform' ),

		'--jb-acc-title-pad-bs': at( 'titlePaddingBlockStart' ),
		'--jb-acc-title-pad-be': at( 'titlePaddingBlockEnd' ),
		'--jb-acc-title-pad-is': at( 'titlePaddingInlineStart' ),
		'--jb-acc-title-pad-ie': at( 'titlePaddingInlineEnd' ),

		'--jb-acc-icon-size': at( 'iconSize' ),
		'--jb-acc-icon-gap': at( 'iconGap' ),

		'--jb-acc-content-color': at( 'contentColor' ),
		'--jb-acc-content-link-color': at( 'contentLinkColor' ),
		'--jb-acc-content-bg': at( 'contentBackground' ),
		'--jb-acc-content-border-color': at( 'contentBorderColor' ),
		'--jb-acc-content-border-bs': at( 'contentBorderBlockStartWidth' ),
		'--jb-acc-content-border-ie': at( 'contentBorderInlineEndWidth' ),
		'--jb-acc-content-border-be': at( 'contentBorderBlockEndWidth' ),
		'--jb-acc-content-border-is': at( 'contentBorderInlineStartWidth' ),
		'--jb-acc-content-border-style': at( 'contentBorderStyle' ),
		'--jb-acc-content-border-bs-color': at( 'contentBorderBlockStartColor' ),
		'--jb-acc-content-border-ie-color': at( 'contentBorderInlineEndColor' ),
		'--jb-acc-content-border-be-color': at( 'contentBorderBlockEndColor' ),
		'--jb-acc-content-border-is-color': at( 'contentBorderInlineStartColor' ),
		'--jb-acc-content-border-bs-style': at( 'contentBorderBlockStartStyle' ),
		'--jb-acc-content-border-ie-style': at( 'contentBorderInlineEndStyle' ),
		'--jb-acc-content-border-be-style': at( 'contentBorderBlockEndStyle' ),
		'--jb-acc-content-border-is-style': at( 'contentBorderInlineStartStyle' ),
		'--jb-acc-content-radius-ss': at( 'contentRadiusStartStart' ),
		'--jb-acc-content-radius-se': at( 'contentRadiusStartEnd' ),
		'--jb-acc-content-radius-es': at( 'contentRadiusEndStart' ),
		'--jb-acc-content-radius-ee': at( 'contentRadiusEndEnd' ),
		'--jb-acc-content-pad-bs': at( 'contentPaddingBlockStart' ),
		'--jb-acc-content-pad-be': at( 'contentPaddingBlockEnd' ),
		'--jb-acc-content-pad-is': at( 'contentPaddingInlineStart' ),
		'--jb-acc-content-pad-ie': at( 'contentPaddingInlineEnd' ),
	};
}

/**
 * The `data-*` gates, identical in both contexts.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Data attributes.
 */
export function accordionGates( attributes, breakpoint ) {
	const columns = Number( resolve( attributes.columns, breakpoint ) ?? 1 );
	const gates = { 'data-icon': attributes.iconStyle ?? 'chevron' };

	if ( 'start' === ( attributes.iconSide ?? 'end' ) ) {
		gates[ 'data-icon-side' ] = 'start';
	}

	if ( columns > 1 ) {
		gates[ 'data-columns' ] = String( Math.min( 3, columns ) );
		// F67, as `render.php` writes them.
		if ( 'down' === attributes.columnFlow ) {
			gates[ 'data-flow' ] = 'down';
		}
		if ( attributes.columnTopRule ) {
			gates[ 'data-column-rule' ] = '';
		}
	}

	return gates;
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const [ state, setState ] = useState( 'default' );
	// Destructured: `useBreakpoint()` returns `[ breakpoint, setBreakpoint ]`, and assigning the
	// pair made every responsive value on this block resolve against an array — so it returned
	// undefined and the canvas drew nothing, while the page was correct all along.
	const [ breakpoint ] = useBreakpoint();
	const themeColors = usePaletteColors();
	const { insertBlock } = useDispatch( blockEditorStore );

	// Rows per column for the canvas's down-then-across grid (F67); the page groups by wrapper.
	const paneCount = useSelect( ( select ) => select( 'core/block-editor' ).getBlockCount( clientId ), [ clientId ] );
	const columnCount = Math.min( 3, Math.max( 1, Number( resolve( attributes.columns, breakpoint ) ?? 1 ) ) );

	const blockProps = useBlockProps( {
		className: 'jb-accordion',
		style: {
			...accordionStyle( attributes, state, breakpoint ),
			'--jb-acc-rows': 'down' === attributes.columnFlow ? Math.ceil( paneCount / columnCount ) : undefined,
		},
		...accordionGates( attributes, breakpoint ),
		'data-rows': 'down' === attributes.columnFlow ? String( Math.ceil( paneCount / columnCount ) ) : undefined,
	} );

	/*
	 * `useInnerBlocksProps`, never `<InnerBlocks>` as a child. A wrapper `<div>` between the
	 * accordion and its panes would break the grid that lays columns out — the exact bug List+
	 * shipped for an afternoon, where the editor showed one column and the page showed four.
	 */
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		allowedBlocks: [ 'jumpblocks/accordion-pane' ],
		template: [
			[ 'jumpblocks/accordion-pane', { title: '' } ],
			[ 'jumpblocks/accordion-pane', { title: '' } ],
		],
		templateLock: false,
	} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Expand icon', 'jumpblocks' ) }
						value={ attributes.iconStyle }
						fallback="chevron"
						onChange={ ( iconStyle ) => setAttributes( { iconStyle } ) }
						options={ [
							{ value: 'chevron', label: __( 'Chevron', 'jumpblocks' ), icon: toolbarIcon( 'kit:chevronDown' ) },
							{ value: 'plus', label: __( 'Plus and minus', 'jumpblocks' ), icon: toolbarIcon( 'kit:plus' ) },
							{ value: 'arrow', label: __( 'Arrow', 'jumpblocks' ), icon: toolbarIcon( 'kit:arrowRight' ) },
							{ value: 'none', label: __( 'None', 'jumpblocks' ), icon: toolbarIcon( 'kit:dash' ) },
						] }
					/>
					<ToolbarSwitch
						label={ __( 'One open at a time', 'jumpblocks' ) }
						icon={ toolbarIcon( 'oneOpen' ) }
						checked={ !! attributes.exclusive }
						onChange={ ( exclusive ) => setAttributes( { exclusive } ) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarAdd
						label={ __( 'Add pane', 'jumpblocks' ) }
						text={ addText( __( 'Pane', 'jumpblocks' ) ) }
						// The template's pane; the pane's own template gives it a text block.
						onClick={ () => insertBlock( createBlock( 'jumpblocks/accordion-pane', { title: '' } ), undefined, clientId ) }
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
					attributes={ attributes }
					setAttributes={ setAttributes }
					panels={ accordionPanels( { state, clientId, themeColors } ) }
					defaultTab="layout"
					scope={ {
						tab: 'styles',
						strip: (
							<StateSwitcher
								value={ state }
								onChange={ setState }
								// Initial · Hover · Opened (QA 2026-11-20): an open pane's title, not focus.
								states={ [ 'default', 'hover', 'active' ] }
								labels={ { active: __( 'Opened', 'jumpblocks' ) } }
								attributes={ attributes }
								label={ __( 'State', 'jumpblocks' ) }
							/>
						),
					} }
				/>
			</InspectorControls>

			<div { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'accordion', chevronDown ),
	edit: Edit,
	/*
	 * `InnerBlocks.Content`, not `null`.
	 *
	 * The block is dynamic, so it was tempting to save nothing — but the *children* are stored in
	 * the parent's serialized markup, and a `null` save drops them. Measured: an accordion built in
	 * the editor and published came back as `<div class="jb-accordion"></div>` with every pane gone.
	 * Every other block here that holds children does the same thing for the same reason.
	 */
	save: () => <InnerBlocks.Content />,
	deprecated,
} );
