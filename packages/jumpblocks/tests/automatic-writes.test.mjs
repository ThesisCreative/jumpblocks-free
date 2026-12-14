/**
 * The writes a block makes for itself: which block they reach, what counts as a duplicate id, that
 * only the write itself is kept out of the undo history, and that the scan is shared.
 *
 * The registry is a stand-in for the block editor's store. `editor.spec.js` and `navigation.spec.js`
 * cover the real one.
 */

/* global setTimeout */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	canWriteAutomatically,
	idProblem,
	markNextChangeAutomatic,
	writeAutomatically,
} from '../src/shared/automaticWrites.mjs';

/**
 * @param {Array} tree Blocks as `[ clientId, attributes, children, name ]`. A named block's children
 *                     are controlled.
 * @return {Object} The registry, the actions sent to it, and how often the tree was walked.
 */
function createRegistry( tree ) {
	const blocks = new Map();
	const order = new Map();
	const listeners = [];
	const actions = [];
	const calls = { walks: 0 };

	const add = ( rootClientId, children ) => {
		order.set(
			rootClientId,
			children.map( ( [ clientId ] ) => clientId ),
		);
		for ( const [ clientId, attributes = {}, inner = [], name = null ] of children ) {
			blocks.set( clientId, { attributes, name } );
			add( clientId, inner );
		}
	};
	const changed = () => listeners.forEach( ( listener ) => listener() );
	add( '', tree );

	const selectors = {
		getBlockName: ( id ) => blocks.get( id )?.name,
		getBlockAttributes: ( id ) => blocks.get( id )?.attributes ?? null,
		areInnerBlocksControlled: ( id ) => !! blocks.get( id )?.name,
		getBlockOrder: ( id ) => {
			calls.walks += '' === id ? 1 : 0;
			return order.get( id ) ?? [];
		},
	};
	const dispatchers = {
		__unstableMarkNextChangeAsNotPersistent: ( options ) => actions.push( [ 'mark', options ] ),
		updateBlockAttributes: ( ids, changes, options ) => {
			actions.push( [ 'update', changes ] );
			assert.deepEqual( options, { uniqueByBlock: true } );
			for ( const id of ids ) {
				blocks.get( id ).attributes = { ...blocks.get( id ).attributes, ...changes[ id ] };
			}
			changed();
		},
	};
	return {
		actions,
		calls,
		add: ( rootClientId, children ) => {
			add( rootClientId, children );
			changed();
		},
		registry: {
			select: ( store ) =>
				'core' === store ? { getCurrentTheme: () => ( { stylesheet: 'ours' } ) } : selectors,
			dispatch: () => dispatchers,
			subscribe: ( listener, store ) => {
				assert.equal( store, 'core/block-editor' );
				listeners.push( listener );
			},
		},
	};
}

const tick = () => new Promise( ( resolve ) => setTimeout( resolve ) );
const problems = ( registry, ids ) => ids.map( ( id ) => idProblem( registry, id ) );

test( 'a missing id, and a repeated one in every block but the first', () => {
	const { registry } = createRegistry( [
		[ 'row', { uniqueId: 'aaaaaa' }, [ [ 'text', { uniqueId: 'bbbbbb' } ] ] ],
		[ 'copy', { uniqueId: 'aaaaaa' }, [ [ 'copied-text', { uniqueId: 'bbbbbb' } ] ] ],
		[ 'new', {} ],
	] );
	assert.deepEqual( problems( registry, [ 'row', 'text', 'copy', 'copied-text', 'new', 'gone' ] ), [
		null,
		null,
		'duplicate',
		'duplicate',
		'missing',
		null,
	] );
} );

const entities = {
	'synced pattern': [ [ 'core/block', { ref: 9 } ] ],
	// One menu, in our block and in core's.
	menu: [
		[ 'jumpblocks/navigation', { ref: 9 } ],
		[ 'core/navigation', { ref: 9 } ],
	],
	// A part that names no theme belongs to the current one.
	'template part': [
		[ 'core/template-part', { slug: 'header', theme: 'ours' } ],
		[ 'core/template-part', { slug: 'header' } ],
	],
	'post content': [ [ 'core/post-content', {} ] ],
};

for ( const [ label, [ first, second = first ] ] of Object.entries( entities ) ) {
	test( `two views of one ${ label } are not duplicates, and only the first is written to`, () => {
		const view = ( prefix, [ name, attributes ] ) => [
			prefix,
			attributes,
			[
				[ `${ prefix }-kept`, { uniqueId: 'aaaaaa' } ],
				[ `${ prefix }-copy`, { uniqueId: 'aaaaaa' } ],
				[ `${ prefix }-new`, {} ],
			],
			name,
		];
		const { registry } = createRegistry( [ view( 'one', first ), view( 'two', second ) ] );

		// A real duplicate inside the entity is still one, reported once.
		assert.deepEqual( problems( registry, [ 'one-kept', 'one-copy', 'one-new' ] ), [
			null,
			'duplicate',
			'missing',
		] );
		assert.deepEqual( problems( registry, [ 'two-kept', 'two-copy', 'two-new' ] ), [ null, null, null ] );
		assert.equal( canWriteAutomatically( registry, 'two-new' ), false );
	} );
}

