/**
 * Which tab is open when the page loads. ADR-038.
 *
 * The accordion's equivalent is a list of checkboxes, because an accordion may legitimately open
 * none, one or several panes. A tabs block opens exactly one, so this is a radio group — the shape
 * of the control is the constraint, stated once, rather than a rule enforced afterwards by
 * unchecking whatever the designer just checked.
 *
 * ## It writes to the tabs, not to the parent
 *
 * `initiallyOpen` lives on each tab, because that is the block it describes and the block that has
 * to render `open`. Reaching the children through the editor's store keeps one copy of the fact;
 * mirroring it onto the parent as an index is how a list and its items start disagreeing, and an
 * index also breaks the moment a tab is reordered or deleted.
 */

import { __, sprintf } from '@wordpress/i18n';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useEffect } from '@wordpress/element';

import { UI } from '@jumpblocks/controls';

import { writeAutomatically } from '../../shared/automaticWrites.mjs';

/**
 * @param {Object}   props                Component props.
 * @param {string}   props.clientId       The tabs block's client id.
 * @param {boolean}  props.startClosed    Whether the block is set to open with nothing showing.
 * @param {Function} props.setStartClosed Writes that choice back to the block.
 * @param {boolean}  props.stacks         Whether the tabs stack as an accordion on small screens.
 * @return {Element} The control.
 */
/**
 * The radio value that means "no tab open".
 *
 * A string no `clientId` can collide with — they are uuids, so a sentinel with a space in it cannot
 * be mistaken for one.
 */
const NONE = 'jb none';

export function InitialTabList( { clientId, startClosed, setStartClosed, stacks = true } ) {
	const tabs = useSelect(
		( select ) =>
			select( blockEditorStore )
				.getBlocks( clientId )
				.filter( ( block ) => 'jumpblocks/tab-pane' === block.name ),
		[ clientId ],
	);

	const registry = useRegistry();
	const { updateBlockAttributes } = useDispatch( blockEditorStore );

	const open = tabs.find( ( tab ) => tab.attributes.initiallyOpen );

	/*
	 * One open, or none on purpose — and the block has to be able to tell those apart.
	 *
	 * A tab can be deleted, and if it was the open one the block would render as a row of labels
	 * above nothing. That is legal markup and must not be reachable *by accident*, so deleting the
	 * open tab promotes the first one.
	 *
	 * "None" is the same DOM state arrived at deliberately, which is why it needs an attribute of
	 * its own rather than being inferred from "no pane is open". Without one the repair below could
	 * not tell a choice from an accident, and would undo the choice on the next render — which is
	 * exactly what it did to the first version of this.
	 */
	useEffect( () => {
		if ( ! startClosed && tabs.length && ! open ) {
			writeAutomatically( registry, tabs[ 0 ].clientId, () => {
				const { getBlockAttributes, getBlocks } = registry.select( blockEditorStore );
				return getBlockAttributes( clientId )?.startClosed ||
					getBlocks( clientId ).some( ( tab ) => tab.attributes.initiallyOpen )
					? null
					: { initiallyOpen: true };
			} );
		}
	}, [ startClosed, tabs, open, registry, clientId ] );

	if ( ! tabs.length ) {
		return (
			<p className="jb-tabs__empty-note">
				{ __( 'Add a tab and it will be listed here.', 'jumpblocks' ) }
			</p>
		);
	}

	return (
		// The library dropdown, like every other choice in the panel (disco feedback tabs-01: no lone radio list).
		<UI.Dropdown
			label={ __( 'Open on load', 'jumpblocks' ) }
			value={ startClosed ? NONE : open?.clientId ?? tabs[ 0 ].clientId }
			items={ [
				...tabs.map( ( tab, index ) => ( {
					value: tab.clientId,
					// An untitled tab still needs to be identifiable, so it falls back to its position.
					label:
						tab.attributes.title?.trim() ||
						sprintf(
							/* translators: %d: tab position, one-based. */
							__( 'Tab %d', 'jumpblocks' ),
							index + 1,
						),
				} ) ),
				/*
				 * Last, and the only entry that is not a tab.
				 *
				 * As a stack it is an accordion that starts fully collapsed, which is what a long FAQ
				 * wants. As a row of tabs it is labels above nothing until somebody picks one — legal,
				 * occasionally wanted, and worth seeing in the canvas before it ships.
				 *
				 * Offered only while the tabs stack as an accordion, and labeled so: on wide screens the
				 * tabs script still opens the first tab, as ARIA tabs expect one (disco feedback tabs-01).
				 * A block that already stores it keeps seeing it.
				 */
				...( stacks || startClosed ? [ { value: NONE, label: __( 'None — all closed when stacked', 'jumpblocks' ) } ] : [] ),
			] }
			onChange={ ( chosen ) => {
				setStartClosed( NONE === chosen );

				for ( const tab of tabs ) {
					const next = tab.clientId === chosen;
					if ( !! tab.attributes.initiallyOpen !== next ) {
						updateBlockAttributes( tab.clientId, { initiallyOpen: next } );
					}
				}
			} }
		/>
	);
}

export default InitialTabList;
