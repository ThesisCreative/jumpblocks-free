/**
 * List+ — a list with control over its markers, rhythm and arrangement. ADR-028.
 *
 * ## The canvas draws what the page draws
 *
 * `render.php` emits `<ul|ol role="list" data-marker … >` and so does this. The gates are written
 * identically, because those are what `style.css` keys off and a gate present in one context and
 * absent in the other is how the last several parity bugs started.
 *
 * ## Indent and outdent are on the toolbar
 *
 * Core leaves them to the keyboard, and the brief measured why that fails: **Tab only indents when
 * the caret is at offset 0**, so the shortcut does nothing precisely when someone tries it mid-word
 * to find out whether it exists. A gesture that works only in a position you cannot see is not
 * discoverable at any price — so the two buttons are here, disabled rather than hidden, with the rule
 * in the tooltip. It is the only place that rule will ever be stated.
 */

import { registerBlockType, createBlock } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { formatOutdent, formatIndent, formatListBullets, formatListNumbered } from '@wordpress/icons';

import { InspectorShell, toCss, resolve, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import { fallbackSave, withFallback } from '../../shared/fallbackSave.js';
import { BULLETS, listPanels } from './panels.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice } from '../../shared/toolbar/index.js';
import './style.css';
import { siteMarker } from './siteMarker.js';
import { brandedCore } from '../../shared/icons.js';

const SCHEMA_VERSION = 1;

const TEMPLATE = [ [ 'jumpblocks/list-item' ] ];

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
export function listStyle( attributes, breakpoint ) {
	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );

	return {
		'--jb-list-columns': at( 'columns' ),
		'--jb-list-column-gap': at( 'columnGap' ),
		'--jb-list-item-gap': at( 'itemGap' ),

		'--jb-list-numerals': at( 'numeralStyle' ),
		'--jb-list-marker-size': at( 'markerSize' ),
		'--jb-list-marker-gap': at( 'markerGap' ),
		'--jb-list-indent': at( 'listIndent' ),
		'--jb-list-marker-color': at( 'markerColor' ),
		'--jb-list-marker-font-family': at( 'markerFontFamily' ),
		'--jb-list-marker-font-weight': at( 'markerFontWeight' ),

		'--jb-list-divider-width': at( 'dividerWidth' ),
		'--jb-list-divider-color': at( 'dividerColor' ),
		'--jb-list-divider-style': at( 'dividerStyle' ),
		'--jb-list-stripe-bg': at( 'stripeBackground' ),
		'--jb-list-item-bg': at( 'itemBackground' ),

		'--jb-list-item-pad-bs': at( 'itemPaddingBlockStart' ),
		'--jb-list-item-pad-be': at( 'itemPaddingBlockEnd' ),
		'--jb-list-item-pad-is': at( 'itemPaddingInlineStart' ),
		'--jb-list-item-pad-ie': at( 'itemPaddingInlineEnd' ),
		'--jb-list-item-radius-ss': at( 'itemRadiusStartStart' ),
		'--jb-list-item-radius-se': at( 'itemRadiusStartEnd' ),
		'--jb-list-item-radius-es': at( 'itemRadiusEndStart' ),
		'--jb-list-item-radius-ee': at( 'itemRadiusEndEnd' ),

		marginBlockStart: at( 'marginBlockStart' ),
		marginBlockEnd: at( 'marginBlockEnd' ),
		marginInlineStart: at( 'marginInlineStart' ),
		marginInlineEnd: at( 'marginInlineEnd' ),

		fontFamily: at( 'fontFamily' ),
		fontSize: at( 'fontSize' ),
		fontWeight: at( 'fontWeight' ),
		lineHeight: at( 'lineHeight' ),
		letterSpacing: at( 'letterSpacing' ),
		textTransform: at( 'textTransform' ),
		fontStyle: at( 'fontStyle' ),
		textDecoration: at( 'textDecoration' ),
		color: at( 'textColor' ),
	};
}

/**
 * The `data-*` gates, identical in both contexts.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Data attributes.
 */
