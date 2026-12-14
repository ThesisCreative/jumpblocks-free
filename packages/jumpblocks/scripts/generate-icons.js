/**
 * Generate the icon registry from `lucide-static`. ADR-015.
 *
 * Two artifacts, both committed:
 *
 *   `includes/Icons/library/lucide/<name>.svg`  — the icon's inner markup, one file per icon.
 *   `src/shared/icon-index.js`                  — names, categories and markup, for the picker.
 *
 * **Per-file, not one array.** Kadence `require`s a 1,009,645-byte PHP array of icons on every
 * request; only the icons a page actually renders should cost anything. That is also what makes the
 * size of the set mostly irrelevant, which is why ADR-015 could be decided without measuring how
 * many distinct icons a real site uses.
 *
 * The index is editor-only — like `controls/style.css` — so it is not charged against the front-end
 * budget in Locked Decision 6.
 *
 * **Lucide is a devDependency and none of it ships.** What ships is generated data: extracted path
 * markup and a license file. That is the distinction CLAUDE.md's "no new runtime dependency" rule
 * turns on.
 *
 * Run with `npm run icons`. `--check` regenerates into memory and compares against what is on
 * disk, failing on any difference — that is the CI gate, and it is deliberately *not*
 * `git diff --exit-code`: untracked files produce no diff, so a registry that had never been
 * committed would pass a git-based check without the gate ever looking at an icon.
 */

const fs = require( 'fs' );
const path = require( 'path' );

const ROOT = path.resolve( __dirname, '../../..' );
const SOURCE = path.join( ROOT, 'node_modules/lucide-static' );
const LIBRARY = path.join( __dirname, '../includes/Icons/library/lucide' );
const INDEX = path.join( __dirname, '../src/shared/icon-index.js' );
const LICENSE_OUT = path.join( __dirname, '../licenses/lucide-LICENSE.txt' );

/**
 * The curated subset.
 *
 * ADR-015 resolved on acceptance that a subset ships rather than all ~1,600, and that it is chosen
 * from what the picker's categories need to feel complete rather than from a usage measurement —
 * the distinct-icon count on the validated site was not measurable.
 *
 * **Growing this list is free.** Content stores the icon *name* (ADR-015 §2), so adding icons is
 * purely additive: no migration, no stored data changes, nothing already placed is affected. That
 * is precisely why the subset could be chosen quickly rather than carefully.
 *
 * Canonical Lucide names only. Several icons still resolve under an old alias — `alert-circle` for
 * `circle-alert`, `more-horizontal` for `ellipsis` — and using the alias would store a name that a
 * later Lucide release is free to drop, turning a stored icon into a missing one.
 *
 * There are **no brand or social icons**, because Lucide removed them for trademark reasons. See
 * the note in `docs/decisions/015-icon-subsystem.md`.
 */
const CURATED = {
	arrows: [
		'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'arrow-up-right', 'arrow-down-right',
		'chevron-right', 'chevron-left', 'chevron-up', 'chevron-down', 'chevrons-right',
		'chevrons-down', 'corner-down-right', 'move-right', 'external-link', 'undo-2', 'redo-2',
	],
	interface: [
		'menu', 'x', 'plus', 'minus', 'check', 'search', 'filter', 'settings', 'sliders-horizontal',
		'ellipsis', 'ellipsis-vertical', 'list', 'layout-grid', 'grid-2x2', 'maximize', 'minimize',
		'refresh-cw', 'loader', 'trash-2', 'pencil', 'copy', 'save',
	],
	media: [
		'play', 'pause', 'circle-play', 'image', 'video', 'camera', 'music', 'headphones',
		'volume-2', 'volume-x', 'mic', 'film', 'monitor', 'smartphone', 'download', 'upload',
	],
	communication: [
		'mail', 'message-circle', 'message-square', 'phone', 'send', 'bell', 'at-sign', 'inbox',
		'share-2', 'rss', 'megaphone', 'quote',
	],
	commerce: [
		'shopping-cart', 'shopping-bag', 'credit-card', 'tag', 'gift', 'package', 'truck', 'receipt',
		'wallet', 'percent', 'dollar-sign', 'badge-check', 'store', 'ticket',
	],
	objects: [
		'house', 'building', 'building-2', 'map-pin', 'map', 'calendar', 'clock', 'briefcase',
		'book-open', 'file-text', 'folder', 'paperclip', 'printer', 'key', 'lock', 'lock-open',
		'globe', 'link', 'bookmark', 'coffee', 'lightbulb', 'wrench',
	],
	people: [
		'user', 'users', 'user-plus', 'heart', 'star', 'thumbs-up', 'eye', 'eye-off', 'smile',
		'award', 'trophy', 'handshake',
	],
	status: [
		'info', 'circle-alert', 'triangle-alert', 'circle-check', 'circle-x', 'circle-help',
		'shield', 'shield-check', 'zap', 'trending-up', 'sparkles', 'flame',
	],
};

/**
 * Extra search terms, where the icon's own name is not what a designer would type.
 *
 * Lucide ships `tags.json`, but it is keyword soup rather than a taxonomy — `heart` is tagged
 * `like, love, emotion`, which is useful, alongside entries that are not. These are ours, kept
 * small and only where the name genuinely fails: nobody searches "house" for a home link.
 */
