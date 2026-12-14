import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	SOURCES,
	sourceOf,
	isSetAnywhere,
	overriddenAt,
	combinedSourceOf,
	setForEveryScreen,
	countSet,
	valueUnlessDefault,
	defaultsFrom,
} from '../cascade.js';

test( 'a value set at this breakpoint reads as set on the block', () => {
	const value = { desktop: 'spacing.large', mobile: 'spacing.small' };

	assert.deepEqual( sourceOf( value, 'desktop' ), { source: SOURCES.BLOCK, from: 'desktop' } );
	assert.deepEqual( sourceOf( value, 'mobile' ), { source: SOURCES.BLOCK, from: 'mobile' } );
} );

test( 'a breakpoint with no value of its own names where it inherits from', () => {
	const value = { desktop: 'spacing.large' };

	assert.deepEqual( sourceOf( value, 'tablet' ), {
		source: SOURCES.BREAKPOINT,
		from: 'desktop',
	} );
	assert.deepEqual( sourceOf( value, 'mobile' ), {
		source: SOURCES.BREAKPOINT,
		from: 'desktop',
	} );
} );

test( 'mobile inherits from tablet when tablet is the nearer source', () => {
	const value = { desktop: 'spacing.large', tablet: 'spacing.medium' };

	assert.deepEqual( sourceOf( value, 'mobile' ), {
		source: SOURCES.BREAKPOINT,
		from: 'tablet',
	} );
} );

test( 'an unset control reports no source rather than a site one', () => {
	// The guarantee ADR-013 turns on: a dot must never name a layer that does not exist. A
	// control with no site-wide layer behind it says `none`, and the UI draws nothing.
	assert.deepEqual( sourceOf( undefined, 'desktop' ), { source: SOURCES.NONE, from: null } );
	assert.deepEqual( sourceOf( {}, 'mobile' ), { source: SOURCES.NONE, from: null } );
} );

test( 'a site layer is reported only when the control declares one', () => {
	assert.equal( sourceOf( undefined, 'desktop' ).source, SOURCES.NONE );
	assert.equal( sourceOf( undefined, 'desktop', { site: true } ).source, SOURCES.SITE );
} );

test( 'a block value outranks the site layer', () => {
	assert.deepEqual( sourceOf( 'color.primary', 'desktop', { site: true } ), {
		source: SOURCES.BLOCK,
		from: 'desktop',
	} );
} );

test( 'isSetAnywhere sees a value set only at a narrow breakpoint', () => {
	// The In Use tab must be a reliable inventory. A mobile-only value is in use on the block even
	// while the panel is showing desktop; hiding it would make the tab lie by omission.
	assert.equal( isSetAnywhere( { mobile: 'spacing.small' } ), true );
	assert.equal( isSetAnywhere( 'spacing.large' ), true );
	assert.equal( isSetAnywhere( undefined ), false );
	assert.equal( isSetAnywhere( {} ), false );
} );

test( 'override badges exclude desktop', () => {
	// Badging desktop would put a D on nearly every set row, and the badge would stop meaning
	// anything. It earns its place by being unusual.
	assert.deepEqual( overriddenAt( { desktop: 'a' } ), [] );
	assert.deepEqual( overriddenAt( 'a' ), [] );
	assert.deepEqual( overriddenAt( { desktop: 'a', mobile: 'b' } ), [ 'mobile' ] );
	assert.deepEqual( overriddenAt( { desktop: 'a', tablet: 'b', mobile: 'c' } ), [
		'tablet',
		'mobile',
	] );
} );

test( 'override badges appear for a narrow-only value', () => {
	assert.deepEqual( overriddenAt( { mobile: 'b' } ), [ 'mobile' ] );
} );

test( 'a multi-attribute control reads as set when any one side is set', () => {
	const values = [ undefined, 'spacing.small', undefined, undefined ];

	assert.deepEqual( combinedSourceOf( values, 'desktop' ), {
		source: SOURCES.BLOCK,
		from: 'desktop',
	} );
} );

