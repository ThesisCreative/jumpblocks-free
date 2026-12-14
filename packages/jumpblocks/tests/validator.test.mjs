/**
 * The block markup validator (ADR-115), against the fixture PHP also runs (`tools/verify-blocks.php`).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { validate } from '../src/shared/validator.mjs';

const here = dirname( fileURLToPath( import.meta.url ) );
const fixture = JSON.parse( readFileSync( join( here, 'fixtures/validator.json' ), 'utf8' ) );

// A fixture-driven suite that silently loads zero cases reports PASS while measuring nothing.
test( 'the fixture is not empty', () => {
	assert.ok( fixture.cases.length >= 25 );
	assert.ok( fixture.cases.some( ( c ) => c.findings.length > 0 ) );
} );

for ( const c of fixture.cases ) {
	test( c.name, () => {
		assert.deepEqual( validate( c.markup, fixture.manifest, { context: c.context } ), c.findings );
	} );
}

/*
 * F62 (stress test, 2026-11-18). A machine-built page wrote `numeralSuffix: ""` for "no suffix" and
 * `markerAlign: "start"`. Both are gates the List's render.php checks against a fixed list, so both
 * were ignored on the page (a 64px period read as a second marker), and the validator could not say
 * so because block.json declared plain strings. Read from the generated manifest, the real schema.
 */
test( 'the List’s suffix and vertical align are checked against their values (F62)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const markup =
		'<!-- wp:jumpblocks/list {"schemaVersion":1,"uniqueId":"lstaaa","listType":"ordered","numeralSuffix":"","markerAlign":"start"} --><!-- /wp:jumpblocks/list -->';
	const codes = validate( markup, manifest )
		.filter( ( f ) => 'bad-enum' === f.code )
		.map( ( f ) => f.attribute )
		.sort();
	assert.deepEqual( codes, [ 'markerAlign', 'numeralSuffix' ] );

	const fine = markup.replace( '"numeralSuffix":""', '"numeralSuffix":"none"' ).replace( '"start"', '"center"' );
	assert.deepEqual( validate( fine, manifest ).filter( ( f ) => 'bad-enum' === f.code ), [] );
} );

// In the manifest only (`Manifest::ITEMS`). `42` printed `width:42`, which browsers ignore.
test( 'Table column widths are text, or null for a column left alone', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const codes = ( columnWidths ) =>
		validate( `<!-- wp:jumpblocks/table ${ JSON.stringify( { schemaVersion: 1, uniqueId: 'tblval', columnWidths } ) } /-->`, manifest ).map( ( f ) => f.code );
	assert.deepEqual( codes( [ '42%', null, '120px' ] ), [] );
	assert.deepEqual( codes( [ 42, 58 ] ), [ 'wrong-type' ] );
} );

// The values are in the manifest only (`Manifest::VALUES`), so a manifest not regenerated fails here.
test( 'a Column’s vertical alignment is checked against its values, plain and per screen', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const codes = ( justifyContent ) =>
		validate(
			`<!-- wp:jumpblocks/row {"schemaVersion":3,"uniqueId":"rowval"} --><!-- wp:jumpblocks/column ${ JSON.stringify( { schemaVersion: 2, uniqueId: 'colval', justifyContent } ) } --><!-- /wp:jumpblocks/column --><!-- /wp:jumpblocks/row -->`,
			manifest,
		).map( ( f ) => f.code );
	for ( const fine of [ 'flex-start', 'center', 'flex-end', 'space-between', { desktop: 'center', mobile: 'flex-end' } ] ) {
		assert.deepEqual( codes( fine ), [] );
	}
	for ( const bad of [ 'end', { desktop: 'center', mobile: 'end' } ] ) {
		assert.deepEqual( codes( bad ), [ 'bad-enum' ] );
	}
} );

/*
 * F63 (stress test, 2026-11-18). `imageRatio: "3/2"` matched no `data-ratio` rule, so the cards had
 * no ratio and each image kept its own height. The stored form is `3-2`.
 */
