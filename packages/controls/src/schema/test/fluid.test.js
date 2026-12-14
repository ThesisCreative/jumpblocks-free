import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { fluidClamp, isFluid } from '../fluid.js';
import { normalizeValue, toCss } from '../values.js';

describe( 'fluidClamp (ADR-098)', () => {
	// The type scale's own clamps, shipped in `Tokens::DEFAULTS`. A fluid custom size has to move
	// exactly the way the steps beside it do, so the formula is pinned to them.
	test( 'reproduces the shipped type scale', () => {
		assert.equal(
			fluidClamp( { min: '1.5rem', max: '1.75rem' } ),
			'clamp(1.5rem, 1.426rem + 0.37vw, 1.75rem)',
		);
		assert.equal(
			fluidClamp( { min: '2.25rem', max: '3rem' } ),
			'clamp(2.25rem, 2.028rem + 1.111vw, 3rem)',
		);
		assert.equal(
			fluidClamp( { min: '3rem', max: '4.5rem' } ),
			'clamp(3rem, 2.556rem + 2.222vw, 4.5rem)',
		);
	} );

	test( 'px is converted to rem', () => {
		assert.equal(
			fluidClamp( { min: '36px', max: '54px' } ),
			'clamp(2.25rem, 1.917rem + 1.667vw, 3.375rem)',
		);
	} );

	test( 'invalid pairs are dropped, not corrected', () => {
		assert.equal( fluidClamp( { min: '54px', max: '36px' } ), null );
		assert.equal( fluidClamp( { min: '36px', max: '36px' } ), null );
		assert.equal( fluidClamp( { min: '2vw', max: '3rem' } ), null );
		assert.equal( fluidClamp( { min: 'calc(1px)', max: '3rem' } ), null );
		assert.equal( fluidClamp( { min: '36px' } ), null );
		assert.equal( isFluid( '36px' ), false );
	} );

	test( 'toCss resolves a fluid custom value, bare or inside the token envelope', () => {
		const clamp = 'clamp(2.25rem, 1.917rem + 1.667vw, 3.375rem)';
		assert.equal( toCss( { min: '36px', max: '54px' } ), clamp );
		assert.equal( toCss( { token: 'font-size.xx-large', custom: { min: '36px', max: '54px' } } ), clamp );
		// An invalid fluid custom falls back to the token, as an absent custom would.
		assert.match(
			toCss( { token: 'font-size.xx-large', custom: { min: '54px', max: '36px' } } ),
			/^var\(--jb--font-size--xx-large[,)]/,
		);
	} );

	test( 'normalizeValue keeps a valid fluid custom and drops an invalid one', () => {
		// This is what dropped the editor's fluid size on the floor before ADR-098 taught it.
		assert.deepEqual(
			normalizeValue( { token: 'font-size.xx-large', custom: { min: '36px', max: '54px' } } ),
			{ token: 'font-size.xx-large', custom: { min: '36px', max: '54px' } },
		);
		assert.equal(
			normalizeValue( { token: 'font-size.xx-large', custom: { min: '54px', max: '36px' } } ),
			'font-size.xx-large',
		);
	} );
} );
