/**
 * The Stat number formatter, against the fixture PHP also runs (`tools/verify-blocks.php`).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { formatValue, plan, write } from '../src/shared/numberFormat.mjs';

const here = dirname( fileURLToPath( import.meta.url ) );
const fixture = JSON.parse( readFileSync( join( here, 'fixtures/number-format.json' ), 'utf8' ) );

// A fixture-driven suite that silently loads zero cases reports PASS while measuring nothing.
test( 'the fixture is not empty', () => {
	assert.ok( fixture.format.length >= 20 );
	assert.ok( fixture.frames.length >= 4 );
} );

for ( const c of fixture.format ) {
	test( `format: ${ c.name }`, () => {
		assert.equal( formatValue( c.raw, c.opts ), c.want );
	} );
}

for ( const c of fixture.frames ) {
	test( `frame: ${ c.name }`, () => {
		assert.equal( write( c.n, plan( c.raw, c.opts ), c.opts ), c.want );
	} );
}
