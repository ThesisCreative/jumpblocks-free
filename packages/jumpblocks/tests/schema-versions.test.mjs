/**
 * `includes/Schema/versions.json` must match the `SCHEMA_VERSION` each block's editor stamps (ADR-115).
 *
 * The validator tells a machine writer which version to write from that file, so a block whose editor
 * moves to v3 while the file still says 2 would have every correct page flagged.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join( dirname( fileURLToPath( import.meta.url ) ), '..' );
const versions = JSON.parse( readFileSync( join( root, 'includes/Schema/versions.json' ), 'utf8' ) );

const editorVersions = {};
for ( const slug of readdirSync( join( root, 'src/blocks' ) ) ) {
	const meta = join( root, 'src/blocks', slug, 'block.json' );
	const index = join( root, 'src/blocks', slug, 'index.js' );
	if ( ! existsSync( meta ) || ! existsSync( index ) ) {
		continue;
	}
	const { name, attributes } = JSON.parse( readFileSync( meta, 'utf8' ) );
	const stamped = readFileSync( index, 'utf8' ).match( /const SCHEMA_VERSION\s*=\s*(\d+)/ );
	editorVersions[ name ] = stamped ? Number( stamped[ 1 ] ) : attributes.schemaVersion?.default ?? 1;
}

test( 'every block is listed, at the version its editor stamps', () => {
	assert.ok( Object.keys( editorVersions ).length >= 20 );
	assert.deepEqual( versions, editorVersions );
} );
