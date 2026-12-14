/**
 * `rules.js` against the approved prototype's own `layout()` (ADR-129 §4).
 *
 * The prototype is copied verbatim into `fixtures/prototype-layout.js`; this runs both on the same
 * answers and requires the same decisions: every preset at every size in every variant, then 600
 * mixed recipes from a fixed seed. Only the names differ (the prototype's answers predate the
 * recipe schema), and `toPrototype()` is the whole translation, with one decision taken past the
 * prototype (2026-11-23): "When it runs out of room" also folds on every phone, which at phone size
 * is the prototype's "On phones only".
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

import { layout, diffLayouts, PAGES } from './fixtures/prototype-layout.js';
import { SIZE_KEYS, place, describeChange, sizesChanged } from '../src/rules.js';

const data = JSON.parse( readFileSync( new URL( '../../jumpblocks/includes/Content/header-recipe-presets.json', import.meta.url ) ) );

const merge = ( base, over ) => {
	const out = { ...base };
	for ( const [ key, value ] of Object.entries( over ) ) {
		out[ key ] = value && 'object' === typeof value && ! Array.isArray( value ) && base[ key ] && 'object' === typeof base[ key ] ? merge( base[ key ], value ) : value;
	}
	return out;
};

const preset = ( id ) => merge( data.defaults, data.presets[ id ].recipe );

const MAIN = [ 'Services', 'Industries', 'About', 'Insights', 'Contact' ];
const SECOND = [ 'Careers', 'Form ADV', 'Client login' ];

// Recipe → the prototype's answers.
const toPrototype = ( recipe, links, second, size ) => ( {
	topRow: { none: 'none', 'contact-strip': 'contact', announcement: 'announce', 'contact-social': 'contactSocial' }[ recipe.topRow ],
	logoPos: 'center' === recipe.logoPosition ? 'center' : 'left',
	menuAlign: { 'beside-logo': 'logo', center: 'center', end: 'right' }[ recipe.menuAlignment ],
	linksSource: 'empty' === recipe.mainMenu.source ? 'none' : 'pages',
	pageOrder: links,
	pageChecked: Object.fromEntries( links.map( ( label ) => [ label, true ] ) ),
	placeholders: false,
	cta: recipe.button.isShown,
	ctaLabel: recipe.button.label,
	ctaStyle: recipe.button.style,
	ctaPhone: { hide: 'hide', 'top-bar': 'top', 'menu-panel': 'menu' }[ recipe.button.onPhone ],
	second: recipe.secondMenu.isShown,
	secondChecked: Object.fromEntries( second.map( ( label ) => [ label, true ] ) ),
	fold: 'out-of-room' === recipe.menuFolds && 'phone' === size ? 'phone' : { 'out-of-room': 'room', 'tablet-and-phone': 'tablet', phone: 'phone', always: 'always' }[ recipe.menuFolds ],
	sticky: 'yes',
	shrink: true,
	panelType: 'full-screen' === recipe.menuPanel.kind ? 'full' : 'side',
	panelSide: recipe.menuPanel.side,
	panelWidth: recipe.menuPanel.width.value,
	panelUnit: recipe.menuPanel.width.unit,
	panelPos: recipe.menuPanel.coversHeader ? 'covers' : 'below',
	backdrop: recipe.menuPanel.backdrop,
	extraContact: recipe.panelContent.hasContactDetails,
	extraSocial: recipe.panelContent.hasSocialIcons,
	mega: {},
	cond: {},
} );

const VARIANTS = { default: 'same', transparent: 'transparent', minimal: 'minimal' };

// Both engines on one recipe at one size; the fields that must agree.
const both = ( recipe, size, variant, links = MAIN, second = SECOND ) => {
	// The prototype lists second-menu pages in its own page order.
	const ordered = PAGES.filter( ( p ) => second.includes( p ) );
	const ref = layout( toPrototype( recipe, links, ordered, size ), size, false, { variant: VARIANTS[ variant ] } );
	const ours = place( recipe, size, { links, secondLinks: ordered, variant } );
	return {
		ref: { fold: ref.fold, menuButton: ref.hasBtn, overflow: ref.overflow, button: ref.ctaLoc, stranded: ref.stranded, bar: ref.barList, panel: ref.panelList, above: ref.above },
		// The prototype never drew search (2026-12-05): it has its own test below.
		ours: { fold: ours.fold, menuButton: ours.menuButton, overflow: ours.overflow, button: ours.button, stranded: ours.stranded, bar: ours.bar.filter( ( b ) => 'Search' !== b ), panel: ours.panel.filter( ( b ) => 'Search' !== b ), above: ours.above },
		raw: { ref, ours },
	};
};

// Stacked (2026-11-24) gives the menu a row of its own, which the prototype never drew; its own test is below.
const PAST_THE_PROTOTYPE = [ 'stacked' ];

test( 'every preset, size and variant decides as the prototype does', () => {
	const compared = data.order.filter( ( id ) => ! PAST_THE_PROTOTYPE.includes( preset( id ).logoPosition ) );
	let checked = 0;
	for ( const id of compared ) {
		for ( const size of SIZE_KEYS ) {
			for ( const variant of Object.keys( VARIANTS ) ) {
				const { ref, ours } = both( preset( id ), size, variant );
				assert.deepEqual( ours, ref, `${ id } at ${ size }, ${ variant }` );
				++checked;
			}
		}
	}
	assert.equal( checked, compared.length * SIZE_KEYS.length * Object.keys( VARIANTS ).length );
	assert.ok( compared.length >= 7, `the comparison still covers the prototype's presets (${ compared.length })` );
} );

test( 'Stacked keeps the menu inline on its own row until the phone', () => {
	const recipe = preset( 'stacked' );
	for ( const size of [ 'desktop', 'tablet' ] ) {
		const ours = place( recipe, size, { links: MAIN } );
		assert.equal( ours.fold, false, `${ size }: the menu does not fold` );
		assert.equal( ours.overflow, false, `${ size }: the menu fits its row` );
		assert.ok( ours.bar.includes( '5 menu links' ), `${ size }: the links are in the header` );
	}
	assert.equal( place( recipe, 'phone', { links: MAIN } ).fold, true, 'phone: folds into the menu button' );
	// The row of its own is what lets it hold more than a one-row header could at tablet width.
	assert.equal( place( preset( 'corporate' ), 'tablet', { links: [ ...MAIN, 'Pricing', 'Resources' ] } ).fold, true, 'one row folds there' );
	assert.equal( place( recipe, 'tablet', { links: [ ...MAIN, 'Pricing', 'Resources' ] } ).fold, false, 'stacked does not' );
} );

// Mulberry32: a small seeded generator, so a failure names a reproducible case.
/* eslint-disable no-bitwise */
const random = ( seed ) => () => {
	seed = ( seed + 0x6d2b79f5 ) | 0;
	let t = Math.imul( seed ^ ( seed >>> 15 ), 1 | seed );
	t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
	return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;
};
/* eslint-enable no-bitwise */