test( 'the Posts image ratio is checked against its values (F63)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const markup = ( ratio ) =>
		`<!-- wp:jumpblocks/posts {"schemaVersion":2,"uniqueId":"pstaaa","imageRatio":"${ ratio }"} /-->`;
	const bad = ( ratio ) => validate( markup( ratio ), manifest ).filter( ( f ) => 'bad-enum' === f.code );

	assert.deepEqual( bad( '3/2' ).map( ( f ) => f.attribute ), [ 'imageRatio' ] );
	assert.deepEqual( bad( '3-2' ), [] );
} );

// disco blkai-02: choices the panel offers only as a fixed set are checked, from the manifest (not block.json).
test( 'fixed-choice settings refuse values the panel never offers (disco blkai-02)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const enums = ( markup ) => validate( markup, manifest ).filter( ( f ) => 'bad-enum' === f.code ).map( ( f ) => f.attribute );
	assert.deepEqual(
		enums( '<!-- wp:jumpblocks/image {"schemaVersion":2,"uniqueId":"imgaaa","objectFit":{"desktop":"cover","mobile":"banana"}} /-->' ),
		[ 'objectFit' ],
	);
	assert.deepEqual(
		enums( '<!-- wp:jumpblocks/accordion {"schemaVersion":3,"uniqueId":"accaaa","iconStyle":"banana","iconSide":"end"} --><!-- /wp:jumpblocks/accordion -->' ),
		[ 'iconStyle' ],
	);
	assert.deepEqual(
		enums( '<!-- wp:jumpblocks/image {"schemaVersion":2,"uniqueId":"imgbbb","objectFit":"contain"} /-->' ),
		[],
	);
	const button = manifest.blocks[ 'jumpblocks/button' ].attributes;
	assert.deepEqual( button.iconPosition.enum, [ 'before', 'after', 'top' ] ); // top: disco-adv button-01
	assert.deepEqual( button.width.enum, [ 'auto', 'fixed', 'full' ] );
} );

// disco proai-07: Modal+ trigger preset and close corner, from the manifest.
test( 'Modal+ trigger preset and close corner are checked (disco proai-07)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const modal = manifest.blocks[ 'jumpblocks/modal' ].attributes;
	assert.deepEqual( modal.closePlacement.enum, [ 'top-left', 'top-right', 'bottom-left', 'bottom-right' ] );
	// The site's button presets, so the fifth (Ghost, disco-adv site-11) is offered too; an invented one is not.
	assert.ok( modal.triggerPreset.enum.includes( 'primary' ) && modal.triggerPreset.enum.includes( 'ghost' ) && ! modal.triggerPreset.enum.includes( 'banana' ) );
} );

/*
 * disco-adv (2026-12-10): the AI lane sees what the panels now offer. Read from the generated manifest.
 */
test( 'disco-adv: new values validate, and a Header+ setting that moved to Drawer+ warns', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const codes = ( markup, context ) => validate( markup, manifest, { context } ).map( ( f ) => `${ f.code }:${ f.attribute }` );

	// Button+ width per screen, icon above, the Ghost preset (site-11, button-01, button-02).
	assert.deepEqual( codes( '<!-- wp:jumpblocks/button {"schemaVersion":6,"uniqueId":"dsa001","width":{"desktop":"auto","mobile":"full"},"iconPosition":"top","preset":"ghost"} /-->', [ 'jumpblocks/buttons' ] ), [] );
	assert.deepEqual( codes( '<!-- wp:jumpblocks/button {"schemaVersion":6,"uniqueId":"dsa002","iconPosition":"above"} /-->', [ 'jumpblocks/buttons' ] ), [ 'bad-enum:iconPosition' ] );
	// Header+ Menu centered (site-01).
	assert.deepEqual( codes( '<!-- wp:jumpblocks/header {"schemaVersion":5,"uniqueId":"dsa003","justifyContent":"menu-center"} /-->' ), [] );
	// Grouped `center` left the panel (disco feedback 1) but saved headers keep it: still valid, listed last.
	assert.deepEqual( codes( '<!-- wp:jumpblocks/header {"schemaVersion":5,"uniqueId":"dsa007","justifyContent":"center"} /-->' ), [] );
	assert.equal( manifest.blocks[ 'jumpblocks/header' ].attributes.justifyContent.enum.at( -1 ), 'center' );
	// Menu position (2026-12-10): a saved Spread still validates (renders as Center), listed after the three offered.
	assert.deepEqual( codes( '<!-- wp:jumpblocks/header {"schemaVersion":5,"uniqueId":"dsa008","justifyContent":"between"} /-->' ), [] );
	assert.deepEqual( manifest.blocks[ 'jumpblocks/header' ].attributes.justifyContent.enum.slice( 0, 3 ), [ 'start', 'menu-center', 'end' ] );
	// Row column dividers (row-02).
	assert.deepEqual( codes( '<!-- wp:jumpblocks/row {"schemaVersion":3,"uniqueId":"dsa004","columnRuleWidth":"1px","columnRuleColor":"color.primary"} /-->' ), [] );
	// site-ai-10: still valid content, but the writer is told where it belongs.
	assert.deepEqual( codes( '<!-- wp:jumpblocks/header {"schemaVersion":5,"uniqueId":"dsa005","closeIcon":"x"} /-->' ), [ 'moved-attribute:closeIcon' ] );
	assert.equal( validate( '<!-- wp:jumpblocks/header {"schemaVersion":5,"uniqueId":"dsa006","closeIcon":"x"} /-->', manifest )[ 0 ].severity, 'warning' );
} );

