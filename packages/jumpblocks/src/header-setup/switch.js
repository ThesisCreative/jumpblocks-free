/**
 * A header template part without a Header+ offers to switch to one (ADR-129 addendum,
 * 2026-11-23).
 *
 * Finding Header Setup took four steps nobody would guess: Appearance › Editor › Patterns › Header,
 * open the part, know to insert the Header block, then run the wizard (Michael, on jb-release). Two
 * ways in now lead to the block's "Jumpstart your header" placeholder:
 *
 * - **JumpBlocks › Header** (`Admin\HeaderLauncher`) opens the theme's header part with
 *   `?jumpblocks-header=1`. Arriving like that, the switch happens on its own: you asked for it.
 * - **Editing any header part by hand** shows a notice: "Switch to a Header+", or
 *   "Don't show again" (a user preference).
 *
 * Switching replaces the part's blocks with an empty Header+ in one step Undo reverts,
 * and nothing reaches the site until Save. A part the Site Editor's Reset can put back (the theme's
 * own file, untouched) needs nothing more. A part with edits in the database cannot be reset to
 * them, so its old blocks are kept first as an unsynced pattern, as Header Setup's Review offers.
 *
 * Silent when a theme manages headers itself (`headerSetup.headerScreen`, Jumpstarter): there the
 * `header` part may not be the header that renders (ADR-083).
 */

import { useEffect, useRef } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { createBlock } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import { registerPlugin } from '@wordpress/plugins';
import { __ } from '@wordpress/i18n';

import { dropLaunchParam, launched as launchedWith, loadedPart, replacePartBlocks } from './parts.js';

const NOTICE = 'jumpblocks-header-switch';
const DISMISSED = 'headerSwitchDismissed';

/**
 * An empty Header+: the shape whose placeholder offers Header Setup.
 *
 * @return {Object} The block.
 */
const emptyHeader = () => createBlock( 'jumpblocks/header', {}, [ createBlock( 'jumpblocks/header-drawer', {}, [ createBlock( 'jumpblocks/navigation' ) ] ) ] );

/**
 * The notice, the launch, and the switch.
 *
 * @return {null} Renders nothing.
 */
function HeaderSwitch() {
	const part = useSelect( ( select ) => loadedPart( select, 'header' ), [] );
	const dismissed = useSelect( ( select ) => !! select( 'core/preferences' )?.get( 'jumpblocks', DISMISSED ), [] );
	const { selectBlock } = useDispatch( blockEditorStore );
	const { createInfoNotice, removeNotice } = useDispatch( noticesStore );
	const { set } = useDispatch( 'core/preferences' );
	const launched = useRef( launchedWith( 'header' ) );
	const busy = useRef( false );

	const managed = !! window.jumpBlocksDesign?.headerSetup?.headerScreen;
	const id = part?.id;
	const ours = part?.header;

	const switchHeader = async () => {
		if ( busy.current ) {
			return;
		}
		busy.current = true;
		removeNotice( NOTICE );
		await replacePartBlocks( id, [ emptyHeader() ], __( 'This header now starts from a Header+.', 'jumpblocks' ) );
		busy.current = false;
	};

	// Arriving from JumpBlocks › Header: switch, or select the one already there. Once.
	useEffect( () => {
		if ( ! launched.current || ! id ) {
			return;
		}
		launched.current = false;
		dropLaunchParam( 'header' );
		if ( ours ) {
			selectBlock( ours );
		} else {
			switchHeader();
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the part has loaded.
	}, [ id ] );

	const offer = !! id && ! ours && ! dismissed && ! managed && ! launched.current;
	useEffect( () => {
		if ( ! offer ) {
			removeNotice( NOTICE );
			return undefined;
		}
		createInfoNotice( __( 'Build this header with JumpBlocks? Header Setup answers a dozen questions and builds it for you.', 'jumpblocks' ), {
			id: NOTICE,
			isDismissible: true,
			actions: [
				{ label: __( 'Switch to a Header+', 'jumpblocks' ), onClick: switchHeader, variant: 'primary' },
				{ label: __( 'Don’t show again', 'jumpblocks' ), onClick: () => set( 'jumpblocks', DISMISSED, true ), variant: 'link' },
			],
		} );
		return () => removeNotice( NOTICE );
		// eslint-disable-next-line react-hooks/exhaustive-deps -- the notice is keyed by the part.
	}, [ offer, id ] );

	return null;
}

registerPlugin( 'jumpblocks-header-switch', { render: HeaderSwitch } );
