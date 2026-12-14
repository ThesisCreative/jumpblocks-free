import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { COLOR_FORMATS, formatColor, hsvToHex, parseColor, parseEntry, readEntry } from '../colorFormat.js';

const hexOf = ( css ) => {
	const color = parseColor( css );
	return color && hsvToHex( color, color.a );
};
const shownAs = ( css ) => COLOR_FORMATS.map( ( format ) => formatColor( parseColor( css ), format ) );

// Every corner of the cube, its grays, near-black and near-white, and colors between.
const LEVELS = [ 0, 1, 2, 42, 111, 127, 128, 214, 253, 254, 255 ];
const COLORS = LEVELS.flatMap( ( r ) => LEVELS.flatMap( ( g ) => LEVELS.map( ( b ) => [ r, g, b ] ) ) );

describe( 'reading a color', () => {
	test( 'hex, rgb() and hsl(), in both CSS syntaxes, with and without opacity', () => {
		for ( const [ css, hex ] of [
			[ '#2a6', '#22aa66' ],
			[ '#2a6c', '#22aa66cc' ],
			[ '#2A6FD6', '#2a6fd6' ],
			[ ' #2a6fd6cc ', '#2a6fd6cc' ],
			[ 'rgb(42, 111, 214)', '#2a6fd6' ],
			[ 'RGBA(42,111,214,.8)', '#2a6fd6cc' ],
			[ 'rgb(42 111 214 / 80%)', '#2a6fd6cc' ],
			[ 'rgb(20%, 40%, 60%)', '#336699' ],
			[ 'hsl(16, 74%, 44%)', '#c3491d' ],
			[ 'hsla(216.28, 67.19%, 50.20%, 0.8)', '#2b6ed5cc' ],
			[ 'hsl(120deg 100% 25% / 0.5)', '#00800080' ],
			[ 'hsl(360, 100%, 50%)', '#ff0000' ],
			[ 'rgba(0, 0, 0, 0)', '#00000000' ],
		] ) {
			assert.equal( hexOf( css ), hex, css );
		}
	} );

	test( 'opacity is there only when the color says it', () => {
		assert.equal( parseColor( '#2a6fd6' ).a, undefined );
		assert.equal( parseColor( 'rgb(1, 2, 3)' ).a, undefined );
		assert.equal( parseColor( '#2a6fd6ff' ).a, 1 );
		assert.equal( parseColor( 'rgba(1, 2, 3, 1)' ).a, 1 );
	} );

	test( 'anything else, and anything out of range, is not read', () => {
		for ( const css of [
			undefined, null, '', 'red', 'transparent', 'currentColor', 'color.primary', 'var(--brand)',
			'color-mix(in srgb, currentColor 20%, transparent)', 'oklch(60% 0.1 200)', '#12', '#12345', '#ggg',
			'rgb()', 'rgb(1, 2)', 'rgb(1, 2, 3, 4, 5)', 'rgb(256, 0, 0)', 'rgb(-1, 0, 0)', 'rgb(1 2, 3)', 'rgb(1, 2, 3 / 1)',
			'rgb(10%, 2, 3)', 'rgb(1., 2, 3)', 'rgb(1, 2, 3, 1.5)', 'rgb(9deg 2 3)', 'rgb(var(--r), 2, 3)',
			'hsl(361, 10%, 10%)', 'hsl(10, 101%, 10%)', 'hsl(10, 10, 10)', 'hsl(10%, 10%, 10%)', 'x'.repeat( 5000 ),
		] ) {
			assert.equal( parseColor( css ), null, String( css ).slice( 0, 60 ) );
		}
	} );
} );

