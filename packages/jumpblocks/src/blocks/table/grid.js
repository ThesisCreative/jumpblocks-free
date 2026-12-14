/**
 * The grid, as data. ADR-039.
 *
 * Every structural edit a table can undergo — add a row, delete a column, paste a spreadsheet — is a
 * pure function from one grid to another. They live here rather than inside the component for the
 * reason the schema modules do: a function that takes a grid and returns a grid can be tested
 * without an editor, and `deleteColumn` forgetting to also delete that column's width is exactly the
 * bug that never shows up until someone opens a real page.
 *
 * **Column-parallel arrays travel with the grid.** `columnWidths` and `columnAlign` are indexed by
 * column, so inserting a column at index 1 has to shift both of them too. Wrapping all three in one
 * value and one set of operations is what makes that impossible to forget.
 *
 * The editable component beside this is `EditableGrid.js`, not `Grid.js`, and the distance in those
 * names is deliberate: macOS is case-insensitive by default, so a `Grid.js` here would *be* this
 * file. It was, briefly — writing the component silently replaced this module, and the only symptom
 * was webpack reporting that `normalizeGrid` had stopped existing.
 */

/**
 * A cell that has never been filled in.
 */
const EMPTY = '';

/**
 * How many columns a grid has, which is its widest row.
 *
 * @param {Array} rows Rows.
 * @return {number} Column count.
 */
export function columnCount( rows ) {
	return ( rows ?? [] ).reduce( ( widest, row ) => Math.max( widest, ( row ?? [] ).length ), 0 );
}

/**
 * Force a grid to a rectangle of strings.
 *
 * Stored content can be ragged — a paste, a hand-edited post, an older schema — and every consumer
 * downstream assumes rectangular. Doing it once here means the renderer, the editor and the
 * operations below all agree about the shape.
 *
 * @param {Array} rows Rows, possibly ragged.
 * @return {Array} Rectangular rows.
 */
export function normalizeGrid( rows ) {
	const source = Array.isArray( rows ) ? rows.filter( Array.isArray ) : [];
	const width = columnCount( source );

	return source.map( ( row ) =>
		Array.from( { length: width }, ( _, index ) =>
			'string' === typeof row[ index ] ? row[ index ] : EMPTY,
		),
	);
}

/**
 * A blank grid of the given size.
 *
 * @param {number} rows    Row count.
 * @param {number} columns Column count.
 * @return {Array} Rows.
 */
export function blankGrid( rows, columns ) {
	return Array.from( { length: Math.max( 1, rows ) }, () =>
		Array.from( { length: Math.max( 1, columns ) }, () => EMPTY ),
	);
}

/**
 * Insert one item into a column-parallel array, keeping it aligned with the grid.
 *
 * @param {Array}  list Column-parallel array.
 * @param {number} at   Index to insert at.
 * @return {Array} New array.
 */
function insertInto( list, at ) {
	const next = [ ...( list ?? [] ) ];
	next.splice( at, 0, undefined );
	return next;
}

/**
 * Remove one item from a column-parallel array.
 *
 * @param {Array}  list Column-parallel array.
 * @param {number} at   Index to remove.
 * @return {Array} New array.
 */
function removeFrom( list, at ) {
	const next = [ ...( list ?? [] ) ];
	next.splice( at, 1 );
	return next;
}

/**
 * Trailing empty entries carry no information and would otherwise grow forever as columns are added
 * and removed.
 *
 * @param {Array} list Column-parallel array.
 * @return {Array|undefined} Trimmed array, or undefined when nothing is left.
 */
function trim( list ) {
	const next = [ ...( list ?? [] ) ];
	while (
		next.length &&
		( undefined === next[ next.length - 1 ] || null === next[ next.length - 1 ] )
	) {
		next.pop();
	}
	return next.length ? next : undefined;
}

/**
 * Add a row.
 *
 * @param {Object} grid State holding `rows`.
 * @param {number} at   Index the new row takes.
 * @return {Object} Attribute patch.
 */
