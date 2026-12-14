/**
 * One copy of `@jumpblocks/controls` in the editor (2026-11-19).
 *
 * Every block's editor script used to bundle the whole controls framework, so the editor, which
 * loads every registered block's script, downloaded the same code 24 times (2.1MB of the 2.8MB of
 * JumpBlocks and Pro editor JavaScript). JumpBlocks builds the framework once as its own script
 * (`build/controls.js`, handle `jumpblocks-controls`, `window.jumpBlocksControls`); every other
 * bundle, in JumpBlocks and in Pro, reads it from there.
 *
 * Done through WordPress's own dependency extraction, the mechanism that already turns
 * `@wordpress/*` imports into script dependencies: an import of `@jumpblocks/controls` becomes the
 * external `window.jumpBlocksControls`, and the bundle's `.asset.php` lists `jumpblocks-controls`
 * as a dependency, so WordPress loads it first. Deep imports (`@jumpblocks/controls/src/...`, the
 * stylesheets) are untouched.
 */

const EXTERNAL = 'jumpBlocksControls';
const HANDLE = 'jumpblocks-controls';
const REQUEST = '@jumpblocks/controls';

/*
 * JumpBlocks' `src/shared` (panel sections, the icon index, migrations, the validator) was copied
 * into most block bundles the same way. It is built once too (`build/shared.js`, handle
 * `jumpblocks-shared`, `window.jumpBlocksShared`, keyed by path without extension) and read from
 * there: `../../shared/sections/icon.js` and Pro's `@jumpblocks/shared/sections/icon.js` both
 * become `window.jumpBlocksShared[ 'sections/icon' ]`.
 */
const SHARED_EXTERNAL = 'jumpBlocksShared';
const SHARED_HANDLE = 'jumpblocks-shared';
const SHARED_REQUEST = /^(?:(?:\.\.?\/)+shared|@jumpblocks\/shared)\/(.+?)(?:\.m?js)?$/;

/**
 * The config with its dependency extraction taught about the shared controls.
 *
 * @param {Object}  config         A @wordpress/scripts webpack config.
 * @param {Object}  options        Options.
 * @param {boolean} options.shared Also read `src/shared` from `jumpBlocksShared` (every bundle but
 *                                 the one that builds it).
 * @return {Object} The config.
 */
function withSharedControls( config, { shared = true } = {} ) {
	return {
		...config,
		plugins: config.plugins.map( ( plugin ) => {
			if ( 'DependencyExtractionWebpackPlugin' !== plugin?.constructor?.name ) {
				return plugin;
			}
			const Plugin = plugin.constructor;
			const options = plugin.options ?? {};
			return new Plugin( {
				...options,
				requestToExternal( request ) {
					if ( REQUEST === request ) {
						return EXTERNAL;
					}
					const m = shared ? SHARED_REQUEST.exec( request ) : null;
					if ( m ) {
						return [ SHARED_EXTERNAL, m[ 1 ] ];
					}
					return options.requestToExternal?.( request );
				},
				requestToHandle( request ) {
					if ( REQUEST === request ) {
						return HANDLE;
					}
					if ( shared && SHARED_REQUEST.test( request ) ) {
						return SHARED_HANDLE;
					}
					return options.requestToHandle?.( request );
				},
			} );
		} ),
	};
}

/*
 * The front-end runtimes, as a build of their own (2026-11-20, client site finding #26).
 *
 * A runtime that imported one small helper from `src/shared` (the header's `fits.js`, Count Up's
 * `numberFormat.mjs`) had it rewritten to `window.jumpBlocksShared` like an editor bundle, so its
 * `.asset.php` listed `jumpblocks-shared` — and with it React and the block editor, on every public
 * page, for logged-out visitors (4.6MB of script on a client site, a 401 on `users/me`). Dependency extraction
 * sees the request, not who asked, so the split is by entry: runtimes bundle their helpers inline.
 */
const RUNTIME = /^runtime\//;

/**
 * Split a config's `runtime/*` entries into their own config that never reads the shared bundles.
 *
 * @param {Object} config A @wordpress/scripts webpack config, with an `entry` object.
 * @return {Object[]} `[ everything else, runtimes ]`.
 */
function splitRuntimes( config ) {
	const entries = Object.entries( config.entry );
	const runtimes = Object.fromEntries( entries.filter( ( [ name ] ) => RUNTIME.test( name ) ) );
	const rest = Object.fromEntries( entries.filter( ( [ name ] ) => ! RUNTIME.test( name ) ) );
	const clean = config.output?.clean;
	// `keep` may be a function or a RegExp (webpack accepts both).
	const before = 'object' === typeof clean ? clean?.keep : undefined;
	const kept = ( file ) => {
		if ( 'function' === typeof before ) {
			return before( file );
		}
		return before instanceof RegExp ? before.test( file ) : false;
	};
	const keep = ( file ) => RUNTIME.test( file ) || kept( file );
	return [
		{ ...config, entry: rest, output: { ...config.output, clean: clean ? { keep } : clean } },
		{
			...config,
			entry: runtimes,
			output: { ...config.output, clean: false },
			// Block files are the other build's to copy.
			plugins: config.plugins.filter( ( plugin ) => ! [ 'CopyPlugin', 'PhpFilePathsPlugin' ].includes( plugin?.constructor?.name ) ),
		},
	];
}

module.exports = withSharedControls;
module.exports.splitRuntimes = splitRuntimes;
module.exports.withSharedControls = withSharedControls;

