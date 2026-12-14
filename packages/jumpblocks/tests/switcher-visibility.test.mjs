/**
 * The Kadence converter must never show what Kadence hid (client pilot, 2026-11-30).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const TOOL = fileURLToPath( new URL( '../../../tools/switcher/convert-kadence.mjs', import.meta.url ) );
const row = ( uid, attrs, text ) =>
	`<!-- wp:kadence/rowlayout ${ JSON.stringify( { uniqueID: uid, ...attrs } ) } -->\n<!-- wp:kadence/column {"uniqueID":"${ uid }c"} -->\n<!-- wp:kadence/advancedheading {"uniqueID":"${ uid }h"} -->\n<h2>${ text }</h2>\n<!-- /wp:kadence/advancedheading -->\n<!-- /wp:kadence/column -->\n<!-- /wp:kadence/rowlayout -->`;

test( 'device visibility is carried, and content kept from visitors is left out and flagged', () => {
	const dir = mkdtempSync( join( tmpdir(), 'switcher-' ) );
	const file = ( name, data ) => {
		writeFileSync( join( dir, name ), JSON.stringify( data ) );
		return join( dir, name );
	};
	const content = [
		row( 'a1', { vsdesk: true, vstablet: true, vsmobile: true }, 'Hidden everywhere' ),
		row( 'a2', { vsmobile: true }, 'Hidden on phones' ),
		row( 'a3', { loggedOut: true }, 'Members only' ),
		row( 'a4', { loggedIn: true }, 'Visitors only' ),
		row( 'a5', {}, 'Always shown' ),
		row( 'a6', { rcpMembership: true }, 'Paid members' ),
	].join( '\n' );
	execFileSync( 'node', [
		TOOL,
		file( 'content.json', [ { id: 1, type: 'page', status: 'publish', slug: 'x', content } ] ),
		file( 'read.json', { 1: { slug: 'x', url: 'http://example.test/x/', widths: {} } } ),
		file( 'decisions.json', {} ),
		file( 'palette.json', {} ),
		file( 'media.json', {} ),
		join( dir, 'out' ),
	] );
	const { markup, report } = JSON.parse( readFileSync( join( dir, 'out', '1-x.json' ), 'utf8' ) );
	const rows = markup.split( /(?=<!-- wp:jumpblocks\/row )/ ).filter( ( m ) => m.startsWith( '<!-- wp:jumpblocks/row' ) );
	const attrsOf = ( text ) => JSON.parse( /^<!-- wp:jumpblocks\/row (\{.*?\}) -->/s.exec( rows.find( ( r ) => r.includes( text ) ) )[ 1 ] );
	const hidden = ( text ) => [ 'hideOnDesktop', 'hideOnTablet', 'hideOnMobile' ].map( ( k ) => attrsOf( text )[ k ] );

	assert.deepEqual( hidden( 'Hidden everywhere' ), [ true, true, true ] );
	assert.deepEqual( hidden( 'Hidden on phones' ), [ undefined, undefined, true ] );
	assert.deepEqual( hidden( 'Always shown' ), [ undefined, undefined, undefined ] );
	assert.ok( markup.includes( 'Visitors only' ) );
	for ( const text of [ 'Members only', 'Paid members' ] ) {
		assert.ok( ! markup.includes( text ), `${ text } must not reach the page` );
	}
	const flags = JSON.stringify( report );
	for ( const uid of [ 'a3', 'a4', 'a6' ] ) {
		assert.ok( flags.includes( uid ), `${ uid } is flagged` );
	}
} );

test( 'a widget area row gets no page padding: it sits in a footer column, not the page', () => {
	const dir = mkdtempSync( join( tmpdir(), 'switcher-' ) );
	const file = ( name, data ) => {
		writeFileSync( join( dir, name ), JSON.stringify( data ) );
		return join( dir, name );
	};
	const at = { w1: { wrap: { width: 292, fullBleed: false }, inner: { padding: [ 0, 0, 0, 0 ] } } };
	const widths = { desktop: at, tablet: at, mobile: at };
	const item = ( id, type ) => ( { id, type, status: 'publish', slug: 'x', content: row( 'w1', {}, 'Text' ) } );
	execFileSync( 'node', [
		TOOL,
		file( 'content.json', [ item( 'page1', 'page' ), item( 'footer1', 'widget' ) ] ),
		file( 'read.json', { page1: { slug: 'x', url: 'http://example.test/', widths }, footer1: { slug: 'x', url: 'http://example.test/', widths } } ),
		file( 'decisions.json', {} ),
		file( 'palette.json', {} ),
		file( 'media.json', {} ),
		join( dir, 'out' ),
	] );
	const out = ( id ) => readFileSync( join( dir, 'out', `${ id }-x.json` ), 'utf8' );
	assert.match( out( 'page1' ), /494px/ );
	assert.doesNotMatch( out( 'footer1' ), /494px/ );
} );

test( 'a post grid keeps which posts it shows and their order, and flags what it cannot carry', () => {
	const dir = mkdtempSync( join( tmpdir(), 'switcher-' ) );
	const file = ( name, data ) => {
		writeFileSync( join( dir, name ), JSON.stringify( data ) );
		return join( dir, name );
	};
	const grid = ( uid, attrs ) => `<!-- wp:kadence/postgrid ${ JSON.stringify( { uniqueID: uid, ...attrs } ) } /-->`;
	const content = [
		grid( 'g1', { postType: 'employee', taxType: 'team-type', categories: [ { value: '21', label: 'Technical' } ], order: 'asc', orderBy: 'title', offsetQuery: 2, imageRatio: '100', containerPadding: [ 'sm', 5, 0, 0 ], className: 'site-grid' } ),
		grid( 'g2', { categories: [ { value: 4, label: 'News' } ], excludeTax: 'exclude', pagination: true } ),
		grid( 'g3', { queryType: 'individual', postIds: [ 5 ] } ),
		grid( 'g4', { orderBy: 'modified', pagination: true } ),
	].join( '\n' );
	execFileSync( 'node', [
		TOOL,
		file( 'content.json', [ { id: 1, type: 'page', status: 'publish', slug: 'x', content } ] ),
		file( 'read.json', { 1: { slug: 'x', url: 'http://example.test/', widths: {} } } ),
		file( 'decisions.json', {} ),
		file( 'palette.json', {} ),
		file( 'media.json', {} ),
		join( dir, 'out' ),
	] );
	const { markup, report } = JSON.parse( readFileSync( join( dir, 'out', '1-x.json' ), 'utf8' ) );
	const grids = [ ...markup.matchAll( /<!-- wp:jumpblocks\/posts (\{.*?\}) \/-->/g ) ].map( ( m ) => JSON.parse( m[ 1 ] ) );
	const query = ( { taxonomy, terms, termRelation, orderBy, offset } ) => ( { taxonomy, terms, termRelation, orderBy, offset } );
	assert.deepEqual( query( grids[ 0 ] ), { taxonomy: 'team-type', terms: [ 21 ], termRelation: undefined, orderBy: 'title-asc', offset: 2 } );
	assert.deepEqual( query( grids[ 1 ] ), { taxonomy: 'category', terms: [ 4 ], termRelation: 'exclude', orderBy: undefined, offset: undefined } );
	assert.deepEqual( [ grids[ 0 ].imageRatio, grids[ 1 ].imageRatio, grids[ 0 ].showReadMore ], [ '1-1', '4-3', false ] );
	const flags = ( uid ) => report.filter( ( r ) => uid === r.uid ).map( ( r ) => r.what ).join( '; ' );
	assert.match( flags( 'g2' ), /page numbers/ );
	assert.match( flags( 'g4' ), /page numbers/ );
	assert.match( flags( 'g3' ), /hand-picked/ );
	assert.match( flags( 'g4' ), /modified/ );
	assert.deepEqual( [ grids[ 0 ].cardPaddingBlockStart, grids[ 0 ].cardPaddingInlineEnd ], [ '24px', '5px' ] );
	assert.equal( flags( 'g1' ), 'class "site-grid" has no decision' );
} );

test( 'an image or a heading keeps a stored side margin, and never a measured auto one', () => {
	const dir = mkdtempSync( join( tmpdir(), 'switcher-' ) );
	const file = ( name, data ) => {
		writeFileSync( join( dir, name ), JSON.stringify( data ) );
		return join( dir, name );
	};
	const image = ( uid, attrs ) => `<!-- wp:kadence/image ${ JSON.stringify( { uniqueID: uid, ...attrs } ) } -->\n<figure><img src="http://example.test/a.png" alt=""/></figure>\n<!-- /wp:kadence/image -->`;
	const heading = ( uid, attrs ) => `<!-- wp:kadence/advancedheading ${ JSON.stringify( { uniqueID: uid, ...attrs } ) } -->\n<h2>Title</h2>\n<!-- /wp:kadence/advancedheading -->`;
	const read = { figure: { margin: [ 0, 40, 0, 80 ] }, img: { width: 3 }, text: { margin: [ 0, 40, 0, 50 ] } };
	const at = { i1: read, i2: read, h1: read, h2: read };
	execFileSync( 'node', [
		TOOL,
		file( 'content.json', [ { id: 1, type: 'page', status: 'publish', slug: 'x', content: image( 'i1', { marginDesktop: [ '', '', '', 'xxl' ] } ) + image( 'i2', { align: 'center' } ) + heading( 'h1', { margin: [ '', '', -70, 50 ] } ) + heading( 'h2', {} ) } ] ),
		file( 'read.json', { 1: { slug: 'x', url: 'http://example.test/', widths: { desktop: at, tablet: at, mobile: at } } } ),
		file( 'decisions.json', {} ),
		file( 'palette.json', {} ),
		file( 'media.json', {} ),
		join( dir, 'out' ),
	] );
	const { markup } = JSON.parse( readFileSync( join( dir, 'out', '1-x.json' ), 'utf8' ) );
	const sides = [ ...markup.matchAll( /<!-- wp:jumpblocks\/(?:image|text) (\{.*?\}) \/?-->/g ) ].map( ( m ) => JSON.parse( m[ 1 ] ) ).map( ( a ) => [ a.marginInlineStart, a.marginInlineEnd ] );
	assert.deepEqual( sides, [ [ '80px', undefined ], [ undefined, undefined ], [ '50px', undefined ], [ undefined, undefined ] ] );
} );

test( 'space JumpBlocks would drop from a first or last nested row moves to its column; a size it ignores is rewritten', () => {
	const dir = mkdtempSync( join( tmpdir(), 'switcher-' ) );
	const file = ( name, data ) => {
		writeFileSync( join( dir, name ), JSON.stringify( data ) );
		return join( dir, name );
	};
	const wrapped = ( uid, attrs ) => `<!-- wp:kadence/rowlayout {"uniqueID":"${ uid }"} -->\n<!-- wp:kadence/column {"uniqueID":"${ uid }c"} -->\n${ row( uid + 'n', attrs, 'Text' ) }\n<!-- /wp:kadence/column -->\n<!-- /wp:kadence/rowlayout -->`;
	const nested = { wrap: { width: 800, margin: [ 160, 0, 20, 0 ] }, inner: { padding: [ 0, 0, 0, 0 ] } };
	const column = { inner: { padding: [ 4, 0, 0, 0 ] }, column: { padding: [ 6, 30, 0, 30 ], margin: [ 0, 0, 0, -30 ] } };
	const photo = { wrap: { width: 1280, fullBleed: true, backgroundImage: 'url("http://example.test/a.jpg")', backgroundSize: '60% auto' }, inner: { padding: [ 0, 0, 0, 0 ] } };
	const at = { o1n: nested, o1c: column, o2n: nested, o2c: column, p1: photo };
	execFileSync( 'node', [
		TOOL,
		file( 'content.json', [ { id: 1, type: 'page', status: 'publish', slug: 'x', content: wrapped( 'o1', {} ) + wrapped( 'o2', { vsmobile: true } ) + row( 'p1', {}, 'Photo' ) } ] ),
		file( 'read.json', { 1: { slug: 'x', url: 'http://example.test/', widths: { desktop: at, tablet: at, mobile: at } } } ),
		file( 'decisions.json', {} ),
		file( 'palette.json', {} ),
		file( 'media.json', {} ),
		join( dir, 'out' ),
	] );
	const { markup } = JSON.parse( readFileSync( join( dir, 'out', '1-x.json' ), 'utf8' ) );
	const all = ( name ) => [ ...markup.matchAll( new RegExp( `<!-- wp:jumpblocks/${ name } (\\{.*?\\}) -->`, 'g' ) ) ].map( ( m ) => JSON.parse( m[ 1 ] ) );
	const lifted = all( 'column' ).filter( ( c ) => '170px' === c.paddingBlockStart );
	assert.equal( lifted.length, 1, 'only the row that is always shown lifts its space' );
	assert.equal( lifted[ 0 ].paddingBlockEnd, '20px' );
	assert.deepEqual( [ lifted[ 0 ].paddingInlineStart, lifted[ 0 ].marginInlineStart ], [ '30px', '-30px' ], 'a pull keeps the padding that answers it' );
	assert.deepEqual( all( 'row' ).filter( ( r ) => r.marginBlockStart ).map( ( r ) => r.marginBlockStart ).filter( ( v ) => '160px' === v ), [ '160px' ], 'the hidden row keeps its own margin' );
	assert.ok( all( 'row' ).some( ( r ) => '60%' === r.backgroundSize ) );
	assert.doesNotMatch( markup, /% auto/ );
} );

test( 'a nested row keeps its overlap and its centered side space', () => {
	const dir = mkdtempSync( join( tmpdir(), 'switcher-' ) );
	const file = ( name, data ) => {
		writeFileSync( join( dir, name ), JSON.stringify( data ) );
		return join( dir, name );
	};
	const content = `<!-- wp:kadence/rowlayout {"uniqueID":"v1"} -->\n<!-- wp:kadence/column {"uniqueID":"v1c"} -->\n${ row( 'v1n', {}, 'Text' ) }\n<!-- /wp:kadence/column -->\n<!-- /wp:kadence/rowlayout -->`;
	const at = {
		v1c: { inner: { padding: [ 0, 0, 0, 0 ], flow: { contentTop: 0, contentBottom: 300, children: [ { cls: '', top: 0, bottom: 450, mb: -150, shown: true } ] } } },
		v1n: { wrap: { width: 1280, margin: [ 0, -40, -150, -40 ] }, inner: { padding: [ 0, 16, 0, 16 ], margin: [ 0, 40, 0, 40 ], maxWidth: 1200 } },
	};
	execFileSync( 'node', [
		TOOL,
		file( 'content.json', [ { id: 1, type: 'page', status: 'publish', slug: 'x', content } ] ),
		file( 'read.json', { 1: { slug: 'x', url: 'http://example.test/', widths: { desktop: at, tablet: at, mobile: at } } } ),
		file( 'decisions.json', {} ),
		file( 'palette.json', {} ),
		file( 'media.json', {} ),
		join( dir, 'out' ),
	] );
	const { markup } = JSON.parse( readFileSync( join( dir, 'out', '1-x.json' ), 'utf8' ) );
	const nested = JSON.parse( [ ...markup.matchAll( /<!-- wp:jumpblocks\/row (\{.*?\}) -->/g ) ].at( -1 )[ 1 ] );
	assert.equal( nested.maxWidth, '1280px' );
	assert.match( nested.customCss, /width: auto/ );
	assert.equal( nested.marginBlockEnd, '-150px' );
	assert.deepEqual( [ nested.paddingInlineStart, nested.paddingInlineEnd ], [ '56px', '56px' ] );
} );

/**
 * Convert one page of post grids.
 *
 * @param {Array}  grids [ uid, attributes ] pairs.
 * @param {Object} env   Extra environment.
 * @return {Object} The converted page, its blocks by name, and a block's flags by uid.
 */
