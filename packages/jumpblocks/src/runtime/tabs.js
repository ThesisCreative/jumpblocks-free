/**
 * Tabs+: one tab stays open in a row, and none has to be open in a stack. ADR-038, amended twice.
 *
 * The block shipped allowing the selected tab to be clicked shut, on the argument that a fully
 * closed tabs block collapses cleanly to just its tab row and reads as a deliberate collapse. In
 * use it does not read that way — it reads as a tabs block that has lost its content. Reported, and
 * the first amendment is recorded in ADR-038.
 *
 * The second amendment scopes that to the row. Below the collapse point the tabs stack, each pane
 * under its own label, and a designer building a real header reported the obvious: *"the behavior is
 * more like an accordion"*. A stack closing to a list of headings does not read as lost content — it
 * reads as a collapsed accordion, because that is exactly what it is. So the refusal now asks where
 * it is before refusing.
 *
 * ## Why this is a runtime and not a stylesheet
 *
 * `pointer-events: none` on the open trigger stops the mouse and leaves the keyboard alone: Enter on
 * a focused `<summary>` still toggles it. A control that behaves differently depending on which
 * input device you use is worse than either behavior on its own, so that route was measured and
 * rejected rather than shipped.
 *
 * What makes this small is a measured detail: **Enter on a `<summary>` dispatches a real click**, so
 * one capture-phase click listener covers the pointer and the keyboard together. There is no
 * keydown handler here because there is nothing for it to do.
 *
 * ## "Am I stacked" is read, never computed
 *
 * `--jb-tabs-stacked` is set to `1` by the same media queries in `tabs/style.css` that do the
 * stacking. This file reads it and owns no breakpoint of its own. A `matchMedia( '(max-width:
 * 767px)' )` here would be a second spelling of one number, wrong by a pixel the day a token moves —
 * the shape this project keeps finding as a bug. Same mechanism as `--jb-nav-collapsed`.
 *
 * ## It removes an action; it never supplies one
 *
 * Everything the block does still comes from `<details name>`. The server renders the chosen pane
 * `open` at every width, exactly as before; this file closes it when the block is stacked and set to
 * behave like an accordion. So if this file fails to load, every tabs block behaves precisely as it
 * did before any of this existed — one pane open, at every width, and the only thing a visitor
 * regains is the ability to close one. Content stays reachable, which is the property the whole
 * block was designed around (ADR-031).
 *
 * One listener on the document rather than one per block: a page with six tabs blocks costs the same
 * as a page with one, and tabs added after load are covered without re-initializing anything.
 */

/**
 * The panes of one tabs block, in document order.
 *
 * @param {Element} tabs The `.jb-tabs` element.
 * @return {Element[]} Its `<details>` panes.
 */
const panesOf = ( tabs ) => [ ...tabs.querySelectorAll( ':scope > .jb-tabs__pane' ) ];

/**
 * Is this block stacked *and* set to behave like an accordion there?
 *
 * @param {Element} tabs The `.jb-tabs` element.
 * @return {boolean} True when an accordion's rules apply right now.
 */
const isAccordion = ( tabs ) =>
	'stacked' === tabs.dataset.jbAccordion &&
	'1' === getComputedStyle( tabs ).getPropertyValue( '--jb-tabs-stacked' ).trim();

document.addEventListener(
	'click',
	( event ) => {
		const trigger = event.target?.closest?.( '.jb-tabs__trigger' );

		// `parentElement` is the `<details>`. Only an already-open tab is refused; every other
		// click is someone switching tabs, which must keep working.
		if ( ! trigger || ! trigger.parentElement?.open ) {
			return;
		}

		const tabs = trigger.closest( '.jb-tabs' );

		if ( tabs && isAccordion( tabs ) ) {
			return;
		}

		event.preventDefault();
	},
	// Capture, so the toggle is refused before anything else on the page reacts to the click.
	true,
);

/*
 * Switch on hover (`openOnHover`, 2026-12-04): pointing at a label opens its pane, as clicking does.
 * In a row only; stacked, the block is an accordion and hovering must not fold it open and shut.
 */
document.addEventListener( 'mouseover', ( event ) => {
	const trigger = event.target?.closest?.( '.jb-tabs__trigger' );
	const pane = trigger?.parentElement;
	// Its own block's setting, not an outer one's: tabs can nest.
	const tabs = trigger?.closest( '.jb-tabs' );
	if ( ! pane || pane.open || 'open' !== tabs?.dataset.hover || '1' === getComputedStyle( tabs ).getPropertyValue( '--jb-tabs-stacked' ).trim() ) {
		return;
	}
	// `<details name>` closes the open sibling when this one opens.
	pane.open = true;
} );

/**
 * Bring one block's open state in line with where it is.
 *
 * Stacked and accordion: close everything, once, so the page does not open holding a pane nobody
 * asked for. Back above the collapse point with nothing open: open the first, because a *row* of
 * labels above empty space is the state the first amendment exists to prevent — and a visitor who
 * closed the last pane on a phone should not find a broken-looking block after rotating it.
 *
 * `dataset.jbSettled` records that the initial close already happened, so re-entering the stacked
 * state does not slam shut a pane the visitor deliberately opened there.
 *
 * @param {Element} tabs The `.jb-tabs` element.
 */
const settle = ( tabs ) => {
	const panes = panesOf( tabs );

	if ( ! panes.length ) {
		return;
	}

	if ( isAccordion( tabs ) ) {
		if ( ! tabs.dataset.jbSettled ) {
			tabs.dataset.jbSettled = '1';
			panes.forEach( ( pane ) => pane.removeAttribute( 'open' ) );
		}
		return;
	}

	delete tabs.dataset.jbSettled;

	if ( ! panes.some( ( pane ) => pane.open ) ) {
		panes[ 0 ].setAttribute( 'open', 'open' );
	}
};

/** Every tabs block that asked for the stacked behavior. */
const blocks = () => document.querySelectorAll( '.jb-tabs[data-jb-accordion="stacked"]' );

const settleAll = () => blocks().forEach( settle );

settleAll();

/*
 * Resize rather than a `matchMedia` listener, because the query lives in the stylesheet and this
 * file does not know it — which is the whole point of reading the property. Coalesced into one frame
 * so a drag across the breakpoint costs one pass, not one per pixel.
 */
let pending = 0;

window.addEventListener( 'resize', () => {
	if ( pending ) {
		return;
	}

	pending = requestAnimationFrame( () => {
		pending = 0;
		settleAll();
	} );
} );