test( 'different entities, and an entity and the page, can hold duplicates', () => {
	const { registry } = createRegistry( [
		[ 'header', { slug: 'header' }, [ [ 'in-header', { uniqueId: 'aaaaaa' } ] ], 'core/template-part' ],
		[ 'on-page', { uniqueId: 'aaaaaa' } ],
		[ 'menu', { ref: 9 }, [ [ 'in-menu', { uniqueId: 'aaaaaa' } ] ], 'jumpblocks/navigation' ],
		[ 'other', { x: 1 }, [ [ 'in-other', { uniqueId: 'bbbbbb' } ] ], 'third/party' ],
		[ 'other-2', { x: 1 }, [ [ 'in-other-2', { uniqueId: 'bbbbbb' } ] ], 'third/party' ],
	] );
	assert.deepEqual(
		problems( registry, [ 'in-header', 'on-page', 'in-menu', 'in-other', 'in-other-2' ] ),
		[ null, 'duplicate', 'duplicate', null, 'duplicate' ],
	);
} );

test( 'document order decides who keeps an id, not which entity loads first', () => {
	const contents = {
		header: [ [ 'in-header', { uniqueId: 'aaaaaa' } ] ],
		footer: [ [ 'in-footer', { uniqueId: 'aaaaaa' } ] ],
	};
	for ( const loadOrder of [ [ 'header', 'footer' ], [ 'footer', 'header' ] ] ) {
		const { registry, add } = createRegistry( [
			[ 'header', { slug: 'header' }, [], 'core/template-part' ],
			[ 'on-page', { uniqueId: 'aaaaaa' } ],
			[ 'footer', { slug: 'footer' }, [], 'core/template-part' ],
		] );
		assert.equal( idProblem( registry, 'on-page' ), null );
		loadOrder.forEach( ( part ) => add( part, contents[ part ] ) );
		assert.deepEqual( problems( registry, [ 'in-header', 'on-page', 'in-footer' ] ), [
			null,
			'duplicate',
			'duplicate',
		] );
	}
} );

test( 'writes wait for the tick to end, go out as one, and are marked right before', async () => {
	const { registry, actions } = createRegistry( [ [ 'a' ], [ 'b' ], [ 'c', { version: 2 } ] ] );

	writeAutomatically( registry, 'a', () => ( { uniqueId: 'aaaaaa' } ) );
	writeAutomatically( registry, 'a', () => ( { version: 2 } ) );
	writeAutomatically( registry, 'b', () => ( { uniqueId: 'bbbbbb' } ) );
	// Already right, and no longer in the editor.
	writeAutomatically( registry, 'c', ( { version } ) => ( 2 === version ? null : { version: 2 } ) );
	writeAutomatically( registry, 'gone', () => ( { uniqueId: 'cccccc' } ) );

	// Nothing yet: an edit made in this tick, or a batch still open, must not share a change with it.
	assert.deepEqual( actions, [] );
	await tick();
	assert.deepEqual( actions, [
		[ 'mark', { history: 'ignore' } ],
		[ 'update', { a: { uniqueId: 'aaaaaa', version: 2 }, b: { uniqueId: 'bbbbbb' } } ],
	] );
} );

test( 'a write nobody needs any more leaves no mark for the next edit to take', async () => {
	const { registry, actions } = createRegistry( [ [ 'a' ] ] );
	writeAutomatically( registry, 'a', () => null );
	writeAutomatically( registry, 'gone', () => ( { uniqueId: 'aaaaaa' } ) );
	await tick();
	assert.deepEqual( actions, [] );

	markNextChangeAutomatic( registry );
	assert.deepEqual( actions, [ [ 'mark', { history: 'ignore' } ] ] );
} );

test( 'the number of scans does not grow with the number of blocks', async () => {
	const walksFor = async ( count ) => {
		const ids = Array.from( { length: count }, ( _, i ) => `block-${ i }` );
		const { registry, calls, actions } = createRegistry( ids.map( ( id ) => [ id ] ) );

		problems( registry, ids );
		assert.equal( calls.walks, 1 );
		ids.forEach( ( id ) =>
			writeAutomatically( registry, id, () => idProblem( registry, id ) && { uniqueId: id } ),
		);
		await tick();
		assert.equal( actions.length, 2 );
		assert.ok( problems( registry, ids ).every( ( problem ) => null === problem ) );
		return calls.walks;
	};
	assert.equal( await walksFor( 2 ), 2 );
	assert.equal( await walksFor( 500 ), 2 );
} );

test( 'each registry has its own scan and queue, so a preview never touches the editor', async () => {
	const editor = createRegistry( [ [ 'real', { uniqueId: 'aaaaaa' } ] ] );
	const preview = createRegistry( [ [ 'shown', { uniqueId: 'aaaaaa' } ] ] );

	assert.equal( idProblem( editor.registry, 'real' ), null );
	assert.equal( idProblem( preview.registry, 'shown' ), null );
	writeAutomatically( editor.registry, 'shown', () => ( { version: 2 } ) );
	writeAutomatically( preview.registry, 'shown', () => ( { version: 2 } ) );
	await tick();
	assert.deepEqual( editor.actions, [] );
	assert.equal( preview.actions.length, 2 );
} );