function convertGrids( grids, env = {} ) {
	const dir = mkdtempSync( join( tmpdir(), 'switcher-' ) );
	const file = ( name, data ) => {
		writeFileSync( join( dir, name ), JSON.stringify( data ) );
		return join( dir, name );
	};
	const content = grids.map( ( [ uid, attrs ] ) => `<!-- wp:kadence/postgrid ${ JSON.stringify( { uniqueID: uid, ...attrs } ) } /-->` ).join( '\n' );
	execFileSync(
		'node',
		[
			TOOL,
			file( 'content.json', [ { id: 1, type: 'page', status: 'publish', slug: 'x', content } ] ),
			file( 'read.json', { 1: { slug: 'x', url: 'http://example.test/', widths: {} } } ),
			file( 'decisions.json', { classes: { 'site-feed': { loop: { customCss: 'selector { color: red; }' } } } } ),
			file( 'palette.json', {} ),
			file( 'media.json', {} ),
			join( dir, 'out' ),
		],
		{ env: { ...process.env, ...env } },
	);
	const page = JSON.parse( readFileSync( join( dir, 'out', '1-x.json' ), 'utf8' ) );
	return {
		...page,
		all: ( name ) => [ ...page.markup.matchAll( new RegExp( `<!-- wp:${ name } (\\{.*?\\}) /?-->`, 'g' ) ) ].map( ( m ) => JSON.parse( m[ 1 ] ) ),
		flags: ( uid ) => page.report.filter( ( r ) => uid === r.uid ).map( ( r ) => r.what ).join( '; ' ),
	};
}

