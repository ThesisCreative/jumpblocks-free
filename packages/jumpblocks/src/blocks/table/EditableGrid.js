/**
 * The editable table. ADR-039.
 *
 * Named `EditableGrid` rather than `Grid`, and in a file that cannot be confused with `grid.js`.
 * The first version was `Grid.js` beside `grid.js`, and on a case-insensitive filesystem — macOS by
 * default — `import … from './grid.js'` resolved to the *component*, so every grid operation
 * silently vanished. webpack caught it as "export 'normalizeGrid' was not found"; a case-sensitive
 * CI box would have failed somewhere else entirely.
 *
 * The markup here is the markup `render.php` prints — same `<colgroup>` widths, same
 * `<thead>`/`<tbody>`/`<tfoot>` split, same `<th scope>` decisions, same per-column alignment. That
 * is not tidiness: `style.css` keys off those elements, so a canvas built from `<div>`s would need a
 * second stylesheet and would start disagreeing with the page the first time either changed.
 *
 * ## Pasting a spreadsheet
 *
 * The feature that decides whether this block gets used twice, and the reason `<td>` here is a
 * `RichText` rather than a plain input: a pasted cell keeps its links and its bold.
 *
 * Cleaning is done on the way in. What a spreadsheet puts on the clipboard is full of `<font>`,
 * `<span style>` and mso-specific markup, and storing that would put a stylesheet's worth of junk
 * into the post. `render.php` runs `wp_kses_post` regardless — that is the security boundary; this
 * is about not saving noise.
 */

import { __, sprintf } from '@wordpress/i18n';
import { RichText } from '@wordpress/block-editor';
import { Button } from '@wordpress/components';
import { lineSolid, plus } from '@wordpress/icons';

import { columnCount, normalizeGrid, parseClipboardGrid, pasteGrid, setCell } from './grid.js';

/**
 * The inline markup a cell may keep.
 *
 * Deliberately short. These are the runs a person means when they format a cell — emphasis, a link,
 * a line break — and everything else a spreadsheet emits is presentation that belongs to the block's
 * own settings.
 */
const KEEP = new Set( [ 'A', 'B', 'STRONG', 'I', 'EM', 'S', 'DEL', 'CODE', 'SUB', 'SUP', 'BR' ] );

/**
 * Reduce pasted cell markup to that subset.
 *
 * @param {string} html Raw cell markup.
 * @return {string} Cleaned markup.
 */
export function cleanCellHtml( html ) {
	const doc = document.implementation.createHTMLDocument( '' );
	doc.body.innerHTML = html;

	for ( const node of [ ...doc.body.querySelectorAll( '*' ) ] ) {
		if ( ! KEEP.has( node.tagName ) ) {
			// Unwrapped rather than removed: the text inside a `<span style>` is the cell's content,
			// and deleting the element would delete the value along with the styling.
			node.replaceWith( ...node.childNodes );
			continue;
		}

		for ( const attribute of [ ...node.attributes ] ) {
			const keep = 'A' === node.tagName && 'href' === attribute.name;
			if ( ! keep ) {
				node.removeAttribute( attribute.name );
			}
		}
	}

	return doc.body.innerHTML.trim();
}

/**
 * Which section a row belongs to, and what its cells are.
 *
 * Mirrors `render.php` exactly, including the rule that a header wins over a footer when there is
 * only one row — a single row is a heading, and rendering it as both would emit it twice.
 *
 * @param {Object} attributes Block attributes.
 * @param {Array}  rows       Normalized grid.
 * @return {{head: ?number, foot: ?number}} Row indices, or null.
 */