const ENUMS = {
	topRow: [ 'none', 'contact-strip', 'announcement', 'contact-social' ],
	logoPosition: [ 'start', 'center' ],
	menuAlignment: [ 'beside-logo', 'center', 'end' ],
	menuFolds: [ 'out-of-room', 'tablet-and-phone', 'phone', 'always' ],
	onPhone: [ 'hide', 'top-bar', 'menu-panel' ],
	labels: [ 'Go', 'Contact us', 'Book a consultation', 'Start your free trial today' ],
};

test( '600 mixed recipes decide as the prototype does', () => {
	const next = random( 20261122 );
	const pick = ( list ) => list[ Math.floor( next() * list.length ) ];
	for ( let i = 0; i < 600; i++ ) {
		const links = [ ...MAIN, 'Pricing', 'Resources', 'Team' ].filter( () => next() < 0.6 );
		const second = SECOND.filter( () => next() < 0.6 );
		const recipe = merge( data.defaults, {
			topRow: pick( ENUMS.topRow ),
			logoPosition: pick( ENUMS.logoPosition ),
			menuAlignment: pick( ENUMS.menuAlignment ),
			mainMenu: { source: next() < 0.1 ? 'empty' : 'pages' },
			button: { isShown: next() < 0.8, label: pick( ENUMS.labels ), onPhone: pick( ENUMS.onPhone ) },
			secondMenu: { isShown: next() < 0.4 },
			menuFolds: pick( ENUMS.menuFolds ),
			panelContent: { hasContactDetails: next() < 0.5, hasSocialIcons: next() < 0.5 },
		} );
		const size = pick( SIZE_KEYS );
		const variant = next() < 0.8 ? 'default' : pick( [ 'transparent', 'minimal' ] );
		const { ref, ours } = both( recipe, size, variant, links, second );
		assert.deepEqual( ours, ref, `case ${ i } at ${ size }, ${ variant }: ${ JSON.stringify( recipe ) } links ${ links }` );
	}
} );

/*
 * The one-line notes. The prototype diffs drawn boxes, so it can also say "the menu panel changed"
 * for a geometry-only change; these are the answers that move a block between places, where both
 * must say the same words.
 */