describe( 'showing a color', () => {
	test( 'each format, in whole numbers and without opacity', () => {
		assert.deepEqual( shownAs( '#2a6fd6cc' ), [ '2A6FD6', '42, 111, 214', '216, 68%, 50%' ] );
		assert.deepEqual( shownAs( '#808080' ), [ '808080', '128, 128, 128', '0, 0%, 50%' ] );
		// A hue that rounds to 360 is 0, and what shows as black or white shows no saturation.
		assert.equal( formatColor( { h: 359.9, s: 1, v: 1 }, 'hsl' ), '0, 100%, 50%' );
		assert.equal( shownAs( '#000001' )[ 2 ], '240, 0%, 0%' );
	} );

	test( 'read, shown and read again is stable in every format', () => {
		for ( const [ r, g, b ] of COLORS ) {
			const color = parseColor( `rgb(${ r }, ${ g }, ${ b })` );
			for ( const format of COLOR_FORMATS ) {
				const text = formatColor( color, format );
				const again = parseEntry( text, format );
				assert.ok( again, `${ format } ${ text }` );
				assert.equal( formatColor( again, format ), text );
				// HEX and RGB lose nothing.
				if ( 'hsl' !== format ) {
					assert.equal( hsvToHex( again ), hsvToHex( color ) );
				}
			}
		}
	} );

	test( 'every whole opacity survives being saved, in every format', () => {
		for ( let percent = 0; percent <= 100; percent++ ) {
			for ( const css of [ hsvToHex( parseColor( '#2a6fd6' ), percent / 100 ), `rgba(42, 111, 214, ${ percent / 100 })`, `hsl(216 68% 50% / ${ percent }%)` ] ) {
				const { a = 1, ...hsv } = parseColor( css );
				const saved = hsvToHex( hsv, a );
				assert.equal( Math.round( ( parseColor( saved ).a ?? 1 ) * 100 ), percent, css );
				assert.equal( hexOf( saved ), saved );
				assert.deepEqual( shownAs( saved ).slice( 0, 2 ), shownAs( css ).slice( 0, 2 ) );
			}
		}
	} );

	test( 'a typed HSL color shows as typed, a gray\'s hue included', () => {
		for ( const text of [ '216, 68%, 50%', '216, 0%, 50%', '1, 1%, 1%', '300, 100%, 100%' ] ) {
			assert.equal( formatColor( parseEntry( text, 'hsl' ), 'hsl' ), '300, 100%, 100%' === text ? '300, 0%, 100%' : text );
		}
	} );
} );

describe( 'typing a color', () => {
	const current = { ...parseColor( '#2a6fd6' ), a: 0.8 };
	const save = ( text, format, from = current ) => {
		const entry = readEntry( text, format, from );
		return entry && entry.hex;
	};

	test( 'numbers in the format shown, or a whole color in any format', () => {
		assert.equal( save( 'C2491D', 'hex' ), '#c2491dcc' );
		assert.equal( save( '194, 73, 29', 'rgb' ), '#c2491dcc' );
		assert.equal( save( '194 73 29', 'rgb' ), '#c2491dcc' );
		assert.equal( save( '120, 100%, 25%', 'hsl' ), '#008000cc' );
		for ( const format of COLOR_FORMATS ) {
			for ( const text of [ '#c2491d', 'c2491d', 'rgb(194, 73, 29)' ] ) {
				assert.equal( save( text, format ), '#c2491dcc', `${ text } in ${ format }` );
			}
			// With its own opacity, that applies too; with nothing set, it is opaque.
			assert.equal( save( 'rgb(194 73 29 / 50%)', format ), '#c2491d80' );
			assert.equal( save( '#c2491dff', format ), '#c2491d' );
			assert.equal( save( '#c2491d', format, null ), '#c2491d' );
		}
	} );

	test( 'numbers that match the ones shown save nothing, so rounding is never saved', () => {
		// The shown HSL is another hex: saving it would change the color.
		assert.notEqual( hsvToHex( parseEntry( '216, 68%, 50%', 'hsl' ) ), '#2a6fd6' );
		for ( const format of COLOR_FORMATS ) {
			const entry = readEntry( ` ${ formatColor( current, format ) } `, format, current );
			assert.equal( entry.hex, undefined );
			assert.equal( entry.hsv, current );
		}
		assert.equal( save( 'hsl(216 68% 50%)', 'hsl' ), undefined );
		assert.equal( save( '#2A6FD6', 'hsl' ), undefined );
		// Only its opacity is new: the exact color keeps it.
		assert.equal( save( 'hsl(216 68% 50% / 50%)', 'hsl' ), '#2a6fd680' );
		assert.equal( save( '216, 68%, 51%', 'hsl' ), '#2d71d7cc' );
	} );

	test( 'text that is not a color is refused', () => {
		for ( const [ text, format ] of [
			[ '', 'hex' ], [ '2A6FD', 'hex' ], [ '42, 111, 214', 'hex' ], [ 'red', 'hex' ],
			[ '42, 111, 300', 'rgb' ], [ '42, 111', 'rgb' ], [ '1e2, 0, 0', 'rgb' ],
			[ '361, 10%, 10%', 'hsl' ], [ '10, 10, 10', 'hsl' ], [ 'var(--x)', 'hsl' ],
		] ) {
			assert.equal( readEntry( text, format, current ), null, `${ text } in ${ format }` );
		}
	} );
} );