test( 'a Kadence post carousel becomes a Posts carousel, with Kadence\'s own defaults', () => {
	const { all, flags } = convertGrids( [
		[ 'c1', { layout: 'carousel' } ],
		[ 'c2', { layout: 'carousel', autoPlay: false, arrowStyle: 'none', dotStyle: 'none', postColumns: [ 1, 1, 1, 1, 1, 1 ] } ],
		[ 'c3', { layout: 'carousel', autoSpeed: 3000, slidesScroll: 'all', autoScroll: true, arrowPosition: 'bottom-right' } ],
		[ 'c4', {} ],
	] );
	const look = ( { arrangement, arrows, pagination, autoplay, autoplayInterval } ) => [ arrangement, arrows, pagination, autoplay, autoplayInterval ];
	const [ c1, c2, c3, c4 ] = all( 'jumpblocks/posts' );
	// Kadence moves on its own, every 7 seconds, unless told not to; it stores only a change.
	assert.deepEqual( look( c1 ), [ 'carousel', undefined, undefined, true, 7000 ] );
	assert.deepEqual( look( c2 ), [ 'carousel', 'none', 'none', undefined, undefined ] );
	assert.deepEqual( look( c3 ), [ 'carousel', undefined, undefined, true, 3000 ] );
	assert.deepEqual( look( c4 ), [ undefined, undefined, undefined, undefined, undefined ] );
	assert.equal( flags( 'c1' ), '' );
	for ( const what of [ /at a time/, /continuous/, /arrows at/ ] ) {
		assert.match( flags( 'c3' ), what );
	}
} );

