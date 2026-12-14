/**
 * Warn when the editor drops a JumpBlocks setting it does not recognize (ADR-114 step 1.4).
 *
 * WordPress keeps only the attributes a block declares. Markup written by hand, pasted, or saved over
 * REST with a misspelled setting (`min_height` for `minHeight`) loads without complaint, the setting does
 * nothing, and the next save removes it. Nothing told anyone. This says so, once, as an editor notice.
 *
 * Core's parser runs `blocks.getBlockAttributes` with the attributes it kept and the raw ones it read
 * (WordPress 7.1.5, `wp-includes/js/dist/blocks.js`), on load, on paste and on leaving the code editor.
 * A raw key counts as known when the block declares it now **or in any deprecation**, so old content that
 * a migration still reads is not flagged. Warning only: nothing is blocked or changed.
 *
 * Value checks (types, tokens, shapes) stay with the validator (`validator.mjs`), which runs on REST saves
 * and in the abilities; this catches the one failure the editor itself causes, a setting it silently drops.
 */

import { addFilter } from '@wordpress/hooks';
import { dispatch } from '@wordpress/data';
import { getBlockType } from '@wordpress/blocks';
import { __, _n, sprintf } from '@wordpress/i18n';

const NOTICE_ID = 'jumpblocks-ignored-settings';
const SHOWN = 3;

/**
 * Every attribute name a block knows: declared now, or by one of its deprecations.
 *
 * @param {string} name Block name.
 * @return {Set<string>|null} Known names, or null when the block is not registered.
 */
export function knownAttributes( name ) {
	const type = getBlockType( name );
	if ( ! type ) {
		return null;
	}
	const known = new Set( Object.keys( type.attributes ?? {} ) );
	for ( const old of type.deprecated ?? [] ) {
		Object.keys( old.attributes ?? {} ).forEach( ( key ) => known.add( key ) );
	}
	// Set by the editor itself on every block; never declared in block.json.
	[ 'lock', 'metadata', 'className', 'style' ].forEach( ( key ) => known.add( key ) );
	return known;
}

/**
 * The raw attribute names a block's declaration does not cover.
 *
 * @param {string} name Block name.
 * @param {Object} raw  Attributes as written in the block comment.
 * @return {string[]} Unknown names.
 */
export function unknownAttributes( name, raw ) {
	if ( ! name?.startsWith( 'jumpblocks/' ) || ! raw || 'object' !== typeof raw ) {
		return [];
	}
	const known = knownAttributes( name );
	return known ? Object.keys( raw ).filter( ( key ) => ! known.has( key ) ) : [];
}

/**
 * The notice text for a set of `Block “attribute”` items.
 *
 * @param {string[]} items Labels, in the order found.
 * @return {string} Message.
 */
export function message( items ) {
	const listed = items.slice( 0, SHOWN ).join( ', ' );
	const more =
		items.length > SHOWN
			? ' ' + sprintf( /* translators: %d: number of further settings. */ __( 'and %d more', 'jumpblocks' ), items.length - SHOWN )
			: '';
	return sprintf(
		/* translators: 1: number of settings, 2: list of block and setting names. */
		_n(
			'JumpBlocks doesn’t recognize %1$d setting on this page, so it has no effect and will be removed when you save: %2$s.',
			'JumpBlocks doesn’t recognize %1$d settings on this page, so they have no effect and will be removed when you save: %2$s.',
			items.length,
			'jumpblocks',
		),
		items.length,
		listed + more,
	);
}

const found = new Map();
let timer = null;

function report() {
	timer = null;
	if ( found.size ) {
		dispatch( 'core/notices' ).createWarningNotice( message( [ ...found.values() ] ), { id: NOTICE_ID, isDismissible: true } );
	}
}

if ( ! window.jumpBlocksIgnoredSettings ) {
	window.jumpBlocksIgnoredSettings = true;
	addFilter( 'blocks.getBlockAttributes', 'jumpblocks/ignored-settings', ( attributes, blockType, innerHTML, raw ) => {
		const name = blockType?.name;
		for ( const key of unknownAttributes( name, raw ) ) {
			const label = `${ getBlockType( name )?.title ?? name } “${ key }”`;
			found.set( `${ name }.${ key }`, label );
		}
		if ( found.size && ! timer ) {
			timer = setTimeout( report, 500 );
		}
		return attributes;
	} );
}
