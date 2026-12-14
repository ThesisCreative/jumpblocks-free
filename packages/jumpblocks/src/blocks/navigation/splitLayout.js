/**
 * The split menu in the editor (2026-11-23).
 *
 * On the page a split menu is two lists, one each side of a centered logo, placed by the header's
 * grid (`header/style.css`). In the editor the menu is one editable list (`InnerBlocks` renders once),
 * so the list spans the bar and this places its items to match: a margin before the first item ends
 * the first half beside the logo, and a margin at the split starts the rest after it. Measured from
 * the logo's real box, so the canvas and the page put the halves in the same place.
 *
 * Cleared when the header is folded: then the list is the drawer's column, as on the page.
 */

import { useRefEffect } from '@wordpress/compose';

/**
 * The item index the second half starts at.
 *
 * @param {number} count Top-level items.
 * @param {number} after Items in the first half; 0 for the middle (the extra item going first).
 * @return {number} Index.
 */
export const splitIndex = ( count, after ) => ( after > 0 ? Math.min( after, count - 1 ) : Math.ceil( count / 2 ) );

/**
 * @param {boolean} enabled Split (a centered logo, and Split the menu on).
 * @param {number}  after   `splitAfter`.
 * @return {Function} A ref for the `<ul>`.
 */
export function useSplitLayout( enabled, after ) {
	return useRefEffect(
		( list ) => {
			if ( ! enabled ) {
				return undefined;
			}
			const view = list.ownerDocument.defaultView;
			const items = () => [ ...list.children ].filter( ( el ) => 'LI' === el.tagName );
			const clear = () => items().forEach( ( el ) => el.style.removeProperty( 'margin-inline-start' ) );

			const place = () => {
				clear();
				const header = list.closest( '.jb-header' );
				const bar = list.closest( '.jb-header__bar' );
				const logo = bar?.firstElementChild;
				const all = items();
				if ( ! header || ! logo || all.length < 2 || '1' === view.getComputedStyle( header ).getPropertyValue( '--jb-header-collapsed' ).trim() ) {
					return;
				}
				const at = splitIndex( all.length, after );
				// The space beside the logo is the bar's column gap, as on the page; the list's own gap
				// already sits between the two halves, so the split margin does not add it again.
				const barGap = parseFloat( view.getComputedStyle( bar ).columnGap ) || 0;
				const itemGap = parseFloat( view.getComputedStyle( list ).columnGap ) || 0;
				const logoBox = logo.getBoundingClientRect();

				const firstHalf = all[ at - 1 ].getBoundingClientRect().right - all[ 0 ].getBoundingClientRect().left;
				const lead = logoBox.left - barGap - list.getBoundingClientRect().left - firstHalf;
				all[ 0 ].style.marginInlineStart = `${ Math.max( 0, lead ) }px`;

				const end = all[ at - 1 ].getBoundingClientRect().right;
				all[ at ].style.marginInlineStart = `${ Math.max( 0, logoBox.right + barGap - end - itemGap ) }px`;
			};

			let frame = 0;
			const schedule = () => {
				view.cancelAnimationFrame( frame );
				frame = view.requestAnimationFrame( place );
			};

			const resize = new view.ResizeObserver( schedule );
			const bar = list.closest( '.jb-header__bar' );
			resize.observe( list );
			if ( bar ) {
				resize.observe( bar );
				if ( bar.firstElementChild ) {
					resize.observe( bar.firstElementChild );
				}
			}
			const mutate = new view.MutationObserver( schedule );
			mutate.observe( list, { childList: true } );
			schedule();

			return () => {
				view.cancelAnimationFrame( frame );
				resize.disconnect();
				mutate.disconnect();
				clear();
			};
		},
		[ enabled, after ],
	);
}
