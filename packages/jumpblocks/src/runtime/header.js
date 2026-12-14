/**
 * The header runtime: the drawer, the stuck state, and reveal-on-scroll-up.
 *
 * ## What is deliberately *not* here
 *
 * The reflow, and the transparent class.
 *
 * The reflow is CSS — `@container style( --jb-header-collapsed: 1 )` in `header/style.css` — so a
 * header whose script never loads is still a correct header at every width, just one whose drawer
 * cannot open. **`collapseAt: "fit"` is the one exception and it is below**, because no stylesheet
 * can answer "does this still fit on one line": it depends on the labels, the type size and the
 * width together. That setting is opt-in, and a header on any of the three fixed points is still
 * pure CSS. The transparent class is decided in PHP from the page type, so a transparent header
 * paints transparent on the first frame instead of flashing opaque and then correcting itself,
 * which is what every Kadence site with a transparent header does.
 *
 * What is left needs script because it depends on scroll position, and nothing else does.
 */

import { headerOverflows } from '../shared/fits.js';
import { focusable, trap } from './focus.js';

/**
 * @param {Element} header One `.jb-header`.
 */
function setup( header ) {
	const toggle = header.querySelector( '.jb-header__toggle' );
	const drawer = header.querySelector( '.jb-header__drawer' );

	/* --- collapse by measurement ------------------------------------------- */

	/*
	 * `collapseAt: "fit"` — the header becomes a drawer when its bar stops fitting on one line.
	 *
	 * The runtime sets `--jb-header-collapsed` inline, which is the same property the media queries
	 * set, so the drawer presentation follows from it and nothing here reimplements any of it. Same
	 * mechanism the navigation has had since ADR-070; `shared/fits.js` is the one measurement both
	 * of them ask.
	 *
	 * ## Coming back out needs a remembered width, because a drawer cannot be measured
	 *
	 * Once collapsed the bar is a burger and a logo, which fits on one line at any width — so the
	 * test that collapsed it would immediately say it fits and the header would oscillate. The width
	 * at which it collapsed is remembered instead, and it un-collapses only strictly above that.
	 *
	 * After un-collapsing it re-tests in the same tick: reading a rectangle forces layout, so the
	 * answer is already available and the bar never paints in a state it is about to leave.
	 */
	if ( 'fit' === header.dataset.jbCollapse ) {
		/** The header width at which the bar last stopped fitting. */
		let collapseBelow = 0;

		const isCollapsed = () => '1' === header.style.getPropertyValue( '--jb-header-collapsed' );

		/*
		 * A fold the measurement makes is not one anybody asked to watch: without this the drawer, which
		 * was part of the bar a frame ago, slides out across the page on load and on every resize past
		 * the fit point. Transitions stay off for the frame of the change and the next.
		 */
		const quietly = ( change ) => {
			const was = isCollapsed();
			change();
			if ( was !== isCollapsed() ) {
				header.setAttribute( 'data-jb-refitting', '' );
				requestAnimationFrame( () => requestAnimationFrame( () => header.removeAttribute( 'data-jb-refitting' ) ) );
			}
		};

		const measure = () => {
			if ( isCollapsed() ) {
				if ( header.clientWidth <= collapseBelow ) {
					return;
				}
				header.style.removeProperty( '--jb-header-collapsed' );

				/*
				 * A drawer left open has to be closed on the way out, or `is-drawer-open` survives
				 * into the bar and the tray stays over the page with no toggle visible to shut it.
				 */
				header.classList.remove( 'is-drawer-open' );
				toggle?.setAttribute( 'aria-expanded', 'false' );
			}

			if ( headerOverflows( header ) ) {
				collapseBelow = header.clientWidth;
				header.style.setProperty( '--jb-header-collapsed', '1' );
			}
		};

		const refit = () => quietly( measure );

		// `ResizeObserver` fires once on observe, so the first pass needs no separate call.
		new ResizeObserver( refit ).observe( header );

		/*
		 * And again once the fonts are in. A web font changes every label's width, so a bar measured
		 * against the fallback is measured against type nobody will see.
		 */
		header.ownerDocument.fonts?.ready.then( refit );
	}

	/* --- the drawer ------------------------------------------------------- */

	if ( toggle && drawer ) {
		/*
		 * `aria-controls` is wired here rather than printed by `render.php`.
		 *
		 * The drawer owns its id — it is derived from the drawer block's own `uniqueId` — and the
		 * header would have to re-derive it to print the attribute. Two derivations of one value is
		 * how they drift, and the failure is silent: `aria-controls` pointing at nothing is invisible
		 * to everyone except the people who depend on it.
		 */
		toggle.setAttribute( 'aria-controls', drawer.id );

		/*
		 * Drawer extras (ADR-120): which box is the tray depends on the width. Collapsed, the drawer
		 * is the tray and the extras are a group inside it. Not collapsed, the drawer is the bar's
		 * contents and the extras box is the tray on its own. Asked at the moment it matters, since
		 * the answer changes on resize.
		 */
		const extras = drawer.querySelector( ':scope > .jb-header__extras' );
		const tray = () =>
			extras && '1' !== getComputedStyle( header ).getPropertyValue( '--jb-header-collapsed' ).trim()
				? extras
				: drawer;
		toggle.setAttribute( 'aria-controls', tray().id );

		// A drawer holding only text still has to be reachable, which a plain <div> is not.
		if ( ! drawer.hasAttribute( 'tabindex' ) ) {
			drawer.setAttribute( 'tabindex', '-1' );
		}

		const isOpen = () => header.classList.contains( 'is-drawer-open' );

		/*
		 * Where the header ends, for a tray that opens below it (`coversHeader: false`).
		 *
		 * The CSS used the header's own min-height, which is right only when nothing sits above the
		 * header. Corporate has a 42px strip above it, so the tray opened 43px over the bar and, on a
		 * phone, over the logo (2026-11-21). The bar's bottom edge is only known on the page, so it is
		 * measured on open and again on scroll and resize while open: a sticky header that shrinks,
		 * or a strip that scrolls away, moves it. The scrim reads the same value.
		 */
		const bar = header.querySelector( ':scope > .jb-header__bar' ) ?? header;
		const place = () => {
			if ( 'no' !== drawer.dataset.jbCovers ) {
				return;
			}
			const bottom = Math.max( 0, Math.round( bar.getBoundingClientRect().bottom ) );
			header.style.setProperty( '--jb-header-bottom', `${ bottom }px` );
		};
		const replace = () => {
			if ( isOpen() ) {
				place();
			}
		};
		window.addEventListener( 'scroll', replace, { passive: true } );
		window.addEventListener( 'resize', replace, { passive: true } );

		const setDrawer = ( open ) => {
			const box = tray();
			toggle.setAttribute( 'aria-controls', box.id );
			if ( open ) {
				place();
			}
			header.classList.toggle( 'is-drawer-open', open );
			toggle.setAttribute( 'aria-expanded', open ? 'true' : 'false' );

			if ( ! open ) {
				toggle.focus();
				return;
			}

			/*
			 * Focus moves on the next frame. The drawer is `visibility: hidden` until the class
			 * lands, and an element that is not visible cannot take focus — calling `focus()` in
			 * the same tick silently does nothing, which looks exactly like the runtime not being
			 * loaded. The navigation shipped that bug and its guard caught it.
			 */
			requestAnimationFrame( () => {
				/*
				 * Clear the close button (F21, stress test 2026-11-18). The button is the header's,
				 * drawn over the tray, and the tray's top padding was a fixed 5rem. Anything above the
				 * bar (a utility strip, the admin bar) pushes the button lower, onto the first rows:
				 * Corporate's at 75 to 119px over a first item at 80. So the padding is at least
				 * the button's bottom edge plus 16px, measured now because only now is it known.
				 *
				 * Only when the button is actually over the tray. A top tray as tall as its content,
				 * or a left tray with the button on the right, has nothing to clear. The tray's own
				 * box comes from `offset*`, which ignores the slide-in transform still running.
				 */
				box.style.setProperty( '--jb-drawer-clear', '0px' );
				const button = toggle.getBoundingClientRect();
				const over =
					button.left < box.offsetLeft + box.offsetWidth &&
					button.right > box.offsetLeft &&
					button.top < box.offsetTop + box.offsetHeight &&
					button.bottom > box.offsetTop;
				if ( over ) {
					box.style.setProperty( '--jb-drawer-clear', `${ Math.ceil( button.bottom - box.offsetTop ) + 16 }px` );
				}

				( focusable( box )[ 0 ] ?? box ).focus();
			} );
		};

		toggle.addEventListener( 'click', () => setDrawer( ! isOpen() ) );

		/*
		 * Tab stays inside the tray and its button, which is what CLAUDE.md means by a drawer-like
		 * thing needing a focus trap. Measured before it existed: open the tray, Tab three times, and
		 * focus is on a link in the page *behind* the scrim — invisible, with a tray over the screen
		 * and no way to know where you are.
		 *
		 * The toggle is in the cycle because it is the close button and it lives in the bar rather
		 * than in the tray. A trap over the drawer alone would lock a keyboard user in with no exit,
		 * which is worse than no trap at all.
		 */
		const hold = ( event ) => trap( { container: tray(), also: [ toggle ] } )( event );

		header.addEventListener( 'keydown', ( event ) => {
			if ( 'Escape' === event.key && isOpen() ) {
				setDrawer( false );
				return;
			}

			if ( isOpen() ) {
				hold( event );
			}
		} );

		// The scrim is a pseudo-element, so a click on it lands on the header itself, outside the
		// bar and outside the drawer. That is the gesture everyone expects to close a drawer.
		header.addEventListener( 'click', ( event ) => {
			if ( isOpen() && event.target === header ) {
				setDrawer( false );
			}
		} );
	}

	/* --- sticky, and reveal on scroll up ---------------------------------- */

	const sticky = header.dataset.jbSticky;
	if ( ! sticky ) {
		return;
	}

	const reveal = 'up' === header.dataset.jbReveal;

	/*
	 * In-page links land below a sticky header, not under it (2026-11-16, a client's Technology page).
	 *
	 * The header's height becomes the document's `scroll-padding-block-start`, which every `#anchor`
	 * jump — smooth or not — and `scrollIntoView()` respect. Re-measured on resize, since the header
	 * reflows between screen sizes. The Pinned block publishes its height the same way; whichever
	 * set it first keeps it, so the two never fight over the value.
	 */
	const reserve = () => {
		const root = document.documentElement.style;
		if ( root.scrollPaddingBlockStart && root.scrollPaddingBlockStart !== header.dataset.jbOffset ) {
			return;
		}
		const height = Math.ceil( header.getBoundingClientRect().height );
		root.scrollPaddingBlockStart = height > 0 ? `${ height }px` : '';
		header.dataset.jbOffset = root.scrollPaddingBlockStart;
	};
	/*
	 * The stuck header's height, for sticky Columns to sit below (ADR-118).
	 *
	 * `--jb-sticky-header` on `:root`: the header's height while it is stuck and showing, 0 while it
	 * is not stuck (an `after-scroll` header at the top of the page) or hidden by reveal-on-scroll-up.
	 * Re-published when the header resizes (`stickyShrink`, a reflow) and when either class changes,
	 * so a Column follows a shrinking or hiding header without a scroll listener of its own.
	 */
	const publish = () => {
		const stuck = 'on' === sticky || header.classList.contains( 'is-stuck' );
		const showing = stuck && ! header.classList.contains( 'is-hidden' );
		const height = showing ? Math.ceil( header.getBoundingClientRect().height ) : 0;
		document.documentElement.style.setProperty( '--jb-sticky-header', `${ height }px` );
	};
	new ResizeObserver( () => {
		reserve();
		publish();
	} ).observe( header );
	new MutationObserver( publish ).observe( header, { attributes: true, attributeFilter: [ 'class' ] } );

	/*
	 * A sentinel and an IntersectionObserver, not a scroll listener.
	 *
	 * `position: sticky` does not tell you when it has stuck, so the usual answer is a scroll
	 * handler reading `getBoundingClientRect()` every frame. An observer watching a zero-height
	 * element where the header started reports the same fact, off the main thread, and cannot
	 * become a jank source on a long page.
	 */
	const sentinel = document.createElement( 'div' );
	sentinel.className = 'jb-header__sentinel';
	sentinel.setAttribute( 'aria-hidden', 'true' );
	// Outside a template-part wrapper: the wrapper is what sticks (style.css), and a sentinel inside
	// it would stick along, stay in view, and un-stick the header on every frame.
	const box = header.parentElement?.matches( '.wp-block-template-part' ) ? header.parentElement : header;
	box.parentNode.insertBefore( sentinel, box );

	new IntersectionObserver(
		( [ entry ] ) => {
			header.classList.toggle( 'is-stuck', ! entry.isIntersecting );

			// A header that has un-stuck must not stay hidden — otherwise scrolling down, then to
			// the very top, leaves the page with no header at all.
			if ( entry.isIntersecting ) {
				header.classList.remove( 'is-hidden' );
			}
		},
		{ threshold: 0 },
	).observe( sentinel );

	if ( ! reveal ) {
		return;
	}

	let last = window.scrollY;
	let ticking = false;

	const onScroll = () => {
		if ( ticking ) {
			return;
		}
		ticking = true;

		requestAnimationFrame( () => {
			const now = window.scrollY;

			/*
			 * A dead zone, because a trackpad emits tiny alternating deltas and a header that
			 * re-decides on every one of them flickers. 8px is below the smallest deliberate
			 * scroll and above the noise.
			 */
			if ( Math.abs( now - last ) > 8 && header.classList.contains( 'is-stuck' ) ) {
				// Never hide the header while the drawer is open — the toggle would go with it,
				// and the drawer would have no way to be closed.
				const locked = header.classList.contains( 'is-drawer-open' );
				header.classList.toggle( 'is-hidden', ! locked && now > last );
				last = now;
			}

			ticking = false;
		} );
	};

	window.addEventListener( 'scroll', onScroll, { passive: true } );
}

document.querySelectorAll( '.jb-header' ).forEach( setup );
