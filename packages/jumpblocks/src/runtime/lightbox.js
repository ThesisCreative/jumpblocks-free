/**
 * The gallery lightbox. ADR-051.
 *
 * ## Why this is ours
 *
 * Core ships one, wired to `core/image` through the Interactivity API, and it is good. It costs
 * `@wordpress/interactivity` as a static dependency — 14.8KB gzipped on top of its own 2.5KB,
 * against a 20KB budget for a whole page, where every runtime we ship today comes to 1.0KB
 * combined. It is also bound to core's own `galleryId` context, so using it would mean either
 * emitting markup that imitates core's internals or holding `core/image` children instead of our
 * own. Both were rejected; the reasoning is in ADR-051.
 *
 * ## What a lightbox actually has to get right
 *
 * Not the animation. The parts that are wrong in most implementations are the ones nobody looks at:
 *
 * - **Focus goes in and comes back.** Opening moves focus into the dialog; closing returns it to
 *   the exact trigger that opened it, because a keyboard user who was on tile 7 must not land back
 *   at the top of the page.
 * - **Focus cannot leave while it is open.** Tab from the last control wraps to the first.
 * - **Escape closes**, from anywhere inside.
 * - **The page behind does not scroll**, and does not jump when the scrollbar goes.
 * - **It is announced as a dialog** with a name, rather than as a pile of divs.
 *
 * `<dialog>` with `showModal()` gives the top layer, the backdrop, Escape, the focus trap and the
 * inert background for free — all of it browser-native and all of it correct. Every evergreen
 * target has supported it since 2022. This file is small because the element does the hard parts.
 *
 * One listener on the document rather than one per gallery: a page with four galleries costs what a
 * page with one costs, and a gallery inserted after load needs no re-initializing.
 */

import './lightbox.css';

const SELECTOR = '[data-jb-lightbox]';

/** @type {HTMLDialogElement|null} The one dialog, built on first use and reused after. */
let dialog = null;
/** @type {HTMLElement|null} The trigger that opened it, so focus can go home. */
let opener = null;
/** @type {HTMLButtonElement[]} The triggers of the gallery currently open, in document order. */
let group = [];
/** @type {number} Where we are within that group. */
let index = 0;

/**
 * Build the dialog once.
 *
 * @return {HTMLDialogElement} The dialog.
 */
function build() {
	if ( dialog ) {
		return dialog;
	}

	dialog = document.createElement( 'dialog' );
	dialog.className = 'jb-lightbox';
	// Named, so a screen reader announces something better than "dialog".
	dialog.setAttribute( 'aria-label', window.jumpBlocksLightbox?.label ?? 'Image viewer' );

	dialog.innerHTML = `
		<figure class="jb-lightbox__figure">
			<img class="jb-lightbox__image" alt="" />
			<figcaption class="jb-lightbox__caption" hidden></figcaption>
		</figure>
		<button type="button" class="jb-lightbox__close" data-jb-close></button>
		<button type="button" class="jb-lightbox__nav is-prev" data-jb-step="-1"></button>
		<button type="button" class="jb-lightbox__nav is-next" data-jb-step="1"></button>
	`;

	const strings = window.jumpBlocksLightbox ?? {};
	dialog.querySelector( '[data-jb-close]' ).setAttribute( 'aria-label', strings.close ?? 'Close' );
	dialog.querySelector( '[data-jb-step="-1"]' ).setAttribute( 'aria-label', strings.previous ?? 'Previous image' );
	dialog.querySelector( '[data-jb-step="1"]' ).setAttribute( 'aria-label', strings.next ?? 'Next image' );

	// The backdrop is part of the dialog's own box, so a click lands on the dialog itself rather
	// than on anything inside it. That is the whole test for "clicked outside".
	dialog.addEventListener( 'click', ( event ) => {
		if ( event.target === dialog ) {
			dialog.close();
		}
	} );

	dialog.addEventListener( 'click', ( event ) => {
		const close = event.target.closest?.( '[data-jb-close]' );
		if ( close ) {
			dialog.close();
			return;
		}

		const step = event.target.closest?.( '[data-jb-step]' );
		if ( step ) {
			show( index + Number( step.dataset.jbStep ) );
		}
	} );

	dialog.addEventListener( 'keydown', ( event ) => {
		if ( 'ArrowRight' === event.key ) {
			show( index + 1 );
		} else if ( 'ArrowLeft' === event.key ) {
			show( index - 1 );
		}
	} );

	/*
	 * `close` fires for every route out — Escape, the button, the backdrop, `close()` — so focus is
	 * restored in exactly one place. Handling it per-route is how one of them ends up forgotten.
	 *
	 * `showModal()` already restores focus to whatever was focused when it opened, so in Chromium —
	 * where clicking a button focuses it — removing `opener.focus()` changes nothing, and the spec
	 * still passes. It is kept for the browsers where that premise fails: WebKit does not focus a
	 * `<button>` on click, so the element to come back to is the one we recorded, not the one the
	 * platform happens to remember. Do not delete it because a Chromium-only run stays green.
	 */
	dialog.addEventListener( 'close', () => {
		document.documentElement.style.removeProperty( 'overflow' );
		document.documentElement.style.removeProperty( 'padding-right' );
		opener?.focus();
		opener = null;
	} );

	document.body.append( dialog );
	return dialog;
}

