/**
 * Header schema deprecations.
 *
 * ## The migrations in this repo that move values to another block
 *
 * Twice now, and for the same reason both times: a setting that describes the *tray* was stored on
 * the block that decides *when there is one*.
 *
 * - **v1 → v2** moved `drawerSide`, `drawerWidth`, `drawerBackground` and `drawerScrim`
 *   (`proposal-drawer-settings-2026-09-24.md`).
 * - **v2 → v3** moved `triggerStyle` and `closeIcon`
 *   (`proposal-drawer-button-2026-09-25.md`), because the menu button is a thing about the drawer
 *   even though the header is what draws it.
 *
 * **v3 → v4** moves nothing between blocks. The header's defaults changed (F57, stress test
 * 2026-11-18): full width with the site's side padding, where it was content width with none. A
 * stored block omits default values, so every header saved before would have changed with them.
 * `pinned()` writes the old defaults onto it instead, here and in `Migrator::header_v3_to_v4()`.
 *
 * **v4 → v5** (ADR-144) is the same kind of change: Content and Wide now measure the content, with the
 * side padding outside, as a Row's width does. `measured()` states the old measure on a header that
 * relied on it, here and in `Migrator::header_v4_to_v5()`.
 *
 * Core's `migrate` may return `[ attributes, innerBlocks ]`, which is what makes either expressible.
 *
 * **PHP cannot do this.** `Migrator::apply()` is handed one block's attributes and knows nothing
 * about its children, so a page nobody has re-opened would render with the drawer's defaults. Two
 * mechanisms cover that, and which one applies depends on who needs the value:
 *
 * - The **drawer's own** settings reach it as block context, which the header still provides.
 * - The **button's** settings are read by the header itself, since the header draws the button —
 *   `includes/Blocks/Drawer.php` resolves the drawer's value, then the header's own. No context
 *   needed, because the value never has to travel.
 *
 * Either way the header keeps *declaring* all six attributes with no controls. `block.json` says so:
 * they are compatibility carriers, and this is the one place where "declared, uncontrolled" is the
 * point rather than an oversight.
 *
 * ## Why each entry migrates all the way to the current version
 *
 * Core does **not** chain deprecations. It walks the list, takes the first entry whose `isEligible`
 * matches and whose `save` validates, and runs that one `migrate`. So a v1 document handed to a
 * migration that stamps `2` would be left at 2 forever, one version behind, with the second move
 * never applied. Each entry therefore produces the *current* shape: v1 moves all six, v2 moves the
 * two it still has.
 *
 * @see docs/schema/attributes.md §7
 */

import { InnerBlocks } from '@wordpress/block-editor';

import metadata from '../block.json';
import {
	LEGACY_CLOSE,
	LEGACY_TRIGGERS,
	LEGACY_TRIGGER_EXTRAS,
} from '../../../shared/triggers.js';

/** The current schema version, and what every entry below migrates to. */
const CURRENT = 5;

/** What v1 → v2 moved, and what each is called on the Drawer. */
const DRAWER = {
	drawerSide: 'side',
	drawerWidth: 'width',
	drawerBackground: 'background',
	drawerScrim: 'scrim',
};

/** What v2 → v3 moved. Same names on both blocks — they described the button all along. */
const BUTTON = {
	triggerStyle: 'triggerStyle',
	closeIcon: 'closeIcon',
};

/**
 * Translate the two button settings as they move, where the names changed under them.
 *
 * `thin`, `thick` and `rounded` stopped being designs and became a weight and a cap that apply to
 * every design, so each of them migrates to a hamburger *plus* the setting it used to imply. This is
 * the half a render-time gate cannot do — a gate answers one question, and these answer two — which
 * is why `shared/triggers.js` carries both maps and only one of them is read at render.
 *
 * `arrow` pointed back toward the side the tray came from, so it has no single successor. Here, and
 * only here, that side is still known: it is `drawerSide` on the same header, read before it moves.
 *
 * @param {Object} moving     What is on its way to the drawer, under the drawer's names.
 * @param {Object} attributes The header's stored attributes, for what has not moved yet.
 * @return {Object} The same values, in the shapes the current schema uses.
 */
