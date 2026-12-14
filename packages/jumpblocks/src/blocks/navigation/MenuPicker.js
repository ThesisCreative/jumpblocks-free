/**
 * Choosing which menu a navigation shows.
 *
 * ## Two storage models, one control
 *
 * A navigation either holds its items itself — the block's own inner blocks, saved in the page —
 * or points at a `wp_navigation` post by `ref`. Both are real and both are wanted:
 *
 * - **Its own items** is what a new block starts as, and it is the right answer for a menu that
 *   exists in one place. There is nothing to name, nothing to manage, and deleting the block
 *   deletes the menu.
 * - **A saved menu** is what makes a header reusable. The same menu renders in the header and the
 *   footer, in our navigation and in `core/navigation`, and editing it once changes both.
 *
 * Kadence has no equivalent of the first: every menu is a global menu, so a one-off navigation
 * still costs a named entry in a list the user has to maintain. Core has no equivalent of the
 * second for *our* items, because `core/navigation-link` accepts only more navigation links.
 *
 * ## The return trip, and why there is nothing to return from
 *
 * The design brief flagged this as an unsolved handoff: leaving the header to restructure a menu,
 * with no way back. It is a smaller problem than it looked, and the reason is worth stating.
 *
 * **The common case never leaves.** With a `ref` set, the block edits the menu *in place* through
 * `useEntityBlockEditor` — adding, renaming, reordering and deleting items all happen in the header
 * canvas and save to the menu post. That is most of what anyone does to a menu.
 *
 * What is left is restructuring, and for that a saved menu is a post that the Site Editor's
 * Navigation screen already edits. We do not reimplement that screen and we do not embed it: a
 * second editing surface over the same post is how two editors end up disagreeing about what was
 * saved.
 *
 * So the link **opens a new tab**, which is the return trip — the header is still there when you
 * come back, unsaved work and all. It is an `ExternalLink` rather than a styled button so that the
 * arrow says so and a screen reader is told, because a link that silently leaves is the thing the
 * handoff was actually about.
 *
 * **The link is conditional on the site being a block theme**, because `site-editor.php` is
 * (ADR-009). On a classic theme the menu is still perfectly editable — through this block, or
 * through any other navigation pointing at the same post — so what is missing is one shortcut,
 * not the capability. Rendering a link to a screen that 404s would be worse than rendering none.
 *
 * The URL uses the `postType`/`postId` pair rather than the newer `p=/wp_navigation/<id>` route.
 * Both work: `wp-admin/site-editor.php` lines 39-41 in WordPress 7.1 redirect the first to the
 * second. The old pair is the one core has promised to keep understanding, so it is the one that
 * survives the route being renamed again — which has already happened once.
 */

import { __, sprintf } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { ExternalLink, SelectControl, Spinner } from '@wordpress/components';
import { addQueryArgs } from '@wordpress/url';

import { NEXT_CONTROL_PROPS, NEXT_SIZE_PROPS } from '@jumpblocks/controls';

/**
 * Said rather than left for the author to discover from a menu that quietly changed.
 */
const MISSING_MENU = __(
	'This menu no longer exists. The block is showing its own items instead.',
	'jumpblocks',
);

/**
 * The value the select uses for "this block holds its own items".
 *
 * An empty string rather than `0` or `null`: `SelectControl` compares option values as strings, and
 * a numeric zero round-trips through it as `'0'`, which then reads as a menu whose id is zero.
 */
const OWN_ITEMS = '';

/**
 * Every published navigation menu.
 *
 * `per_page: -1` because this is a `<select>` and a paginated one is not a thing a user can use.
 * A site with hundreds of menus would want a search field instead; if that site turns up, this is
 * the control that changes, not the storage.
 *
 * @return {{ menus: Array, loading: boolean, isBlockTheme: boolean }} The menus, whether the
 *         request is in flight, and whether the Site Editor exists to link to.
 */
export function useNavigationMenus() {
	return useSelect( ( select ) => {
		const query = { per_page: -1, status: 'publish', _fields: 'id,title' };
		const args = [ 'postType', 'wp_navigation', query ];

		return {
			menus: select( coreStore ).getEntityRecords( ...args ) ?? [],
			loading: ! select( coreStore ).hasFinishedResolution( 'getEntityRecords', args ),
			isBlockTheme: Boolean( select( coreStore ).getCurrentTheme()?.is_block_theme ),
		};
	}, [] );
}

/**
 * @param {Object}   props          Component props.
 * @param {number}   [props.value]  The current `ref`.
 * @param {Function} props.onChange Receives the new `ref`, or undefined for own items.
 * @return {Element} The control.
 */
export function MenuPicker( { value, onChange } ) {
	const { menus, loading, isBlockTheme } = useNavigationMenus();

	if ( loading ) {
		return <Spinner />;
	}

	const options = [
		{ value: OWN_ITEMS, label: __( 'This block’s own items', 'jumpblocks' ) },
		...menus.map( ( menu ) => ( {
			value: String( menu.id ),
			/* translators: %d: a menu's numeric id, shown when the menu has no title. */
			label: menu.title?.rendered?.trim() || sprintf( __( 'Menu %d', 'jumpblocks' ), menu.id ),
		} ) ),
	];

	/*
	 * A `ref` pointing at a menu that is not in the list — deleted, or moved to draft — gets its own
	 * option rather than silently snapping the select back to "own items". The select would
	 * otherwise *look* like the author had chosen the fallback the page is actually rendering,
	 * which is the editor lying about what will ship (Principle 5). Saying so is the fix.
	 */
	const current = value ? String( value ) : OWN_ITEMS;
	const known = options.some( ( option ) => option.value === current );

	if ( ! known ) {
		options.push( {
			value: current,
			/* translators: %s: the missing menu's numeric id. */
			label: sprintf( __( 'Missing menu (%s)', 'jumpblocks' ), current ),
		} );
	}

	return (
		<>
			<SelectControl
				label={ __( 'Menu', 'jumpblocks' ) }
				hideLabelFromVision
				value={ current }
				options={ options }
				onChange={ ( next ) => onChange( OWN_ITEMS === next ? undefined : Number( next ) ) }
				help={ known ? undefined : MISSING_MENU }
				{ ...NEXT_CONTROL_PROPS }
				{ ...NEXT_SIZE_PROPS }
			/>

			{ Boolean( value ) && known && isBlockTheme && (
				<>
					<ExternalLink
						href={ addQueryArgs( 'site-editor.php', {
							postType: 'wp_navigation',
							postId: value,
							canvas: 'edit',
						} ) }
					>
						{ __( 'Restructure this menu', 'jumpblocks' ) }
					</ExternalLink>
					<p className="jb-menu-picker__note">
						{ __(
							'Items can be added and reordered here. This opens the Navigation screen in a new tab for bigger changes.',
							'jumpblocks',
						) }
					</p>
				</>
			) }
		</>
	);
}
