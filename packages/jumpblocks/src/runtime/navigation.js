/**
 * The navigation runtime.
 *
 * Two disclosures, one drawer, and **nothing that moves a node**. The list is the same element at
 * every width (see `blocks/navigation/style.css`), so this only ever toggles state — which is why
 * a menu item is authored once and why there is one landmark rather than two.
 *
 * ## Why disclosures rather than the ARIA menu pattern
 *
 * `role="menubar"` brings expectations a website navigation does not meet: roving tabindex, arrow
 * keys as the primary means of movement, Escape returning to an application context. The APG's own
 * guidance is that site navigation is a set of links and disclosures, and that is what a screen
 * reader user expects here. Arrow keys are offered as an *addition* to Tab, never as a replacement.
 *
 * ## The closed drawer has to be gone, not merely off-screen
 *
 * `transform: translateX(100%)` moves the drawer out of sight and leaves every link in the tab
 * order, so a keyboard user tabs into a menu they cannot see and a screen reader reads it aloud.
 * `style.css` adds `visibility: hidden` for that reason, which does remove it from both — and this
 * file must not assume otherwise. In particular, `offsetParent` is `null` for `display: none` but
 * **not** for `visibility: hidden`, so the focusable filter below cannot use it: it would return
 * the drawer's links while the drawer is shut and send focus somewhere invisible.
 */

/**
 * How long a hover-opened panel waits before closing, in milliseconds.
 *
 * Long enough to cross the gap between a trigger and its panel, or to cut a corner on the way to a
 * submenu item; short enough that a panel left behind does not linger. Every hover menu that works
 * has a number like this, and the ones that feel broken are the ones that do not.
 */
const HOVER_CLOSE_DELAY = 220;

import { focusable, trap } from './focus.js';

/**
 * How close an open panel may come to either edge of the window, in pixels: the inset a top-level
 * Row keeps (F20).
 */
const EDGE = 30;

/**
 * The panel a disclosure button controls.
 *
 * @param {Element} nav    The navigation.
 * @param {Element} button A disclosure button.
 * @return {Element|null} Its panel.
 */
const panelFor = ( nav, button ) => {
	const id = button.getAttribute( 'aria-controls' );
	return id ? nav.querySelector( `#${ CSS.escape( id ) }` ) : null;
};

/**
 * @param {Element} nav One `.jb-nav`.
 */
