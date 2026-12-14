/**
 * Stamps the schema version a block's stored attributes were written at.
 *
 * **Why the version is written explicitly rather than declared as a `default`.**
 *
 * Core's serializer omits any attribute equal to its declared default — verified in
 * `wp-includes/js/dist/blocks.js`, `getCommentAttributes()`, WordPress 7.0.2. So a block declaring
 * `schemaVersion: { default: 2 }` saves *no* schemaVersion at all, and its block comment is
 * byte-identical to one written at v1. The version would vanish at exactly the moment it is
 * current, which is the moment a migration has to be able to rule itself out.
 *
 * The consequence is not theoretical. `deprecated.isEligible` sees the raw parsed attributes, so
 * with a default in place it could never distinguish v1 content from v2 content, and would
 * re-run the v1 → v2 migration on every parse forever. That migration fans one corner's radius
 * onto the other three — so a designer who deliberately unlinked their corners would find them
 * silently re-linked on reload. An editor that quietly undoes a choice is Principle 5's failure
 * mode, reached through the serializer rather than through a stylesheet.
 *
 * So: no `default` on `schemaVersion` anywhere, and this hook writes the current value on insert.
 * A version that disappears when it equals the current version is not a version.
 *
 * @see docs/schema/attributes.md §7
 */

import { useEffect } from '@wordpress/element';
import { useRegistry } from '@wordpress/data';
import { useBlockEditContext } from '@wordpress/block-editor';

import { writeAutomatically } from './automaticWrites.mjs';

// Never lower a version. Content written by a newer build than this one is left alone for the same
// reason `Migrator::apply()` refuses to downgrade it: stamping our own version over it would claim a
// shape we did not write and cannot produce.
const isCurrent = ( stored, version ) => Number.isInteger( stored ) && stored >= version;

/**
 * @param {Object} args
 * @param {number} args.version    Schema version this build writes.
 * @param {Object} args.attributes Block attributes.
 */
export function useSchemaVersion( { version, attributes } ) {
	const registry = useRegistry();
	const { clientId } = useBlockEditContext();
	const stored = attributes.schemaVersion;

	useEffect( () => {
		if ( ! isCurrent( stored, version ) ) {
			writeAutomatically( registry, clientId, ( { schemaVersion } ) =>
				isCurrent( schemaVersion, version ) ? null : { schemaVersion: version },
			);
		}
	}, [ registry, clientId, stored, version ] );
}