const KEYWORDS = {
	house: 'home',
	'circle-alert': 'warning error',
	'triangle-alert': 'warning caution',
	'circle-check': 'success done tick',
	'circle-x': 'error fail close',
	'circle-help': 'question support faq',
	ellipsis: 'more options menu',
	'ellipsis-vertical': 'more options menu',
	x: 'close dismiss cancel',
	'lock-open': 'unlock',
	'volume-2': 'sound audio',
	'volume-x': 'mute silent',
	'at-sign': 'email mention',
	'sliders-horizontal': 'options controls filter',
	'share-2': 'share social',
	'trending-up': 'growth analytics chart',
	zap: 'fast speed energy',
	sparkles: 'ai magic new',
	'move-right': 'arrow long',
	'undo-2': 'back undo',
	'redo-2': 'forward redo',
	'badge-check': 'verified trust',
	handshake: 'partner deal agreement',
	'file-text': 'document page',
	quote: 'testimonial blockquote',
};

/**
 * Pull the children of the `<svg>` element, normalized onto one line.
 *
 * Only the inner markup is stored. Every wrapper attribute — size, stroke, `aria-*` — is decided at
 * render time, so an icon cannot carry a hardcoded 24px into a context that wanted 48.
 *
 * @param {string} svg Raw file contents.
 * @return {string} Inner markup.
 */
function innerMarkup( svg ) {
	const open = svg.indexOf( '>', svg.indexOf( '<svg' ) );
	const close = svg.lastIndexOf( '</svg>' );
	return svg
		.slice( open + 1, close )
		.replace( /\s+/g, ' ' )
		.replace( />\s+</g, '><' )
		.trim();
}

function main() {
	if ( ! fs.existsSync( SOURCE ) ) {
		console.error( 'generate-icons: lucide-static is not installed. Run `npm install`.' );
		process.exit( 1 );
	}

	const version = JSON.parse(
		fs.readFileSync( path.join( SOURCE, 'package.json' ), 'utf8' ),
	).version;

	const missing = [];
	const entries = [];

	for ( const [ category, names ] of Object.entries( CURATED ) ) {
		for ( const name of names ) {
			const file = path.join( SOURCE, 'icons', `${ name }.svg` );
			if ( ! fs.existsSync( file ) ) {
				missing.push( `${ category }/${ name }` );
				continue;
			}
			entries.push( {
				name,
				category,
				keywords: KEYWORDS[ name ] ?? '',
				body: innerMarkup( fs.readFileSync( file, 'utf8' ) ),
			} );
		}
	}

	// Fail loudly. A curated name that Lucide has renamed would otherwise silently vanish from the
	// picker, and the first anyone would know is a designer not finding an icon they expected.
	if ( missing.length ) {
		console.error( `generate-icons: ${ missing.length } curated icons are not in lucide-static@${ version }:` );
		missing.forEach( ( m ) => console.error( `  - ${ m }` ) );
		process.exit( 1 );
	}

	const files = new Map(
		entries.map( ( entry ) => [ path.join( LIBRARY, `${ entry.name }.svg` ), `${ entry.body }\n` ] ),
	);

	const indexSource = `/**
 * GENERATED by \`npm run icons\` from lucide-static@${ version }. Do not edit.
 *
 * Editor-only: the picker needs every icon's markup to draw a grid of them, and the front end needs
 * exactly one, read per-file by \`JumpBlocks\\Icons\\Library\`. Keeping them apart is what stops the
 * whole set being charged against the page budget.
 */

export const ICON_SET = 'lucide';

export const ICON_CATEGORIES = ${ JSON.stringify( Object.keys( CURATED ), null, '\t' ) };

export const ICONS = ${ JSON.stringify( entries, null, '\t' ) };
`;
	files.set( INDEX, indexSource );
	files.set( LICENSE_OUT, fs.readFileSync( path.join( SOURCE, 'LICENSE' ), 'utf8' ) );

	if ( process.argv.includes( '--check' ) ) {
		const stale = [];

		// Extra files count as drift too: an icon removed from CURATED that is still on disk means
		// the picker offers a name the generator no longer knows about.
		const expected = new Set( files.keys() );
		if ( fs.existsSync( LIBRARY ) ) {
			fs.readdirSync( LIBRARY )
				.map( ( f ) => path.join( LIBRARY, f ) )
				.filter( ( f ) => ! expected.has( f ) )
				.forEach( ( f ) => stale.push( `unexpected  ${ path.relative( ROOT, f ) }` ) );
		}

		for ( const [ file, contents ] of files ) {
			if ( ! fs.existsSync( file ) ) {
				stale.push( `missing     ${ path.relative( ROOT, file ) }` );
			} else if ( fs.readFileSync( file, 'utf8' ) !== contents ) {
				stale.push( `differs     ${ path.relative( ROOT, file ) }` );
			}
		}

		if ( stale.length ) {
			console.error(
				`generate-icons --check: the committed registry does not match lucide-static@${ version }.`,
			);
			stale.slice( 0, 12 ).forEach( ( line ) => console.error( `  ${ line }` ) );
			if ( stale.length > 12 ) {
				console.error( `  … and ${ stale.length - 12 } more` );
			}
			console.error( 'Run `npm run icons` and commit the result.' );
			process.exit( 1 );
		}

		console.log(
			`generate-icons --check: ${ entries.length } icons match lucide-static@${ version }`,
		);
		return;
	}

	// Rebuilt from scratch, so removing a name from CURATED actually removes the file.
	fs.rmSync( LIBRARY, { recursive: true, force: true } );
	fs.mkdirSync( LIBRARY, { recursive: true } );
	fs.mkdirSync( path.dirname( LICENSE_OUT ), { recursive: true } );
	for ( const [ file, contents ] of files ) {
		fs.writeFileSync( file, contents );
	}

	console.log(
		`generate-icons: ${ entries.length } icons in ${ Object.keys( CURATED ).length } categories ` +
			`from lucide-static@${ version }`,
	);
}

main();
