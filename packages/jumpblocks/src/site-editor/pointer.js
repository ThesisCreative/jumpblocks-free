/**
 * A signpost on the Site Editor's Design screen, pointing at `JumpBlocks → Styles`.
 *
 * ## Why this is DOM injection rather than a SlotFill
 *
 * There is no extension point here. Four probes against WordPress 7.1.1 for ADR-064 found no
 * SlotFill for the Styles panels, **zero** `applyFilters` calls in the whole `edit-site` bundle,
 * `PluginSidebar` unreachable while browsing Styles, and `registerRoute` behind a private-API
 * allowlist whose own consent string says it will break. `admin_notices` does not render on this
 * screen either. ADR-064 recorded a floating pointer via `admin_enqueue_scripts` as the one
 * mechanism that does work, and this is it.
 *
 * ## What it is anchored to, and why those anchors
 *
 * Read from the live DOM rather than guessed (WordPress 7.1.1):
 *
 * - `#global-styles-navigation-item` — a real `id`, on the Styles button. It is also the
 *   discriminator: the sidebar navigation screen is reused for Pages, Templates and the rest, and
 *   this id appears only on the Design screen, so its presence answers "am I on the right screen"
 *   without matching on a translated string.
 * - `.edit-site-sidebar-navigation-screen__content` — the scroll area the nav list sits in.
 *
 * The emotion classes beside them (`css-1nxhn2u`, `css-kbiqep`) are content hashes and change
 * whenever core's styles do, so nothing here may depend on one.
 *
 * ## Why a MutationObserver
 *
 * `edit-site` is a React app and this screen unmounts on every navigation — open Templates and come
 * back and the node is a different node. A one-shot injection works exactly once and then silently
 * stops, which is the failure mode that would never show up in a manual check.
 *
 * **Experiment (2026-09-20).** Deliberately self-contained: one entry, one stylesheet, one PHP
 * class. Deleting those three files removes it with nothing left behind.
 */

import './pointer.css';

const MARKER = 'jb-site-editor-pointer';
const ANCHOR = '#global-styles-navigation-item';
const CONTENT = '.edit-site-sidebar-navigation-screen__content';

/**
 * Build the signpost.
 *
 * @param {{url: string, label: string, description: string}} config Injected from PHP.
 * @return {HTMLElement} The element to insert.
 */
function build( config ) {
	const wrap = document.createElement( 'div' );
	wrap.className = MARKER;

	const link = document.createElement( 'a' );
	link.className = `${ MARKER }__link`;
	link.href = config.url;

	const row = document.createElement( 'span' );
	row.className = `${ MARKER }__row`;

	const label = document.createElement( 'span' );
	label.className = `${ MARKER }__label`;
	label.textContent = config.label;

	/*
	 * Lucide's `external-link`, copied from `node_modules/lucide-static/icons/external-link.svg`
	 * rather than pulled through `scripts/generate-icons.js`. That pipeline exists for the icon
	 * *block's* catalog of 127; one piece of admin furniture does not belong in it, and inlining
	 * keeps this experiment deletable in one step.
	 *
	 * `aria-hidden` because the link's text already says where it goes — announcing "external link"
	 * after "JumpBlocks Styles" is noise to a screen reader, not information.
	 */
	const icon = document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
	icon.setAttribute( 'class', `${ MARKER }__icon` );
	icon.setAttribute( 'viewBox', '0 0 24 24' );
	icon.setAttribute( 'fill', 'none' );
	icon.setAttribute( 'stroke', 'currentColor' );
	icon.setAttribute( 'stroke-width', '2' );
	icon.setAttribute( 'stroke-linecap', 'round' );
	icon.setAttribute( 'stroke-linejoin', 'round' );
	icon.setAttribute( 'aria-hidden', 'true' );
	[
		'M15 3h6v6',
		'M10 14 21 3',
		'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
	].forEach( ( d ) => {
		const path = document.createElementNS( 'http://www.w3.org/2000/svg', 'path' );
		path.setAttribute( 'd', d );
		icon.append( path );
	} );

	row.append( label, icon );

	const description = document.createElement( 'span' );
	description.className = `${ MARKER }__description`;
	description.textContent = config.description;

	link.append( row, description );
	wrap.append( link );

	return wrap;
}

/**
 * Insert the signpost if this is the Design screen and it is not already there.
 *
 * @param {{url: string, label: string, description: string}} config Injected from PHP.
 */
function place( config ) {
	const anchor = document.querySelector( ANCHOR );
	if ( ! anchor ) {
		return;
	}

	const content = anchor.closest( CONTENT );
	if ( ! content || content.querySelector( `.${ MARKER }` ) ) {
		return;
	}

	// Above the list, which is what "on top of this page" means here — the nav items keep their
	// order and nothing of core's is moved or hidden.
	content.prepend( build( config ) );
}

/**
 * Watch for the screen mounting and remounting.
 */
function start() {
	const config = window.jumpblocksSiteEditorPointer;
	if ( ! config || ! config.url ) {
		return;
	}

	// Measured by disabling the observer: **both** specs fail, not only the remount one. The screen
	// mounts well after this script runs, so this synchronous call finds nothing on a real load and
	// the observer does the first injection as well as every later one. Kept because a cached or
	// late-loading script can arrive after the mount, but it is not what makes this work — anyone
	// "simplifying" the observer away breaks the feature outright rather than degrading it.
	place( config );

	const observer = new window.MutationObserver( () => place( config ) );
	observer.observe( document.body, { childList: true, subtree: true } );
}

if ( 'loading' === document.readyState ) {
	document.addEventListener( 'DOMContentLoaded', start );
} else {
	start();
}
