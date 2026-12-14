/**
 * Assigns and protects a block instance's `uniqueId`.
 *
 * `uniqueId` scopes an instance's generated CSS, so it is content, not a runtime value: it must
 * survive saves, reloads, and re-renders unchanged. A hash of the attributes would be simpler
 * to derive but would change on every edit, invalidating the class name, the generated
 * stylesheet, and every snapshot test.
 *
 * The id is derived deterministically from the block's clientId, so re-running this on the same
 * block yields the same id. Collisions — from copy/paste, pattern insertion, or a duplicated
 * post — are resolved by regenerating for the *later* instance only. The first holder in the
 * document never moves, because moving it would silently restyle a block the user did not touch.
 * Two views of one saved entity (a menu, synced pattern or template part) are not a collision.
 *
 * @see docs/schema/attributes.md §2
 */

import { useEffect } from '@wordpress/element';
import { useRegistry, useSelect } from '@wordpress/data';

import { idProblem, writeAutomatically } from './automaticWrites.mjs';

/**
 * FNV-1a over the seed, rendered base-36 and truncated to six characters.
 *
 * ~2.2 billion values. Collisions are still checked for rather than assumed away — six
 * characters is a readability choice, not a uniqueness guarantee.
 *
 * @param {string} seed Seed string.
 * @return {string} Six lowercase base-36 characters.
 */
export function deriveId( seed ) {
	/* eslint-disable no-bitwise -- FNV-1a is defined in terms of XOR and unsigned shift. */
	let hash = 0x811c9dc5;
	for ( let i = 0; i < seed.length; i++ ) {
		hash ^= seed.charCodeAt( i );
		hash = Math.imul( hash, 0x01000193 ) >>> 0;
	}
	return hash.toString( 36 ).padStart( 6, '0' ).slice( -6 );
	/* eslint-enable no-bitwise */
}

/**
 * @param {Object} args
 * @param {string} args.clientId   Block client id.
 * @param {Object} args.attributes Block attributes.
 */
export function useUniqueId( { clientId, attributes } ) {
	const registry = useRegistry();
	const { uniqueId } = attributes;
	const problem = useSelect( () => idProblem( registry, clientId ), [ registry, clientId ] );

	useEffect( () => {
		if ( ! problem ) {
			return;
		}
		writeAutomatically( registry, clientId, ( current ) => {
			switch ( idProblem( registry, clientId ) ) {
				case 'missing':
					return { uniqueId: deriveId( clientId ) };
				case 'duplicate':
					// Salted, so the new id differs from the one we clashed with.
					return { uniqueId: deriveId( `${ clientId }:${ current.uniqueId }` ) };
			}
			return null;
		} );
	}, [ registry, clientId, problem, uniqueId ] );
}
