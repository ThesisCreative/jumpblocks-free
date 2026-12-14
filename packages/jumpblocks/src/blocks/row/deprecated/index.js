/**
 * Row schema deprecations.
 *
 * ## The thing that makes this entry necessary rather than tidy
 *
 * `align` was never one of our attributes — core added it because `block.json` declared
 * `supports.align`. Removing that support (ADR-021) means the editor's parser no longer knows the
 * attribute exists, so a saved `"align":"full"` would be **dropped at parse** and the migration
 * would run against a Row that appears never to have been aligned.
 *
 * Declaring `supports.align` on *this* entry is what puts it back long enough to be read. PHP does
 * not need the same treatment: `WP_Block_Type::prepare_attributes_for_render()` skips validation for
 * undeclared attributes and passes them through verbatim (verified in `class-wp-block-type.php`,
 * WordPress 7.0.2), so the render-time migration sees `align` regardless.
 *
 * Core runs `applyBlockDeprecatedVersions()` on every parsed block that declares deprecations,
 * *regardless of whether the block validated* — so for a dynamic block whose markup always validates,
 * `isEligible` alone decides, and it keys off the stored schema version rather than off broken HTML.
 *
 * @see docs/schema/attributes.md §7
 */

import { InnerBlocks } from '@wordpress/block-editor';

import metadata from '../block.json';
import { rowV1ToV2, rowV2ToV3 } from '../../../shared/migrations.mjs';

/*
 * Every current attribute is accepted, not only the ones v1 had. `isEligible` matches any block with
 * no `schemaVersion`, which is also what an agent, an import or hand-written markup produces, and
 * the parser drops an attribute the deprecated schema does not list. Leaving the newer attributes
 * out silently erased them: a client's full-width sections came back as content width the first time
 * the page was opened and saved (2026-11-14). The migrations only fill a new attribute when it is
 * absent, so accepting it here changes nothing for genuine old content.
 */
const v1Attributes = metadata.attributes;

/**
 * v1 — `align` (from `supports.align`) and `inheritMaxWidth` between them decided how wide a Row
 * was. v2 collapses both into one `width`, so the answer no longer depends on which theme is
 * active.
 */
const v1 = {
	attributes: {
		...v1Attributes,
		// Restored so the parser produces it; the migration is what removes it for good.
		inheritMaxWidth: { type: 'boolean', default: true },
	},
	supports: { ...metadata.supports, align: [ 'wide', 'full' ] },
	// Must match the current block's save exactly, or `validateBlock` rejects the deprecated shape
	// and core skips the entry — silently, leaving the content unmigrated.
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) =>
		! Number.isInteger( attributes.schemaVersion ) || attributes.schemaVersion < 2,
	// Chained, so a v1 Row lands on v3 in one parse rather than stopping halfway — the same shape
	// the container's entry uses for the same reason.
	migrate: ( attributes ) => ( {
		...rowV2ToV3( rowV1ToV2( attributes ) ),
		schemaVersion: 3,
	} ),
};

/**
 * v2 — `borderWidth` set all four sides. v3 gives each its own attribute.
 *
 * `borderWidth` is declared back because the parser drops an attribute the current `block.json`
 * does not list, so it would be gone before the migration could read it.
 */
const v2 = {
	attributes: {
		...metadata.attributes,
		borderWidth: { type: [ 'string', 'object' ] },
	},
	supports: metadata.supports,
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) => 2 === attributes.schemaVersion,
	migrate: ( attributes ) => ( { ...rowV2ToV3( attributes ), schemaVersion: 3 } ),
};

// Newest deprecation first: core walks the list in order and takes the first eligible entry.
export default [ v2, v1 ];
