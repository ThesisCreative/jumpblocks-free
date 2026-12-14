import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { colorName, sharedText, stepReading } from '../readings.js';

const steps = [
	{ value: 'spacing.none', label: '0' },
	{ value: 'spacing.xxxs', label: '4' },
	{ value: 'spacing.medium', label: '16', heading: 'Medium (old scale) · 16px' },
	{ value: 'radius.full', label: 'Full', note: '9999 px' },
];

describe( 'a step slider', () => {
	test( 'unset is "Not set" at no step, and a real 0 is the first step', () => {
		for ( const value of [ undefined, null, '' ] ) {
			assert.deepEqual( stepReading( { steps, value } ), { at: -1, own: false, heading: 'Not set', text: 'Not set' } );
		}
		assert.deepEqual( stepReading( { steps, value: 'spacing.none' } ), { at: 0, own: true, heading: '0 px', text: '0' } );
	} );

	test( 'a custom value reads as itself at no step, even 0', () => {
		assert.deepEqual( stepReading( { steps, value: 131, valueText: '131px' } ), { at: -1, own: false, heading: '131px', text: '131px' } );
		assert.equal( stepReading( { steps, value: 0 } ).text, '0' );
		// A value the cell cannot show as a number is still not unset.
		assert.equal( stepReading( { steps, value: undefined, valueText: 'auto' } ).text, 'auto' );
	} );

	test( 'an unset value stands at its default step, which is not its own', () => {
		assert.deepEqual( stepReading( { steps, defaultValue: 'spacing.xxxs' } ), { at: 1, own: false, heading: '4 px', text: '4' } );
	} );

	test( 'an old-scale step is named as old, and other steps keep their headings', () => {
		const old = stepReading( { steps, value: 'spacing.medium' } );
		assert.equal( old.heading, 'Medium (old scale) · 16px' );
		assert.equal( old.text, old.heading );
		assert.equal( stepReading( { steps, value: 'radius.full' } ).heading, 'Full · 9999 px' );
	} );
} );

test( 'a linked cell over different sides lists them, and is unset only when all are', () => {
	assert.equal( sharedText( [ undefined, undefined ] ), undefined );
	assert.equal( sharedText( [ '10px', '10px' ] ), '10px' );
	assert.equal( sharedText( [ '32 px', undefined, '2rem' ] ), '32 px, Not set, 2rem' );
} );

test( 'a color is named by its slot or its custom value, whether or not a list has it', () => {
	assert.equal( colorName( 'color.neutral-900' ), 'neutral-900' );
	assert.equal( colorName( '#AABBCC80' ), '#AABBCC80' );
	assert.equal( colorName( undefined ), 'Not set' );
	assert.equal( colorName( '' ), 'Not set' );
} );