/**
 * Put one image in the dialog.
 *
 * @param {number} next Index within the current group; wraps at both ends.
 */
function show( next ) {
	if ( ! group.length ) {
		return;
	}

	// Wrapping rather than stopping: a gallery is a loop, and a disabled arrow at each end is one
	// more state to explain for no gain.
	index = ( next + group.length ) % group.length;

	const trigger = group[ index ];
	const image = dialog.querySelector( '.jb-lightbox__image' );
	const caption = dialog.querySelector( '.jb-lightbox__caption' );
	const source = trigger.querySelector( 'img' );

	image.src = trigger.dataset.jbFull;
	// The alt comes from the tile's own image, so the description a person wrote in the media
	// library is the description here. An empty one stays empty — a decorative image does not
	// become meaningful by being enlarged.
	image.alt = source?.getAttribute( 'alt' ) ?? '';

	const text = trigger.dataset.jbCaption ?? '';
	caption.textContent = text;
	caption.hidden = '' === text;

	// Arrows are pointless with one image, and a control that does nothing is worse than no control.
	dialog.querySelectorAll( '[data-jb-step]' ).forEach( ( el ) => {
		el.hidden = group.length < 2;
	} );
}

/**
 * Open the lightbox at one tile.
 *
 * @param {HTMLElement} trigger The clicked trigger.
 */
function open( trigger ) {
	const gallery = trigger.closest( '[data-jb-gallery]' );
	if ( ! gallery ) {
		return;
	}

	group = [ ...gallery.querySelectorAll( SELECTOR ) ];
	opener = trigger;

	const modal = build();

	/*
	 * Holding the page still, without the sideways jump.
	 *
	 * Hiding the overflow removes the scrollbar, and the page reflows by its width — a visible lurch
	 * behind the backdrop. Replacing it with padding of exactly that width keeps everything where it
	 * was. On a platform with overlay scrollbars the difference is zero and this costs nothing.
	 */
	const gutter = window.innerWidth - document.documentElement.clientWidth;
	document.documentElement.style.setProperty( 'overflow', 'hidden' );
	if ( gutter > 0 ) {
		document.documentElement.style.setProperty( 'padding-right', `${ gutter }px` );
	}

	show( group.indexOf( trigger ) );
	modal.showModal();
}

document.addEventListener( 'click', ( event ) => {
	const trigger = event.target.closest?.( SELECTOR );
	if ( trigger ) {
		open( trigger );
	}
} );