test( 'a multi-attribute control reports the narrowest inherited source', () => {
	// One side inherits from desktop, another from tablet. The tooltip should name tablet — the
	// layer a change here would actually have to override.
	const values = [ { desktop: 'a' }, { desktop: 'a', tablet: 'b' } ];

	assert.deepEqual( combinedSourceOf( values, 'mobile' ), {
		source: SOURCES.BREAKPOINT,
		from: 'tablet',
	} );
} );

test( 'a fully unset multi-attribute control reports none', () => {
	assert.deepEqual( combinedSourceOf( [ undefined, undefined ], 'desktop' ), {
		source: SOURCES.NONE,
		from: null,
	} );
} );

test( 'a non-responsive value is read and reset at desktop on a smaller screen', () => {
	const values = { hide: true, unset: undefined };

	assert.deepEqual( setForEveryScreen( values, [ 'hide', 'unset' ], 'tablet' ), [ 'hide' ] );
	assert.deepEqual( setForEveryScreen( values, [ 'hide', 'unset' ], 'mobile' ), [ 'hide' ] );
	// At desktop the ordinary reading already says "set".
	assert.deepEqual( setForEveryScreen( values, [ 'hide', 'unset' ], 'desktop' ), [] );
} );

test( 'in a mixed row, a value set at this size comes before the non-responsive ones', () => {
	const border = { color: 'color.primary', width: { desktop: '1px', mobile: '3px' } };

	assert.deepEqual( setForEveryScreen( border, [ 'color' ], 'mobile' ), [] );
	// Nothing at tablet, so the color: never the width, which is inherited there.
	assert.deepEqual( setForEveryScreen( border, [ 'color' ], 'tablet' ), [ 'color' ] );
	assert.deepEqual( setForEveryScreen( border, [], 'tablet' ), [] );
} );

test( 'a desktop value hidden by a per-screen one is left alone', () => {
	const stops = { from: { desktop: '#111111', tablet: '#222222' }, to: '#333333' };

	assert.deepEqual( setForEveryScreen( stops, [ 'from', 'to' ], 'mobile' ), [ 'to' ] );
	assert.deepEqual( setForEveryScreen( { from: stops.from }, [ 'from' ], 'tablet' ), [] );
} );

test( 'countSet counts attributes in use, not breakpoints', () => {
	const values = [ 'a', { desktop: 'b', mobile: 'c' }, undefined, {} ];

	assert.equal( countSet( values ), 2 );
} );

test( 'a value equal to its declared default reads as unset', () => {
	// WordPress materialises block.json defaults into the attributes object, so `tagName` arrives
	// as 'p' on a block nobody has touched. Counting that as a choice made the In Use tab report
	// settings on an untouched block — caught by the shell specs, not by review.
	assert.equal( valueUnlessDefault( 'p', 'p' ), undefined );
	assert.equal( isSetAnywhere( valueUnlessDefault( 'p', 'p' ) ), false );
} );

test( 'a value differing from its default is a real choice', () => {
	assert.equal( valueUnlessDefault( 'h2', 'p' ), 'h2' );
	assert.equal( isSetAnywhere( valueUnlessDefault( 'h2', 'p' ) ), true );
} );

test( 'an attribute with no declared default is untouched', () => {
	assert.equal( valueUnlessDefault( 'font-size.large', undefined ), 'font-size.large' );
	assert.equal( valueUnlessDefault( undefined, undefined ), undefined );
} );

test( 'defaults are compared by value, so object defaults work', () => {
	assert.equal( valueUnlessDefault( { a: 1 }, { a: 1 } ), undefined );
	assert.deepEqual( valueUnlessDefault( { a: 2 }, { a: 1 } ), { a: 2 } );
} );

test( 'defaultsFrom reads only attributes that declare a default', () => {
	assert.deepEqual(
		defaultsFrom( {
			tagName: { type: 'string', default: 'p' },
			fontSize: { type: 'string' },
			content: { type: 'string', default: '' },
		} ),
		{ tagName: 'p', content: '' },
	);
} );