export function listGates( attributes, breakpoint ) {
	const ordered = 'ordered' === ( attributes.listType ?? 'unordered' );
	const marker = ordered ? 'numeral' : attributes.markerStyle ?? siteMarker();
	const columns = Number( resolve( attributes.columns, breakpoint ) ?? 1 );
	const separator = attributes.itemSeparator ?? 'none';

	return {
		'data-marker': marker,

		// A rule, not a setting: numerals right, bullets and icons centered, so the two engines
		// produce one layout (ADR-028 §1).
		'data-align': ordered ? 'end' : 'center',
		'data-marker-align': 'center' === attributes.markerAlign ? 'center' : undefined,
		'data-numerals': ordered ? attributes.numeralStyle ?? 'decimal' : undefined,

		// Absent by default, so the native marker keeps rendering its own `1.` — setting `content`
		// at all replaces the numeral, which is why an unset suffix must set nothing.
		'data-suffix': ordered ? attributes.numeralSuffix : undefined,

		// In columns too (QA 2026-11-20): a rule between rows; the first row draws none.
		'data-separator': [ 'stripe', 'divider' ].includes( separator ) ? separator : undefined,
		// The canvas's count of items per row, at the breakpoint being edited. The page writes the
		// same reset per breakpoint in render.php.
		'data-divider-columns': 'divider' === separator && columns > 1 ? String( columns ) : undefined,

		// `start` and `reversed` on the canvas's `<ol>` too, so its numbers are the page's.
		start: ordered && Number.isFinite( attributes.start ) && 1 !== attributes.start ? attributes.start : undefined,
		reversed: ordered && attributes.reversed ? true : undefined,
		'data-layout':
			'inline' === ( resolve( attributes.layout, breakpoint ) ?? 'stack' ) ? 'inline' : undefined,
	};
}