export function sections( attributes, rows ) {
	const head = attributes.headerRow && rows.length ? 0 : null;
	const canFoot = rows.length > ( null === head ? 0 : 1 );

	return { head, foot: attributes.footerRow && canFoot ? rows.length - 1 : null };
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {Object}   props.focus         `{ row, column }` of the cell being edited.
 * @param {Function} props.setFocus      Records the focused cell.
 * @param {Object}   [props.edges]       Add and remove buttons around the grid (the Chart): `{ addRow,
 *                                       addColumn, removeRow( index ), removeColumn( index ), canRemoveRow,
 *                                       canRemoveColumn, labels: { addRow, addColumn, removeRow, removeColumn } }`.
 *                                       The first row and column (the names) are never removable.
 * @return {Element} The editable table.
 */
export function EditableGrid( { attributes, setAttributes, focus, setFocus, edges } ) {
	const rows = normalizeGrid( attributes.rows );
	const width = columnCount( rows );
	const { head, foot } = sections( attributes, rows );

	const alignOf = ( column ) => {
		const align = attributes.columnAlign?.[ column ];
		return [ 'start', 'center', 'end' ].includes( align ) ? { textAlign: align } : undefined;
	};

	/**
	 * Intercept a paste that is a grid, and let every other paste behave normally.
	 *
	 * @param {ClipboardEvent} event    Paste event.
	 * @param {number}         rowIndex Anchor row.
	 * @param {number}         column   Anchor column.
	 */
	const onPaste = ( event, rowIndex, column ) => {
		const data = event.clipboardData;
		if ( ! data ) {
			return;
		}

		const pasted = parseClipboardGrid(
			{ html: data.getData( 'text/html' ), text: data.getData( 'text/plain' ) },
			cleanCellHtml,
		);

		// Not a grid — a word, a sentence, a single cell. `RichText` handles it as it always has.
		if ( ! pasted ) {
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		setAttributes( pasteGrid( attributes, rowIndex, column, pasted ) );
	};

	/**
	 * One cell, as the element the page will use.
	 *
	 * @param {string} value     Cell content.
	 * @param {number} rowIndex  Row index.
	 * @param {number} column    Column index.
	 * @param {string} tag       `th` or `td`.
	 * @param {string} scope     Scope attribute, or undefined.
	 * @param {number} [colSpan] Columns spanned: a spanning footer (F66).
	 * @return {Element} The cell.
	 */
	const cell = ( value, rowIndex, column, tag, scope, colSpan ) => (
		<RichText
			key={ column }
			tagName={ tag }
			scope={ scope }
			colSpan={ colSpan }
			style={ alignOf( column ) }
			value={ value }
			onChange={ ( next ) => setAttributes( setCell( attributes, rowIndex, column, next ) ) }
			onFocus={ () => setFocus( { row: rowIndex, column } ) }
			onPaste={ ( event ) => onPaste( event, rowIndex, column ) }
			placeholder={
				0 === rowIndex && null !== head
					? __( 'Heading', 'jumpblocks' )
					: __( 'Cell', 'jumpblocks' )
			}
			aria-label={ sprintf(
				/* translators: 1: row number, 2: column number. Both one-based. */
				__( 'Row %1$d, column %2$d', 'jumpblocks' ),
				rowIndex + 1,
				column + 1,
			) }
			/*
			 * A cell is one line of content, not a document. Enter inside one would otherwise split
			 * the block, and Shift+Enter already gives a line break where someone wants one.
			 */
			disableLineBreaks={ false }
			__unstableDisableFormats={ false }
		/>
	);

	/**
	 * One row, in the section it belongs to.
	 *
	 * @param {Array}  cells    Row cells.
	 * @param {number} rowIndex Row index.
	 * @return {Element} The row.
	 */
	const row = ( cells, rowIndex ) => (
		<tr
			key={ rowIndex }
			className={
				[
					focus.row === rowIndex ? 'is-focused-row' : '',
					( attributes.emphasizedRows ?? [] ).includes( rowIndex ) ? 'is-emphasized' : '',
				]
					.filter( Boolean )
					.join( ' ' ) || undefined
			}
		>
			{ cells.map( ( value, column ) => {
				if ( rowIndex === head ) {
					return cell( value, rowIndex, column, 'th', 'col' );
				}
				if ( attributes.headerColumn && 0 === column ) {
					return cell( value, rowIndex, column, 'th', 'row' );
				}
				return cell( value, rowIndex, column, 'td', undefined );
			} ) }
			{ edges && (
				<td className="jb-grid-edge" contentEditable={ false }>
					{ rowIndex === head ? (
						<Button size="small" icon={ plus } label={ edges.labels.addColumn } showTooltip onClick={ edges.addColumn } />
					) : (
						edges.canRemoveRow && (
							<Button size="small" icon={ lineSolid } label={ edges.labels.removeRow } showTooltip onClick={ () => edges.removeRow( rowIndex ) } />
						)
					) }
				</td>
			) }
		</tr>
	);

	const body = rows
		.map( ( cells, index ) => ( { cells, index } ) )
		.filter( ( entry ) => entry.index !== head && entry.index !== foot );

	return (
		<table className="jb-table__table">
			{ /*
			   * `<caption>` must be the table's first child or it is not a caption — before
			   * `<colgroup>`, which is why it is written here rather than appended after it.
			   */ }
			{ ! attributes.noCaption && (
				<RichText
					tagName="caption"
					// Hidden (F66): shown dimmed here, as every screen-reader-only text is in the canvas.
					className={ attributes.captionHidden ? 'jb-table__caption jb-sr-only' : 'jb-table__caption' }
					value={ attributes.caption ?? '' }
					onChange={ ( caption ) => setAttributes( { caption } ) }
					placeholder={ __( 'Add a caption (optional)', 'jumpblocks' ) }
				/>
			) }

			<colgroup>
				{ Array.from( { length: width }, ( _, column ) => {
					const stored = attributes.columnWidths?.[ column ];
					return (
						<col
							key={ column }
							style={ 'string' === typeof stored && stored ? { width: stored } : undefined }
						/>
					);
				} ) }
				{ edges && <col className="jb-grid-edge-col" /> }
			</colgroup>

			{ null !== head && (
				<thead>
					{ edges && (
						<tr className="jb-grid-edge-row" contentEditable={ false }>
							{ Array.from( { length: width }, ( _, column ) => (
								<td key={ column } className="jb-grid-edge">
									{ column > 0 && edges.canRemoveColumn && (
										<Button size="small" icon={ lineSolid } label={ edges.labels.removeColumn } showTooltip onClick={ () => edges.removeColumn( column ) } />
									) }
								</td>
							) ) }
							<td className="jb-grid-edge" />
						</tr>
					) }
					{ row( rows[ head ], head ) }
				</thead>
			) }
			<tbody>{ body.map( ( entry ) => row( entry.cells, entry.index ) ) }</tbody>
			{ edges && (
				<tbody>
					<tr className="jb-grid-edge-row" contentEditable={ false }>
						<td className="jb-grid-edge" colSpan={ width + 1 }>
							<Button size="small" icon={ plus } onClick={ edges.addRow }>
								{ edges.labels.addRow }
							</Button>
						</td>
					</tr>
				</tbody>
			) }
			{ null !== foot && (
				<tfoot>
					{ attributes.footerSpan ? (
						// One cell across every column (F66), holding the first cell, as on the page.
						<tr className={ ( attributes.emphasizedRows ?? [] ).includes( foot ) ? 'is-emphasized' : undefined }>
							{ cell( rows[ foot ][ 0 ] ?? '', foot, 0, 'td', undefined, width ) }
						</tr>
					) : (
						row( rows[ foot ], foot )
					) }
				</tfoot>
			) }
		</table>
	);
}

export default EditableGrid;
