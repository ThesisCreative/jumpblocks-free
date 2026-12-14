/**
 * The JS half of the shared state-envelope fixture.
 *
 * `tools/verify-blocks.php` runs the same file through `Styles\States`. Both halves asserting the
 * same cases is the only thing that keeps the editor's edit-time resolution and PHP's render-time
 * resolution from drifting apart.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
	isSetAtState,
	resolveState,
	resolveStateAt,
	setAtState,
	normalizeState,
	stateInheritedFrom,
	STATES,
} from '../../controls/src/schema/states.js';
import { BREAKPOINTS, setAt } from '../../controls/src/schema/breakpoints.js';

const here = dirname( fileURLToPath( import.meta.url ) );
const fixture = JSON.parse( readFileSync( join( here, 'fixtures/states.json' ), 'utf8' ) );

// A fixture-driven suite that silently loads zero cases reports PASS while measuring nothing.
test( 'the fixture is not empty', () => {
	assert.ok( fixture.at.length >= 5 );
	assert.ok( fixture.isSetAt.length >= 4 );
	assert.ok( fixture.setStates.length >= 4 );
} );

for ( const c of fixture.at ) {
	test( `at: ${ c.name }`, () => {
		const got = resolveState( c.value ?? undefined, c.state );
		assert.deepEqual( got ?? null, c.want );
	} );
}

for ( const c of fixture.isSetAt ) {
	test( `isSetAt: ${ c.name }`, () => {
		assert.equal( isSetAtState( c.value ?? undefined, c.state ), c.want );
	} );
}

for ( const c of fixture.setStates ) {
	test( `setStates: ${ c.name }`, () => {
		/*
		 * `states` is scoped to what a block *offers*, not to everything storage accepts. The
		 * shared list is three; `jumpblocks/header` declares its own (ADR-060). A case may name
		 * that list, which is what proves the contextual states are reported when offered and
		 * stay invisible when not.
		 */
		const offered = c.states ?? STATES;
		const got = offered.filter( ( s ) => isSetAtState( c.value ?? undefined, s ) );
		assert.deepEqual( got, c.want );
	} );
}

test( 'setAtState keeps a bare value as the default state', () => {
	assert.deepEqual( setAtState( 'a', 'hover', 'b' ), { default: 'a', hover: 'b' } );
} );

test( 'a hover equal to default collapses away', () => {
	// Canonical form keeps serialized output deterministic (Principle 4), and a hover that merely
	// repeats normal is not a hover style — it is noise that would survive a later change to normal.
	assert.equal( setAtState( { default: 'a' }, 'hover', 'a' ), 'a' );
} );

test( 'clearing the last state drops the attribute', () => {
	assert.equal( setAtState( { hover: 'b' }, 'hover', undefined ), undefined );
} );

test( 'normalize collapses a lone default to the bare value', () => {
	assert.equal( normalizeState( { default: 'a' } ), 'a' );
} );

test( 'stateInheritedFrom names the source, or null when set here', () => {
	assert.equal( stateInheritedFrom( { default: 'a' }, 'hover' ), 'default' );
	assert.equal( stateInheritedFrom( { default: 'a', hover: 'b' }, 'hover' ), null );
} );

/*
 * A value that varies by breakpoint and state, in both nestings. PHP renders the same file.
 */
const combined = JSON.parse( readFileSync( join( here, 'fixtures/state-breakpoints.json' ), 'utf8' ) );

// The panel's own code, lifted from its source: both files are JSX, which Node cannot import. A
// rewrite of either fails here rather than leaving this testing a copy.
const lift = ( file, pattern ) => readFileSync( join( here, file ), 'utf8' ).match( pattern )[ 1 ];
const panel = new Function(
	...[ 'resolveState', 'setAtState', 'setAt' ],
	`return {
		read: ${ lift( '../src/blocks/button/panels.js', /export const atState = (.+);/ ) },
		write: ${ lift( '../src/blocks/button/panels.js', /export const writeState =([^]+?\n\t\t\} \));/ ) },
		putAt: ( breakpoint, responsive = true ) => ${ lift( '../../controls/src/components/ControlRow.js', /\bput: (.+),/ ) },
	};`,
)( resolveState, setAtState, setAt );

// What a responsive, state-scoped row does when its value changes (`lengthSetting`, font size).
const edit = ( v, [ state, breakpoint, next ] ) => {
	let saved;
	const stored = panel.read( { v }, 'v', state );
	panel.write( ( patch ) => ( saved = patch ), { v }, state )( 'v', panel.putAt( breakpoint )( stored, next ?? undefined ) );
	return saved.v;
};

// What a browser shows: the state's rules beat the base ones, and a narrower query beats a wider one.
const onPage = ( css, state, breakpoint ) => {
	const devices = BREAKPOINTS.slice( 0, BREAKPOINTS.indexOf( breakpoint ) + 1 ).reverse();
	return [ css[ state ], css.default ].flatMap( ( rule ) => devices.map( ( device ) => rule?.[ device ] ) ).find( ( v ) => undefined !== v );
};

test( 'the combined fixture is not empty', () => {
	assert.ok( combined.cases.length >= 7 );
} );

for ( const c of combined.cases ) {
	test( `the panel writes the fixture's value: ${ c.name }`, () => {
		assert.equal( JSON.stringify( c.edits.reduce( edit, undefined ) ), JSON.stringify( c.panel ) );
	} );

	for ( const shape of [ 'panel', 'breakpointFirst' ] ) {
		test( `the canvas shows what the page does (${ shape }): ${ c.name }`, () => {
			for ( const state of [ 'default', 'hover', 'focus', 'active', 'sticky', 'transparent' ] ) {
				for ( const breakpoint of BREAKPOINTS ) {
					const value = resolveStateAt( c[ shape ], state, breakpoint );
					const shown = undefined === value ? undefined : String( value.custom ?? value );
					assert.equal( shown, onPage( c.css, state, breakpoint ), `${ state } at ${ breakpoint }` );
				}
			}
		} );
	}
}

test( 'editing one state of a breakpoint → state value keeps the rest', () => {
	const stored = { desktop: { default: '20px', hover: '22px' }, tablet: '16px' };
	assert.deepEqual( edit( stored, [ 'hover', 'mobile', '18px' ] ), {
		default: { desktop: '20px', tablet: '16px' },
		hover: { desktop: '22px', mobile: '18px' },
	} );
	assert.deepEqual( edit( stored, [ 'default', 'tablet', '14px' ] ), {
		default: { desktop: '20px', tablet: '14px' },
		hover: '22px',
	} );
} );
