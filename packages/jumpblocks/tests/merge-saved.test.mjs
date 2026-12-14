/**
 * Edits made while a save runs (ADR-095, amended 2026-11-30), on the Styles page and in the Design
 * sidebar.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { mergeSaved, same } from '../src/design/mergeSaved.js';

test( 'with nothing edited, the server’s answer wins', () => {
	const sent = { links: { color: '#FFF', hoverColor: 'junk' } };
	const response = { links: { color: '#fff', hoverColor: null } };
	assert.equal( mergeSaved( sent, sent, response ), response );
} );

test( 'two settings in one section are judged separately', () => {
	const merged = mergeSaved(
		{ links: { color: '#FFF', hoverColor: 'junk', style: null } },
		{ links: { color: '#FFF', hoverColor: 'junk', style: 'none' } },
		{ links: { color: '#fff', hoverColor: null, style: null } },
	);
	assert.deepEqual( merged, { links: { color: '#fff', hoverColor: null, style: 'none' } } );
} );

test( 'a value the server corrected or refused keeps a newer edit', () => {
	assert.deepEqual( mergeSaved( { a: '#FFF', b: 'junk' }, { a: '#000', b: '#111' }, { a: '#fff' } ), { a: '#000', b: '#111' } );
} );

test( 'a value cleared or removed during the save stays that way', () => {
	assert.deepEqual( mergeSaved( { a: 1, b: 2, c: 3 }, { a: 1, b: null }, { a: 1, b: 2, c: 3 } ), { a: 1, b: null } );
	// One state of two, then the last one, which the Styles page writes as null.
	assert.deepEqual( mergeSaved( { default: 1, hover: 2 }, { default: 1 }, { default: 1, hover: 2 } ), { default: 1 } );
	assert.deepEqual( mergeSaved( { bg: { hover: 2 } }, { bg: null }, { bg: { hover: 2 } } ), { bg: null } );
	// Reset all.
	assert.deepEqual( mergeSaved( { palette: { colors: { a: 1 } } }, { palette: {} }, { palette: { colors: { a: 1 } } } ), { palette: {} } );
} );

test( 'a fluid size and an uploaded icon are one value each', () => {
	const icon = { label: 'A', viewBox: '0 0 1 1', body: '<path/>' };
	assert.deepEqual( mergeSaved( { min: '1px', max: '2px' }, { min: '1px', max: '3px' }, null ), { min: '1px', max: '3px' } );
	assert.deepEqual( mergeSaved( { a: icon }, { a: { ...icon, label: 'B' } }, [] ), { a: { ...icon, label: 'B' } } );
} );

test( 'PHP’s empty map and a different key order do not read as unsaved', () => {
	for ( const [ sent, current, response ] of [
		[ { a: 'junk' }, {}, [] ],
		[ { a: 'junk' }, { a: null }, [] ],
		[ { a: 1, b: 2 }, { b: 2, a: 1 }, { a: 1, b: 2 } ],
	] ) {
		assert.ok( same( mergeSaved( sent, current, response ), response ) );
	}
	assert.deepEqual( mergeSaved( [], { a: 1 }, [] ), { a: 1 } );
} );
