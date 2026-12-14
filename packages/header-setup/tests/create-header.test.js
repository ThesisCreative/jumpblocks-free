/**
 * Header Setup's Create, more than once on one page load (ADR-129): the header it just made is the
 * one that goes live, recorded and given its rules, under the slug WordPress saved it with.
 *
 * Jumpstarter's code, tested here so the theme's zip has no tests in it. `apiFetch` is answered by a small stand-in for the REST API. Like core, it saves a part whose
 * slug is taken with a suffix.
 */

/* global globalThis, structuredClone */

import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

const STUBS = {
	'@wordpress/api-fetch': 'export default ( options ) => globalThis.apiFetchStub( options );',
	// The real one needs a browser.
	'@wordpress/html-entities': "export const decodeEntities = ( html ) => html.replaceAll( '&amp;', '&' );",
	'@jumpblocks/header-setup': "export const PRESETS = [ { id: 'corporate', name: 'Corporate' } ];",
};
register(
	`data:text/javascript,${ encodeURIComponent( `
		const stubs = ${ JSON.stringify( STUBS ) };
		export const resolve = ( name, context, next ) => name in stubs
			? { url: 'data:text/javascript,' + encodeURIComponent( stubs[ name ] ), shortCircuit: true }
			: next( name, context );
	` ) }`,
);
const { createHeader } = await import( '../../jumpstarter-theme/src/headers/createHeader.js' );

let parts;
let settings;
let failSave;
let unlisted;

globalThis.apiFetchStub = async ( { path, method = 'GET', data } ) => {
	if ( '/jumpblocks/v1/header-recipe/build' === path ) {
		return { markup: data.variant ?? 'default' };
	}
	if ( path.startsWith( '/wp/v2/template-parts' ) ) {
		if ( 'GET' === method ) {
			return Object.entries( parts ).filter( ( [ slug ] ) => ! unlisted.includes( slug ) ).map( ( [ slug, { title } ] ) => ( { slug, title: { rendered: title } } ) );
		}
		let slug = data.slug;
		for ( let n = 2; parts[ slug ]; n++ ) {
			slug = `${ data.slug }-${ n }`;
		}
		parts[ slug ] = { title: data.title, content: data.content };
		return { slug };
	}
	assert.equal( path, '/wp/v2/settings' );
	if ( 'POST' === method ) {
		if ( failSave ) {
			failSave = false;
			throw new Error( 'The settings could not be saved.' );
		}
		Object.assign( settings, structuredClone( data ) );
	}
	return structuredClone( settings );
};

const create = ( conditionalHeaders ) =>
	createHeader( {
		recipe: { preset: 'corporate', conditionalHeaders },
		activeOption: 'active',
		recordOption: 'record',
		defaultSlug: 'header',
		rulesOption: conditionalHeaders ? 'rules' : '',
	} );

beforeEach( () => {
	parts = { header: { title: 'Header &amp; menu', content: 'own' } };
	settings = { active: { header: '', footer: 'my-footer' } };
	failSave = false;
	unlisted = [];
} );

test( 'a second Create goes live and sets the first one aside', async () => {
	const first = await create();
	assert.equal( settings.active.header, 'corporate-header' );
	assert.equal( first.setAside, 'Header & menu' );

	const before = structuredClone( parts );
	const second = await create();
	assert.deepEqual( settings.active, { header: 'corporate-header-2', footer: 'my-footer' } );
	assert.equal( second.slug, 'corporate-header-2' );
	assert.equal( second.title, 'Corporate header 2' );
	assert.equal( second.setAside, 'Corporate header' );
	assert.deepEqual( Object.keys( settings.record.made ), [ 'corporate-header', 'corporate-header-2' ] );
	assert.deepEqual( Object.keys( settings.record.setAside ), [ 'header', 'corporate-header' ] );
	assert.deepEqual( { ...parts, ...before }, parts, 'the parts from before are untouched' );
} );

test( 'a retry after the settings save fails makes its own header live', async () => {
	failSave = true;
	await assert.rejects( create(), /could not be saved/ );
	assert.equal( settings.active.header, '' );

	await create();
	assert.equal( settings.active.header, 'corporate-header-2' );
	assert.deepEqual( Object.keys( settings.record.made ), [ 'corporate-header-2' ] );
	assert.deepEqual( Object.keys( settings.record.setAside ), [ 'header' ], 'the header that was live, not the one left over' );
} );

test( 'conditional headers: the second Create records its own variants and replaces only its own rules', async () => {
	const byHand = { slug: 'by-hand', enabled: true, show: [], hide: [] };
	settings.rules = [ byHand ];
	await create( { home: 'transparent', posts: 'minimal' } );
	await create( { home: 'transparent', posts: 'minimal' } );

	const { header, home, posts } = settings.record.conditional;
	assert.equal( header, settings.active.header );
	assert.deepEqual( settings.rules.map( ( rule ) => rule.slug ), [ 'by-hand', home.slug, posts.slug ] );
	assert.equal( parts[ home.slug ].title, 'Corporate header 2 (Transparent)' );
	assert.equal( parts[ posts.slug ].title, 'Corporate header 2 (Minimal)' );
} );

test( 'a slug taken by a part that was not listed: the slug WordPress returns is used everywhere', async () => {
	unlisted = [ 'corporate-header', 'corporate-header-transparent' ];
	for ( const slug of unlisted ) {
		parts[ slug ] = { title: 'Someone else’s', content: 'theirs' };
	}
	const { slug } = await create( { home: 'transparent', posts: 'transparent' } );

	assert.equal( slug, 'corporate-header-2' );
	assert.equal( settings.active.header, 'corporate-header-2' );
	assert.deepEqual( Object.keys( settings.record.made ), [ 'corporate-header-2', 'corporate-header-transparent-2' ] );
	assert.equal( settings.record.conditional.header, 'corporate-header-2' );
	assert.equal( settings.record.conditional.home.slug, 'corporate-header-transparent-2' );
	assert.deepEqual( settings.rules.map( ( rule ) => rule.slug ), [ 'corporate-header-transparent-2', 'corporate-header-transparent-2' ] );
	assert.equal( parts[ 'corporate-header' ].content, 'theirs' );
} );
