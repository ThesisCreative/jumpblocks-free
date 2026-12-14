import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { convertForMode } from '../modes.js';

const PX = { 'spacing.none': 0, 'spacing.xs': 16, 'spacing.s': 24, 'spacing.m': 32, 'spacing.large': 30 };
const measure = ( token ) => PX[ token ] ?? null;
// The old-scale `spacing.large` measures but is not on offer (ADR-103).
const STEPS = [ 'spacing.none', 'spacing.xs', 'spacing.s', 'spacing.m' ].map( ( value ) => ( { value } ) );
const toCustom = ( value ) => convertForMode( value, 'custom', STEPS, measure );
const toSteps = ( value, steps = STEPS ) => convertForMode( value, 'steps', steps, measure );

describe( 'Steps to Custom (ADR-037, UI rules §1)', () => {
	test( 'a step becomes its px size and keeps its token', () => {
		assert.deepEqual( toCustom( 'spacing.m' ), { token: 'spacing.m', custom: '32px' } );
		assert.deepEqual( toCustom( 'spacing.none' ), { token: 'spacing.none', custom: '0px' } );
		assert.deepEqual( toCustom( 'spacing.large' ), { token: 'spacing.large', custom: '30px' } );
	} );

	test( 'a custom value, or a token with no size, stays as it is', () => {
		for ( const value of [ { custom: '5rem' }, '2px', 'spacing.gone' ] ) {
			assert.equal( toCustom( value ), value );
		}
	} );
} );

describe( 'Custom to Steps', () => {
	test( 'snaps to the nearest step, the smaller on a tie, zero included', () => {
		assert.equal( toSteps( { custom: '23px' } ), 'spacing.s' );
		assert.equal( toSteps( { custom: '20px' } ), 'spacing.xs' );
		assert.equal( toSteps( { custom: '500px' } ), 'spacing.m' );
		assert.equal( toSteps( { custom: '0px' } ), 'spacing.none' );
		assert.equal( toSteps( '0' ), 'spacing.none' );
	} );

	test( 'its origin comes back only when it is exactly the size', () => {
		assert.equal( toSteps( { token: 'spacing.large', custom: '30px' } ), 'spacing.large' );
		assert.equal( toSteps( { token: 'spacing.m', custom: '15px' } ), 'spacing.xs' );
	} );

	test( 'a step stays itself, the old scale included', () => {
		assert.equal( toSteps( 'spacing.m' ), 'spacing.m' );
		assert.equal( toSteps( 'spacing.large' ), 'spacing.large' );
	} );

	test( 'steps in the value’s own unit are compared, never converted', () => {
		const ratios = [ { value: '1.25' }, { value: '1.5' } ];
		assert.equal( toSteps( 1.6, ratios ), '1.5' );
		assert.equal( toSteps( '24px', ratios ), '24px' );
		assert.equal( toSteps( '60%', [ { value: '50%' }, { value: '75%' } ] ), '50%' );
	} );

	test( 'a negative value stays as it is, in every form', () => {
		for ( const value of [ '-8px', '-0.5px', '-.5px', '-8', -8, '-2rem', '-1em', '-5%', { custom: '-8px' }, { token: 'spacing.s', custom: '-24px' } ] ) {
			assert.equal( toSteps( value ), value );
		}
	} );

	test( '-0 is 0, so it takes the 0 step', () => {
		for ( const value of [ '-0px', '-0', { custom: '-0.0px' } ] ) {
			assert.equal( toSteps( value ), 'spacing.none' );
		}
	} );

	test( 'a negative value takes a negative step only when it is exactly that size', () => {
		const spacing = [ '-0.05em', '-0.025em', '0em', '0.025em' ].map( ( value ) => ( { value } ) );
		assert.equal( toSteps( '-0.05em', spacing ), '-0.05em' );
		assert.equal( toSteps( '-.050em', spacing ), '-0.05em' );
		assert.equal( toSteps( '0.02em', spacing ), '0.025em' );
		for ( const value of [ '-0.04em', '-0.01em', '-1em', '-0.05px' ] ) {
			assert.equal( toSteps( value, spacing ), value );
		}
	} );

	test( 'a value that cannot be compared stays as it is', () => {
		for ( const value of [ { custom: 'auto' }, { custom: '50%' }, { custom: '5rem' }, { custom: '2em' }, '2rem', { custom: 'calc(1rem + 2px)' }, { custom: { min: '16px', max: '32px' } } ] ) {
			assert.equal( toSteps( value ), value );
		}
	} );
} );

test( 'unset stays unset in both directions', () => {
	for ( const value of [ undefined, null, {} ] ) {
		assert.equal( toCustom( value ), value );
		assert.equal( toSteps( value ), value );
	}
} );
