import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
	BREAKPOINTS,
	expand,
	inheritedFrom,
	isResponsive,
	isSetAt,
	normalize,
	resolve,
	setAt,
	setExplicitAt,
} from '../breakpoints.js';

describe( 'shape detection', () => {
	test( 'identifies the envelope by its key set, not by value type', () => {
		assert.equal( isResponsive( { desktop: 'spacing.large' } ), true );
		assert.equal( isResponsive( { desktop: 'a', mobile: 'b' } ), true );
	} );

	test( 'a token value is not a responsive envelope', () => {
		// The key sets are disjoint — desktop/tablet/mobile vs token/custom — which is what
		// lets the inner value be a bare string (breakpoints.md §3).
		assert.equal( isResponsive( { token: 'spacing.large', custom: '23px' } ), false );
		assert.equal( isResponsive( 'spacing.large' ), false );
		assert.equal( isResponsive( {} ), false );
	} );
} );

describe( 'cascade', () => {
	const value = { desktop: 'spacing.xx-large', mobile: 'spacing.medium' };

	test( 'resolves down the chain mobile -> tablet -> desktop', () => {
		assert.equal( resolve( value, 'desktop' ), 'spacing.xx-large' );
		assert.equal( resolve( value, 'tablet' ), 'spacing.xx-large' );
		assert.equal( resolve( value, 'mobile' ), 'spacing.medium' );
	} );

	test( 'a bare value applies at every breakpoint', () => {
		for ( const bp of BREAKPOINTS ) {
			assert.equal( resolve( 'spacing.large', bp ), 'spacing.large' );
		}
	} );

	test( 'reports where a value is inherited from', () => {
		assert.equal( inheritedFrom( value, 'tablet' ), 'desktop' );
		assert.equal( inheritedFrom( value, 'mobile' ), 'mobile' );
		assert.equal( inheritedFrom( { tablet: 'x' }, 'desktop' ), null );
	} );

	test( 'distinguishes set-here from inherited', () => {
		assert.equal( isSetAt( value, 'desktop' ), true );
		assert.equal( isSetAt( value, 'tablet' ), false );
		assert.equal( isSetAt( value, 'mobile' ), true );
	} );

	test( 'a value with no desktop entry resolves to nothing above its breakpoint', () => {
		assert.equal( resolve( { mobile: 'spacing.small' }, 'desktop' ), undefined );
		assert.equal( resolve( { mobile: 'spacing.small' }, 'mobile' ), 'spacing.small' );
	} );

	test( 'expands with inheritance applied', () => {
		assert.deepEqual( expand( value ), {
			desktop: 'spacing.xx-large',
			tablet: 'spacing.xx-large',
			mobile: 'spacing.medium',
		} );
	} );
} );

describe( 'canonical form', () => {
	test( 'collapses to shorthand when every breakpoint agrees', () => {
		assert.equal(
			normalize( { desktop: 'spacing.large', tablet: 'spacing.large', mobile: 'spacing.large' } ),
			'spacing.large',
		);
	} );

	test( 'drops a breakpoint that restates what it inherits', () => {
		assert.deepEqual( normalize( { desktop: 'a', tablet: 'a', mobile: 'b' } ), {
			desktop: 'a',
			mobile: 'b',
		} );
	} );

	test( 'drops a mobile value equal to an inherited tablet override', () => {
		assert.deepEqual( normalize( { desktop: 'a', tablet: 'b', mobile: 'b' } ), {
			desktop: 'a',
			tablet: 'b',
		} );
	} );

	test( 'returns undefined when nothing survives', () => {
		assert.equal( normalize( {} ), undefined );
		assert.equal( normalize( undefined ), undefined );
		assert.equal( normalize( { desktop: undefined } ), undefined );
	} );

	test( 'emits keys in cascade order regardless of insertion order', () => {
		const out = normalize( { mobile: 'c', desktop: 'a', tablet: 'b' } );
		assert.deepEqual( Object.keys( out ), [ 'desktop', 'tablet', 'mobile' ] );
	} );

	test( 'normalizes token values inside the envelope', () => {
		assert.equal( normalize( { desktop: { token: 'spacing.large' } } ), 'spacing.large' );
		assert.deepEqual( normalize( { desktop: { token: 'spacing.large' }, mobile: { token: 'spacing.small' } } ), {
			desktop: 'spacing.large',
			mobile: 'spacing.small',
		} );
	} );

	test( 'a shorthand and a desktop-only object are the same design', () => {
		assert.deepEqual( normalize( { desktop: 'spacing.large' } ), normalize( 'spacing.large' ) );
	} );
} );

