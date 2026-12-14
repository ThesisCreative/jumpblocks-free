/**
 * The JS half of the shared migration fixture.
 *
 * `tools/verify-blocks.php` runs the same file through `Migrator::apply()`. Both halves asserting
 * the same cases is the only thing that keeps the editor's parse-time migration and PHP's
 * render-time migration from drifting apart.
 */

/* global structuredClone -- Node 20+ global; the plugin package has no eslint env for it. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { applyMigrations, CURRENT } from '../src/shared/migrations.mjs';

const here = dirname( fileURLToPath( import.meta.url ) );
const fixture = JSON.parse(
	readFileSync( join( here, 'fixtures/migrations/v1-to-v2.json' ), 'utf8' ),
);

test( 'the fixture is not empty', () => {
	// A fixture-driven suite that silently loads zero cases reports PASS while measuring nothing —
	// the exact failure mode `measure-render.php` shipped with for three days.
	assert.ok( fixture.cases.length >= 10, 'expected the full case list to load' );
} );

for ( const testCase of fixture.cases ) {
	test( testCase.name, () => {
		const before = structuredClone( testCase.before );
		const result = applyMigrations( testCase.subject, before );

		assert.deepEqual( result, testCase.after );

		// The input must not be mutated: PHP passes arrays by value and JS passes objects by
		// reference, so this is precisely where the two languages could diverge unnoticed.
		assert.deepEqual( before, testCase.before, 'migration mutated its input' );
	} );
}

test( 'every migration is idempotent', () => {
	for ( const testCase of fixture.cases ) {
		const once = applyMigrations( testCase.subject, structuredClone( testCase.before ) );
		const twice = applyMigrations( testCase.subject, structuredClone( once ) );

		assert.deepEqual( twice, once, `${ testCase.name } changed on a second pass` );
	}
} );

test( 'every migrated document lands on the current version', () => {
	for ( const testCase of fixture.cases ) {
		const result = applyMigrations( testCase.subject, structuredClone( testCase.before ) );
		const target = CURRENT[ testCase.subject ];
		const version = Number.isInteger( result.schemaVersion ) ? result.schemaVersion : 1;

		assert.ok(
			version >= target,
			`${ testCase.name } finished at v${ version }, below the current v${ target }`,
		);
	}
} );
