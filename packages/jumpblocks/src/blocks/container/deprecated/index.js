/**
 * Container schema deprecations.
 *
 * Core runs `applyBlockDeprecatedVersions()` on every parsed block that declares deprecations,
 * *regardless of whether the block validated* — verified in `wp-includes/js/dist/blocks.js`,
 * WordPress 7.0.2, which only skips an entry when the block is valid AND `isEligible` says no.
 * That is what makes this mechanism usable for a dynamic block: our markup always validates
 * (there is barely any), so `isEligible` alone decides, and it can key off the stored schema
 * version rather than off broken HTML.
 *
 * @see docs/schema/attributes.md §7
 */

import { InnerBlocks } from '@wordpress/block-editor';

import metadata from '../block.json';
import { containerV1ToV2, containerV2ToV3 } from '../../../shared/migrations.mjs';

/*
 * Every current attribute is accepted, not only the ones v1 had. `isEligible` matches any block with
 * no `schemaVersion`, which is also what an agent, an import or hand-written markup produces, and
 * the parser drops an attribute the deprecated schema does not list. Leaving the newer attributes
 * out silently erased them: a client's full-width sections came back as content width the first time
 * the page was opened and saved (2026-11-14). The migrations only fill a new attribute when it is
 * absent, so accepting it here changes nothing for genuine old content.
 */
const v2Attributes = metadata.attributes;

const {
	borderStartEndRadius,
	borderEndStartRadius,
	borderEndEndRadius,
	...v1Attributes
} = v2Attributes;

/**
 * The alignment support these entries need back.
 *
 * `align` was core's attribute, added because `block.json` declared `supports.align`. Removing that
 * support (ADR-021) means the parser no longer knows it exists, so a saved `"align":"full"` would be
 * dropped before any migration could read it. Declaring the support here restores it for exactly as
 * long as it takes to convert.
 */
const ALIGNED = { ...metadata.supports, align: [ 'wide', 'full' ] };

/**
 * v1 — `borderStartStartRadius` was mapped to the `border-radius` shorthand, so one value named
 * for one corner set all four. v2 gives each corner its own attribute and its own longhand.
 */
const v1 = {
	attributes: v1Attributes,
	supports: ALIGNED,
	// Must match the current block's save exactly, or `validateBlock` rejects the deprecated
	// shape and core skips the entry — silently, leaving the content unmigrated.
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) =>
		! Number.isInteger( attributes.schemaVersion ) || attributes.schemaVersion < 2,
	// Chained, so a v1 container lands on v3 in one parse rather than stopping halfway.
	migrate: ( attributes ) => ( {
		...containerV2ToV3( containerV1ToV2( attributes ) ),
		schemaVersion: 3,
	} ),
};

/**
 * v2 — `align` still decided whether a container was wide or full, which made its width depend on
 * the active theme. v3 gives it the same `width` the Row has.
 */
const v2 = {
	attributes: v2Attributes,
	supports: ALIGNED,
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) => 2 === attributes.schemaVersion,
	migrate: ( attributes ) => ( { ...containerV2ToV3( attributes ), schemaVersion: 3 } ),
};

// Newest deprecation first: core walks the list in order and takes the first eligible entry.
export default [ v2, v1 ];