function modernize( moving, attributes ) {
	const next = { ...moving };

	if ( LEGACY_TRIGGERS[ next.triggerStyle ] ) {
		Object.assign( next, LEGACY_TRIGGER_EXTRAS[ next.triggerStyle ] ?? {} );
		next.triggerStyle = LEGACY_TRIGGERS[ next.triggerStyle ];
	}

	if ( LEGACY_CLOSE[ next.closeIcon ] ) {
		next.closeIcon =
			'arrow' === next.closeIcon && 'left' === attributes.drawerSide
				? 'arrow-left'
				: LEGACY_CLOSE[ next.closeIcon ];
	}

	return next;
}

/**
 * A migration that hands a set of values to the header's own Drawer child.
 *
 * Only the *first* drawer, and only when it has not been given the setting itself — a header holds
 * one drawer by design, and a value already on the child is a decision somebody made after the move
 * that must not be overwritten by one made before it.
 *
 * @param {Object} moved Attribute name on the header → attribute name on the drawer.
 * @return {Function} A core `migrate( attributes, innerBlocks )`.
 */
/**
 * The v3 defaults, written onto a header that relied on them (v3 → v4). Mirrors PHP.
 *
 * @param {Object} attributes Header attributes.
 * @return {Object} Attributes with `width` and the inline padding stated.
 */
const pinned = ( attributes ) => ( {
	...attributes,
	width: attributes.width ?? 'content',
	paddingInlineStart: attributes.paddingInlineStart ?? '0',
	paddingInlineEnd: attributes.paddingInlineEnd ?? '0',
} );

/**
 * The old measure of a Content or Wide header's width (v4 → v5). Mirrors PHP.
 *
 * @param {Object} attributes Header attributes, `width` already pinned.
 * @return {Object} Attributes with `widthIncludesPadding` stated where it matters.
 */
const measured = ( attributes ) =>
	[ 'content', 'wide' ].includes( attributes.width )
		? { ...attributes, widthIncludesPadding: attributes.widthIncludesPadding ?? true }
		: attributes;

const handDown =
	( moved ) =>
		( attributes, innerBlocks ) => {
			const next = measured( pinned( attributes ) );
			const moving = {};

			for ( const [ from, to ] of Object.entries( moved ) ) {
				if ( undefined !== next[ from ] && null !== next[ from ] ) {
					moving[ to ] = next[ from ];
				}
				delete next[ from ];
			}

			const modern = modernize( moving, attributes );

			let done = false;
			const children = innerBlocks.map( ( block ) => {
				if ( done || 'jumpblocks/header-drawer' !== block.name ) {
					return block;
				}
				done = true;

				return {
					...block,
					attributes: { ...modern, ...block.attributes },
				};
			} );

			return [ { ...next, schemaVersion: CURRENT }, children ];
		};

/** Everything both moves touch, for the entry that has to do both. */
const ALL = { ...DRAWER, ...BUTTON };

/**
 * v1 — the header owned how the drawer looked, and how its button looked, as well as when it
 * appeared.
 */
const v1 = {
	attributes: metadata.attributes,
	supports: metadata.supports,
	// Must match the current block's save exactly, or `validateBlock` rejects the deprecated shape
	// and core skips the entry — silently, leaving the content unmigrated.
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) =>
		! Number.isInteger( attributes.schemaVersion ) || attributes.schemaVersion < 2,
	migrate: handDown( ALL ),
};

/**
 * v2 — the drawer's look had moved; its button's had not.
 */
const v2 = {
	attributes: metadata.attributes,
	supports: metadata.supports,
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) => 2 === attributes.schemaVersion,
	migrate: handDown( BUTTON ),
};

const v3 = {
	attributes: metadata.attributes,
	supports: metadata.supports,
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) => 3 === attributes.schemaVersion,
	migrate: ( attributes, innerBlocks ) => [ { ...measured( pinned( attributes ) ), schemaVersion: CURRENT }, innerBlocks ],
};

/** v4 — Content and Wide had the side padding inside them. */
const v4 = {
	attributes: metadata.attributes,
	supports: metadata.supports,
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) => 4 === attributes.schemaVersion,
	migrate: ( attributes, innerBlocks ) => [ { ...measured( attributes ), schemaVersion: CURRENT }, innerBlocks ],
};

export default [ v1, v2, v3, v4 ];
