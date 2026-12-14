/**
 * Tabs+ — tabbed sections. ADR-038.
 *
 * ## The browser is the runtime, again
 *
 * `docs/block-priority.md` nominated tabs as the block that would finally exercise Locked
 * Decision 3's conditionally-enqueued runtime, after the accordion was picked for it and proved it
 * unnecessary. Tabs does not exercise it either, and for the same reason: a tabs widget *is* an
 * exclusive disclosure group, and `<details name>` is one natively. There is no `runtime/` file
 * here and nothing is enqueued.
 *
 * What is new is the layout. The disclosures are placed in a grid so the labels sit in a row and
 * the open one's content sits beneath them — measured in Chromium 151 before this was written,
 * because two obvious approaches do not work: `display: contents` alone leaves the pane beside the
 * tabs rather than below (Chrome generates a `::details-content` box that becomes the grid item),
 * and CSS cannot count the tabs, so the count travels as `--jb-tabs-count`.
 *
 * ## The canvas draws what the page draws
 *
 * `render.php` emits `<div class="jb-tabs" data-preset … style="--jb-tabs-count:3">` and so does
 * this, written the same way and from the same attributes, because those are what `style.css` keys
 * off. Setting the count here as well is not duplication for its own sake — generated instance CSS
 * exists on the page and nowhere in the canvas, so a layout that resolved only server-side is
 * Principle 5's failure exactly.
 */

