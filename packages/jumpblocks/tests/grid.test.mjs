/**
 * The grid operations. ADR-039.
 *
 * These are pure functions from one grid to another, so they get real unit tests rather than a
 * browser. The cases worth pinning are the ones a component test would never reach: a column
 * deletion that forgets the column's width, a paste that is not actually a grid, and the two
 * operations that must refuse to empty the table.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	blankGrid,
	columnCount,
	deleteColumn,
	deleteRow,
	insertColumn,
	insertRow,
	normalizeGrid,
	parseClipboardGrid,
	pasteGrid,
	setCell,
} from '../src/blocks/table/grid.js';

test( 'a ragged grid is squared off, and non-strings become empty cells', () => {
	const grid = normalizeGrid( [ [ 'a', 'b', 'c' ], [ 'd' ], [ 'e', null, 7 ] ] );

	assert.deepEqual( grid, [
		[ 'a', 'b', 'c' ],
		[ 'd', '', '' ],
		[ 'e', '', '' ],
	] );
} );

test( 'garbage in the rows attribute produces an empty grid, not a crash', () => {
	assert.deepEqual( normalizeGrid( undefined ), [] );
	assert.deepEqual( normalizeGrid( 'nope' ), [] );
	assert.deepEqual( normalizeGrid( [ 'nope', 42 ] ), [] );
	assert.equal( columnCount( undefined ), 0 );
} );

test( 'blankGrid never produces a table with nothing in it', () => {
	assert.deepEqual( blankGrid( 0, 0 ), [ [ '' ] ] );
	assert.deepEqual( blankGrid( 2, 3 ), [ [ '', '', '' ], [ '', '', '' ] ] );
} );

test( 'inserting a row matches the width of the grid it joins', () => {
	const { rows } = insertRow( { rows: [ [ 'a', 'b' ], [ 'c', 'd' ] ] }, 1 );

	assert.deepEqual( rows, [ [ 'a', 'b' ], [ '', '' ], [ 'c', 'd' ] ] );
} );

test( 'inserting a column shifts the widths and alignments with it', () => {
	/*
	 * The bug this exists for. `columnWidths` and `columnAlign` are indexed by column, so a column
	 * added at index 1 that does not shift them leaves every later column wearing its neighbor's
	 * width — visible only on a real page, and only once someone has set widths at all.
	 */
	const next = insertColumn(
		{
			rows: [ [ 'a', 'b', 'c' ] ],
			columnWidths: [ '10%', '20%', '30%' ],
			columnAlign: [ 'start', 'center', 'end' ],
		},
		1,
	);

	assert.deepEqual( next.rows, [ [ 'a', '', 'b', 'c' ] ] );
	assert.deepEqual( next.columnWidths, [ '10%', undefined, '20%', '30%' ] );
	assert.deepEqual( next.columnAlign, [ 'start', undefined, 'center', 'end' ] );
} );

test( 'deleting a column deletes its width and alignment too', () => {
	const next = deleteColumn(
		{
			rows: [ [ 'a', 'b', 'c' ] ],
			columnWidths: [ '10%', '20%', '30%' ],
			columnAlign: [ 'start', 'center', 'end' ],
		},
		1,
	);

	assert.deepEqual( next.rows, [ [ 'a', 'c' ] ] );
	assert.deepEqual( next.columnWidths, [ '10%', '30%' ] );
	assert.deepEqual( next.columnAlign, [ 'start', 'end' ] );
} );

test( 'column-parallel arrays do not grow trailing holes forever', () => {
	// Add a column at the end with nothing set on it, and there is nothing to record.
	const next = insertColumn( { rows: [ [ 'a' ] ], columnWidths: [ '10%' ], columnAlign: [] }, 1 );

	assert.deepEqual( next.columnWidths, [ '10%' ] );
	assert.equal( next.columnAlign, undefined );
} );

test( 'the last row and the last column cannot be deleted', () => {
	// A table with no rows renders nothing, so the block would look deleted while still being there.
	assert.deepEqual( deleteRow( { rows: [ [ 'a' ] ] }, 0 ).rows, [ [ 'a' ] ] );
	assert.deepEqual( deleteColumn( { rows: [ [ 'a' ] ] }, 0 ).rows, [ [ 'a' ] ] );
} );

