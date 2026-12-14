import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
	EXTRA_COLORS,
	LEGACY,
	LEGACY_NEAREST,
	currentTokenFor,
	isLegacyToken,
	SCALES,
	TOKEN_GROUPS,
	isKnownToken,
	isTokenId,
	parseTokenId,
	toCssVar,
	tokenIdsFor,
	tokenValues,
	generateNeutrals,
	resolvePalette,
	mixHex,
	parseHex,
	DEFAULTS,
	NEUTRAL_MIX,
} from '../tokens.js';

describe( 'token ids', () => {
	test( 'accepts well-formed ids', () => {
		for ( const id of [ 'spacing.large', 'color.neutral-100', 'font-size.xx-large', 'radius.none' ] ) {
			assert.equal( isTokenId( id ), true, id );
		}
	} );

	test( 'rejects CSS values that contain a dot', () => {
		// The whole reason the group must start with a letter: a bare string has to be
		// unambiguously either a token id or a CSS value (attributes.md §3.2).
		for ( const value of [ '1.5rem', '0.25em', '.5rem', '23px', '2.0' ] ) {
			assert.equal( isTokenId( value ), false, value );
		}
	} );

	test( 'rejects malformed ids', () => {
		for ( const value of [ 'spacing', 'spacing.', '.large', 'Spacing.large', 'spacing.Large', '', null, 7 ] ) {
			assert.equal( isTokenId( value ), false, String( value ) );
		}
	} );

	test( 'parses into group and slug', () => {
		assert.deepEqual( parseTokenId( 'color.neutral-100' ), { group: 'color', slug: 'neutral-100' } );
		assert.equal( parseTokenId( 'nope' ), null );
	} );
} );