import { createBlock, registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { tabsIcon } from '../../shared/icons.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarAdd, ToolbarChoice, ToolbarGroup, ToolbarStyles, addText, toolbarIcon } from '../../shared/toolbar/index.js';

import { InspectorShell, toCss, resolve, useBreakpoint } from '@jumpblocks/controls';

/*
 * The stylesheet is imported, not merely declared.
 *
 * `block.json`'s `style` field names the *built* file; wp-scripts only emits CSS that JavaScript
 * imports, so a declared-but-unimported stylesheet compiles to nothing and the block renders
 * unstyled while every gate still passes. This project has shipped that bug four times, which is
 * why `tools/verify-blocks.php` now fails the build when a declared stylesheet is missing or empty.
 */
import './style.css';

import metadata from './block.json';
import deprecated from './deprecated/index.js';
import { tabsPanels } from './panels.js';
import { StyleChooser } from './StyleChooser.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { resolveBorders } from '../../shared/borderSides.js';

const SCHEMA_VERSION = 2;

/** The attribute that hides a pane at each breakpoint. */
const HIDDEN_AT = {
	desktop: 'hideOnDesktop',
	tablet: 'hideOnTablet',
	mobile: 'hideOnMobile',
};

/**
 * The custom properties the canvas sets, mirroring `render.php`'s style map.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} state      Which of normal/hover/active is being edited.
 * @param {string} breakpoint Active breakpoint.
 * @param {number} count      How many tabs the block holds.
 * @return {Object} Inline style.
 */
export function tabsStyle( attributes, state, breakpoint, count ) {
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	attributes = resolveBorders( attributes, [ 'title', 'content' ] );

	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );

	/*
	 * A title color read at the state being *edited*, so switching the track to Hover shows the
	 * hover colors on the tabs rather than describing them in a sidebar. Falls back through the
	 * chain the stylesheet uses, so a state with nothing set previews the normal value instead of
	 * going blank.
	 */
	const suffix = { default: '', hover: 'Hover', active: 'Active' }[ state ] ?? '';
	const atState = ( name ) => at( `${ name }${ suffix }` ) ?? at( name );

	return {
		// CSS cannot count elements, and this is what the tab row is built from.
		'--jb-tabs-count': Math.max( 1, count ),

		'--jb-tabs-max-width': at( 'maxWidth' ),
		'--jb-tabs-gap': at( 'tabGap' ),
		'--jb-tabs-content-min-height': at( 'contentMinHeight' ),

		'--jb-tabs-margin-block-start': at( 'marginBlockStart' ),
		'--jb-tabs-margin-block-end': at( 'marginBlockEnd' ),
		'--jb-tabs-margin-inline-start': at( 'marginInlineStart' ),
		'--jb-tabs-margin-inline-end': at( 'marginInlineEnd' ),

		/*
		 * The state being edited is painted as the base color, and the real hover and selected
		 * properties are set too — so the canvas both previews the state under edit and still
		 * behaves like the page when the pointer moves over a tab.
		 */
		'--jb-tabs-title-color': atState( 'titleColor' ),
		'--jb-tabs-title-bg': atState( 'titleBackground' ),
		'--jb-tabs-title-border-color': atState( 'titleBorderColor' ),

		'--jb-tabs-title-color-hover': at( 'titleColorHover' ),
		'--jb-tabs-title-bg-hover': at( 'titleBackgroundHover' ),
		'--jb-tabs-title-border-color-hover': at( 'titleBorderColorHover' ),

		'--jb-tabs-title-color-active': at( 'titleColorActive' ),
		'--jb-tabs-title-bg-active': at( 'titleBackgroundActive' ),
		'--jb-tabs-title-border-color-active': at( 'titleBorderColorActive' ),

		'--jb-tabs-title-border-bs': at( 'titleBorderBlockStartWidth' ),
		'--jb-tabs-title-border-ie': at( 'titleBorderInlineEndWidth' ),
		'--jb-tabs-title-border-be': at( 'titleBorderBlockEndWidth' ),
		'--jb-tabs-title-border-is': at( 'titleBorderInlineStartWidth' ),
		'--jb-tabs-title-border-style': at( 'titleBorderStyle' ),
		'--jb-tabs-title-border-bs-color': atState( 'titleBorderBlockStartColor' ),
		'--jb-tabs-title-border-ie-color': atState( 'titleBorderInlineEndColor' ),
		'--jb-tabs-title-border-be-color': atState( 'titleBorderBlockEndColor' ),
		'--jb-tabs-title-border-is-color': atState( 'titleBorderInlineStartColor' ),
		'--jb-tabs-title-border-bs-style': at( 'titleBorderBlockStartStyle' ),
		'--jb-tabs-title-border-ie-style': at( 'titleBorderInlineEndStyle' ),
		'--jb-tabs-title-border-be-style': at( 'titleBorderBlockEndStyle' ),
		'--jb-tabs-title-border-is-style': at( 'titleBorderInlineStartStyle' ),
		'--jb-tabs-title-radius-ss': at( 'titleRadiusStartStart' ),
		'--jb-tabs-title-radius-se': at( 'titleRadiusStartEnd' ),
		'--jb-tabs-title-radius-es': at( 'titleRadiusEndStart' ),
		'--jb-tabs-title-radius-ee': at( 'titleRadiusEndEnd' ),

		'--jb-tabs-title-pad-bs': at( 'titlePaddingBlockStart' ),
		'--jb-tabs-title-pad-be': at( 'titlePaddingBlockEnd' ),
		'--jb-tabs-title-pad-is': at( 'titlePaddingInlineStart' ),
		'--jb-tabs-title-pad-ie': at( 'titlePaddingInlineEnd' ),

		'--jb-tabs-title-font-family': at( 'titleFontFamily' ),
		'--jb-tabs-title-font-size': at( 'titleFontSize' ),
		'--jb-tabs-title-font-weight': at( 'titleFontWeight' ),
		'--jb-tabs-title-line-height': at( 'titleLineHeight' ),
		'--jb-tabs-title-letter-spacing': at( 'titleLetterSpacing' ),
		'--jb-tabs-title-text-transform': at( 'titleTextTransform' ),

		'--jb-tabs-content-color': at( 'contentColor' ),
		'--jb-tabs-content-link-color': at( 'contentLinkColor' ),
		'--jb-tabs-content-bg': at( 'contentBackground' ),
		'--jb-tabs-content-border-color': at( 'contentBorderColor' ),
		'--jb-tabs-content-border-bs': at( 'contentBorderBlockStartWidth' ),
		'--jb-tabs-content-border-ie': at( 'contentBorderInlineEndWidth' ),
		'--jb-tabs-content-border-be': at( 'contentBorderBlockEndWidth' ),
		'--jb-tabs-content-border-is': at( 'contentBorderInlineStartWidth' ),
		'--jb-tabs-content-border-style': at( 'contentBorderStyle' ),
		'--jb-tabs-content-border-bs-color': at( 'contentBorderBlockStartColor' ),
		'--jb-tabs-content-border-ie-color': at( 'contentBorderInlineEndColor' ),
		'--jb-tabs-content-border-be-color': at( 'contentBorderBlockEndColor' ),
		'--jb-tabs-content-border-is-color': at( 'contentBorderInlineStartColor' ),
		'--jb-tabs-content-border-bs-style': at( 'contentBorderBlockStartStyle' ),
		'--jb-tabs-content-border-ie-style': at( 'contentBorderInlineEndStyle' ),
		'--jb-tabs-content-border-be-style': at( 'contentBorderBlockEndStyle' ),
		'--jb-tabs-content-border-is-style': at( 'contentBorderInlineStartStyle' ),
		'--jb-tabs-content-radius-ss': at( 'contentRadiusStartStart' ),
		'--jb-tabs-content-radius-se': at( 'contentRadiusStartEnd' ),
		'--jb-tabs-content-radius-es': at( 'contentRadiusEndStart' ),
		'--jb-tabs-content-radius-ee': at( 'contentRadiusEndEnd' ),
		'--jb-tabs-content-pad-bs': at( 'contentPaddingBlockStart' ),
		'--jb-tabs-content-pad-be': at( 'contentPaddingBlockEnd' ),
		'--jb-tabs-content-pad-is': at( 'contentPaddingInlineStart' ),
		'--jb-tabs-content-pad-ie': at( 'contentPaddingInlineEnd' ),
	};
}