test( 'disco-adv: an attribute nothing renders warns unused-attribute (row-05, row-06)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const found = validate( '<!-- wp:jumpblocks/row {"schemaVersion":3,"uniqueId":"dsa010","direction":"row-reverse"} /-->', manifest );
	assert.deepEqual( found.map( ( f ) => [ f.severity, f.code, f.attribute ] ), [ [ 'warning', 'unused-attribute', 'direction' ] ] );
} );

test( 'menu position: pushToEnd is a no-op and warns unused-attribute on any block (2026-12-10)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const found = validate( '<!-- wp:jumpblocks/buttons {"schemaVersion":1,"uniqueId":"mpp001","pushToEnd":true} /-->', manifest );
	assert.deepEqual( found.map( ( f ) => [ f.severity, f.code, f.attribute ] ), [ [ 'warning', 'unused-attribute', 'pushToEnd' ] ] );
} );

test( 'disco-adv: a retired block warns retired-block and still validates (blkai-10)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	assert.equal( manifest.blocks[ 'jumpblocks/container' ].retired, 'jumpblocks/row' );
	const found = validate( '<!-- wp:jumpblocks/container {"schemaVersion":2,"uniqueId":"dsa020"} --><!-- /wp:jumpblocks/container -->', manifest );
	assert.deepEqual( found.map( ( f ) => [ f.severity, f.code ] ), [ [ 'warning', 'retired-block' ] ] );
} );

test( 'disco-adv: a Query Filters+ target must be a Loop+ uniqueId on the page (proai-06)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const page = ( target ) => `<!-- wp:jumpblocks/query-filters {"schemaVersion":1,"uniqueId":"dsa030","target":"${ target }","taxonomy":"category"} /--><!-- wp:jumpblocks/loop {"schemaVersion":1,"uniqueId":"news01"} --><!-- /wp:jumpblocks/loop -->`;
	const codes = ( markup ) => validate( markup, manifest ).filter( ( f ) => 'unknown-target' === f.code ).map( ( f ) => f.severity );
	assert.deepEqual( codes( page( 'news01' ) ), [] );
	assert.deepEqual( codes( page( 'news-loop' ) ), [ 'warning' ] );
} );

test( 'disco-adv: a step marker under a dot Timeline warns no-effect (blkai-08)', () => {
	const manifest = JSON.parse(
		readFileSync( join( here, '../../../docs/schema/generated/manifest.json' ), 'utf8' ),
	);
	const page = ( type ) => `<!-- wp:jumpblocks/timeline {"schemaVersion":1,"uniqueId":"dsa040","markerType":"${ type }"} --><!-- wp:jumpblocks/timeline-step {"schemaVersion":1,"uniqueId":"dsa041","markerText":"2024"} --><!-- /wp:jumpblocks/timeline-step --><!-- /wp:jumpblocks/timeline -->`;
	const codes = ( markup ) => validate( markup, manifest ).filter( ( f ) => 'no-effect' === f.code ).map( ( f ) => `${ f.severity }:${ f.attribute }` );
	assert.deepEqual( codes( page( 'dot' ) ), [ 'warning:markerText' ] );
	assert.deepEqual( codes( page( 'number' ) ), [] );
} );
