/**
 * Which panes are open when the page loads. ADR-031, review finding 3.
 *
 * Kadence draws this as a row of bars — solid black for open, outlined white for closed — with no
 * label, no icon and nothing marking them as clickable. A filled black button reads as a primary
 * action rather than a state, and past a handful of panes it becomes a wall of stripes.
 *
 * A checkbox says the same thing unambiguously at any length, and the accent dot beside an open pane
 * is the same "this is set" mark the rest of the system uses.
 *
 * ## It writes to the panes, not to the accordion
 *
 * `initiallyOpen` lives on each pane, because that is the block it describes and the block that has
 * to render `open`. This control reaches the panes through the editor's own store rather than
 * mirroring their state onto the parent — two copies of one fact is how a list and its items start
 * disagreeing about which of them is open.
 */

import { __, sprintf } from '@wordpress/i18n';
import { CheckboxControl } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';

import { NEXT_CONTROL_PROPS } from '@jumpblocks/controls';

/**
 * @param {Object}  props           Component props.
 * @param {string}  props.clientId  The accordion's client id.
 * @param {boolean} props.exclusive Whether the group allows one open pane at a time.
 * @return {Element} The control.
 */
export function InitiallyOpenList( { clientId, exclusive } ) {
	const panes = useSelect(
		( select ) =>
			select( blockEditorStore )
				.getBlocks( clientId )
				.filter( ( block ) => 'jumpblocks/accordion-pane' === block.name ),
		[ clientId ],
	);

	const { updateBlockAttributes } = useDispatch( blockEditorStore );

	if ( ! panes.length ) {
		return (
			<p className="jb-accordion__empty-note">
				{ __( 'Add a pane and it will be listed here.', 'jumpblocks' ) }
			</p>
		);
	}

	/**
	 * Set one pane's initial state.
	 *
	 * @param {string}  id   The pane's client id.
	 * @param {boolean} next Whether it should open on load.
	 */
	const setOpen = ( id, next ) => {
		/*
		 * With "one pane at a time" on, this list is single-select — checking a pane unchecks the
		 * rest. The two settings would otherwise be able to describe a page that cannot exist: three
		 * panes marked open in a group where the browser will close all but one the moment anything
		 * is clicked. The review left this as its open question and the direction chose forcing it;
		 * the alternative was a warning that explains a contradiction rather than preventing it.
		 */
		if ( next && exclusive ) {
			updateBlockAttributes(
				panes.map( ( pane ) => pane.clientId ),
				{ initiallyOpen: false },
			);
		}

		updateBlockAttributes( id, { initiallyOpen: next } );
	};

	return (
		<ul className="jb-accordion__initial-list">
			{ panes.map( ( pane, index ) => {
				const title =
					pane.attributes.title?.replace( /<[^>]*>/g, '' ).trim() ||
					// A pane with no title yet is still a row here, named by its position — the
					// alternative is a checkbox with nothing beside it.
					sprintf(
						/* translators: %d: pane number. */
						__( 'Pane %d', 'jumpblocks' ),
						index + 1,
					);

				const open = !! pane.attributes.initiallyOpen;

				return (
					<li
						key={ pane.clientId }
						className={ open ? 'jb-accordion__initial-row is-open' : 'jb-accordion__initial-row' }
					>
						<CheckboxControl
							label={ title }
							checked={ open }
							onChange={ ( next ) => setOpen( pane.clientId, next ) }
							{ ...NEXT_CONTROL_PROPS }
						/>

						{ /* The accent dot, matching the cascade mark used everywhere else for "set". */ }
						{ open && <span className="jb-accordion__initial-dot" aria-hidden="true" /> }
					</li>
				);
			} ) }
		</ul>
	);
}

export default InitiallyOpenList;