/**
 * The `data-*` gates, identical in both contexts.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Data attributes.
 */
export function tabsGates( attributes ) {
	const gates = { 'data-preset': attributes.presetStyle ?? 'boxed' };

	if ( 'vertical' === ( attributes.layout ?? 'horizontal' ) ) {
		gates[ 'data-layout' ] = 'vertical';
	}

	const align = attributes.tabAlign ?? 'start';
	if ( [ 'center', 'end', 'stretch' ].includes( align ) ) {
		gates[ 'data-align' ] = align;
	}

	const collapse = attributes.collapse ?? 'mobile';
	if ( [ 'tablet', 'mobile' ].includes( collapse ) ) {
		gates[ 'data-collapse' ] = collapse;
	}

	return gates;
}

/**
 * A small drawing of a preset for the toolbar's Style menu: three tabs over a panel.
 *
 * Drawn rather than the setup chooser's live preview: the toolbar menu sits outside the canvas
 * iframe, where the block stylesheet that paints that preview is not loaded.
 *
 * @param {Object}  props          Component props.
 * @param {Element} props.children SVG contents.
 * @return {Element} The sample.
 */
const Sample = ( { children } ) => (
	<svg width="48" height="30" viewBox="0 0 48 30" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
		{ children }
	</svg>
);

const BODY = <path d="M8 19h32M8 24h22" strokeOpacity=".4" />;
const LABELS = <path d="M6 8h8M20 8h8M34 8h8" />;