test( 'a change that moves something says what the prototype says', () => {
	const cases = [
		[ 'phone', { button: { onPhone: 'top-bar' } }, { button: { onPhone: 'menu-panel' } } ],
		[ 'phone', { button: { onPhone: 'menu-panel' } }, { button: { onPhone: 'top-bar' } } ],
		[ 'phone', { button: { onPhone: 'menu-panel' } }, { button: { onPhone: 'hide' } } ],
		[ 'desktop', { menuFolds: 'out-of-room' }, { menuFolds: 'always' } ],
		[ 'desktop', { menuFolds: 'always' }, { menuFolds: 'out-of-room' } ],
		[ 'desktop', { secondMenu: { isShown: false } }, { secondMenu: { isShown: true } } ],
		[ 'desktop', { topRow: 'none' }, { topRow: 'announcement' } ],
	];
	for ( const [ size, from, to ] of cases ) {
		const a = merge( data.defaults, from );
		const b = merge( data.defaults, to );
		const ordered = PAGES.filter( ( p ) => SECOND.includes( p ) );
		const ref = diffLayouts(
			layout( toPrototype( a, MAIN, ordered, size ), size, false, {} ),
			layout( toPrototype( b, MAIN, ordered, size ), size, false, {} ),
		);
		const ours = describeChange( place( a, size, { links: MAIN, secondLinks: ordered } ), place( b, size, { links: MAIN, secondLinks: ordered } ) );
		assert.equal( ours.note, ref.msg, `${ size }: ${ JSON.stringify( from ) } → ${ JSON.stringify( to ) }` );
		assert.equal( ours.intoPanel, ref.intoPanel, `into the panel, ${ size }: ${ JSON.stringify( to ) }` );
	}
} );

test( 'measured fit wins over the estimate', () => {
	const recipe = preset( 'scratch' );
	assert.equal( place( recipe, 'desktop', { links: MAIN } ).fold, false, 'estimated: fits' );
	assert.equal( place( recipe, 'desktop', { links: MAIN, fits: false } ).fold, true, 'measured: does not fit' );
	assert.equal( place( preset( 'minimal' ), 'desktop', { links: MAIN, fits: true } ).fold, true, 'Always folds whatever fits' );
} );

/*
 * Random recipes rarely land near the fit line, so a few pixels of error there slip through. This
 * sweeps menus across it: 1 to 8 links of 1 to 14 letters, at every size, centered or not, with and
 * without a button, under "When it runs out of room".
 */
test( 'the fit line is where the prototype draws it, to the pixel', () => {
	let folds = 0;
	let fits = 0;
	for ( const size of SIZE_KEYS ) {
		for ( const logoPosition of [ 'start', 'center' ] ) {
			for ( const isShown of [ true, false ] ) {
				for ( let count = 1; count <= 8; count++ ) {
					for ( let letters = 1; letters <= 14; letters++ ) {
						const links = Array.from( { length: count }, ( _, i ) => String.fromCharCode( 65 + i ).repeat( letters ) );
						const recipe = merge( data.defaults, { logoPosition, button: { isShown, onPhone: 'top-bar' } } );
						const { ref, ours } = both( recipe, size, 'default', links, [] );
						assert.deepEqual( ours, ref, `${ size }, ${ logoPosition }, button ${ isShown }: ${ count } × ${ letters }` );
						if ( ours.fold ) {
							++folds;
						} else {
							++fits;
						}
					}
				}
			}
		}
	}
	assert.ok( folds > 50 && fits > 50, `the sweep crosses the line both ways (${ folds } fold, ${ fits } fit)` );
} );

test( 'a panel answer that shows only on larger screens changes nothing at Phone', () => {
	const side = merge( data.defaults, { menuPanel: { side: 'right' } } );
	const left = merge( data.defaults, { menuPanel: { side: 'left' } } );
	const at = ( recipe, size ) => place( recipe, size, { links: MAIN } );
	assert.equal( describeChange( at( side, 'phone' ), at( left, 'phone' ) ).changed, false, 'Phone: the panel is always full width' );
	assert.equal( describeChange( at( side, 'desktop' ), at( left, 'desktop' ) ).note, 'The menu panel changed.' );
	assert.deepEqual( sizesChanged( side, left, { links: MAIN } ), [ 'desktop', 'tablet' ] );
	const covers = merge( data.defaults, { menuPanel: { coversHeader: true } } );
	assert.equal( describeChange( at( side, 'phone' ), at( covers, 'phone' ) ).changed, true, 'Covers the header shows on a phone too' );
} );

test( 'search is in the bar while the menu is open, and first in the panel once it folds', () => {
	const recipe = merge( preset( 'classic' ), { search: { style: 'icon' }, menuFolds: 'phone' } );
	const desktop = place( recipe, 'desktop', { links: MAIN } );
	assert.deepEqual( desktop.bar.slice( 0, 3 ), [ 'Logo', '5 menu links', 'Search' ] );
	const phone = place( recipe, 'phone', { links: MAIN } );
	assert.ok( ! phone.bar.includes( 'Search' ) );
	assert.equal( phone.panel[ 0 ], 'Search' );
	// The row above holds it instead of the bar; minimal has none.
	assert.ok( ! place( { ...recipe, search: { style: 'top-row' } }, 'desktop', { links: MAIN } ).bar.includes( 'Search' ) );
	assert.ok( ! place( recipe, 'desktop', { links: MAIN, variant: 'minimal' } ).bar.includes( 'Search' ) );
} );