/** The toolbar's list types and markers (ADR-157): the sidebar's values. */
const TOOLBAR_LIST_TYPES = [
	{ value: 'unordered', label: __( 'Bulleted', 'jumpblocks' ), icon: formatListBullets },
	{ value: 'ordered', label: __( 'Numbered', 'jumpblocks' ), icon: formatListNumbered },
];
const TOOLBAR_MARKERS = [ ...BULLETS, { value: 'none', label: '–' } ];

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

	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();

	const ordered = 'ordered' === ( attributes.listType ?? 'unordered' );
	const Tag = ordered ? 'ol' : 'ul';

	/*
	 * Which item is selected, and whether it *can* indent or outdent.
	 *
	 * Indent needs a preceding sibling to nest under — the first item of any level has nothing to
	 * become a child of, which is the constraint core enforces silently and the tooltip states.
	 */
	const { selectedId, canIndent, canOutdent } = useSelect(
		( select ) => {
			const store = select( blockEditorStore );
			const id = store.getSelectedBlockClientId();
			const isItem = id && 'jumpblocks/list-item' === store.getBlockName( id );

			return {
				selectedId: isItem ? id : null,
				canIndent: !! isItem && store.getBlockIndex( id ) > 0,
				canOutdent:
					!! isItem &&
					'jumpblocks/list-item' ===
						store.getBlockName( store.getBlockRootClientId( store.getBlockRootClientId( id ) ) ),
			};
		},
		[],
	);

	const { replaceBlocks, moveBlocksToPosition, selectBlock } = useDispatch( blockEditorStore );
	const { getBlock, getPreviousBlockClientId, getBlockRootClientId, getBlockIndex } =
		useSelect( ( select ) => select( blockEditorStore ), [] );

	/**
	 * Nest the selected item under the sibling above it.
	 *
	 * The shape core uses: clone the previous sibling, give it a list of its own if it has none, and
	 * move this item inside. Written out rather than reached for through core's private hook, which
	 * is not exported — the behavior is core's, the four lines are ours.
	 */
	const indent = () => {
		const previousId = getPreviousBlockClientId( selectedId );
		if ( ! previousId ) {
			return;
		}

		const item = getBlock( selectedId );
		const previous = { ...getBlock( previousId ) };
		const nested = previous.innerBlocks?.[ previous.innerBlocks.length - 1 ];

		const child = nested
			? { ...nested, innerBlocks: [ ...nested.innerBlocks, item ] }
			: createBlock( 'jumpblocks/list', { listType: attributes.listType }, [ item ] );

		replaceBlocks(
			[ previousId, selectedId ],
			[ { ...previous, innerBlocks: [ ...( previous.innerBlocks ?? [] ).slice( 0, -1 ), child ] } ],
		);
		selectBlock( item.clientId );
	};

	/** Lift the selected item out to its grandparent list, directly after the item it was inside. */
	const outdent = () => {
		const listId = getBlockRootClientId( selectedId );
		const parentItemId = getBlockRootClientId( listId );
		const targetListId = getBlockRootClientId( parentItemId );

		moveBlocksToPosition(
			[ selectedId ],
			listId,
			targetListId,
			getBlockIndex( parentItemId ) + 1,
		);
	};

	// A reversed list counts down from an explicit reset (style.css): the first number plus one.
	const itemCount = useSelect( ( select ) => select( blockEditorStore ).getBlockCount( clientId ), [ clientId ] );
	const reversedReset =
		ordered && attributes.reversed
			? { counterReset: `list-item ${ ( Number.isFinite( attributes.start ) ? attributes.start : itemCount ) + 1 }` }
			: {};

	const blockProps = useBlockProps( {
		className: 'jb-list',
		role: 'list',
		style: { ...listStyle( attributes, breakpoint ), ...reversedReset },
		...listGates( attributes, breakpoint ),
	} );

	/*
	 * `useInnerBlocksProps`, never `<InnerBlocks>` as a child — and on this block that is a
	 * correctness matter rather than a preference.
	 *
	 * `<InnerBlocks>` renders its items inside a wrapper `<div>` of its own, so the `<li>`s stop
	 * being children of the `<ul>`. Measured in the canvas: **zero** direct item children against
	 * four on the page. Every layout the list does is a property of that parent-child relationship —
	 * the grid columns, the inline flex row, the `+` sibling selector the divider uses — so all of it
	 * silently did nothing in the editor while working correctly when published.
	 *
	 * This hook merges the block props and returns the children directly, which is why the two other
	 * blocks with inner blocks already use it.
	 */
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		allowedBlocks: [ 'jumpblocks/list-item' ],
		template: TEMPLATE,
		templateLock: false,
	} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'List type', 'jumpblocks' ) }
						options={ TOOLBAR_LIST_TYPES }
						value={ attributes.listType }
						fallback="unordered"
						onChange={ ( next ) => setAttributes( { listType: next } ) }
					/>
					{ /* Bullets only, as in the sidebar. Writes the shape too, so Bullet restores it. */ }
					{ ! ordered && (
						<ToolbarChoice
							label={ __( 'Marker', 'jumpblocks' ) }
							showText
							options={ TOOLBAR_MARKERS }
							value={ attributes.markerStyle ?? siteMarker() }
							onChange={ ( next ) =>
								setAttributes( 'none' === next ? { markerStyle: next } : { markerStyle: next, markerShape: next } )
							}
						/>
					) }
				</ToolbarGroup>

				{ /*
				   * Disabled rather than hidden. A button that vanishes teaches nothing; a grayed
				   * indent on the first item is how you learn there has to be a sibling above to nest
				   * under. Outdent comes first, as it does in every text editor.
				   */ }
				<ToolbarGroup>
					<ToolbarButton
						icon={ formatOutdent }
						label={ __( 'Outdent', 'jumpblocks' ) }
						disabled={ ! canOutdent }
						onClick={ outdent }
					/>
					<ToolbarButton
						icon={ formatIndent }
						// The shortcut *and* its constraint. Tab does nothing unless the caret is at
						// the start of the item, and this is the only place that is ever said.
						label={ __( 'Indent (Tab at the start of an item)', 'jumpblocks' ) }
						disabled={ ! canIndent }
						onClick={ indent }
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
					panels={ listPanels( { themeColors } ) }
					// Layout opens, not Styles. The first decision on a list is stack-or-inline and
					// one-column-or-three — it changes what every other setting means, and inline
					// mode removes `columns` outright.
					defaultTab="layout"
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<Tag { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'list', formatListBullets ),
	edit: Edit,
	save: fallbackSave( 'jumpblocks/list', true ),
	deprecated: withFallback( metadata ),
} );
