/**
 * The public schema reference (`tools/schema-reference.mjs`, ADR-114 steps 1.2 and 1.3) is current,
 * complete, and its own examples pass the validator.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { validate } from '../src/shared/validator.mjs';
import { buildReference } from '../../../tools/schema-reference.mjs';

const root = join( dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const manifest = JSON.parse(
	readFileSync( join( root, 'docs/schema/generated/manifest.json' ), 'utf8' ),
);
const names = Object.keys( manifest.blocks );

// A check over an empty manifest would pass while proving nothing.
test( 'the manifest has blocks', () => {
	assert.ok( names.length >= 30 );
} );

test( 'the committed reference matches the generator (--check exits 0)', () => {
	const run = spawnSync(
		process.execPath,
		[ join( root, 'tools/schema-reference.mjs' ), '--check' ],
		{ cwd: root, encoding: 'utf8' },
	);
	assert.equal( run.status, 0, run.stderr || run.stdout );
} );

test( 'the README lists and links every block in the manifest', () => {
	const readme = readFileSync(
		join( root, 'docs/reference/README.md' ),
		'utf8',
	);
	for ( const name of names ) {
		assert.ok(
			readme.includes( `\`${ name }\`` ),
			`${ name } missing from the README`,
		);
		assert.ok(
			readme.includes( `(blocks/${ name.split( '/' )[ 1 ] }.md)` ),
			`${ name } not linked from the README`,
		);
	}
} );

test( 'every example passes the validator with zero findings', () => {
	const { examples } = buildReference();
	assert.equal(
		examples.filter( ( e ) => names.includes( e.name ) ).length,
		names.length,
		'one example per block',
	);
	for ( const { name, markup } of examples ) {
		assert.ok(
			markup.includes( '<!-- wp:jumpblocks/' ),
			`${ name } example is empty`,
		);
		assert.deepEqual(
			// A retired block's example carries its own retired-block warning (disco-adv blkai-10).
			validate( markup, manifest ).filter( ( f ) => 'retired-block' !== f.code ),
			[],
			`${ name } example`,
		);
	}
} );

test( 'the examples would be caught if they were wrong', () => {
	// The validator is not vacuous on these examples: break one and it must say so.
	const { examples } = buildReference();
	const broken = examples[ 0 ].markup.replace(
		/"uniqueId":"[a-z0-9]{6}"/,
		'"uniqueId":"BAD"',
	);
	assert.ok(
		validate( broken, manifest ).some( ( f ) => 'bad-unique-id' === f.code ),
	);
} );