describe( 'round trip', () => {
	// The property that makes snapshot testing meaningful and machine generation tractable:
	// one design has exactly one serialization (breakpoints.md §3).
	const cases = [
		'spacing.large',
		{ desktop: 'spacing.large' },
		{ desktop: 'a', tablet: 'a', mobile: 'a' },
		{ desktop: 'a', tablet: 'b' },
		{ desktop: 'a', mobile: 'c' },
		{ desktop: 'a', tablet: 'b', mobile: 'c' },
		{ mobile: 'c' },
		{ desktop: { token: 'spacing.large', custom: '23px' }, mobile: 'spacing.small' },
		{},
		undefined,
	];

	test( 'normalize(expand(normalize(x))) === normalize(x)', () => {
		for ( const value of cases ) {
			const once = normalize( value );
			const round = normalize( expand( once ) );
			assert.deepEqual( round, once, JSON.stringify( value ) );
		}
	} );

	test( 'normalize is idempotent', () => {
		for ( const value of cases ) {
			const once = normalize( value );
			assert.deepEqual( normalize( once ), once, JSON.stringify( value ) );
		}
	} );

	test( 'resolution is preserved through normalization', () => {
		for ( const value of cases ) {
			const once = normalize( value );
			for ( const bp of BREAKPOINTS ) {
				assert.deepEqual( resolve( once, bp ), resolve( value, bp ), `${ JSON.stringify( value ) } @ ${ bp }` );
			}
		}
	} );
} );

describe( 'editing', () => {
	test( 'setting a breakpoint normalizes the result', () => {
		assert.equal( setAt( 'spacing.large', 'mobile', 'spacing.large' ), 'spacing.large' );
		assert.deepEqual( setAt( 'spacing.large', 'mobile', 'spacing.small' ), {
			desktop: 'spacing.large',
			mobile: 'spacing.small',
		} );
	} );

	test( 'clearing a breakpoint restores inheritance', () => {
		const value = { desktop: 'a', mobile: 'b' };
		assert.equal( setAt( value, 'mobile', undefined ), 'a' );
	} );

	test( 'setting desktop on an empty value produces a shorthand', () => {
		assert.equal( setAt( undefined, 'desktop', 'spacing.large' ), 'spacing.large' );
	} );

	test( 'setting only mobile keeps desktop unset', () => {
		assert.deepEqual( setAt( undefined, 'mobile', 'spacing.small' ), { mobile: 'spacing.small' } );
	} );
} );

describe( 'setExplicitAt, for Row columns only', () => {
	test( 'a smaller screen keeps its count when desktop reaches it', () => {
		assert.deepEqual( setExplicitAt( { desktop: 2, tablet: 3, mobile: 1 }, 'desktop', 3 ), { desktop: 3, tablet: 3, mobile: 1 } );
		// Down to 2 and back up.
		const steps = [ 3, 2, 3, 4 ].reduce(
			( value, next ) => setExplicitAt( value, 'desktop', next ),
			{ desktop: 4, tablet: 2, mobile: 1 },
		);
		assert.deepEqual( steps, { desktop: 4, tablet: 2, mobile: 1 } );
	} );

	test( 'writing or clearing one screen leaves a matching count on another', () => {
		const value = { desktop: 3, tablet: 3, mobile: 1 };
		assert.deepEqual( setExplicitAt( value, 'mobile', 3 ), { desktop: 3, tablet: 3, mobile: 3 } );
		assert.deepEqual( setExplicitAt( value, 'mobile', undefined ), { desktop: 3, tablet: 3 } );
		assert.deepEqual( setExplicitAt( value, 'tablet', undefined ), { desktop: 3, mobile: 1 } );
		assert.deepEqual( setExplicitAt( 3, 'tablet', 3 ), { desktop: 3, tablet: 3 } );
	} );

	test( 'the rest is as setAt() stores it: bare desktop, fixed order, no nulls', () => {
		assert.equal( setExplicitAt( { desktop: 3, tablet: 2 }, 'tablet', undefined ), 3 );
		assert.equal( setExplicitAt( undefined, 'desktop', 2 ), 2 );
		assert.equal( setExplicitAt( 2, 'desktop', undefined ), undefined );
		assert.equal( setExplicitAt( { desktop: 2, tablet: null }, 'desktop', 3 ), 3 );
		assert.equal( JSON.stringify( setExplicitAt( { mobile: 1, tablet: 2 }, 'desktop', 2 ) ), '{"desktop":2,"tablet":2,"mobile":1}' );
		// Every other attribute still normalizes.
		assert.equal( setAt( { desktop: 2, tablet: 3 }, 'desktop', 3 ), 3 );
	} );
} );