describe( 'resolution to custom properties', () => {
	test( 'maps each group through its prefix', () => {
		// The property name is what this asserts; the fallback after the comma is ADR-064's and is
		// covered by its own test below.
		assert.ok( toCssVar( 'spacing.large' ).startsWith( 'var(--jb--spacing--large,' ) );
		assert.ok( toCssVar( 'color.primary' ).startsWith( 'var(--jb--color--primary,' ) );
		// `font-size.display` used to be asserted here — it has not been in the scale since ADR-018
		// cut it to six steps, and nobody noticed because the old assertion only checked prefix
		// mapping, which succeeds for any slug at all. A real step is checked instead.
		assert.ok( toCssVar( 'font-size.x-large' ).startsWith( 'var(--jb--font-size--x-large,' ) );
		assert.ok( toCssVar( 'breakpoint.tablet' ).startsWith( 'var(--jb--breakpoint--tablet' ) );
	} );

	test( 'every reference carries its shipped default as a fallback (ADR-064)', () => {
		// An undefined custom property invalidates the whole declaration, which is the mechanism
		// behind the collapse Milestone 2 fixed. The fallback closes the class rather than the case.
		assert.equal( toCssVar( 'color.primary' ), 'var(--jb--color--primary,#1f4ed8)' );
		assert.equal( toCssVar( 'radius.medium' ), 'var(--jb--radius--medium,0.5rem)' );

		// Generated neutrals too — they have no DEFAULTS entry, so they read the shipped ramp.
		// Leaving them out would have skipped the half of the palette most likely to be undefined.
		assert.ok( /^var\(--jb--color--neutral-100,#[0-9a-f]{6}\)$/.test( toCssVar( 'color.neutral-100' ) ) );
	} );

	test( 'the mapping is uniform — every group is --jb--{group}--{slug}', () => {
		// It used to carry one exception: `radius` had to become
		// `--wp--preset--border-radius--*` to match core's name. Owning the namespace (ADR-007)
		// removed the special case, so this asserts the absence of a rule rather than a rule.
		assert.ok( toCssVar( 'radius.medium' ).startsWith( 'var(--jb--radius--medium,' ) );
	} );

	test( 'no token resolves to a WordPress preset property', () => {
		// The regression that matters. Borrowing `--wp--preset--*` meant the plugin only worked
		// under our own theme: under Twenty Twenty-Five the spacing slugs are `20…80`, so every
		// declaration became invalid and padding silently collapsed to zero.
		for ( const group of Object.keys( SCALES ) ) {
			for ( const id of tokenIdsFor( group ) ) {
				assert.ok(
					! toCssVar( id ).includes( '--wp--' ),
					`${ id } resolves to a theme-owned property: ${ toCssVar( id ) }`,
				);
			}
		}
	} );

	test( 'unknown group emits nothing rather than guessing', () => {
		// tokens.md §7: a missing token should be visible in the snapshot diff, not papered
		// over with a default that looks almost right.
		assert.equal( toCssVar( 'shadow.large' ), null );
		assert.equal( toCssVar( 'not-a-token' ), null );
	} );
} );

describe( 'scales', () => {
	test( 'every slug is kebab-stable', () => {
		// Core rewrites preset slugs through _wp_to_kebab_case() when generating custom
		// properties, which inserts a hyphen after a leading digit (2xs -> 2-xs). A slug that
		// does not survive that transformation unchanged would make the token id and its own
		// variable diverge. ADR-004.
		const kebab = ( s ) =>
			s
				.replace( /([a-z])([A-Z])/g, '$1-$2' )
				.replace( /([0-9])([a-zA-Z])/g, '$1-$2' )
				.replace( /([a-zA-Z])([0-9])/g, '$1-$2' )
				.toLowerCase();

		for ( const [ group, slugs ] of Object.entries( SCALES ) ) {
			for ( const slug of slugs ) {
				// The neutral ramp is legitimately letter-then-digit; core leaves the existing
				// hyphen alone, so compare against the slug's own hyphenation.
				if ( /^[a-z-]+-[0-9]+$/.test( slug ) ) {
					continue;
				}
				assert.equal( kebab( slug ), slug, `${ group }.${ slug } is not kebab-stable` );
			}
		}
	} );

	test( 'no slug begins with a digit', () => {
		for ( const slugs of Object.values( SCALES ) ) {
			for ( const slug of slugs ) {
				assert.equal( /^[0-9]/.test( slug ), false, slug );
			}
		}
	} );

	test( 'every scale has a prefix and every prefix has a scale', () => {
		assert.deepEqual( Object.keys( SCALES ).sort(), Object.keys( TOKEN_GROUPS ).sort() );
	} );

	test( 'ids are listed in scale order, not alphabetical', () => {
		assert.deepEqual( tokenIdsFor( 'radius' ), [
			'radius.none',
			'radius.small',
			'radius.medium',
			'radius.large',
			'radius.x-large',
			'radius.full',
		] );
	} );

	test( 'isKnownToken distinguishes syntax from existence', () => {
		assert.equal( isTokenId( 'spacing.enormous' ), true );
		assert.equal( isKnownToken( 'spacing.enormous' ), false );
		assert.equal( isKnownToken( 'spacing.large' ), true );
	} );
} );

describe( 'cross-language fixture', () => {
	test( 'matches the fixture PHP is asserted against', () => {
		// The PHP resolver (JumpBlocks\Styles\Tokens::to_css_var) is asserted against this same
		// file. Two implementations that can silently disagree is how generated CSS and editor
		// preview drift apart (tokens.md §7).
		const path = fileURLToPath( new URL( '../__fixtures__/tokens.json', import.meta.url ) );
		const fixture = JSON.parse( readFileSync( path, 'utf8' ) );

		for ( const [ tokenId, expected ] of Object.entries( fixture.resolve ) ) {
			assert.equal( toCssVar( tokenId ), expected, tokenId );
		}
		for ( const tokenId of fixture.unresolvable ) {
			assert.equal( toCssVar( tokenId ), null, tokenId );
		}
	} );

	test( 'fixture covers every token in every scale, legacy included', () => {
		const path = fileURLToPath( new URL( '../__fixtures__/tokens.json', import.meta.url ) );
		const fixture = JSON.parse( readFileSync( path, 'utf8' ) );
		const all = Object.keys( SCALES ).flatMap( ( group ) => [
			...tokenIdsFor( group ),
			...( LEGACY[ group ] ?? [] ).map( ( slug ) => `${ group }.${ slug }` ),
			// Pro's accents, which free resolves too (ADR-109).
			...( 'color' === group ? EXTRA_COLORS.map( ( slug ) => `color.${ slug }` ) : [] ),
		] );
		assert.deepEqual( Object.keys( fixture.resolve ).sort(), all.sort() );
	} );
} );

describe( 'the spacing scale (ADR-103)', () => {
	const PX = { none: 0, xxxs: 4, xxs: 8, xs: 16, s: 24, m: 32, l: 48, xl: 64, xxl: 96, xxxl: 128 };

	test( 'offers none, then nine fixed steps on the agreed grid', () => {
		assert.deepEqual( SCALES.spacing, Object.keys( PX ) );
		for ( const [ slug, px ] of Object.entries( PX ) ) {
			const value = DEFAULTS.spacing[ slug ];
			assert.ok( ! value.startsWith( 'clamp(' ), `${ slug } is fixed` );
			assert.equal( 0 === px ? '0' : `${ px / 16 }rem`, value, `${ slug } is ${ px }px` );
		}
	} );

	test( 'old slugs still resolve, at their old values, but are not offered', () => {
		for ( const slug of LEGACY.spacing ) {
			const id = `spacing.${ slug }`;
			assert.equal( isKnownToken( id ), true, `${ id } resolves` );
			assert.equal( isLegacyToken( id ), true );
			assert.equal( tokenIdsFor( 'spacing' ).includes( id ), false, `${ id } is not offered` );
			assert.ok( tokenValues()[ id ], `${ id } is emitted` );
		}
		assert.equal( DEFAULTS.spacing.medium, '1rem' );
		assert.ok( DEFAULTS.spacing.large.startsWith( 'clamp(' ) );
	} );

	test( 'no old slug shares a spelling with a new one', () => {
		for ( const slug of LEGACY.spacing ) {
			assert.equal( SCALES.spacing.includes( slug ), false, slug );
		}
	} );

	test( 'every old slug maps to a current step', () => {
		for ( const slug of LEGACY.spacing ) {
			const next = LEGACY_NEAREST.spacing[ slug ];
			assert.ok( SCALES.spacing.includes( next ), `${ slug } → ${ next }` );
			assert.equal( currentTokenFor( `spacing.${ slug }` ), `spacing.${ next }` );
		}
		assert.equal( currentTokenFor( 'spacing.m' ), 'spacing.m' );
		assert.equal( isLegacyToken( 'spacing.m' ), false );
	} );
} );

describe( 'palette resolution', () => {
	test( 'every token in every scale has a shipped value', () => {
		// The whole point of ADR-007: a token that resolves to a property nobody defines is the
		// bug this replaced. `var(--jb--x)` with no `--jb--x` invalidates the declaration, so
		// padding silently becomes 0 and color inherits from the theme.
		const values = tokenValues();
		for ( const group of Object.keys( SCALES ) ) {
			for ( const id of tokenIdsFor( group ) ) {
				assert.ok( values[ id ], `${ id } has no value` );
			}
		}
	} );

	test( 'neutral generation is deterministic', () => {
		assert.deepEqual(
			generateNeutrals( '#ffffff', '#14161a' ),
			generateNeutrals( '#ffffff', '#14161a' ),
		);
	} );

	test( 'the ramp is tinted by the seeds, not fixed gray', () => {
		const warm = generateNeutrals( '#fffaf5', '#2a1a0a' )[ 'neutral-300' ];
		const { r, b } = parseHex( warm );
		assert.ok( r > b, `expected a warm neutral, got ${ warm }` );
	} );

	test( 'seed overrides flow through to the neutrals', () => {
		const dark = resolvePalette( { base: '#14161a', contrast: '#ffffff' } );
		assert.equal( dark.base, '#14161a' );
		assert.notEqual( dark[ 'neutral-100' ], resolvePalette()[ 'neutral-100' ] );
	} );

	test( 'an edited neutral survives a brand change', () => {
		// Regeneration must never clobber a deliberate choice (ADR-011).
		const palette = resolvePalette( { primary: '#ff0000', 'neutral-500': '#123456' } );
		assert.equal( palette[ 'neutral-500' ], '#123456' );
	} );

	test( 'a junk seed cannot take the ramp down with it', () => {
		// Every color token must always have a value. An undefined custom property invalidates
		// the whole declaration, so one bad seed would silently un-style every block using a
		// neutral — the exact failure ADR-007 exists to remove.
		const palette = resolvePalette( { base: 'not-a-color' } );
		assert.equal( palette.base, DEFAULTS.color.base );
		for ( const slug of Object.keys( NEUTRAL_MIX ) ) {
			assert.ok( palette[ slug ], `${ slug } is missing` );
		}
	} );

	test( 'every color token survives arbitrary junk overrides', () => {
		const junk = { base: 42, contrast: null, primary: '', 'neutral-500': 'rgb(1,2,3)' };
		const palette = resolvePalette( junk );
		for ( const slug of SCALES.color ) {
			assert.ok( palette[ slug ], `${ slug } is missing` );
		}
	} );

	test( 'mixing clamps out-of-range percentages', () => {
		assert.equal( mixHex( '#000000', '#ffffff', -50 ), '#000000' );
		assert.equal( mixHex( '#000000', '#ffffff', 150 ), '#ffffff' );
	} );

	test( 'shorthand hex parses like longhand', () => {
		assert.deepEqual( parseHex( '#fff' ), parseHex( '#ffffff' ) );
	} );

	test( 'PHP and JS agree on values and the generated ramp', () => {
		const path = fileURLToPath( new URL( '../__fixtures__/tokens.json', import.meta.url ) );
		const fixture = JSON.parse( readFileSync( path, 'utf8' ) );
		assert.deepEqual( tokenValues(), fixture.values );
		assert.deepEqual( generateNeutrals( '#ffffff', '#14161a' ), fixture.neutrals.default );
		assert.deepEqual( generateNeutrals( '#fffaf5', '#2a1a0a' ), fixture.neutrals.warm );
		assert.deepEqual( generateNeutrals( '#14161a', '#ffffff' ), fixture.neutrals.inverted );
	} );
} );
