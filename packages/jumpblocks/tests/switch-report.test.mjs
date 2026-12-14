/**
 * The switch report's figures (ADR-146): whose hours they are, and when a page may be called clean.
 * Run: node --test tests/switch-report.test.mjs
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execPath } from 'node:process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { pageStatus, readTiming, shotLabel } from '../../../tools/switcher/report.mjs';

const REPORT = fileURLToPath( import.meta.resolve( '../../../tools/switcher/report.mjs' ) );
const at = ( minute ) => new Date( Date.UTC( 2026, 10, 26, 15, minute ) ).toISOString();

function withLog( lines, check ) {
	const dir = mkdtempSync( join( tmpdir(), 'jb-report-' ) );
	const file = join( dir, 'timing.jsonl' );
	try {
		writeFileSync( file, lines.map( ( l ) => ( 'string' === typeof l ? l : JSON.stringify( l ) + '\n' ) ).join( '' ) );
		check( file );
	} finally {
		rmSync( dir, { recursive: true } );
	}
}

test( 'one phase keeps a person’s time and a machine’s apart', () =>
	withLog(
		[
			{ at: at( 0 ), phase: 'fixes', event: 'start', by: 'machine' },
			{ at: at( 1 ), phase: 'fixes', event: 'add', minutes: 45, by: 'person' },
			{ at: at( 5 ), phase: 'fixes', event: 'stop' },
		],
		( file ) => {
			const t = readTiming( file );
			assert.deepEqual( [ t.person, t.machine, t.total ], [ 45, 5, 50 ] );
		},
	) );

test( 'a stop closes its own timer, and one with no name closes the latest', () =>
	withLog(
		[
			{ at: at( 0 ), phase: 'fixes', event: 'start', by: 'person' },
			{ at: at( 10 ), phase: 'fixes', event: 'start', by: 'machine' },
			{ at: at( 20 ), phase: 'fixes', event: 'stop', by: 'person' },
			{ at: at( 40 ), phase: 'fixes', event: 'stop' },
			{ at: at( 50 ), phase: 'review', event: 'start', by: 'person' },
		],
		( file ) => {
			const t = readTiming( file );
			assert.deepEqual( [ t.person, t.machine ], [ 20, 30 ] );
			assert.deepEqual( t.phases.filter( ( p ) => p.open ).map( ( p ) => p.phase ), [ 'review' ] );
		},
	) );

test( 'a broken line costs only itself, and the next entry starts its own line', () =>
	withLog( [ { at: at( 0 ), phase: 'a', event: 'add', minutes: 10, by: 'person' } ], ( file ) => {
		appendFileSync( file, '{"at":"2026-11-26T15:0' );
		execFileSync( execPath, [ REPORT, 'timing', file, 'add', 'b', '5', '--by', 'machine' ] );
		const t = readTiming( file );
		assert.deepEqual( [ t.person, t.machine, t.skipped ], [ 10, 5, [ 2 ] ] );
	} ) );

test( 'a page is clean only when every width was compared and is close', () => {
	const status = ( differ, flags = 0 ) => pageStatus( { flags, differ, lookAbove: 20 } );
	assert.equal( status( [ 0, 5, 20 ] ), 'clean' );
	assert.equal( status( [ 0, 5, 21 ] ), 'look' );
	assert.equal( status( [ 0, null, null ] ), 'look' );
	assert.equal( status( [ 0, 5, undefined ] ), 'look' );
	assert.equal( status( [ null, null, null ], 1 ), 'person' );
} );

test( 'pages that share a slug do not share screenshots', () => {
	const pages = [ { id: 4, slug: 'about' }, { id: 9, slug: 'about' }, { id: 5, slug: 'home' } ];
	assert.deepEqual( pages.map( ( p ) => shotLabel( p, pages ) ), [ '4-about', '9-about', 'home' ] );
} );
