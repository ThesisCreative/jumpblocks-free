import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
	DEFAULT_UNIT,
	UNITS,
	isValidCustom,
	normalizeValue,
	parseCustom,
	resetToToken,
	resolveValue,
	setCustom,
	toCss,
	tokenOrigin,
	valuesEqual,
} from '../values.js';

describe( 'resolution', () => {
	test( 'custom wins over token', () => {
		assert.deepEqual( resolveValue( { token: 'spacing.large', custom: '23px' } ), {
			type: 'custom',
			value: '23px',
		} );
	} );

	test( 'a bare string is a pure token reference', () => {
		assert.deepEqual( resolveValue( 'spacing.large' ), { type: 'token', value: 'spacing.large' } );
	} );

	test( 'an empty object resolves to nothing', () => {
		assert.equal( resolveValue( {} ), null );
		assert.equal( resolveValue( undefined ), null );
	} );

	test( 'emits a var() for tokens and the raw value for custom', () => {
		assert.ok( toCss( 'spacing.large' ).startsWith( 'var(--jb--spacing--large,' ) );
		assert.equal( toCss( { custom: '23px' } ), '23px' );
		assert.equal( toCss( { token: 'spacing.large', custom: '23px' } ), '23px' );
	} );

	test( 'an unknown token with a custom value still renders', () => {
		// Deliberate asymmetry (attributes.md §3.2): overridden values survive a theme swap
		// that drops a token, while un-overridden ones fail visibly instead of rendering
		// something almost right.
		assert.equal( toCss( { token: 'spacing.gone', custom: '23px' } ), '23px' );
		assert.equal( toCss( 'shadow.gone' ), null );
	} );
} );

describe( 'token origin', () => {
	test( 'is retained when a token is overridden', () => {
		// Locked Decision 6: stored alongside, never instead of.
		const next = setCustom( 'spacing.large', '23px' );
		assert.deepEqual( next, { token: 'spacing.large', custom: '23px' } );
		assert.equal( tokenOrigin( next ), 'spacing.large' );
	} );

	test( 'is absent when the value never had one', () => {
		assert.deepEqual( setCustom( undefined, '23px' ), { custom: '23px' } );
		assert.equal( tokenOrigin( { custom: '23px' } ), null );
	} );

	test( 'survives repeated custom edits', () => {
		let value = setCustom( 'spacing.large', '23px' );
		value = setCustom( value, '25px' );
		value = setCustom( value, '27px' );
		assert.equal( tokenOrigin( value ), 'spacing.large' );
	} );

	test( 'reset restores the origin', () => {
		assert.equal( resetToToken( { token: 'spacing.large', custom: '23px' } ), 'spacing.large' );
		assert.equal( resetToToken( { custom: '23px' } ), undefined );
	} );
} );

describe( 'custom value validation', () => {
	test( 'accepts allowed units per group', () => {
		assert.equal( isValidCustom( '23px', 'spacing' ), true );
		assert.equal( isValidCustom( '1.5rem', 'spacing' ), true );
		assert.equal( isValidCustom( '50%', 'spacing' ), true );
		assert.equal( isValidCustom( '-8px', 'spacing' ), true );
	} );

	test( 'rejects vw on font size', () => {
		// A viewport-relative font size ignores the user's font-size preference and browser
		// zoom — a WCAG 1.4.4 failure, and accessibility is a launch requirement.
		assert.equal( UNITS[ 'font-size' ].includes( 'vw' ), false );
		assert.equal( isValidCustom( '4vw', 'font-size' ), false );
		assert.equal( isValidCustom( '4vw', 'spacing' ), true );
	} );

	test( 'rejects arbitrary CSS', () => {
		for ( const bad of [ 'calc(100% - 2rem)', 'var(--x)', '23', 'px', '', 'red' ] ) {
			assert.equal( isValidCustom( bad, 'spacing' ), false, bad );
		}
	} );

	test( 'splits into number and unit', () => {
		assert.deepEqual( parseCustom( '1.5rem' ), { number: 1.5, unit: 'rem' } );
		assert.equal( parseCustom( 'nonsense' ), null );
	} );

	test( 'defaults to px, because comps are in px', () => {
		assert.equal( DEFAULT_UNIT, 'px' );
	} );
} );

describe( 'canonical form', () => {
	test( 'a pure token collapses to the shorthand', () => {
		assert.equal( normalizeValue( { token: 'spacing.large' } ), 'spacing.large' );
		assert.equal( normalizeValue( 'spacing.large' ), 'spacing.large' );
	} );

	test( 'an empty object becomes undefined so the attribute is dropped', () => {
		assert.equal( normalizeValue( {} ), undefined );
		assert.equal( normalizeValue( { custom: '' } ), undefined );
		assert.equal( normalizeValue( { custom: '   ' } ), undefined );
	} );

	test( 'keys are emitted in fixed order', () => {
		const out = normalizeValue( { custom: '23px', token: 'spacing.large' } );
		assert.deepEqual( Object.keys( out ), [ 'token', 'custom' ] );
	} );

	test( 'normalizing is idempotent', () => {
		for ( const value of [
			'spacing.large',
			{ token: 'spacing.large' },
			{ custom: '23px' },
			{ token: 'spacing.large', custom: '23px' },
			{},
			undefined,
		] ) {
			const once = normalizeValue( value );
			assert.deepEqual( normalizeValue( once ), once );
		}
	} );

	test( 'equality compares canonical forms', () => {
		assert.equal( valuesEqual( 'spacing.large', { token: 'spacing.large' } ), true );
		assert.equal( valuesEqual( { custom: '23px' }, { custom: '23px' } ), true );
		assert.equal( valuesEqual( 'spacing.large', 'spacing.small' ), false );
		assert.equal( valuesEqual( { token: 'spacing.large', custom: '23px' }, 'spacing.large' ), false );
	} );
} );

describe( 'equality of non-token values', () => {
	test( 'two different plain values are not equal', () => {
		// Regression: normalizeValue() returns undefined for anything that is not a
		// token-reference value, so comparing normalized forms made every pair of plain
		// strings compare equal — which made the responsive normalizer drop legitimate
		// per-breakpoint overrides. Caught by the round-trip property in breakpoints.test.js.
		assert.equal( valuesEqual( 'a', 'b' ), false );
		assert.equal( valuesEqual( 'space-between', 'center' ), false );
		assert.equal( valuesEqual( 'start', 'start' ), true );
		assert.equal( valuesEqual( 3, 4 ), false );
		assert.equal( valuesEqual( 3, 3 ), true );
	} );
} );
