/**
 * The Visibility section: which screens this block shows on.
 *
 * Extracted because it was copy-pasted into nine blocks' panels.
 *
 * Device visibility is a CSS `display: none` on an exclusive breakpoint range (ADR-017). The markup
 * still reaches every visitor; a media query decides who sees it. It is free on purpose: hiding a
 * block at one breakpoint is responsive design, the same axis as every other responsive value
 * (ADR-079).
 *
 * Audience rules — who sees the block, rather than on what — are JumpBlocks Pro's. They join this
 * section through the `jumpblocks.panelSections` filter, by its id (ADR-091).
 */

import { useSelect } from '@wordpress/data';
import { getBlockType } from '@wordpress/blocks';
import { __, sprintf } from '@wordpress/i18n';

import { ElsewhereNote, switchSetting } from '../ui.js';

const DEVICES = [ 'Desktop', 'Tablet', 'Mobile' ];

/**
 * "Hidden on mobile by its parent, Buttons+" (2026-11-23).
 *
 * A block hidden by an ancestor shows the ancestor's badge around itself in the canvas, when the
 * two are the same size, but its own switches are all off. Michael selected Header Setup's Button
 * Pro, saw "Hidden on mobile" in the canvas and off in the panel, and read it as a bug. The note
 * names the nearest ancestor that hides it, and on which sizes, worded as the canvas badge is, with
 * a link that selects it. Nothing shows when no ancestor hides it.
 *
 * @return {Element|null} The note.
 */
function HiddenByParentNote() {
	// A string, so the selector returns the same value while nothing changes.
	const found = useSelect( ( select ) => {
		const editor = select( 'core/block-editor' );
		const id = editor.getSelectedBlockClientId();
		if ( ! id ) {
			return '';
		}
		for ( const parent of editor.getBlockParents( id, true ) ) {
			const attributes = editor.getBlockAttributes( parent ) ?? {};
			const sizes = DEVICES.filter( ( device ) => attributes[ `hideOn${ device }` ] );
			if ( sizes.length ) {
				return [ parent, editor.getBlockName( parent ), sizes.join( ',' ) ].join( '|' );
			}
		}
		return '';
	}, [] );

	if ( ! found ) {
		return null;
	}
	const [ clientId, name, sizes ] = found.split( '|' );
	const title = getBlockType( name )?.title ?? name;
	const where = sizes
		.split( ',' )
		.map( ( device ) => device.toLowerCase() )
		.join( ', ' );

	return (
		<ElsewhereNote
			/* translators: 1: screen sizes, such as "mobile" or "desktop, tablet". 2: a block's name. */
			text={ sprintf( __( 'Hidden on %1$s by its parent, %2$s.', 'jumpblocks' ), where, title ) }
			clientId={ clientId }
			/* translators: %s: a block's name. */
			link={ sprintf( __( 'Select %s', 'jumpblocks' ), title ) }
		/>
	);
}

/**
 * Visibility: one switch per screen size (grammar §6, on or off → Switch). Stores `hideOn…: true`
 * when on and nothing when off, as before. Above them, a note when a parent hides the block.
 *
 * @return {Object} Section descriptor.
 */
export function visibilitySection() {
	return {
		id: 'visibility',
		tab: 'advanced',
		title: __( 'Visibility', 'jumpblocks' ),
		controls: [
			{
				id: 'hiddenByParent',
				attributes: [],
				library: true,
				label: __( 'Hidden by its parent', 'jumpblocks' ),
				keywords: 'hidden parent visibility hide show device',
				render: () => <HiddenByParentNote />,
			},
			...DEVICES.map( ( device ) =>
				switchSetting( {
					id: `hideOn${ device }`,
					/* translators: %s: device name. */
					label: sprintf( __( 'Hide on %s', 'jumpblocks' ), device.toLowerCase() ),
					keywords: `hide show visibility responsive device ${ device.toLowerCase() }`,
				} ),
			),
		],
	};
}

export default visibilitySection;