const PRESET_SAMPLES = {
	boxed: (
		<Sample>
			<path d="M3 13h40v15H3zM3 13V3h12v10M15 3h12v10M27 3h12v10" />
			{ BODY }
		</Sample>
	),
	bar: (
		<Sample>
			<rect x="3" y="3" width="13" height="9" fill="currentColor" stroke="none" />
			<path d="M20 8h8M34 8h8" />
			<path d="M3 12.5h42" strokeWidth="2" />
			{ BODY }
		</Sample>
	),
	underline: (
		<Sample>
			{ LABELS }
			<path d="M4 12.5h40" strokeOpacity=".3" />
			<path d="M5 12.5h10" strokeWidth="2.5" />
			{ BODY }
		</Sample>
	),
	minimal: (
		<Sample>
			<path d="M6 8h8" />
			<path d="M20 8h8M34 8h8" strokeOpacity=".4" />
			{ BODY }
		</Sample>
	),
};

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

	const [ titleState, setTitleState ] = useState( 'default' );
	// Destructured: `useBreakpoint()` returns `[ breakpoint, setBreakpoint ]`, and assigning the
	// pair made every responsive value on this block resolve against an array — so it returned
	// undefined and the canvas drew nothing, while the page was correct all along.
	const [ breakpoint ] = useBreakpoint();
	const themeColors = usePaletteColors();
	const { insertBlock } = useDispatch( blockEditorStore );

	/*
	 * The tab count, read from the store rather than tracked in an attribute. A second copy of a
	 * fact the editor already holds is a copy that can be wrong — after an undo, after a drag, after
	 * a paste.
	 */
	/*
	 * Counted **at the breakpoint being previewed**, because a hidden pane must not keep its track.
	 *
	 * `--jb-tabs-count` drives `repeat( var( --jb-tabs-count ), max-content )`, so it is a track
	 * list derived from the children — the same shape as a Row's columns, and the same bug ADR-055
	 * fixed there: hide a child and the track stays behind as a gap. `render.php` emits a per-band
	 * override in the instance CSS; the canvas cannot read generated CSS, so it resolves the one
	 * band it is showing and sets the property inline. Both surfaces then agree at any width the
	 * designer is looking at, which is the only agreement that means anything here.
	 */
	const count = useSelect(
		( select ) =>
			select( blockEditorStore )
				.getBlocks( clientId )
				.filter(
					( block ) =>
						'jumpblocks/tab-pane' === block.name &&
						! block.attributes[ HIDDEN_AT[ breakpoint ] ?? 'hideOnDesktop' ],
				).length,
		[ clientId, breakpoint ],
	);

	/**
	 * Has this block been authored at all?
	 *
	 * A freshly inserted tabs block arrives with a template of three panes, so counting panes says
	 * "not empty" about the one case the chooser exists for. Empty means every pane is untitled and
	 * holds nothing — which a new block's template is, and which an authored one never is.
	 */
	const isEmpty = useSelect(
		( select ) =>
			select( blockEditorStore )
				.getBlocks( clientId )
				.every(
					( block ) =>
						'' === String( block.attributes?.title ?? '' ).trim() &&
						0 === block.innerBlocks.length,
				),
		[ clientId ],
	);

	/*
	 * Both hooks run on every render, whichever branch is taken below.
	 *
	 * `useBlockProps` may be called once per block and hook order has to be stable, so the chooser
	 * cannot early-return before them — it changes what they are *given*, not whether they run.
	 */
	/*
	 * The chooser is for a tabs block that has nothing in it yet — **not** for every block whose
	 * `styleChosen` is false.
	 *
	 * `render.php` does not read `styleChosen` at all, so a tabs block built by anything other than
	 * clicking through the chooser renders perfectly on the page and showed a style picker in the
	 * editor. Measured on the test-site category rail — `{ layout: "vertical", collapse: "mobile",
	 * titleTag: "h3" }`, four panes of real content — which the page rendered as the rail it is and
	 * the canvas rendered as chooser tiles, squeezed to 26px inside a mega panel and wrapping one
	 * character per line. It reads as a block that will not reflow; it is a block that was never
	 * drawn.
	 *
	 * That reaches every route into this block that is not a person: a pattern, an import, a
	 * migration, a builder script, and the generator Principle 4 exists for.
	 *
	 * `Blocks\Row` already had this right — `isEmpty && ! Array.isArray( attributes.columnWidths )`
	 * — and the emptiness half is the half this was missing.
	 */
	const setup = ! attributes.styleChosen && isEmpty;

	const liveProps = {
		className: 'jb-tabs',
		style: tabsStyle( attributes, titleState, breakpoint, count ),
		...tabsGates( attributes ),
	};

	const blockProps = useBlockProps( {
		...( setup ? { className: 'jb-tabs__setup' } : liveProps ),
	} );

	/*
	 * `useInnerBlocksProps`, never `<InnerBlocks>` as a child. A wrapper `<div>` between the block
	 * and its tabs would break the grid the whole layout depends on — the exact bug List+ shipped
	 * for an afternoon, where the editor showed one column and the page showed four.
	 */
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		allowedBlocks: [ 'jumpblocks/tab-pane' ],
		template: [
			[ 'jumpblocks/tab-pane', { title: '', initiallyOpen: true } ],
			[ 'jumpblocks/tab-pane', { title: '' } ],
			[ 'jumpblocks/tab-pane', { title: '' } ],
		],
		templateLock: false,
	} );

	/*
	 * The chooser replaces the block until a look is picked, rather than sitting above it. While it
	 * is up it is the whole UI — three empty tabs behind it are noise competing with the one
	 * decision being asked for, which is the same call the Row's layout chooser makes.
	 */
	if ( setup ) {
		return (
			<div { ...blockProps }>
				<StyleChooser onChoose={ ( next ) => setAttributes( next ) } />
			</div>
		);
	}

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarStyles
						label={ __( 'Style', 'jumpblocks' ) }
						value={ attributes.presetStyle }
						fallback="boxed"
						onChange={ ( presetStyle ) => setAttributes( { presetStyle } ) }
						options={ [
							{ value: 'boxed', label: __( 'Boxed', 'jumpblocks' ), sample: PRESET_SAMPLES.boxed },
							{ value: 'bar', label: __( 'Bar', 'jumpblocks' ), sample: PRESET_SAMPLES.bar },
							{ value: 'underline', label: __( 'Underline', 'jumpblocks' ), sample: PRESET_SAMPLES.underline },
							{ value: 'minimal', label: __( 'Minimal', 'jumpblocks' ), sample: PRESET_SAMPLES.minimal },
						] }
					/>
					<ToolbarChoice
						label={ __( 'Direction', 'jumpblocks' ) }
						value={ attributes.layout }
						fallback="horizontal"
						onChange={ ( layout ) => setAttributes( { layout } ) }
						options={ [
							{ value: 'horizontal', label: __( 'Across the top', 'jumpblocks' ), icon: toolbarIcon( 'tabsTop' ) },
							{ value: 'vertical', label: __( 'Down the side', 'jumpblocks' ), icon: toolbarIcon( 'tabsSide' ) },
						] }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarAdd
						label={ __( 'Add tab', 'jumpblocks' ) }
						text={ addText( __( 'Tab', 'jumpblocks' ) ) }
						onClick={ () => insertBlock( createBlock( 'jumpblocks/tab-pane', { title: '' } ), undefined, clientId ) }
					/>
				</ToolbarGroup>
				{ /* Meaningless down the side, where every tab is already the column's width (as the sidebar). */ }
				{ 'vertical' !== ( attributes.layout ?? 'horizontal' ) && (
					<ToolbarGroup>
						<ToolbarChoice
							label={ __( 'Tab alignment', 'jumpblocks' ) }
							value={ attributes.tabAlign }
							fallback="start"
							onChange={ ( tabAlign ) => setAttributes( { tabAlign } ) }
							options={ [
								{ value: 'start', label: __( 'Align left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
								{ value: 'center', label: __( 'Align center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
								{ value: 'end', label: __( 'Align right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
								{ value: 'stretch', label: __( 'Fill', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignStretch' ) },
							] }
						/>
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
					attributes={ attributes }
					setAttributes={ setAttributes }
					panels={ tabsPanels( { titleState, setTitleState, clientId, themeColors } ) }
					defaultTab="layout"
				/>
			</InspectorControls>

			<div { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: tabsIcon,
	edit: Edit,
	/*
	 * `InnerBlocks.Content`, not `null`.
	 *
	 * The block is dynamic, so it was tempting to save nothing — but the *children* are stored in
	 * the parent's serialized markup, and a `null` save drops them. Measured on the accordion: a
	 * block built in the editor and published came back as an empty wrapper with every pane gone.
	 */
	save: () => <InnerBlocks.Content />,
	deprecated,
} );
