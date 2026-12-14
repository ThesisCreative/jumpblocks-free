/**
 * What the header switch and the footer chooser share (ADR-129 addendum, ADR-131): knowing when a
 * header or footer part has loaded, the one-time launch argument, and replacing a part's blocks
 * without losing edits Reset cannot bring back.
 */

import { dispatch, select as selectFrom } from '@wordpress/data';
import { serialize } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import apiFetch from '@wordpress/api-fetch';
import { __, sprintf } from '@wordpress/i18n';

/**
 * The query argument a launcher adds: `jumpblocks-header`, `jumpblocks-footer`.
 *
 * @param {string} area `header` or `footer`.
 * @return {string} The argument.
 */
export const launchParam = ( area ) => `jumpblocks-${ area }`;

// Read at load, before anything removes it.
const arrivedWith = new URLSearchParams( window.location.search );

/**
 * Whether this page was opened by that area's launcher.
 *
 * @param {string} area `header` or `footer`.
 * @return {boolean} True when it was.
 */
export const launched = ( area ) => arrivedWith.has( launchParam( area ) );

/**
 * Take the launch argument out of the address, so a reload does not launch again.
 *
 * @param {string} area `header` or `footer`.
 */
export const dropLaunchParam = ( area ) => {
	const url = new URL( window.location.href );
	url.searchParams.delete( launchParam( area ) );
	window.history.replaceState( window.history.state, '', url );
};

/**
 * The part being edited, once it and its blocks have loaded, when it is in this area.
 *
 * Waiting for the blocks matters: a switch made before they reached the editor was undone by the
 * editor loading them over it (caught by header-launcher.spec.js).
 *
 * @param {Function} select The registry's select.
 * @param {string}   area   `header` or `footer`.
 * @return {Object|null} `{ id, header, jumpblocks }`: the part's id, the client id of a Header+ in
 *                       it (or ''), and whether it holds any JumpBlocks block. Null otherwise.
 */
export const loadedPart = ( select, area ) => {
	const editor = select( 'core/editor' );
	if ( 'wp_template_part' !== editor?.getCurrentPostType?.() ) {
		return null;
	}
	const id = editor.getCurrentPostId();
	const core = select( 'core' );
	if ( ! core.hasFinishedResolution( 'getEntityRecord', [ 'postType', 'wp_template_part', id ] ) ) {
		return null;
	}
	const record = core.getEditedEntityRecord( 'postType', 'wp_template_part', id );
	if ( area !== record?.area ) {
		return null;
	}
	const blocks = select( blockEditorStore );
	const content = 'function' === typeof record.content ? record.content( record ) : record.content ?? '';
	if ( ! editor.__unstableIsEditorReady?.() || ( '' !== content.trim() && ! blocks.getBlockCount() ) ) {
		return null;
	}
	const names = blocks.getClientIdsWithDescendants().map( ( clientId ) => [ clientId, blocks.getBlockName( clientId ) ] );
	return {
		id,
		header: names.find( ( [ , name ] ) => 'jumpblocks/header' === name )?.[ 0 ] ?? '',
		jumpblocks: names.some( ( [ , name ] ) => name?.startsWith( 'jumpblocks/' ) ),
	};
};

/**
 * Replace a part's blocks, in one step Undo reverts, and say what happened.
 *
 * A part the Site Editor's Reset can put back (the theme's own file, untouched) is just replaced.
 * A part with edits in the database cannot be reset to them, so its old blocks are kept first as
 * an unsynced pattern, as Header Setup's Review offers.
 *
 * @param {string}   id      The part's id.
 * @param {Object[]} blocks  The new blocks.
 * @param {string}   message What changed, e.g. "This header now starts from a Header+."
 * @return {Promise<void>}
 */
export const replacePartBlocks = async ( id, blocks, message ) => {
	const editor = selectFrom( blockEditorStore );
	const old = editor.getBlocks();
	const record = selectFrom( 'core' ).getEntityRecord( 'postType', 'wp_template_part', id );

	let saved = '';
	if ( old.length && 'custom' === record?.source ) {
		saved = sprintf(
			/* translators: 1: the template part's name, e.g. Header. 2: today's date, e.g. Nov 23. */
			__( '%1$s before JumpBlocks, %2$s', 'jumpblocks' ),
			record.title?.rendered || record.title?.raw || record.area,
			new Date().toLocaleDateString( undefined, { month: 'short', day: 'numeric' } ),
		);
		try {
			await apiFetch( { path: '/wp/v2/blocks', method: 'POST', data: { title: saved, content: serialize( old ), status: 'publish', meta: { wp_pattern_sync_status: 'unsynced' } } } );
		} catch {
			saved = '';
		}
	}

	const { replaceBlocks, insertBlocks, selectBlock } = dispatch( blockEditorStore );
	if ( old.length ) {
		replaceBlocks( old.map( ( block ) => block.clientId ), blocks );
	} else {
		insertBlocks( blocks );
	}
	selectBlock( blocks[ 0 ].clientId );

	dispatch( noticesStore ).createSuccessNotice(
		[
			message,
			saved
				? sprintf(
					/* translators: %s: the name of the pattern the old blocks were saved as. */
					__( 'Its old blocks are kept as the pattern “%s”.', 'jumpblocks' ),
					saved,
				)
				: '',
			__( 'Nothing changes on your site until you save.', 'jumpblocks' ),
		]
			.filter( Boolean )
			.join( ' ' ),
		{ type: 'snackbar', actions: [ { label: __( 'Undo', 'jumpblocks' ), onClick: () => dispatch( 'core/editor' ).undo?.() } ] },
	);
};