test( 'a filtered Kadence grid becomes filter links and a Loop that share an id', () => {
	const { all, flags, markup } = convertGrids( [
		[ 'f1', {
			postType: 'job', displayFilter: true, filterTaxType: 'location', filterAllText: 'Every office', filterTaxSelect: [],
			taxType: 'department', categories: [ { value: '8' } ], excludeTax: 'exclude', order: 'asc', orderBy: 'title', postsToShow: 20,
			displayImage: false, displayExcerpt: false, displayReadMore: true, readMoreText: 'Apply', displayAboveTaxonomy: true, aboveTaxType: 'department',
			containerPadding: [ 'sm', 5, 0, 0 ], titleFont: [ { level: 4, weight: '300' } ], className: 'site-feed',
		} ],
		[ 'f2', { displayFilter: true, containerPadding: [ 8, 25, 25, 0 ], filterTaxSelect: [ { value: 3 } ], imageRatio: '100', layout: 'carousel', autoPlay: false } ],
	] );
	const [ one, two ] = all( 'jumpblocks/query-filters' );
	const [ jobs, news ] = all( 'jumpblocks/loop' );
	assert.deepEqual( [ one.target, one.taxonomy, one.allLabel ], [ jobs.uniqueId, 'location', 'Every office' ] );
	assert.deepEqual( [ two.target, two.taxonomy ], [ news.uniqueId, 'category' ] );
	assert.ok( markup.indexOf( one.uniqueId ) < markup.indexOf( 'wp:jumpblocks/loop ' ), 'the links come first' );
	assert.equal( new Set( [ one, two, jobs, news ].map( ( b ) => b.uniqueId ) ).size, 4 );

	assert.deepEqual(
		[ jobs.postType, jobs.perPage, jobs.orderBy, jobs.taxQuery ],
		[ 'job', 20, 'title-asc', [ { taxonomy: 'department', terms: [ 8 ], operator: 'not-in' } ] ],
	);
	assert.equal( jobs.customCss, 'selector { color: red; }' );
	assert.equal( news.arrangement, 'carousel' );

	// The card: no picture where Kadence shows none, the title linked, the department and "Apply" kept.
	const cards = markup.split( '<!-- wp:jumpblocks/loop-card' ).slice( 1 );
	assert.equal( cards.length, 2 );
	assert.doesNotMatch( cards[ 0 ], /jumpblocks\/image/ );
	assert.match( cards[ 0 ], /"tagName":"h4"/ );
	assert.match( cards[ 0 ], /"wrapLinkUrl":\{"source":"jumpblocks\/field","args":\{"key":"permalink"/ );
	assert.match( cards[ 0 ], /<!-- wp:post-terms \{"term":"department"\} \/-->/ );
	assert.match( cards[ 0 ], /Apply/ );
	assert.doesNotMatch( cards[ 0 ], /"key":"excerpt"/ );
	assert.match( cards[ 0 ], /"paddingBlockStart":"24px"/ );
	assert.match( cards[ 1 ], /"key":"featured_image_id"/ );
	assert.match( cards[ 1 ], /"alt":\{"source":"jumpblocks\/field","args":\{"key":"title"/, 'the picture link has a name' );
	assert.match( cards[ 1 ], /"aspectRatio":"1\/1"/ );
	assert.match( cards[ 1 ], /"key":"excerpt"/ );
	// Kadence pads the text, never the picture.
	const columns = [ ...cards[ 1 ].matchAll( /<!-- wp:jumpblocks\/column (\{.*?\}) -->/g ) ].map( ( m ) => [ JSON.parse( m[ 1 ] ).paddingInlineEnd, m.index < cards[ 1 ].indexOf( 'wp:jumpblocks/image' ) ] );
	assert.deepEqual( columns, [ [ '0px', true ], [ '25px', false ] ] );

	assert.doesNotMatch( flags( 'f1' ), /filter buttons/ );
	assert.match( flags( 'f2' ), /chosen terms/ );
} );

test( 'without Pro, or with no public taxonomy named, a filtered grid stays a Posts grid and is flagged', () => {
	const free = convertGrids( [ [ 'g1', { displayFilter: true } ] ], { JB_PRO: '0' } );
	assert.equal( free.all( 'jumpblocks/loop' ).length, 0 );
	assert.equal( free.all( 'jumpblocks/posts' ).length, 1 );
	assert.match( free.flags( 'g1' ), /filter buttons/ );

	const unnamed = convertGrids( [ [ 'g2', { postType: 'job', displayFilter: true } ] ] );
	assert.equal( unnamed.all( 'jumpblocks/posts' ).length, 1 );
	assert.match( unnamed.flags( 'g2' ), /filter buttons/ );
} );

test( 'a class decided for one kind of block is flagged on another, never dropped in silence', () => {
	// `site-feed` has a decision for a Loop only; this grid becomes a Posts block.
	const { flags } = convertGrids( [ [ 'd1', { className: 'site-feed' } ], [ 'd2', { className: 'site-feed', displayFilter: true } ] ] );
	assert.match( flags( 'd1' ), /class "site-feed" has no decision for a posts block/ );
	assert.doesNotMatch( flags( 'd2' ), /site-feed/ );
} );
