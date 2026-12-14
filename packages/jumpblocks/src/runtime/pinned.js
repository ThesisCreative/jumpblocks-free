/**
 * Pinned rows: reveal on scroll, dismiss, remember the dismissal, and keep clear of the page.
 *
 * **The pinning is CSS.** `position: fixed` comes from the block's stylesheet, so a row pinned on
 * load pins before this file runs. What is here is only the part that needs a scroll position, a
 * click or the bar's height — the ADR-016 division, not a new one.
 *
 * Three things this deliberately does:
 *
 * - **Never moves focus.** A bar that appears on scroll and steals focus interrupts whatever the
 *   reader was doing, and screen-reader users get thrown out of the article they were in. It
 *   appears; it does not announce itself.
 * - **Reserves its own space.** A fixed bar covers the target of an in-page link and a focused
 *   field, so the document's `scroll-padding` covers what the bars do. A bar at the bottom also
 *   covers the end of the page, so the body gets that much more padding there.
 * - **Respects `prefers-reduced-motion`**, by letting CSS decide: the transition lives in the
 *   stylesheet behind that query rather than being animated from here.
 */

const SELECTOR = '[data-jb-pinned]';
const STORE_PREFIX = 'jb-pinned:';

/**
 * Whether this row has already been dismissed by this visitor.
 *
 * Storage can throw outright — Safari in private mode, a blocked-cookies setting — and a bar that
 * fails to render because it could not read a preference is worse than one that reappears.
 *
 * @param {HTMLElement} el The pinned row.
 * @return {boolean} Whether to stay hidden.
 */
function dismissed( el ) {
	const mode = el.dataset.jbPinnedRemember || 'never';
	if ( 'never' === mode ) {
		return false;
	}

	const key = STORE_PREFIX + ( el.dataset.jbPinnedKey || '' );

	try {
		if ( 'session' === mode ) {
			return '1' === window.sessionStorage.getItem( key );
		}

		const until = window.localStorage.getItem( key );
		return null !== until && Date.now() < Number( until );
	} catch {
		return false;
	}
}

/**
 * Record a dismissal for as long as the row asks for.
 *
 * @param {HTMLElement} el The pinned row.
 */
function remember( el ) {
	const mode = el.dataset.jbPinnedRemember || 'never';
	if ( 'never' === mode ) {
		return;
	}

	const key = STORE_PREFIX + ( el.dataset.jbPinnedKey || '' );

	try {
		if ( 'session' === mode ) {
			window.sessionStorage.setItem( key, '1' );
			return;
		}

		const days = Number( el.dataset.jbPinnedDays || 30 );
		window.localStorage.setItem( key, String( Date.now() + ( days * 86400000 ) ) );
	} catch {
		// A visitor who cannot store the preference still gets the dismissal for this page view.
	}
}

/** Each inline style changed for the bars: name → what it was before, and what it was set to. */
const reserved = new Map();

/**
 * Change one inline style, or put it back.
 *
 * Put back only if it is still as it was left here: the header's runtime sets scroll padding too.
 *
 * @param {HTMLElement} element Element.
 * @param {string}      name    Style name.
 * @param {number}      pixels  Space to keep, or 0 to put the style back.
 */
function keep( element, name, pixels ) {
	const was = reserved.get( name );
	if ( pixels > 0 ) {
		const before = was ? was.before : element.style[ name ];
		element.style[ name ] = `${ Math.ceil( pixels ) }px`;
		reserved.set( name, { before, set: element.style[ name ] } );
	} else if ( was ) {
		if ( element.style[ name ] === was.set ) {
			element.style[ name ] = was.before;
		}
		reserved.delete( name );
	}
}

/** The body's own padding at the end, read before any bar adds to it. */
let bodyPadding = null;

/**
 * Keep the page clear of every bar that is showing. A bar hidden on this device has no height.
 */
function reserveSpace() {
	let top = 0;
	let bottom = 0;
	document.querySelectorAll( SELECTOR ).forEach( ( el ) => {
		const box = el.getBoundingClientRect();
		if ( 0 === box.height ) {
			return;
		}
		if ( 'top' === el.dataset.jbPinned ) {
			top = Math.max( top, box.bottom );
		} else {
			bottom = Math.max( bottom, document.documentElement.clientHeight - box.top );
		}
	} );

	if ( ! reserved.has( 'paddingBlockEnd' ) ) {
		bodyPadding = parseFloat( window.getComputedStyle( document.body ).paddingBlockEnd ) || 0;
	}
	keep( document.documentElement, 'scrollPaddingBlockStart', top );
	keep( document.documentElement, 'scrollPaddingBlockEnd', bottom );
	keep( document.body, 'paddingBlockEnd', bottom && bottom + bodyPadding );
}

/**
 * Wire one pinned row.
 *
 * @param {HTMLElement} el The pinned row.
 */
function setup( el ) {
	if ( el.dataset.jbPinnedReady ) {
		return;
	}
	el.dataset.jbPinnedReady = '1';

	if ( dismissed( el ) ) {
		el.remove();
		return;
	}

	const close = el.querySelector( '[data-jb-pinned-close]' );
	if ( close ) {
		close.addEventListener( 'click', () => {
			remember( el );
			el.remove();
			reserveSpace();
		} );
	}

	// Its height changes with its text, and with the device it is hidden on.
	new window.ResizeObserver( reserveSpace ).observe( el );

	if ( 'scroll' !== el.dataset.jbPinnedTrigger ) {
		el.hidden = false;
		reserveSpace();
		return;
	}

	const offset = Number( el.dataset.jbPinnedOffset || 300 );

	const onScroll = () => {
		const past = window.scrollY >= offset;
		if ( past === ! el.hidden ) {
			return;
		}
		el.hidden = ! past;
		reserveSpace();
	};

	window.addEventListener( 'scroll', onScroll, { passive: true } );
	onScroll();
}

/**
 * Find and wire every pinned row.
 */
function start() {
	document.querySelectorAll( SELECTOR ).forEach( setup );
}

if ( 'loading' === document.readyState ) {
	document.addEventListener( 'DOMContentLoaded', start );
} else {
	start();
}
