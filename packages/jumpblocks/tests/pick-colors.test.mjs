/**
 * The logo-color picker is one algorithm in two products (Michael, 2026-11-20): Styles › Colors and the
 * Jumpstarter setup wizard must suggest the same colors for the same logo. The picker ships in JumpBlocks
 * Pro since ADR-158. Pro cannot import the theme, so the code is copied; this fails the moment the
 * copies disagree on a logo.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { pickColors as plugin } from '../../jumpblocks-pro/src/hub/pickColors.js';
import { pickColors as theme } from '../../jumpstarter-theme/src/setup/color.js';

/**
 * A synthetic logo: bands of colors, a white ground and a transparent margin.
 *
 * @param {Array} bands `[ rgba, pixelCount ]` pairs.
 * @return {Uint8ClampedArray} RGBA pixels.
 */
function logo( bands ) {
	const out = [];
	for ( const [ rgba, count ] of bands ) {
		for ( let i = 0; i < count; i++ ) {
			out.push( ...rgba );
		}
	}
	return Uint8ClampedArray.from( out );
}

const LOGOS = {
	'blue and orange on white': logo( [ [ [ 255, 255, 255, 255 ], 5000 ], [ [ 31, 78, 216, 255 ], 900 ], [ [ 194, 65, 12, 255 ], 300 ], [ [ 0, 0, 0, 0 ], 400 ] ] ),
	'black wordmark with a green mark': logo( [ [ [ 250, 250, 250, 255 ], 4000 ], [ [ 17, 17, 17, 255 ], 1200 ], [ [ 22, 163, 74, 255 ], 200 ] ] ),
	'near shades merge': logo( [ [ [ 200, 30, 30, 255 ], 500 ], [ [ 205, 32, 31, 255 ], 500 ], [ [ 30, 30, 200, 255 ], 300 ] ] ),
	'nothing but white': logo( [ [ [ 255, 255, 255, 255 ], 1000 ] ] ),
};

for ( const [ name, data ] of Object.entries( LOGOS ) ) {
	test( `both products pick the same colors: ${ name }`, () => {
		assert.deepEqual( plugin( data ), theme( data ) );
	} );
}

test( 'a black wordmark is kept, not thrown away as outline', () => {
	assert.ok( plugin( LOGOS[ 'black wordmark with a green mark' ] ).includes( '#111111' ) );
} );

test( 'the test can fail: a picker that drops black disagrees', () => {
	const dropsBlack = ( data ) => plugin( data ).filter( ( hex ) => '#111111' !== hex );
	assert.notDeepEqual( dropsBlack( LOGOS[ 'black wordmark with a green mark' ] ), theme( LOGOS[ 'black wordmark with a green mark' ] ) );
} );
