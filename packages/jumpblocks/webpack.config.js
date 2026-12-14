/**
 * Extends the @wordpress/scripts default config with one extra entry point.
 *
 * Why this file has to exist: when wp-scripts finds any `block.json` in the source directory it
 * builds *only* the entries those files declare, and never falls back to `src/index.js`
 * (`@wordpress/scripts/utils/config.js`, `getWebpackEntryPoints`). The design sidebar is editor
 * UI rather than a block, so it has no `block.json` to be discovered through and would silently
 * not be built — the plugin would load, the sidebar would be absent, and nothing would error.
 *
 * No new dependency: this composes the config already installed.
 */

const path = require( 'path' );
const defaultConfig = require( '@wordpress/scripts/config/webpack.config' );
const withSharedControls = require( '../controls/webpack-shared.cjs' );

// `entry` is a function so block discovery happens at build time, not at require time.
const blockEntries =
	typeof defaultConfig.entry === 'function' ? defaultConfig.entry() : defaultConfig.entry;

const main = withSharedControls( {
	...defaultConfig,
	entry: {
		...blockEntries,
		index: path.resolve( __dirname, 'src/index.js' ),
		// The background slideshow runtime. Front-end, not a block and not editor UI, so it needs
		// an entry here for the same reason the sidebar does — block discovery never sees it.
		'runtime/slider': path.resolve( __dirname, 'src/runtime/slider.js' ),
		// The "keep one tab open" runtime (ADR-038, amended). Not a block, so block discovery
		// never sees it — the third distinct reason on this list.
		'runtime/tabs': path.resolve( __dirname, 'src/runtime/tabs.js' ),
		// The gallery lightbox (ADR-051). Not a block either, and the one runtime here that
		// supplies behavior rather than adjusting it — a gallery without it still shows every
		// image, so it degrades to a plain grid rather than to nothing.
		'runtime/lightbox': path.resolve( __dirname, 'src/runtime/lightbox.js' ),
		// The gallery carousel (ADR-053). Scroll-snap does the scrolling; this is its controls.
		'runtime/carousel': path.resolve( __dirname, 'src/runtime/carousel.js' ),
		// The navigation's drawer and disclosures. CSS does the reflow; this only toggles state,
		// which is why a navigation whose script never loads is still a list of links.
		'runtime/navigation': path.resolve( __dirname, 'src/runtime/navigation.js' ),
		// The header's drawer, stuck state and reveal-on-scroll-up. The reflow is CSS and the
		// transparent class is decided in PHP; what is left is the part that needs a scroll position.
		'runtime/header': path.resolve( __dirname, 'src/runtime/header.js' ),
		// Pinned rows (ADR-066). The pinning itself is CSS; this is reveal-on-scroll, dismiss and
		// remembering a dismissal — so a blocked script leaves a correct bar rather than none.
		'runtime/pinned': path.resolve( __dirname, 'src/runtime/pinned.js' ),
		// The Styles hub (ADR-022). An admin screen rather than editor UI or a block, so it is
		// invisible to block discovery for the third distinct reason on this list.
		// Styles that belong inside the editor iframe rather than the admin page around it.
		'editor/canvas': path.resolve( __dirname, 'src/editor/canvas.js' ),
		hub: path.resolve( __dirname, 'src/hub/index.js' ),
		kit: path.resolve( __dirname, 'src/kit/index.js' ),
		// The Site Editor signpost (ADR-064). Not a block, not editor UI in the SlotFill sense —
		// plain DOM injection on an admin screen, because `edit-site` exposes no extension point.
		'site-editor/pointer': path.resolve( __dirname, 'src/site-editor/pointer.js' ),
	},
} );

/*
 * The second build: the controls framework and `src/shared`, once each, for every editor bundle
 * here and in Pro (packages/controls/webpack-shared.cjs, 2026-11-19). Its own config, because the
 * bundle that builds them is the one bundle that must not read them as externals. `shared.js` reads
 * the controls from `controls.js`, so nothing is in both.
 */
const SHARED_FILES = /^(controls|shared|style-controls|style-shared)[.-]/;
main.output = {
	...main.output,
	clean: { keep: ( file ) => /^(fonts|images)\//.test( file ) || SHARED_FILES.test( file ) },
};

const libraries = withSharedControls(
	{
		...defaultConfig,
		entry: {
			controls: path.resolve( __dirname, 'src/controls.js' ),
			shared: path.resolve( __dirname, 'src/shared-bundle.js' ),
		},
		output: { ...defaultConfig.output, clean: false },
		// Block files are the main build's to copy.
		plugins: defaultConfig.plugins.filter( ( plugin ) => ! [ 'CopyPlugin', 'PhpFilePathsPlugin' ].includes( plugin?.constructor?.name ) ),
	},
	{ shared: false },
);

// Front-end runtimes never read the editor's shared bundles (client site finding #26): their own build, `shared: false`.
const [ editorAndAdmin, runtimeBuild ] = withSharedControls.splitRuntimes( main );
const runtimes = withSharedControls( { ...runtimeBuild, plugins: defaultConfig.plugins.filter( ( plugin ) => ! [ 'CopyPlugin', 'PhpFilePathsPlugin' ].includes( plugin?.constructor?.name ) ) }, { shared: false } );

module.exports = [ editorAndAdmin, runtimes, libraries ];
