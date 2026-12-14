/**
 * `withMenu()`: the saved menu shown as selected is the one the preview, Review and Create use.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// `state.js` imports JSON as webpack does, without the import attribute Node asks for.
register(
	`data:text/javascript,${ encodeURIComponent( `
		import { readFile } from 'node:fs/promises';
		export const load = async ( url, context, next ) => url.endsWith( '.json' )
			? { format: 'module', source: 'export default ' + await readFile( new URL( url ), 'utf8' ), shortCircuit: true }
			: next( url, context );
	` ) }`,
);
const { DEFAULTS, merge, withMenu } = await import( '../src/state.js' );

const MENUS = [ { id: 11, title: 'Main' }, { id: 22, title: 'Other' } ];
const answers = ( mainMenu ) => merge( DEFAULTS, { mainMenu } );
const used = ( mainMenu, menus ) => withMenu( answers( mainMenu ), menus ).mainMenu.menuId;

test( 'with none chosen, the first menu is used, even when it is the only one', () => {
	assert.equal( used( { source: 'menu' }, MENUS ), 11 );
	assert.equal( used( { source: 'menu' }, MENUS.slice( 0, 1 ) ), 11 );
} );

test( 'a chosen menu is kept, including while the menus load', () => {
	assert.equal( used( { source: 'menu', menuId: 22 }, MENUS ), 22 );
	assert.equal( used( { source: 'menu', menuId: 22 }, [] ), 22 );
} );

test( 'a chosen menu that no longer exists gives way to the first', () => {
	assert.equal( used( { source: 'menu', menuId: 99 }, MENUS ), 11 );
} );

test( 'no menus, or another source, leaves the recipe as it is', () => {
	for ( const [ mainMenu, menus ] of [ [ { source: 'menu' }, [] ], [ { source: 'pages' }, MENUS ], [ { source: 'empty' }, MENUS ] ] ) {
		const recipe = answers( mainMenu );
		assert.equal( withMenu( recipe, menus ), recipe );
	}
} );
