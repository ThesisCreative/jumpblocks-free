/**
 * `src/shared`, built once (handle `jumpblocks-shared`, `window.jumpBlocksShared`).
 *
 * Every module in the folder, keyed by its path without extension (`sections/icon`), which is the
 * key every other bundle's import of it is turned into (packages/controls/webpack-shared.cjs).
 * `require.context` so a module added to the folder is shared without a list to keep in step.
 */

/* global require */
const modules = require.context( './shared', true, /\.m?js$/ );

// A folder's `index.js` also answers to the folder's own name (`@jumpblocks/shared/toolbar`).
window.jumpBlocksShared = Object.fromEntries(
	modules.keys().flatMap( ( key ) => {
		const name = key.replace( /^\.\//, '' ).replace( /\.m?js$/, '' );
		const folder = name.endsWith( '/index' ) ? [ [ name.slice( 0, -6 ), modules( key ) ] ] : [];
		return [ [ name, modules( key ) ], ...folder ];
	} ),
);