export function insertRow( grid, at ) {
	const rows = normalizeGrid( grid.rows );
	const width = Math.max( 1, columnCount( rows ) );
	const next = [ ...rows ];

	const index = Math.max( 0, Math.min( at, rows.length ) );
	next.splice( index, 0, Array.from( { length: width }, () => EMPTY ) );

	// Emphasized rows are stored by index (F66), so the ones below move down with their rows.
	return grid.emphasizedRows?.length
		? { rows: next, emphasizedRows: grid.emphasizedRows.map( ( row ) => ( row >= index ? row + 1 : row ) ) }
		: { rows: next };
}

/**
 * Remove a row.
 *
 * The last row is not removable: a table with no rows renders nothing, and the block would look
 * deleted while still being there. The caller sees an unchanged grid and can disable the control.
 *
 * @param {Object} grid State holding `rows`.
 * @param {number} at   Row index.
 * @return {Object} Attribute patch.
 */
export function deleteRow( grid, at ) {
	const rows = normalizeGrid( grid.rows );
	if ( rows.length <= 1 || at < 0 || at >= rows.length ) {
		return { rows };
	}

	const patch = { rows: rows.filter( ( _, index ) => index !== at ) };

	// And move up when a row above them goes; a deleted emphasized row takes its mark with it.
	if ( grid.emphasizedRows?.length ) {
		const marked = grid.emphasizedRows
			.filter( ( row ) => row !== at )
			.map( ( row ) => ( row > at ? row - 1 : row ) );
		patch.emphasizedRows = marked.length ? marked : undefined;
	}
	return patch;
}

/**
 * Add a column, shifting the column-parallel arrays with it.
 *
 * @param {Object} grid State holding `rows`, `columnWidths` and `columnAlign`.
 * @param {number} at   Index the new column takes.
 * @return {Object} Attribute patch.
 */
export function insertColumn( grid, at ) {
	const rows = normalizeGrid( grid.rows );
	const width = columnCount( rows );
	const index = Math.max( 0, Math.min( at, width ) );

	return {
		rows: rows.map( ( row ) => {
			const next = [ ...row ];
			next.splice( index, 0, EMPTY );
			return next;
		} ),
		columnWidths: trim( insertInto( grid.columnWidths, index ) ),
		columnAlign: trim( insertInto( grid.columnAlign, index ) ),
	};
}

/**
 * Remove a column, and its width and alignment with it.
 *
 * @param {Object} grid State holding `rows`, `columnWidths` and `columnAlign`.
 * @param {number} at   Column index.
 * @return {Object} Attribute patch.
 */
export function deleteColumn( grid, at ) {
	const rows = normalizeGrid( grid.rows );
	const width = columnCount( rows );

	// As with rows: a table with no columns is a table that looks deleted.
	if ( width <= 1 || at < 0 || at >= width ) {
		return { rows };
	}

	return {
		rows: rows.map( ( row ) => row.filter( ( _, index ) => index !== at ) ),
		columnWidths: trim( removeFrom( grid.columnWidths, at ) ),
		columnAlign: trim( removeFrom( grid.columnAlign, at ) ),
	};
}

/**
 * Write one cell.
 *
 * @param {Object} grid   State holding `rows`.
 * @param {number} row    Row index.
 * @param {number} column Column index.
 * @param {string} value  New cell content.
 * @return {Object} Attribute patch.
 */
export function setCell( grid, row, column, value ) {
	const rows = normalizeGrid( grid.rows );
	if ( ! rows[ row ] || undefined === rows[ row ][ column ] ) {
		return { rows };
	}

	return {
		rows: rows.map( ( cells, r ) =>
			r === row ? cells.map( ( cell, c ) => ( c === column ? value : cell ) ) : cells,
		),
	};
}

