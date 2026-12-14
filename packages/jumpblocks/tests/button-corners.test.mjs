/**
 * Core's button radius as our four custom properties (ADR-142).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { buttonCorners } from '../src/shared/buttonCorners.mjs';

const values = ( ...args ) => Object.values( buttonCorners( ...args ) );

test( 'one value sets every corner, and the Site Editor beats the theme', () => {
	assert.deepEqual( Object.keys( buttonCorners( '0' ) ), [ 'ss', 'se', 'es', 'ee' ].map( ( s ) => `--jb--button-theme-radius-${ s }` ) );
	assert.deepEqual( values( '4px', '9999px' ), [ '9999px', '9999px', '9999px', '9999px' ] );
	assert.deepEqual( values( '4px', undefined ), [ '4px', '4px', '4px', '4px' ] );
	assert.deepEqual( values( 0 ), [ '0', '0', '0', '0' ] );
} );

test( 'no radius unsets the properties, so Shape applies', () => {
	for ( const unset of [ undefined, null, '', { ref: 'styles.x' } ] ) {
		assert.deepEqual( values( unset ), [ 'initial', 'initial', 'initial', 'initial' ] );
	}
} );

test( 'physical corners map to logical ones both ways, and a missing one is 0', () => {
	const corners = { topLeft: '1px', topRight: '2px', bottomLeft: '3px', bottomRight: '4px' };
	assert.deepEqual( values( corners ), [ '1px', '2px', '3px', '4px' ] );
	assert.deepEqual( values( corners, undefined, true ), [ '2px', '1px', '4px', '3px' ] );
	assert.deepEqual( values( corners, { topLeft: '9px' } ), [ '9px', '2px', '3px', '4px' ] );
	assert.deepEqual( values( { topLeft: '1px' } ), [ '1px', '0', '0', '0' ] );
} );

test( 'a preset reference becomes its custom property', () => {
	assert.equal( values( 'var:preset|border-radius|medium' )[ 0 ], 'var(--wp--preset--border-radius--medium)' );
} );
