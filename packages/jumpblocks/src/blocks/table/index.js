/**
 * Table+ — a real table, from data. ADR-039.
 *
 * ## One block, not sixty-one
 *
 * Kadence builds a table from `table` → `table-row` → `table-data`, so a ten-by-five table is
 * sixty-one blocks in the post and sixty-one instance rule sets on the page. Here the grid is one
 * `rows` attribute and the table is one block — which is also the shape a machine writer already
 * has, rather than a tree it would have to infer a grid from (Principle 4).
 *
 * The cost is that a cell holds rich text rather than arbitrary blocks: no button inside a cell. That
 * was the decision put to the human before this was written, and a comparison table with buttons in
 * it is a composition — a pattern — rather than a reason to make every table sixty-one blocks.
 *
 * ## The canvas draws what the page draws
 *
 * `render.php` prints `<div class="jb-table" data-borders …><div class="jb-table__scroller">
 * <table>…`, and so does this, from the same attributes and in the same order. `style.css` keys off
 * those elements and loads in both contexts, so the sticky header and the scroll hint behave in the
 * editor exactly as they will on the page.
 */

import { registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { BlockControls, InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { Button, Dropdown, ToolbarButton } from '@wordpress/components';
import { useState } from '@wordpress/element';
import {
	tableColumnAfter,
	tableColumnBefore,
	tableColumnDelete,
	tableRowAfter,
	tableRowBefore,
	tableRowDelete,
	table as editTableIcon,
	formatBold,
} from '@wordpress/icons';

import { InspectorShell, toCss, resolve, useBreakpoint } from '@jumpblocks/controls';

import { tableIcon } from '../../shared/icons.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarGroup, ToolbarSwitch, toolbarIcon } from '../../shared/toolbar/index.js';

/*
 * The stylesheet is imported, not merely declared. `block.json`'s `style` field names the *built*
 * file, and wp-scripts only emits CSS that JavaScript imports — a declared-but-unimported stylesheet
 * compiles to nothing and the block renders unstyled while every gate still passes. Shipped four
 * times before `tools/verify-blocks.php` started failing the build for it.
 */
import './style.css';

import metadata from './block.json';
import { tablePanels } from './panels.js';
import { EditableGrid } from './EditableGrid.js';
import { Setup } from './Setup.js';
import {
	columnCount,
	deleteColumn,
	deleteRow,
	insertColumn,
	insertRow,
	normalizeGrid,
	lineWords,
} from './grid.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';

const SCHEMA_VERSION = 1;

/**
 * The custom properties the canvas sets, mirroring `render.php`'s style map.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
export function tableStyle( attributes, breakpoint ) {
	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );

	return {
		'--jb-table-margin-block-start': at( 'marginBlockStart' ),
		'--jb-table-margin-block-end': at( 'marginBlockEnd' ),
		'--jb-table-margin-inline-start': at( 'marginInlineStart' ),
		'--jb-table-margin-inline-end': at( 'marginInlineEnd' ),

		'--jb-table-max-width': at( 'maxWidth' ),
		'--jb-table-cell-valign': at( 'cellVerticalAlign' ),
		'--jb-table-max-height': at( 'maxHeight' ),

		'--jb-table-stripe-color': at( 'stripeColor' ),
		'--jb-table-row-hover-color': at( 'rowHoverColor' ),
		'--jb-table-header-bg': at( 'headerBackground' ),
		'--jb-table-header-color': at( 'headerColor' ),
		'--jb-table-cell-color': at( 'cellColor' ),
		'--jb-table-cell-link-color': at( 'cellLinkColor' ),

		'--jb-table-border-width': at( 'borderWidth' ),
		'--jb-table-border-style': at( 'borderStyle' ),
		'--jb-table-border-color': at( 'borderColor' ),

		'--jb-table-cell-pad-bs': at( 'cellPaddingBlockStart' ),
		'--jb-table-cell-pad-be': at( 'cellPaddingBlockEnd' ),
		'--jb-table-cell-pad-is': at( 'cellPaddingInlineStart' ),
		'--jb-table-cell-pad-ie': at( 'cellPaddingInlineEnd' ),

		'--jb-table-font-family': at( 'fontFamily' ),
		'--jb-table-font-size': at( 'fontSize' ),
		'--jb-table-line-height': at( 'lineHeight' ),
		'--jb-table-letter-spacing': at( 'letterSpacing' ),

		'--jb-table-header-font-size': at( 'headerFontSize' ),
		'--jb-table-header-font-weight': at( 'headerFontWeight' ),
		'--jb-table-header-text-transform': at( 'headerTextTransform' ),

		'--jb-table-radius-ss': at( 'radiusStartStart' ),
		'--jb-table-radius-se': at( 'radiusStartEnd' ),
		'--jb-table-radius-es': at( 'radiusEndStart' ),
		'--jb-table-radius-ee': at( 'radiusEndEnd' ),
	};
}

/**
 * The `data-*` gates, identical in both contexts.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Data attributes.
 */
export function tableGates( attributes ) {
	const mode = attributes.borderMode ?? 'all';
	const gates = { 'data-borders': mode, 'data-lines': lineWords( mode ) };

	const stripes = attributes.stripes ?? 'none';
	if ( [ 'even', 'odd' ].includes( stripes ) ) {
		gates[ 'data-stripes' ] = stripes;
	}

	// Both gates depend on the header they stick — a sticky header with no header row is nothing.
	if ( attributes.headerRow && attributes.stickyHeader ) {
		gates[ 'data-sticky-header' ] = 'true';
	}

	if ( attributes.headerColumn && attributes.stickyColumn ) {
		gates[ 'data-sticky-column' ] = 'true';
	}

	// Any column width set turns the auto balance off (F66), as `render.php` does.
	if ( ( attributes.columnWidths ?? [] ).some( Boolean ) ) {
		gates[ 'data-widths' ] = 'set';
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

	// Destructured: `useBreakpoint()` returns `[ breakpoint, setBreakpoint ]`, and assigning the
	// pair made every responsive value on this block resolve against an array — so it returned
	// undefined and the canvas drew nothing, while the page was correct all along.
	const [ breakpoint ] = useBreakpoint();
	const themeColors = usePaletteColors();

	/*
	 * Where the caret is, so "insert row above" knows which row it means. Local state rather than an
	 * attribute: it is a property of this editing session, not of the table, and storing it would
	 * put a cursor position into the post.
	 */
	const [ focus, setFocus ] = useState( { row: 0, column: 0 } );

	const rows = normalizeGrid( attributes.rows );
	const empty = 0 === rows.length;

	const blockProps = useBlockProps( {
		className: 'jb-table',
		...( empty
			? {}
			: { style: tableStyle( attributes, breakpoint ), ...tableGates( attributes ) } ),
	} );

	if ( empty ) {
		return (
			<div { ...blockProps }>
				<Setup onCreate={ ( created ) => setAttributes( { rows: created } ) } />
			</div>
		);
	}

	const width = columnCount( rows );

	/**
	 * The row and column operations, as one list, so the toolbar and their disabled states come from
	 * the same place. Deleting the last row or the last column is refused by `grid.js` rather than
	 * here — but the control is disabled too, because an enabled button that does nothing is worse
	 * than an absent one. Order (ADR-157): inserts, then deletes; row emphasis (F66) last.
	 */
	const operations = [
		{
			icon: tableRowBefore,
			title: __( 'Insert row above', 'jumpblocks' ),
			onClick: () => setAttributes( insertRow( attributes, focus.row ) ),
		},
		{
			icon: tableRowAfter,
			title: __( 'Insert row below', 'jumpblocks' ),
			onClick: () => setAttributes( insertRow( attributes, focus.row + 1 ) ),
		},
		{
			icon: tableColumnBefore,
			title: __( 'Insert column before', 'jumpblocks' ),
			onClick: () => setAttributes( insertColumn( attributes, focus.column ) ),
		},
		{
			icon: tableColumnAfter,
			title: __( 'Insert column after', 'jumpblocks' ),
			onClick: () => setAttributes( insertColumn( attributes, focus.column + 1 ) ),
		},
		{
			icon: tableRowDelete,
			title: __( 'Delete row', 'jumpblocks' ),
			isDisabled: rows.length <= 1,
			onClick: () => {
				setAttributes( deleteRow( attributes, focus.row ) );
				setFocus( { row: Math.max( 0, focus.row - 1 ), column: focus.column } );
			},
		},
		{
			icon: tableColumnDelete,
			title: __( 'Delete column', 'jumpblocks' ),
			isDisabled: width <= 1,
			onClick: () => {
				setAttributes( deleteColumn( attributes, focus.column ) );
				setFocus( { row: focus.row, column: Math.max( 0, focus.column - 1 ) } );
			},
		},
		{
			// F66: one row drawn bold, the one to read ("Monthly fee").
			icon: formatBold,
			title: ( attributes.emphasizedRows ?? [] ).includes( focus.row )
				? __( 'Remove row emphasis', 'jumpblocks' )
				: __( 'Emphasize row', 'jumpblocks' ),
			onClick: () => {
				const marked = attributes.emphasizedRows ?? [];
				const next = marked.includes( focus.row )
					? marked.filter( ( index ) => index !== focus.row )
					: [ ...marked, focus.row ].sort( ( a, b ) => a - b );
				setAttributes( { emphasizedRows: next.length ? next : undefined } );
			},
		},
	];

	return (
		<>
			<BlockControls group="block">
				<ToolbarGroup>
					{ /* An action menu, inline: the kit's ToolbarChoice always marks one option as current. */ }
					<Dropdown
						popoverProps={ { placement: 'bottom-start' } }
						contentClassName="jb-tb-pop"
						renderToggle={ ( { isOpen, onToggle } ) => (
							<ToolbarButton
								className="jb-toolbar-button jb-tb-button"
								icon={ editTableIcon }
								label={ __( 'Edit table', 'jumpblocks' ) }
								showTooltip
								onClick={ onToggle }
								aria-expanded={ isOpen }
								aria-haspopup="true"
							/>
						) }
						renderContent={ ( { onClose } ) => (
							<div className="jb-tb-choices" role="menu" aria-label={ __( 'Edit table', 'jumpblocks' ) }>
								{ operations.map( ( operation ) => (
									<Button
										key={ operation.title }
										className="jb-tb-choice"
										role="menuitem"
										label={ operation.title }
										showTooltip
										icon={ operation.icon }
										disabled={ operation.isDisabled }
										onClick={ () => {
											operation.onClick();
											onClose();
										} }
									/>
								) ) }
							</div>
						) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarSwitch
						label={ __( 'Header row', 'jumpblocks' ) }
						text={ __( 'Header', 'jumpblocks' ) }
						checked={ false !== attributes.headerRow }
						onChange={ ( headerRow ) => setAttributes( { headerRow } ) }
					/>
					<ToolbarSwitch
						label={ __( 'Stripes', 'jumpblocks' ) }
						icon={ toolbarIcon( 'kit:linesRows' ) }
						checked={ 'none' !== ( attributes.stripes ?? 'none' ) }
						// On means the sidebar's "Even"; "Odd" stays a sidebar choice.
						onChange={ ( on ) => setAttributes( { stripes: on ? 'even' : 'none' } ) }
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
					panels={ tablePanels( { themeColors } ) }
					defaultTab="layout"
				/>
			</InspectorControls>

			<div { ...blockProps }>
				<div className="jb-table__scroller">
					<EditableGrid
						attributes={ attributes }
						setAttributes={ setAttributes }
						focus={ focus }
						setFocus={ setFocus }
					/>
				</div>
			</div>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: tableIcon,
	edit: Edit,
	/*
	 * Nothing to save: the grid lives entirely in attributes and the block is dynamic. Unlike the
	 * blocks that hold children, there is no `InnerBlocks.Content` to preserve here.
	 */
	save: () => null,
} );
