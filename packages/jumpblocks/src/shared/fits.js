/**
 * "Does it still fit on one line?" — asked once, for the runtime and the canvas both.
 *
 * `collapseAt: "fit"` cannot be answered by a stylesheet: it depends on the labels, the type size
 * and the width together, which is exactly why ADR-070 gave the navigation a measurement instead of
 * a breakpoint. The header now offers the same choice, and two implementations of one question is
 * how the page and the canvas start disagreeing — so there is one.
 *
 * ## "Does not fit" is wrapping, not overflow
 *
 * The obvious test is `scrollWidth > clientWidth`, and it never fires: these rows are
 * `flex-wrap: wrap`, so a bar too long for its width becomes two lines and overflows by nothing at
 * all. The honest test is whether the children occupy more than one row, which is also literally
 * what the setting says.
 */

/**
 * The boxes a flex row actually lays out.
 *
 * `display: contents` is the complication, and it is not hypothetical: the header's Drawer block is
 * `display: contents` at full width by design, so the bar's flex items are the drawer's *children* —
 * the menu and the call-to-action — and not the drawer. An element generating no box has no useful
 * rectangle of its own, so measuring `bar.children` directly would measure the one element in the
 * row that is not in the row.
 *
 * @param {Element} row A flex container.
 * @return {Element[]} Its laid-out children, one level of `display: contents` flattened away.
 */
const boxesIn = ( row ) =>
	[ ...row.children ]
		.flatMap( ( child ) =>
			'contents' === getComputedStyle( child ).display ? [ ...child.children ] : [ child ],
		)
		/*
		 * Only what is on the line. Drawer extras (ADR-120) are the drawer's child but, on a wide
		 * screen, a fixed tray of their own: counted as a box, their top sat below the bar's and
		 * "Auto Detect" read two rows, so a header with extras collapsed at every width (Corporate,
		 * 2026-11-21). Anything out of flow is not on the line, so it cannot wrap it.
		 */
		.filter( ( el ) => ! [ 'fixed', 'absolute' ].includes( getComputedStyle( el ).position ) );

/**
 * Do these elements sit on more than one row?
 *
 * ## Comparing tops is wrong here, and it is wrong in the ordinary case
 *
 * The navigation's own version compares each item's `y` to the first one's, which is correct for a
 * list whose items are all the same height. A **header bar** is the opposite: a logo, a menu and a
 * button are three different heights, and `align-items: center` gives each a different top while
 * they sit perfectly on one line. Measured on a real header at 1800px — items at y = 32, 32 and 50,
 * one row, three offsets — a top-comparison called that "wrapped" and collapsed a header with half
 * the window to spare.
 *
 * So the test is **vertical overlap**: on one row every item's span crosses a band they all share,
 * which is true exactly when the lowest top is above the highest bottom. Wrap, and some item starts
 * below another has finished. It needs no assumption about alignment or about items being equal.
 *
 * Hidden elements are excluded — a per-device visibility setting takes an item out of the line, and
 * something that is not drawn cannot make a line wrap.
 *
 * @param {Element[]} items Candidate boxes.
 * @return {boolean} True when they occupy more than one row.
 */
const onMoreThanOneRow = ( items ) => {
	const boxes = items.filter( ( el ) => el.checkVisibility() ).map( ( el ) => el.getBoundingClientRect() );
	if ( boxes.length < 2 ) {
		return false;
	}

	const lowestTop = Math.max( ...boxes.map( ( r ) => r.top ) );
	const highestBottom = Math.min( ...boxes.map( ( r ) => r.bottom ) );

	// A pixel of tolerance, because sub-pixel layout makes an exact touch a coin flip.
	return lowestTop >= highestBottom - 1;
};

/** What sits on a centered bar's end side: every block but the logo and the menu, and the menu button (Menu position, 2026-12-10). Not the editor's appender: it is no block, and counting it folded the canvas. */
const END_SIDE = ':scope > :not( :first-child, .block-list-appender, .jb-header__drawer ), .jb-header__drawer > :not( .jb-nav, .jb-header__extras, .block-list-appender )';

/**
 * In a split header, does the end half of the menu reach a pushed-to-end block (or the menu button)?
 *
 * @param {Element} bar The header's bar.
 * @return {boolean} True when they overlap or touch.
 */
