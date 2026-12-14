/**
 * The JS half of the shared custom-CSS fixture.
 *
 * `tools/verify-blocks.php` runs the same file through `Styles\CustomCss`. The editor sanitizes and
 * scopes for the canvas, PHP does it for the page, and a disagreement is a designer previewing CSS
 * that the page will not produce — which is the whole reason the canvas mirror exists at all.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { sanitizeCustomCss, scopeCustomCss } from '../src/shared/customCss.js';

const here = dirname( fileURLToPath( import.meta.url ) );
const fixture = JSON.parse( readFileSync( join( here, 'fixtures/custom-css.json' ), 'utf8' ) );

// A fixture-driven suite that silently loads zero cases reports PASS while measuring nothing.
test( 'the fixture is not empty', () => {
	assert.ok( fixture.sanitize.length >= 8 );
	assert.ok( fixture.scope.length >= 8 );
} );

for ( const c of fixture.sanitize ) {
	test( `sanitize: ${ c.name }`, () => {
		assert.equal( sanitizeCustomCss( c.css ), c.want );
	} );
}

for ( const c of fixture.scope ) {
	test( `scope: ${ c.name }`, () => {
		const sanitized = sanitizeCustomCss( c.css, c.selector );
		assert.equal( '' === sanitized ? '' : scopeCustomCss( c.selector, sanitized ), c.want );
	} );
}
