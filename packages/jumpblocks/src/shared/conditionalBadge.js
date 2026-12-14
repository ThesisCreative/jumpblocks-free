/**
 * Mark a block in the canvas when it will not always be there. ADR-054.
 *
 * A block hidden on some screens, or — with JumpBlocks Pro — for some visitors, will be missing for
 * some of the people the page is for. If the
 * canvas draws it exactly like any other block, the editor is telling the designer something that
 * is not true for the people the page is for (Principle 5).
 *
 * The device toggles are marked here, and on a Column they are the case that matters most: a
 * column hidden at a breakpoint takes its grid track with it, so the row beside it reflows. The
 * canvas keeps showing every column — you cannot edit what is not drawn — and this is what says the
 * page will not look like this.
 *
 * It still renders, and stays fully editable — you cannot maintain what you cannot see, and the
 * author is nearly always in the audience they are excluding. So the block is marked rather than
 * hidden: a dashed edge and a corner label.
 *
 * ## One filter, not ten `index.js` files
 *
 * `editor.BlockListBlock` wraps every block in the list, so this reaches every JumpBlocks block —
 * including ones added later, which is the same reason the server side lives in a single
 * `pre_render_block`. A rule this easy to forget belongs somewhere it cannot be.
 */

import { addFilter, applyFilters } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';

/** Device attribute => the word for the screens it hides on. */
const DEVICE_WORDS = {
	hideOnDesktop: __( 'desktop', 'jumpblocks' ),
	hideOnTablet: __( 'tablet', 'jumpblocks' ),
	hideOnMobile: __( 'mobile', 'jumpblocks' ),
};

/**
 * What to say about a block that will not always be there.
 *
 * @param {Object} attributes Block attributes.
 * @return {string|null} The label, or null when the block is unconditional.
 */
function mark( attributes ) {
	const devices = Object.entries( DEVICE_WORDS )
		.filter( ( [ key ] ) => attributes?.[ key ] )
		.map( ( [ , word ] ) => word );

	/* translators: %s: a list of device names, e.g. "tablet, mobile". */
	const parts = devices.length ? [ sprintf( __( 'Hidden on %s', 'jumpblocks' ), devices.join( ', ' ) ) ] : [];

	// Where in a header it is shown (2026-11-21): the rail or the drawer, whatever the screen.
	if ( attributes?.hideInRail ) {
		parts.push( __( 'Hidden in rail', 'jumpblocks' ) );
	}
	if ( attributes?.hideInDrawer ) {
		parts.push( __( 'Hidden in drawer', 'jumpblocks' ) );
	}

	const label = parts.length ? parts.join( ' · ' ) : null;

	/**
	 * The label, for a plugin with its own reasons a block may be missing (ADR-091).
	 *
	 * @param {string|null} label      The label so far, or null.
	 * @param {Object}      attributes Block attributes.
	 */
	return applyFilters( 'jumpblocks.canvasBadge', label, attributes );
}

const withConditionMark = createHigherOrderComponent(
	( BlockListBlock ) => ( props ) => {
		const label = mark( props.attributes );

		if ( null === label ) {
			return <BlockListBlock { ...props } />;
		}

		return (
			<BlockListBlock
				{ ...props }
				className={ `${ props.className ?? '' } jb-has-conditions` }
				wrapperProps={ {
					...props.wrapperProps,
					'data-jb-conditions': label,
					// Read by `editor/canvas.css`, which removes the block where the page does.
					'data-jb-hide-in-rail': props.attributes?.hideInRail ? '' : undefined,
					'data-jb-hide-in-drawer': props.attributes?.hideInDrawer ? '' : undefined,
					// The devices it is hidden on, e.g. "desktop tablet". `canvas.css` removes a
					// header bar item hidden on the selected device, as the page does.
					'data-jb-hide-on':
						Object.keys( DEVICE_WORDS )
							.filter( ( key ) => props.attributes?.[ key ] )
							.map( ( key ) => key.replace( 'hideOn', '' ).toLowerCase() )
							.join( ' ' ) || undefined,
				} }
			/>
		);
	},
	'withConditionMark',
);

addFilter( 'editor.BlockListBlock', 'jumpblocks/condition-mark', withConditionMark );