const splitCollides = ( bar ) => {
	const end = bar.querySelector( '.jb-nav__list[data-jb-half="end"], .jb-nav__list[data-jb-split-at]' );
	if ( ! end?.checkVisibility() ) {
		return false;
	}
	const shown = [ ...end.children ].filter( ( el ) => el.checkVisibility() ).map( ( el ) => el.getBoundingClientRect() );
	const reach = Math.max( ...shown.map( ( box ) => box.right ) );
	const from = Math.min( ...shown.map( ( box ) => box.left ) );
	// Only what sits on the end side: a menu button on the start side (`toggleSide`, 2026-11-24) is
	// left of the end half and cannot be reached by it.
	return [ ...bar.querySelectorAll( END_SIDE ) ]
		.filter( ( el ) => el.checkVisibility() && ! el.closest( '.jb-header__extras' ) && el.getBoundingClientRect().left >= from )
		.some( ( el ) => reach > el.getBoundingClientRect().left - 1 );
};

/**
 * Do any two things on a centered bar overlap? The logo, each link, each pushed-to-end block and the
 * menu button, by their boxes along the bar (2026-11-24).
 *
 * A centered bar places its items in three grid areas, so a crowded side does not wrap the way a flex
 * line does: its items run under their neighbors instead. The split check above covers the end half
 * reaching the end side; this covers the rest (a menu button on the start side against the first
 * links, two blocks sharing a side), and is what makes a centered header fold rather than overlap.
 *
 * @param {Element} bar The bar.
 * @return {boolean} True when two of them overlap.
 */
const crowded = ( bar ) => {
	const shown = ( el ) => el.checkVisibility() && ! el.closest( '.jb-header__extras' );
	const items = [
		bar.firstElementChild,
		...bar.querySelectorAll( '.jb-nav__list > li' ),
		...bar.querySelectorAll( END_SIDE ),
	]
		.filter( ( el ) => el && shown( el ) && ! el.classList.contains( 'jb-header__drawer' ) )
		.map( ( el ) => el.getBoundingClientRect() )
		.filter( ( box ) => box.width > 0 )
		.sort( ( a, b ) => a.left - b.left );
	// Side by side and on the same line: a stacked header's menu row sits under the logo, not on it.
	return items.some( ( box, i ) => i > 0 && box.left < items[ i - 1 ].right - 1 && box.top < items[ i - 1 ].bottom && items[ i - 1 ].top < box.bottom );
};

/**
 * Has a header's bar stopped fitting on one line?
 *
 * Two ways it can, and a header that only tested the first would have failed the case that asked for
 * this setting. A bar of a logo, a menu and a button can have all three sitting happily on one row
 * while the **menu inside it** has wrapped onto three — the flex item fits, its contents do not, and
 * the bar is three lines tall. So every menu in the bar is asked the same question the bar is.
 *
 * Only meaningful while the header is a bar. Collapsed, the list is a column and the answer is
 * always yes, which is why the caller has to un-collapse before re-testing.
 *
 * @param {Element} header One `.jb-header`.
 * @return {boolean} True when the contents no longer fit on one line.
 */
export function headerOverflows( header ) {
	const bar = header.querySelector( '.jb-header__bar' );
	if ( ! bar ) {
		return false;
	}

	/*
	 * A stacked header's menu is a row of its own by design (2026-11-24), and so is a shop row's, under
	 * its wide search (2026-12-05), so only the logo's row is asked; the menu is asked below, as every
	 * menu is.
	 */
	const stacked = header.hasAttribute( 'data-jb-stacked' ) || null !== bar.querySelector( ':scope > .jb-search--shop-row' );
	if ( onMoreThanOneRow( boxesIn( bar ).filter( ( el ) => ! ( stacked && el.classList.contains( 'jb-nav' ) ) ) ) ) {
		return true;
	}

	/*
	 * A menu split around the logo (2026-11-23) shares the end column with a pushed-to-end block,
	 * each pinned to its own edge, so running out of room is the two meeting rather than a wrap.
	 */
	if ( header.hasAttribute( 'data-jb-split' ) && splitCollides( bar ) ) {
		return true;
	}

	// Menu centered is a grid too: its menu track does not wrap, so a long menu runs under the logo instead.
	if ( ( 'center' === header.getAttribute( 'data-jb-logo' ) || ( 'menu-center' === header.getAttribute( 'data-jb-justify' ) && ! header.hasAttribute( 'data-jb-logo' ) ) ) && crowded( bar ) ) {
		return true;
	}

	// A menu in the extras is a tray list at every width, one item per row by design.
	return [ ...bar.querySelectorAll( '.jb-nav__list' ) ]
		.filter( ( list ) => ! list.closest( '.jb-header__extras' ) )
		.some( ( list ) => onMoreThanOneRow( [ ...list.children ] ) );
}
