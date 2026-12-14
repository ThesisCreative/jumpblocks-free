/**
 * Keeping focus where the eye is.
 *
 * ## Why this is shared
 *
 * `FOCUSABLE` and `focusable()` were written twice, identically, in the header and the navigation
 * runtimes — the two blocks that open a drawer. They are moved here rather than copied a third
 * time, and `trap()` joins them because both drawers needed the same thing and neither had it.
 *
 * The lightbox does not use any of this: `<dialog>` with `showModal()` gives the top layer, the
 * backdrop, Escape and a focus trap from the platform, and reimplementing those would be worse in
 * every way. A drawer cannot be a `<dialog>` — it is laid out in the header's flow at full width and
 * only becomes an overlay once collapsed — so it has to do this part itself.
 *
 * ## What a trap is for
 *
 * CLAUDE.md: *"anything drawer-like needs a focus trap and must pass axe."* Neither drawer had one.
 * Measured on a real page: open the tray, press Tab three times, and focus is on a link in the page
 * *behind* the scrim — invisible, unscrollable-to, and with a tray covering the screen. The person
 * has no way to know where they are.
 *
 * axe cannot see this. A static scan reads roles and names; it cannot press Tab.
 */

/** What the platform will hand focus to. `tabindex="-1"` is reachable by script, not by Tab. */
export const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Focusable descendants a person can actually reach.
 *
 * `checkVisibility` rather than `offsetParent`, which is `null` for `display: none` but **not** for
 * `visibility: hidden` — and a closed drawer is the second of those. Both runtimes documented this
 * trap separately before this file existed.
 *
 * @param {Element} root Container.
 * @return {Element[]} Reachable focusable descendants.
 */
export const focusable = ( root ) =>
	[ ...root.querySelectorAll( FOCUSABLE ) ].filter( ( el ) =>
		el.checkVisibility( {
			contentVisibilityAuto: true,
			opacityProperty: true,
			visibilityProperty: true,
		} ),
	);

/**
 * Hold Tab inside a set of elements.
 *
 * ## The cycle is not just the container
 *
 * A drawer's close button lives in the *bar*, not in the tray — it has to, because it must stay
 * visible while the thing it controls slides away. So a trap over the drawer alone would lock a
 * keyboard user in with no way to shut it, which is worse than no trap. The toggle is passed in as
 * an `also`, and the cycle is the union.
 *
 * ## Sorted by document position, not by argument order
 *
 * The toggle comes *after* the tray in the header's markup and the two runtimes do not agree about
 * where it sits relative to the menu. Sorting by `compareDocumentPosition` means neither caller has
 * to know, and Tab order stays the order the page is actually in — which is the order a screen
 * reader announces and the only one that will not surprise anybody.
 *
 * ## Recomputed on every keypress
 *
 * A drawer's contents change while it is open: submenus expand, disclosures reveal links. A cycle
 * captured when the drawer opened would be stale by the first interaction, and staleness here means
 * focus jumping to an element that is no longer visible.
 *
 * @param {Object}    options           Options.
 * @param {Element}   options.container The element focus must stay inside.
 * @param {Element[]} [options.also]    Elements outside it that belong to the same cycle.
 * @return {Function} A `keydown` handler. Attach it where the keys arrive.
 */
export function trap( { container, also = [] } ) {
	return ( event ) => {
		if ( 'Tab' !== event.key ) {
			return;
		}

		const cycle = [ ...focusable( container ), ...also.filter( Boolean ) ].sort( ( a, b ) =>
			// eslint-disable-next-line no-bitwise
			a.compareDocumentPosition( b ) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
		);

		if ( ! cycle.length ) {
			return;
		}

		const active = container.ownerDocument.activeElement;
		const at = cycle.indexOf( active );

		/*
		 * Focus somewhere outside the cycle — on the drawer's own `tabindex="-1"`, or wherever the
		 * page left it — goes to whichever end the key is heading for. Letting the browser handle it
		 * would land on the page behind, which is the thing being prevented.
		 */
		if ( at < 0 ) {
			event.preventDefault();
			( event.shiftKey ? cycle[ cycle.length - 1 ] : cycle[ 0 ] ).focus();
			return;
		}

		/*
		 * Every step is taken here, not only the wrap at the ends. Leaving the middle steps to the
		 * browser assumed nothing focusable sits between two members of the cycle in the page, and
		 * the `also` elements break that: the header's toggle comes after everything else in the bar,
		 * so with a button in the bar and a tray that leaves the bar uncovered (Drawer extras on
		 * Corporate, 2026-11-21), Tab from the tray's last link went to the bar's button, then back to
		 * the tray's first link, and never reached the close button.
		 */
		event.preventDefault();
		const step = event.shiftKey ? -1 : 1;
		cycle[ ( at + step + cycle.length ) % cycle.length ].focus();
	};
}
