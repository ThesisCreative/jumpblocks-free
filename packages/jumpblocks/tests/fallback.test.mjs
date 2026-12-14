/**
 * Fallback HTML (ADR-139), against the fixture PHP also runs (`tools/verify-blocks.php`). The two
 * generators must agree byte for byte: a page an ability wrote has to open in the editor unchanged.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { fallbackHtml } from '../src/shared/fallback.mjs';

const here = dirname( fileURLToPath( import.meta.url ) );
const fixture = JSON.parse( readFileSync( join( here, 'fixtures/fallback.json' ), 'utf8' ) );

// A fixture-driven suite that silently loads zero cases reports PASS while measuring nothing.
test( 'the fixture is not empty', () => {
	assert.ok( fixture.html.length >= 20 );
	assert.ok( fixture.html.some( ( c ) => null === c.expected ) );
} );

for ( const c of fixture.html ) {
	test( c.name, () => {
		assert.deepEqual( fallbackHtml( c.block, c.attributes ), c.expected );
	} );
}
