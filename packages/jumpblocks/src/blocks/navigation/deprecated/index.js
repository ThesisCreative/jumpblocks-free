/**
 * Navigation schema deprecations.
 *
 * Core runs `applyBlockDeprecatedVersions()` on every parsed block that declares deprecations,
 * regardless of whether the block validated — so for a dynamic block, whose markup is barely there
 * and always validates, `isEligible` alone decides. It keys off the stored schema version rather
 * than off broken HTML.
 *
 * The editor migrates at parse and `Styles\Migrator` migrates at render. Both run
 * `navigationV1ToV2`, and `tests/fixtures/migrations/v1-to-v2.json` is what makes a disagreement
 * between them a failing test rather than a page that does not match its canvas.
 *
 * @see docs/schema/attributes.md §7
 */

import { InnerBlocks } from '@wordpress/block-editor';

import metadata from '../block.json';
import { navigationV1ToV2 } from '../../../shared/migrations.mjs';

const v1Attributes = metadata.attributes;

const SIZE = { type: [ 'string', 'object' ] };

/**
 * v1 — `panelPadding`, `panelRadius`, `itemRadius` and `panelBorderWidth` each set every side or
 * corner at once. v2 gives each its own attribute and its own longhand.
 */
/*
 * Every current attribute is accepted, not only the ones v1 had. `isEligible` matches any block with
 * no `schemaVersion`, which is also what an agent, an import or hand-written markup produces, and
 * the parser drops an attribute the deprecated schema does not list. Leaving the newer attributes
 * out silently erased them: a client's full-width sections came back as content width the first time
 * the page was opened and saved (2026-11-14). The migrations only fill a new attribute when it is
 * absent, so accepting it here changes nothing for genuine old content.
 */
const v1 = {
	attributes: {
		...v1Attributes,
		panelPadding: SIZE,
		panelRadius: SIZE,
		itemRadius: SIZE,
		panelBorderWidth: SIZE,
	},
	supports: metadata.supports,
	// Must match the current block's save exactly, or `validateBlock` rejects the deprecated shape
	// and core skips the entry — silently, leaving the content unmigrated.
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) =>
		! Number.isInteger( attributes.schemaVersion ) || attributes.schemaVersion < 2,
	migrate: ( attributes ) => ( { ...navigationV1ToV2( attributes ), schemaVersion: 2 } ),
};

export default [ v1 ];
