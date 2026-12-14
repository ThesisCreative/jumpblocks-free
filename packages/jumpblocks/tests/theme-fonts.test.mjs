/**
 * The theme's fonts as our two custom properties (ADR-142).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { themeFonts } from '../src/shared/themeFonts.mjs';

const styles = ( body, heading ) => ( { typography: { fontFamily: body }, elements: { heading: { typography: { fontFamily: heading } } } } );
const both = ( base, user = {} ) => Object.values( themeFonts( base, user, [ 'body', 'heading' ] ) );

test( 'the Site Editor beats the theme, and headings fall back to the body font', () => {
	assert.deepEqual( both( styles( 'Inter, sans-serif', 'Cardo' ) ), [ 'Inter, sans-serif', 'Cardo' ] );
	assert.deepEqual( both( styles( 'Inter, sans-serif', 'Cardo' ), styles( undefined, 'Lora' ) ), [ 'Inter, sans-serif', 'Lora' ] );
	assert.deepEqual( both( styles( 'Manrope, sans-serif' ) ), [ 'Manrope, sans-serif', 'Manrope, sans-serif' ] );
	assert.deepEqual( both( styles( 'Inter, sans-serif', 'inherit' ) ), [ 'Inter, sans-serif', 'Inter, sans-serif' ] );
	assert.deepEqual( both( {} ), [ 'initial', 'initial' ] );
} );

test( 'only the roles that follow the theme are written', () => {
	assert.deepEqual( themeFonts( styles( 'Inter', 'Cardo' ), {}, [ 'heading' ] ), { '--jb--font-family--heading': 'Cardo' } );
	assert.deepEqual( themeFonts( styles( 'Inter', 'Cardo' ), {}, [] ), {} );
} );

test( 'real stacks are kept, and presets resolve on the canvas', () => {
	for ( const stack of [ 'Cardo', '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', "'Space Grotesk', sans-serif", 'Open Sans, Arial', '"Noto Sans 日本語", sans-serif' ] ) {
		assert.equal( both( styles( stack ) )[ 0 ], stack );
	}
	for ( const preset of [ 'var:preset|font-family|body', 'var(--wp--preset--font-family--body)', 'var(--jb--body-font-family, var(--wp--preset--font-family--body))' ] ) {
		assert.equal( both( styles( preset ) )[ 0 ], 'var(--wp--preset--font-family--body)' );
	}
} );

test( 'a value that could loop, or escape its declaration, is refused', () => {
	for ( const bad of [
		'var(--jb--font-family--body)',
		'var(--jb--font-family--body, Inter)',
		'var(--jb--body-font-family, var(--jb--font-family--body))',
		'var(--anything)',
		'Inter;color:red',
		'Inter}body{x:y',
		'"Inter',
		'"</style><script>"',
		'url(x)',
		{ ref: 'styles.x' },
	] ) {
		assert.deepEqual( both( styles( bad ) ), [ 'initial', 'initial' ], JSON.stringify( bad ) );
	}
} );
