/**
 * The collapsed presentation, in the editor canvas.
 *
 * ## Why the canvas needs its own answer at all
 *
 * On the page, `--jb-header-collapsed` and `--jb-nav-collapsed` are set by media queries against the
 * viewport. In the editor the canvas *is* resized by core's device preview, so those queries fire
 * correctly — and the blocks then overrode them, unconditionally, with `is-editing` rules that
 * forced the bar back. The reasoning at the time was sound: a canvas that hid half the header behind
 * a burger is a canvas nobody can edit, and there was no way to ask for the drawer.
 *
 * The cost was that the editor showed, at two of its three viewports, a layout the front end never
 * produces — six items squeezed onto a 360px bar, with the panel thrown out underneath. Principle 5
 * says the editor must not lie, and that was the clearest instance of it in the plugin.
 *
 * ## The two halves
 *
 * `collapsesInCanvas` decides *whether* the block is collapsed, from the breakpoint the designer
 * selected rather than from a measurement. `useCanvasTray` decides whether the tray is *open*, which
 * is the part the original worry was really about: the tray opens by default and can be shut, rather
 * than never existing.
 */

import { useCallback, useEffect, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';

import { headerOverflows } from './fits.js';

/**
 * Which breakpoints each `collapseAt` setting covers.
 *
 * `fit` is absent on purpose: it names no width, so there is nothing to look up. It is measured —
 * see `useCanvasFit` below.
 */
const COVERS = {
	never: [],
	always: [ 'desktop', 'tablet', 'mobile' ],
	mobile: [ 'mobile' ],
	tablet: [ 'tablet', 'mobile' ],
};

/**
 * Does this block present collapsed at the breakpoint the editor is showing?
 *
 * @param {string} collapse   A resolved `collapseAt` — `never`, `tablet`, `mobile`, `fit` or `always`.
 * @param {string} breakpoint The editor's active breakpoint.
 * @return {boolean} True when the canvas should draw the drawer.
 */
export function collapsesInCanvas( collapse, breakpoint ) {
	return ( COVERS[ collapse ] ?? [] ).includes( breakpoint );
}

/**
 * `collapseAt: "fit"`, measured in the canvas.
 *
 * ## Why the canvas measures rather than approximating
 *
 * The first version of this file mapped `fit` to "collapses at mobile", on the reasoning that a
 * measurement in the editor would have the header collapsing on its own schedule mid-edit. That was
 * wrong in exactly the case the setting exists for. A header of a logo, five items and a
 * call-to-action stops fitting at tablet, not at mobile — so the page collapsed it at 1024px and the
 * canvas drew a three-line bar at Tablet, which is the lie ADR-071 had just been written to stop.
 *
 * So the canvas asks the same question the runtime does, through the same function. The canvas is a
 * real iframe with real layout, and core's device preview sizes it deliberately at Tablet and
 * Mobile.
 *
 * **The canvas measures the canvas, and says so by collapsing.** At Desktop the iframe is whatever
 * the editor window leaves, which on a laptop is narrower than the site's own desktop — so a
 * designer can see the bar collapse at a width their visitors will not. That is a real cost, and it
 * is the honest one: `fit` is a rule rather than a width, and the rule is being applied to what is
 * on screen. Approximating instead would mean the canvas disagreeing with the page about the
 * setting's meaning.
 *
 * @param {Object}  options         Options.
 * @param {Element} options.element The header element, once it is in the canvas.
 * @param {boolean} options.active  Whether this header is set to `fit` at all.
 * @return {boolean} Whether the bar has stopped fitting.
 */
export function useCanvasFit( { element, active } ) {
	const [ overflows, setOverflows ] = useState( false );

	const measure = useCallback( () => {
		if ( ! element ) {
			return;
		}
		/*
		 * Un-collapse before measuring, or the answer is always "yes": a collapsed bar is a logo and
		 * a burger, which fits at any width, and a collapsed *menu* is a column, which never does.
		 * The runtime solves the same problem with a remembered width; here the property is React's
		 * and removing it for the length of one synchronous measurement is cheaper and has no state
		 * to get out of step.
		 */
		const was = element.style.getPropertyValue( '--jb-header-collapsed' );
		element.style.setProperty( '--jb-header-collapsed', '0' );

		/*
		 * Measure the bar the page lays out: without what the page hides in it (2026-11-22).
		 * `editor/canvas.css` already removes those blocks, except a *selected* one, which stays
		 * drawn so it is never an invisible cursor. Drawn, it pushes its neighbors onto a second
		 * line, so skipping it in `fits.js` is not enough: it is taken out for this one synchronous
		 * measurement, like the collapse property above.
		 */
		const device = element.dataset.jbCanvasDevice;
		const absent = [
			...element.querySelectorAll( '[data-jb-hide-in-rail]' ),
			...( device
				? element.querySelectorAll(
					`.jb-header__bar > [data-jb-hide-on~="${ device }"], .jb-header__bar > [data-type="jumpblocks/header-drawer"] > [data-jb-hide-on~="${ device }"]`,
				)
				: [] ),
		].map( ( el ) => [ el, el.style.getPropertyValue( 'display' ), el.style.getPropertyPriority( 'display' ) ] );
		absent.forEach( ( [ el ] ) => el.style.setProperty( 'display', 'none', 'important' ) );

		const answer = headerOverflows( element );

		absent.forEach( ( [ el, value, priority ] ) =>
			value ? el.style.setProperty( 'display', value, priority ) : el.style.removeProperty( 'display' ),
		);
		element.style.setProperty( '--jb-header-collapsed', was );

		setOverflows( answer );
	}, [ element ] );

	useEffect( () => {
		if ( ! element || ! active ) {
			setOverflows( false );
			return undefined;
		}

		// Fires once on observe, so the first pass needs no separate call.
		const observer = new ResizeObserver( measure );
		observer.observe( element );

		// And again once the fonts are in: a bar measured against the fallback is measured against
		// type nobody will see.
		element.ownerDocument.fonts?.ready.then( measure );

		return () => observer.disconnect();
	}, [ element, active, measure ] );

	return active && overflows;
}

/**
 * Where the header's bar ends in the canvas, for a tray that opens below it (`coversHeader: false`).
 *
 * The page's runtime measures `--jb-header-bottom` on open (ADR-120 addendum); the canvas never did,
 * so its tray fell back to the header's min-height and started 43px up the bar when something sits
 * above the header (Corporate's contact strip, 2026-11-22), covering the bar's button. Same
 * measurement, re-taken while the tray is open as the canvas scrolls or the header resizes.
 *
 * @param {Object}       options         Options.
 * @param {Element|null} options.element The header element.
 * @param {boolean}      options.active  Whether the header has a tray (measured while shut too, so it opens in place).
 * @return {string|undefined} The bar's bottom edge in px, or undefined without a tray.
 */
export function useCanvasHeaderBottom( { element, active } ) {
	const [ bottom, setBottom ] = useState();

	useEffect( () => {
		if ( ! element || ! active ) {
			setBottom( undefined );
			return undefined;
		}

		const bar = element.querySelector( ':scope > .jb-header__bar' ) ?? element;
		const place = () => setBottom( `${ Math.max( 0, Math.round( bar.getBoundingClientRect().bottom ) ) }px` );
		const view = element.ownerDocument.defaultView;

		const observer = new ResizeObserver( place );
		observer.observe( element );
		view.addEventListener( 'scroll', place, { passive: true } );
		view.addEventListener( 'resize', place, { passive: true } );

		return () => {
			observer.disconnect();
			view.removeEventListener( 'scroll', place );
			view.removeEventListener( 'resize', place );
		};
	}, [ element, active ] );

	return bottom;
}

/**
 * Whether the canvas tray is open, and the control that flips it.
 *
 * Two things open it on their own, and both exist so that nothing is ever unreachable:
 *
 * 1. **Changing viewport re-opens it.** You switch to Mobile to look at the tray; arriving at a
 *    closed bar and having to find the burger first is a step with no purpose. Shutting it is then a
 *    deliberate act, which is what makes the closed bar worth looking at.
 * 2. **Selecting anything inside it opens it.** List View can select a block in a shut tray, and a
 *    cursor in an invisible block is the failure this project has shipped in other shapes: the
 *    inspector fills with controls for something the designer cannot see.
 *
 * The state is the editor's alone. Nothing here is written to an attribute — the tray's real open
 * state belongs to the visitor, and persisting a preview of it would be an attribute that changes
 * the page without meaning anything on it.
 *
 * "Inside it" means inside the **tray**, which is not always the whole block. A header with Drawer
 * extras (ADR-120) has a tray on a wide screen too, and there the tray is the extras box alone: the
 * menu sits in the bar beside it. Counting the whole header re-opened the tray over the dropdown of
 * whichever menu item was selected, so a dropdown could not be edited (Corporate, 2026-11-22).
 *
 * @param {Object}  options                Options.
 * @param {string}  options.clientId       The block's client id.
 * @param {string}  options.breakpoint     The editor's active breakpoint.
 * @param {boolean} options.collapsed      Whether the block has a tray at that breakpoint.
 * @param {string}  [options.trayClientId] The block that is the tray, when it is not this one.
 * @return {[boolean, Function]} Whether the tray is open, and a toggle.
 */
export function useCanvasTray( { clientId, breakpoint, collapsed, trayClientId } ) {
	const [ open, setOpen ] = useState( true );

	const hasInnerSelection = useSelect(
		( select ) => {
			const store = select( blockEditorStore );
			const tray = trayClientId ?? clientId;
			return store.hasSelectedInnerBlock( tray, true ) || ( tray !== clientId && store.isBlockSelected( tray ) );
		},
		[ clientId, trayClientId ],
	);

	useEffect( () => {
		setOpen( true );
	}, [ breakpoint ] );

	useEffect( () => {
		if ( hasInnerSelection ) {
			setOpen( true );
		}
	}, [ hasInnerSelection ] );

	/*
	 * A header nobody can edit here is drawn closed (2026-11-23): the Site Editor's template
	 * previews (`isPreviewMode`), and a header inside a template part in the template editor, where
	 * its blocks are `disabled` ("Edit original"). Open by default suits a designer editing the
	 * tray, but there the toggle cannot be clicked, so the tray covered the page with no way to shut
	 * it. Verified against WordPress 7.1.5.
	 */
	const inert = useSelect(
		( select ) => {
			const store = select( blockEditorStore );
			return !! store.getSettings().isPreviewMode || 'disabled' === store.getBlockEditingMode( clientId );
		},
		[ clientId ],
	);

	// Closed is only a state a collapsed block can be in; an expanded bar hides nothing.
	return [ collapsed ? open && ! inert : true, () => setOpen( ( was ) => ! was ) ];
}