test( 'an out-of-range delete changes nothing', () => {
	const rows = [ [ 'a', 'b' ], [ 'c', 'd' ] ];

	assert.deepEqual( deleteRow( { rows }, 9 ).rows, rows );
	assert.deepEqual( deleteColumn( { rows }, -1 ).rows, rows );
} );

test( 'setCell writes one cell and leaves the rest identical', () => {
	const { rows } = setCell( { rows: [ [ 'a', 'b' ], [ 'c', 'd' ] ] }, 1, 0, 'changed' );

	assert.deepEqual( rows, [ [ 'a', 'b' ], [ 'changed', 'd' ] ] );
} );

test( 'setCell on a cell that does not exist is a no-op', () => {
	const rows = [ [ 'a' ] ];

	assert.deepEqual( setCell( { rows }, 5, 5, 'x' ).rows, rows );
} );

test( 'tab-separated text is read as a grid', () => {
	const rows = parseClipboardGrid( { text: 'Plan\tPrice\nPro\t$20\n' } );

	assert.deepEqual( rows, [ [ 'Plan', 'Price' ], [ 'Pro', '$20' ] ] );
} );

test( 'ordinary text is not a grid, however many words it has', () => {
	/*
	 * The distinction that keeps paste usable: pasting a sentence into a cell has to stay pasting a
	 * sentence into a cell. Commas are not a delimiter here either — "Smith, J." is one name.
	 */
	assert.equal( parseClipboardGrid( { text: 'just some words' } ), null );
	assert.equal( parseClipboardGrid( { text: 'Smith, J., 42' } ), null );
	assert.equal( parseClipboardGrid( {} ), null );
} );

test( 'a single line with no tabs is not a grid even with newlines', () => {
	assert.equal( parseClipboardGrid( { text: 'one\ntwo\nthree' } ), null );
} );

test( 'a paste lands where the cursor is and grows the table to fit', () => {
	const next = pasteGrid(
		{ rows: [ [ 'a', 'b' ], [ 'c', 'd' ] ] },
		1,
		1,
		[ [ 'X', 'Y' ], [ 'Z', 'W' ] ],
	);

	// Anchored at (1,1): one row and one column are added rather than the paste being clipped.
	assert.deepEqual( next.rows, [
		[ 'a', 'b', '' ],
		[ 'c', 'X', 'Y' ],
		[ '', 'Z', 'W' ],
	] );
} );

test( 'a paste into an empty grid simply fills it', () => {
	const next = pasteGrid( { rows: [ [ '' ] ] }, 0, 0, [ [ 'Plan', 'Price' ], [ 'Pro', '$20' ] ] );

	assert.deepEqual( next.rows, [ [ 'Plan', 'Price' ], [ 'Pro', '$20' ] ] );
} );

test( 'pasting nothing leaves the grid alone', () => {
	const rows = [ [ 'a' ] ];

	assert.deepEqual( pasteGrid( { rows }, 0, 0, [] ).rows, rows );
} );

// F66: emphasized rows are stored by index, so they follow their rows through inserts and deletes.
test( 'an emphasized row follows its row when one is inserted above it', () => {
	const grid = { rows: [ [ 'a' ], [ 'b' ], [ 'c' ] ], emphasizedRows: [ 0, 2 ] };
	assert.deepEqual( insertRow( grid, 1 ).emphasizedRows, [ 0, 3 ] );
	assert.equal( insertRow( { rows: grid.rows }, 1 ).emphasizedRows, undefined );
} );

test( 'an emphasized row follows its row up, and a deleted one takes its mark with it', () => {
	const grid = { rows: [ [ 'a' ], [ 'b' ], [ 'c' ] ], emphasizedRows: [ 1, 2 ] };
	assert.deepEqual( deleteRow( grid, 0 ).emphasizedRows, [ 0, 1 ] );
	assert.deepEqual( deleteRow( grid, 1 ).emphasizedRows, [ 1 ] );
	assert.equal( deleteRow( { rows: grid.rows, emphasizedRows: [ 2 ] }, 2 ).emphasizedRows, undefined );
} );
