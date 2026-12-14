/**
 * Accordion schema deprecations.
 *
 * Core runs `applyBlockDeprecatedVersions()` on every parsed block that declares deprecations, and
 * for a dynamic block — whose markup is barely there and always validates — `isEligible` alone
 * decides. It keys off the stored schema version rather than off broken HTML.
 *
 * The editor migrates at parse and the PHP migrator migrates at render, both through `accordionV1ToV2`.
 * `tests/fixtures/migrations/v1-to-v2.json` is what makes a disagreement between them a failing
 * test rather than a page that does not match its canvas.
 *
 * @see docs/schema/attributes.md §7
 */

import { InnerBlocks } from '@wordpress/block-editor';

import metadata from '../block.json';
import { accordionV1ToV2, accordionV2ToV3 } from '../../../shared/migrations.mjs';

/*
 * Every current attribute is accepted, not only the ones v1 had. `isEligible` matches any block with
 * no `schemaVersion`, which is also what an agent, an import or hand-written markup produces, and
 * the parser drops an attribute the deprecated schema does not list. Leaving the newer attributes
 * out silently erased them: a client's full-width sections came back as content width the first time
 * the page was opened and saved (2026-11-14). The migrations only fill a new attribute when it is
 * absent, so accepting it here changes nothing for genuine old content.
 */
const kept = metadata.attributes;

const SIZE = { type: [ 'string', 'object' ] };

/**
 * v1 — `titleBorderWidth`, `contentBorderWidth` each set every side or corner at once. v2 gives each its own attribute.
 *
 * The old names are declared here because the parser drops an attribute the *current* block.json
 * does not list, so they would be gone before any migration could read them.
 */
const v1 = {
	attributes: {
		...kept,
		titleBorderWidth: SIZE,
		contentBorderWidth: SIZE,
	},
	supports: metadata.supports,
	// Must match the current block's save exactly, or `validateBlock` rejects the deprecated shape
	// and core skips the entry — silently, leaving the content unmigrated.
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) =>
		! Number.isInteger( attributes.schemaVersion ) || attributes.schemaVersion < 2,
	migrate: ( attributes ) => ( { ...accordionV2ToV3( accordionV1ToV2( attributes ) ), schemaVersion: 3 } ),
};

/** v2 — a title's Focus colors, which become its Opened colors (QA 2026-11-20). */
const v2 = {
	attributes: kept,
	supports: metadata.supports,
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) => 2 === attributes.schemaVersion,
	migrate: ( attributes ) => ( { ...accordionV2ToV3( attributes ), schemaVersion: 3 } ),
};

export default [ v2, v1 ];