/**
 * Read a grid out of pasted clipboard data.
 *
 * Two formats, because the two ways people get data into a table are different:
 *
 * - **`text/html` containing a `<table>`** — what Excel, Numbers, Google Sheets and any web page
 *   put on the clipboard. Parsed as markup so a cell keeps its bold and its links.
 * - **`text/plain` with tabs** — the fallback the same applications also provide. Tabs only:
 *   splitting on commas would turn "Smith, J." into two cells, and a comma is far likelier to be
 *   prose than a delimiter.
 *
 * Returns null when the clipboard is not a grid, which is the signal to let the normal paste happen
 * — pasting a word into a cell must stay pasting a word into a cell.
 *
 * @param {Object}   data         Clipboard payload.
 * @param {string}   data.html    `text/html` content.
 * @param {string}   data.text    `text/plain` content.
 * @param {Function} sanitizeHtml Turns cell markup into the subset a cell may hold.
 * @return {Array|null} Rows, or null when this is not a grid.
 */
export function parseClipboardGrid( { html = '', text = '' }, sanitizeHtml = ( value ) => value ) {
	if ( html && html.includes( '<table' ) ) {
		const doc = document.implementation.createHTMLDocument( '' );
		doc.body.innerHTML = html;
		const table = doc.querySelector( 'table' );

		if ( table ) {
			const rows = [ ...table.querySelectorAll( 'tr' ) ].map( ( tr ) =>
				[ ...tr.querySelectorAll( 'th,td' ) ].map( ( cell ) =>
					sanitizeHtml( cell.innerHTML.trim() ),
				),
			);

			const filled = rows.filter( ( row ) => row.length );
			if ( filled.length ) {
				return normalizeGrid( filled );
			}
		}
	}

	// A single cell's worth of text is not a paste of a grid, however many words it has.
	if ( text && text.includes( '\t' ) ) {
		const rows = text
			.replace( /\r\n?/g, '\n' )
			.replace( /\n$/, '' )
			.split( '\n' )
			.map( ( line ) => line.split( '\t' ) );

		if ( rows.length && rows.some( ( row ) => row.length > 1 ) ) {
			return normalizeGrid( rows );
		}
	}

	return null;
}

/**
 * Drop a pasted grid into an existing one, anchored at a cell.
 *
 * Anchored rather than replacing, because that is what every spreadsheet does and what makes paste
 * useful more than once: someone pastes a column of prices into the column they are standing in, not
 * over the whole table. The grid grows to fit — pasting five rows into the last row adds four — so
 * nothing is silently truncated.
 *
 * Column-parallel arrays are widened, never reordered: a paste adds columns on the right, so the
 * widths and alignments already set keep the columns they were describing.
 *
 * @param {Object} grid     State holding `rows`, `columnWidths` and `columnAlign`.
 * @param {number} atRow    Row index to anchor at.
 * @param {number} atColumn Column index to anchor at.
 * @param {Array}  pasted   Rectangular pasted grid.
 * @return {Object} Attribute patch.
 */
export function pasteGrid( grid, atRow, atColumn, pasted ) {
	const rows = normalizeGrid( grid.rows );
	const incoming = normalizeGrid( pasted );

	if ( ! incoming.length ) {
		return { rows };
	}

	const row = Math.max( 0, atRow );
	const column = Math.max( 0, atColumn );
	const height = Math.max( rows.length, row + incoming.length );
	const width = Math.max( columnCount( rows ), column + columnCount( incoming ) );

	const next = Array.from( { length: height }, ( _row, r ) =>
		Array.from( { length: width }, ( _cell, c ) => {
			const from = incoming[ r - row ]?.[ c - column ];
			return undefined === from ? rows[ r ]?.[ c ] ?? EMPTY : from;
		} ),
	);

	return { rows: next };
}

/**
 * The line kinds a stored `borderMode` names, as render.php spells them (QA 2026-11-20).
 *
 * @param {string} mode Stored combination: all, none, or kinds joined with `-`.
 * @return {string} Space-separated words: outer, rows, columns.
 */
export const lineWords = ( mode ) => {
	if ( 'all' === mode ) {
		return 'outer rows columns';
	}
	return 'none' === mode ? '' : mode.split( '-' ).join( ' ' );
};