function setup( nav ) {
	const toggle = nav.querySelector( '.jb-nav__toggle' );
	const list = nav.querySelector( '.jb-nav__list' );
	if ( ! toggle || ! list ) {
		return;
	}

	/**
	 * Close every open panel, optionally sparing one branch.
	 *
	 * The spare is what makes nested submenus work: opening a third-level item must not close the
	 * second-level panel it lives inside. Without it the first version closed its own ancestor and
	 * the panel vanished under the pointer.
	 *
	 * @param {Element} [keep] A button whose ancestors should stay open.
	 */
	/**
	 * Is the menu presented as a list right now? Read from the property the stylesheet uses, so the
	 * runtime and the CSS cannot disagree (see `collapsed` below for why it is not the toggle).
	 *
	 * @return {boolean} True while `--jb-nav-collapsed` is 1.
	 */
	const listed = () => '1' === getComputedStyle( nav ).getPropertyValue( '--jb-nav-collapsed' ).trim();

	/**
	 * `drawerSubmenus: "expanded"` and the menu is currently the drawer: every panel is open and
	 * stays open (2026-11-14). The bar is never affected.
	 *
	 * @return {boolean} True when sub-menus are listed open.
	 */
	const listedOpen = () => 'expanded' === nav.dataset.jbDrawerSubmenus && listed();

	const closePanels = ( keep ) => {
		// Listed open means nothing closes: Escape and closing the drawer leave the list as it is.
		if ( listedOpen() ) {
			return;
		}
		nav.querySelectorAll( '.jb-nav__disclosure[aria-expanded="true"]' ).forEach( ( button ) => {
			const panel = panelFor( nav, button );
			if ( ! panel || ( keep && panel.contains( keep ) ) ) {
				return;
			}
			button.setAttribute( 'aria-expanded', 'false' );
			panel.hidden = true;
		} );
	};

	/**
	 * Open or close one panel.
	 *
	 * Lifted out of the per-button closure it started in, because the keyboard has to open a panel
	 * it does not own — pressing Down on a parent, or Right on a second-level row, acts on a
	 * disclosure the handler only just found.
	 *
	 * @param {Element} button A disclosure.
	 * @param {boolean} open   Desired state.
	 * @return {Element|null} The panel, when there is one.
	 */
	const openPanel = ( button, open ) => {
		const panel = panelFor( nav, button );
		if ( ! panel ) {
			return null;
		}
		if ( open ) {
			closePanels( button );
		}
		button.setAttribute( 'aria-expanded', open ? 'true' : 'false' );
		panel.hidden = ! open;
		if ( open ) {
			keepInView( panel );
		}
		return panel;
	};

	/**
	 * Keep an open top-level panel inside the window (F20, stress test 2026-11-18).
	 *
	 * A panel hangs from its parent item's start edge, so one under an item near the end of the bar
	 * ran past the right edge of the window (Corporate's Industries and Services at 1440). Measured
	 * once it is showing: if it passes `EDGE` from either side it is moved back by exactly that
	 * much, never past the start edge. `translate` rather than `transform`, which the panel's own
	 * motion already uses, so the two compose. Bar only: in the drawer every panel is static.
	 *
	 * @param {Element} panel An open panel.
	 */
	const keepInView = ( panel ) => {
		panel.style.removeProperty( '--jb-nav-panel-shift' );
		if ( listed() || ! panel.parentElement?.parentElement?.classList.contains( 'jb-nav__list' ) ) {
			return;
		}
		const width = nav.ownerDocument.documentElement.clientWidth;
		const box = panel.getBoundingClientRect();
		let shift = 0;
		if ( box.width > width - ( 2 * EDGE ) ) {
			/*
			 * Too wide for the margins (a full-width mega panel): centered in the window, and never past
			 * either edge. Pushing it to `EDGE` from the start moved a client site's 1280px panel 30px right
			 * at 1280, and the page scrolled sideways while it was open (2026-11-21).
			 */
			shift = Math.max( -box.left, Math.min( ( ( width - box.width ) / 2 ) - box.left, width - box.right ) );
			if ( box.width >= width ) {
				shift = -box.left;
			}
		} else {
			if ( box.right > width - EDGE ) {
				shift = width - EDGE - box.right;
			}
			if ( box.left + shift < EDGE ) {
				shift = EDGE - box.left;
			}
		}
		if ( 0 !== shift ) {
			panel.style.setProperty( '--jb-nav-panel-shift', `${ Math.round( shift ) }px` );
		}
	};

	/* --- the drawer ------------------------------------------------------- */

	const isOpen = () => nav.classList.contains( 'is-open' );

	const setDrawer = ( open ) => {
		nav.classList.toggle( 'is-open', open );
		toggle.setAttribute( 'aria-expanded', open ? 'true' : 'false' );

		if ( ! open ) {
			closePanels();
			toggle.focus();
			return;
		}

		/*
		 * The trail to the current page is expanded before the drawer is shown.
		 *
		 * A drawer opening collapsed hides the one thing its reader already knows they want: on a page
		 * three levels down, reaching it again is three taps through panels they have already been
		 * through. `is-ancestor` is exactly the set of items the page is inside, so the trail is
		 * already computed and this is a query rather than a walk.
		 *
		 * Document order matters and is free: `querySelectorAll` returns the top-level ancestor before
		 * its own ancestor children, and `openPanel` spares any panel containing the button it is
		 * opening — so the branch opens from the outside in without closing what it just opened.
		 */
		nav.querySelectorAll( '.jb-nav__item.is-ancestor > .jb-nav__disclosure' ).forEach( ( button ) => {
			openPanel( button, true );
		} );

		/*
		 * Focus moves after a frame, not immediately. The drawer is `visibility: hidden` until the
		 * class lands, and an element that is not visible cannot take focus — calling `focus()` in
		 * the same tick silently did nothing, which looked exactly like the runtime not being
		 * loaded.
		 */
		requestAnimationFrame( () => {
			( focusable( list )[ 0 ] ?? list ).focus();
		} );
	};

	toggle.addEventListener( 'click', () => setDrawer( ! isOpen() ) );

	/*
	 * Number the submenu icons in document order, across every group, so the drawer's draw-in runs
	 * one after another through the whole menu (ADR-102). Done here rather than at render because a
	 * menu from a saved `wp_navigation` post is rendered apart from this block. Once: the order does
	 * not change, and the CSS replays the draw each time the drawer opens.
	 */
	if ( nav.hasAttribute( 'data-jb-draw-icons' ) ) {
		nav.querySelectorAll( '.jb-nav__panel .jb-nav__icon' ).forEach( ( icon, index ) => {
			icon.style.setProperty( '--jb-nav-draw-i', String( index ) );
		} );
	}

	/* --- sub-menus listed open in the drawer ------------------------------ */

	/*
	 * Open every panel while the menu is the drawer, and put them back when it is a bar again. Run
	 * whenever the presentation can have changed: on load, on resize (a media query or the header's
	 * collapse), and when `fit` collapses or restores the bar (that path resizes the nav too).
	 */
	if ( 'expanded' === nav.dataset.jbDrawerSubmenus ) {
		let wasListed = null;
		const syncListed = () => {
			const now = listed();
			if ( now === wasListed ) {
				return;
			}
			wasListed = now;
			nav.querySelectorAll( '.jb-nav__disclosure' ).forEach( ( button ) => {
				const panel = panelFor( nav, button );
				if ( panel ) {
					button.setAttribute( 'aria-expanded', now ? 'true' : 'false' );
					panel.hidden = ! now;
				}
			} );
		};
		syncListed();
		new ResizeObserver( syncListed ).observe( nav );
		nav.ownerDocument.defaultView.addEventListener( 'resize', syncListed );
	}

	/* --- collapse by measurement ------------------------------------------- */

	/*
	 * `collapseAt: "fit"` — the bar becomes a drawer when it stops fitting on one line.
	 *
	 * No stylesheet can answer this: it depends on the labels, the type size and the width together,
	 * which is exactly why the design brief asks for it rather than for a breakpoint. So the runtime
	 * sets `--jb-nav-collapsed` inline, which is the same property the media queries set — the drawer
	 * presentation follows from it and nothing here reimplements any of that.
	 *
	 * ## "Does not fit" is wrapping, not overflow
	 *
	 * The obvious test is `list.scrollWidth > list.clientWidth`, and it never fires: `.jb-nav__list` is
	 * `flex-wrap: wrap`, so a bar too long for its width becomes two lines and overflows by nothing at
	 * all. Measured while writing the guard for a spacer — an assertion about the last item's right
	 * edge read 611px short, because the last item was at the start of the second row, working
	 * correctly. So the test is whether the children occupy more than one row, which is also literally
	 * what the brief asks: "when the bar no longer fits on one line".
	 *
	 * ## Coming back out needs a remembered width, because a drawer cannot be measured
	 *
	 * Once collapsed, the list is a fixed-position column and its children's widths mean nothing about
	 * a bar. So the width at which it collapsed is remembered, and it un-collapses only above that —
	 * strictly above, which is what stops the two states oscillating at the boundary. After
	 * un-collapsing it re-tests in the same tick: reading a rectangle forces layout, so the answer is
	 * already available and the bar never paints in a state it is about to leave.
	 */
	if ( 'fit' === nav.dataset.jbCollapse ) {
		/** The `nav` width at which the bar last stopped fitting. */
		let collapseBelow = 0;

		const isCollapsed = () => '1' === nav.style.getPropertyValue( '--jb-nav-collapsed' );

		/**
		 * Do the items sit on more than one row?
		 *
		 * Only meaningful while the list is a bar. Hidden items are excluded — a per-device visibility
		 * setting takes items out of the line, and an item that is not drawn cannot make it wrap.
		 *
		 * @return {boolean} True when the children occupy more than one row.
		 */
		const wraps = () => {
			const rows = [ ...list.children ].filter( ( el ) => el.checkVisibility() );
			if ( rows.length < 2 ) {
				return false;
			}
			const top = rows[ 0 ].getBoundingClientRect().y;
			return rows.some( ( el ) => Math.abs( el.getBoundingClientRect().y - top ) > 1 );
		};

		const collapse = () => {
			collapseBelow = nav.clientWidth;
			nav.style.setProperty( '--jb-nav-collapsed', '1' );
		};

		const refit = () => {
			if ( isCollapsed() ) {
				if ( nav.clientWidth <= collapseBelow ) {
					return;
				}
				nav.style.removeProperty( '--jb-nav-collapsed' );

				/*
				 * A drawer left open has to be closed on the way out, or its `is-open` class survives
				 * into the bar and the list stays `position: fixed` over the page with no toggle
				 * visible to shut it.
				 */
				nav.classList.remove( 'is-open' );
				toggle.setAttribute( 'aria-expanded', 'false' );
				closePanels();
			}
			if ( wraps() ) {
				collapse();
			}
		};

		// `ResizeObserver` fires once on observe, so the first pass needs no separate call.
		new ResizeObserver( refit ).observe( nav );

		/*
		 * And again once the fonts are in. A web font changes every label's width, so a bar measured
		 * against the fallback is measured against type nobody will see.
		 */
		nav.ownerDocument.fonts?.ready.then( refit );
	}

	/* --- the disclosures -------------------------------------------------- */

	nav.querySelectorAll( '.jb-nav__disclosure' ).forEach( ( button ) => {
		const panel = panelFor( nav, button );
		if ( ! panel ) {
			return;
		}

		/*
		 * A panel holding only text still has to be reachable, and a plain `<div>` is not. The
		 * mega-panel spike shipped this bug; it is not shipping it twice.
		 */
		if ( ! panel.hasAttribute( 'tabindex' ) ) {
			panel.setAttribute( 'tabindex', '-1' );
		}

		const setPanel = ( open ) => openPanel( button, open );

		button.addEventListener( 'click', () => {
			// Listed open: there is nothing to toggle, and the panel must not be hidden by a tap.
			if ( listedOpen() ) {
				return;
			}
			setPanel( 'true' !== button.getAttribute( 'aria-expanded' ) );
		} );

		/*
		 * Hover, when the author asked for it — and only while the navigation is a bar.
		 *
		 * `data-jb-open="hover"` is the author's choice; `matches( '.is-collapsed *' )` would be
		 * the wrong test, because the collapse point is a media query and the runtime has no
		 * business knowing its pixel value. The toggle button's own visibility is the honest
		 * signal: it exists exactly when the navigation is a drawer, and `checkVisibility` reads
		 * it from the same CSS that drew it.
		 */
		/*
		 * Whether the menu is presented as a list, read from the same custom property the stylesheet
		 * uses — so the runtime and the CSS cannot disagree about it.
		 *
		 * This used to be `toggle.checkVisibility()`, on the reasoning that the toggle exists exactly
		 * when the navigation is a drawer. That is true only when the navigation owns the drawer.
		 * Inside a *header's* drawer the nav's own toggle is deliberately never shown, so the check
		 * returned `false`, hover-to-open stayed live in the tray, and a parent opened on hover and
		 * then closed again under the tap that was meant to open it. On a whole-row parent — one with
		 * no page of its own, where the row *is* the button — that meant it never appeared to open at
		 * all, while a split parent next to it did.
		 */
		const collapsed = () =>
			'1' === getComputedStyle( nav ).getPropertyValue( '--jb-nav-collapsed' ).trim();

		if ( 'hover' === nav.dataset.jbOpen ) {
			const hoverItem = button.closest( '.jb-nav__item' );
			let closing = null;

			const cancelClose = () => {
				clearTimeout( closing );
				closing = null;
			};

			hoverItem.addEventListener( 'pointerenter', ( event ) => {
				if ( 'mouse' === event.pointerType && ! collapsed() ) {
					cancelClose();
					setPanel( true );
				}
			} );

			/*
			 * Closing waits, and that grace is the difference between a hover menu that works and
			 * one that does not.
			 *
			 * A panel does not begin exactly where its trigger ends — measured at five pixels on a
			 * full-width panel, which hangs off the header rather than off the item — so travelling
			 * from the item to the panel crosses ground that belongs to neither, `pointerleave`
			 * fires, and the menu shuts in your face before you arrive. The same thing happens
			 * diagonally even with no gap at all: aiming at the third item in a dropdown takes the
			 * pointer across whatever is beside it.
			 *
			 * The delay is cancelled by re-entering the item — and the panel is inside the item, so
			 * arriving anywhere in it counts. Nothing here measures geometry or builds an invisible
			 * bridge in the markup; it just declines to act on the first frame.
			 */
			hoverItem.addEventListener( 'pointerleave', ( event ) => {
				if ( 'mouse' !== event.pointerType || collapsed() ) {
					return;
				}
				cancelClose();
				closing = setTimeout( () => setPanel( false ), HOVER_CLOSE_DELAY );
			} );
		}

		/*
		 * Focus leaving the branch closes it, on every setting rather than only on hover. Tabbing
		 * past an open panel and leaving it open behind you is the thing that makes a hover menu
		 * feel broken on a keyboard, and it costs one listener to not do.
		 */
		const item = button.closest( '.jb-nav__item' );
		item.addEventListener( 'focusout', ( event ) => {
			if ( ! item.contains( event.relatedTarget ) && ! collapsed() ) {
				setPanel( false );
			}
		} );
	} );

	/* --- keyboard, for the whole navigation -------------------------------- */

	/**
	 * The triggers on the bar itself, in the order a person meets them.
	 *
	 * @return {Element[]} Top-level links and disclosure buttons.
	 */
	const topLevel = () => [
		...nav.querySelectorAll(
			':scope > .jb-nav__list > .jb-nav__item > .jb-nav__link, :scope > .jb-nav__list > .jb-nav__item > .jb-nav__disclosure',
		),
	];

	/**
	 * The disclosure belonging to whatever is focused, if it has one.
	 *
	 * A parent that is also a real page renders as a *split* trigger — the label is a link and the
	 * caret is a separate button beside it — so the element with focus is frequently not the element
	 * that opens the panel. Down on the label has to open the panel the caret controls, or the split
	 * shape is keyboard-operable only if you find the caret first.
	 *
	 * @param {Element} el A focused link or button.
	 * @return {Element|null} Its disclosure.
	 */
	const disclosureFor = ( el ) =>
		el.classList?.contains( 'jb-nav__disclosure' )
			? el
			: el.closest?.( '.jb-nav__item' )?.querySelector( ':scope > .jb-nav__disclosure' ) ?? null;

	/**
	 * A panel's own rows, excluding anything a panel nested inside it owns.
	 *
	 * A panel may hold arbitrary content — a mega panel is Rows and Columns with images and a button
	 * in it — so there is no list to walk and no item class to count on. The honest set is
	 * "everything focusable that *this* panel rather than a deeper one owns", which is what the
	 * `closest` test says, and it degrades to exactly the rows of a plain dropdown.
	 *
	 * @param {Element} panel A panel.
	 * @return {Element[]} Its rows.
	 */
	const rowsOf = ( panel ) => focusable( panel ).filter( ( el ) => el.closest( '.jb-nav__panel' ) === panel );

	/**
	 * Open a panel and put focus inside it.
	 *
	 * The focus call waits a frame for the reason this file's header records: an element that is not
	 * yet visible cannot take focus, and asking in the same tick fails silently.
	 *
	 * @param {Element} button The disclosure that owns the panel.
	 * @param {boolean} [last] Focus the last row rather than the first.
	 */
	const enterPanel = ( button, last ) => {
		const panel = openPanel( button, true );
		if ( ! panel ) {
			return;
		}
		requestAnimationFrame( () => {
			const rows = rowsOf( panel );
			( last ? rows[ rows.length - 1 ] : rows[ 0 ] )?.focus();
		} );
	};

	const KEYS = [ 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End' ];

	/*
	 * Tab stays inside the drawer and its burger while the drawer is open — the same trap the header
	 * needs and for the same reason, which is why it is one function in `focus.js` rather than two
	 * that drift. Without it, Tab past the last item lands on the page behind an opaque tray.
	 *
	 * Only while the drawer is open. At full width this menu is a bar in a page, and trapping Tab in
	 * a bar would be a cage around the site's own navigation.
	 */
	const hold = trap( { container: list, also: [ toggle ] } );

	nav.addEventListener( 'keydown', ( event ) => {
		if ( 'Tab' === event.key && isOpen() ) {
			hold( event );
			return;
		}

		if ( 'Escape' === event.key ) {
			// Focus inside the panel, or on the disclosure that opened it (QA 2026-12-04: Esc on the
			// button left the panel open).
			const own = event.target.closest?.( '.jb-nav__disclosure[aria-expanded="true"]' );
			const open =
				event.target.closest?.( '.jb-nav__panel' ) ??
				( own && nav.querySelector( `#${ CSS.escape( own.getAttribute( 'aria-controls' ) ?? '' ) }.jb-nav__panel` ) );
			if ( open && ! listedOpen() ) {
				const owner = nav.querySelector( `[aria-controls="${ CSS.escape( open.id ) }"]` );
				owner?.setAttribute( 'aria-expanded', 'false' );
				open.hidden = true;
				owner?.focus();
				return;
			}
			if ( isOpen() ) {
				setDrawer( false );
			}
			return;
		}

		if ( ! KEYS.includes( event.key ) ) {
			return;
		}

		/*
		 * A panel is allowed to hold a search field, and a field owns its own arrow keys. Taking
		 * Home and End away from a text input is the kind of theft nobody reports and everybody
		 * notices.
		 */
		const target = event.target;
		if ( target.isContentEditable || /^(?:input|textarea|select)$/i.test( target.tagName ?? '' ) ) {
			return;
		}

		const panel = target.closest?.( '.jb-nav__panel' );

		/*
		 * Inside a panel the two axes swap meaning: up and down walk the rows, and the horizontal
		 * pair steps into and back out of a third level. That is the disclosure reading of the
		 * pattern — the same keys mean "between siblings" on the bar because on the bar the siblings
		 * are laid out horizontally.
		 */
		if ( panel ) {
			if ( 'ArrowRight' === event.key ) {
				const disclosure = disclosureFor( target );
				if ( disclosure ) {
					event.preventDefault();
					enterPanel( disclosure );
				}
				return;
			}

			if ( 'ArrowLeft' === event.key ) {
				const owner = nav.querySelector( `[aria-controls="${ CSS.escape( panel.id ) }"]` );
				/*
				 * Only a *nested* panel steps back out. Left inside a first-level dropdown is left
				 * alone rather than made to close it: the bar is still one Shift-Tab away, and a key
				 * that closes the menu you are reading is a worse answer than a key that does
				 * nothing.
				 */
				if ( owner?.closest( '.jb-nav__panel' ) ) {
					event.preventDefault();
					openPanel( owner, false );
					owner.focus();
				}
				return;
			}

			const rows = rowsOf( panel );
			const at = rows.indexOf( target );
			if ( at < 0 ) {
				return;
			}
			event.preventDefault();
			if ( 'Home' === event.key ) {
				rows[ 0 ].focus();
			} else if ( 'End' === event.key ) {
				rows[ rows.length - 1 ].focus();
			} else {
				const step = 'ArrowDown' === event.key ? 1 : -1;
				rows[ ( at + step + rows.length ) % rows.length ].focus();
			}
			return;
		}

		/*
		 * On the bar. Arrow keys move between top-level items and down opens the one you are on —
		 * an addition to Tab, never a replacement for it. Every item keeps its place in the tab
		 * order, which is the line between a disclosure navigation and the menubar pattern this
		 * deliberately is not.
		 */
		const items = topLevel();
		const at = items.indexOf( nav.ownerDocument.activeElement );
		if ( at < 0 ) {
			return;
		}

		if ( 'ArrowDown' === event.key || 'ArrowUp' === event.key ) {
			const disclosure = disclosureFor( target );
			if ( disclosure ) {
				event.preventDefault();
				enterPanel( disclosure, 'ArrowUp' === event.key );
			}
			return;
		}

		event.preventDefault();
		if ( 'Home' === event.key ) {
			items[ 0 ].focus();
		} else if ( 'End' === event.key ) {
			items[ items.length - 1 ].focus();
		} else {
			const step = 'ArrowRight' === event.key ? 1 : -1;
			items[ ( at + step + items.length ) % items.length ].focus();
		}
	} );

	// Clicking away closes whatever is open.
	document.addEventListener( 'click', ( event ) => {
		if ( nav.contains( event.target ) ) {
			return;
		}
		closePanels();
		if ( isOpen() ) {
			nav.classList.remove( 'is-open' );
			toggle.setAttribute( 'aria-expanded', 'false' );
		}
	} );
}

document.querySelectorAll( '.jb-nav' ).forEach( setup );
