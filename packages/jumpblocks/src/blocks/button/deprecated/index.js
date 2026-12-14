/**
 * Button schema deprecations.
 *
 * See `../../container/deprecated/index.js` for why core's deprecation mechanism reaches a
 * dynamic block at all.
 *
 * @see docs/schema/attributes.md §7
 */

import metadata from '../block.json';
import { buttonV1ToV2, buttonV2ToV3, buttonV3ToV4, buttonV4ToV5, buttonV5ToV6 } from '../../../shared/migrations.mjs';

/**
 * Every older shape stored `transition` as text ("200ms"); v5 stores a number of ms. A deprecation
 * has to read the shape it is migrating, so each lists `transition` as text.
 */
const TEXT_TRANSITION = { transition: { type: 'string' } };

/*
 * Every current attribute is accepted, not only the ones v1 had. `isEligible` matches any block with
 * no `schemaVersion`, which is also what an agent, an import or hand-written markup produces, and
 * the parser drops an attribute the deprecated schema does not list — so a versionless button lost
 * its end padding and three corners (found 2026-11-14 with the Row's `width`). The migration only
 * fills a side or corner that is absent, so genuine v1 content is unchanged.
 */
const v1Attributes = { ...metadata.attributes, ...TEXT_TRANSITION };

/**
 * v1 — `paddingBlockStart` emitted both block sides, `paddingInlineStart` both inline sides, and
 * `borderStartStartRadius` all four corners. v2 gives every side and corner its own attribute.
 * Symmetric padding and a single radius remain the default a designer meets, but as the link
 * toggle in `BoxSpacingControl` rather than as a name that describes less than it does.
 */
const v1 = {
	attributes: v1Attributes,
	supports: metadata.supports,
	// Must match the current block's save exactly, or core skips the entry silently.
	save: () => null,
	isEligible: ( attributes ) =>
		! Number.isInteger( attributes.schemaVersion ) || attributes.schemaVersion < 2,
	// Chained to the current version rather than stopping at 2: core runs one `migrate` per parse,
	// so a v1 button left at 2 would keep `presetColor` until something else re-saved it.
	migrate: ( attributes ) => ( {
		...buttonV5ToV6( buttonV4ToV5( buttonV3ToV4( buttonV2ToV3( buttonV1ToV2( attributes ) ) ) ) ),
		schemaVersion: 6,
	} ),
};

/**
 * v2 — carried `presetColor`, which recorded the palette color a preset was drawn in.
 *
 * It never reached the page. Its jobs were tinting the preset tiles and deciding what a re-apply
 * would write, both of which belong to *choosing* a preset rather than to the button afterwards —
 * and storing it let the panel contradict itself, naming a color while the rendered button used
 * another. The tiles now draw in the site's own button color from the Styles hub, so there is one
 * place a button's color lives.
 *
 * The v2 attribute list is this build's plus `presetColor`, because a deprecation has to describe
 * the shape it is reading, and that shape no longer exists in `block.json`.
 */
const v2 = {
	attributes: {
		...metadata.attributes,
		...TEXT_TRANSITION,
		presetColor: { type: 'string' },
	},
	supports: metadata.supports,
	save: () => null,
	isEligible: ( attributes ) =>
		Number.isInteger( attributes.schemaVersion ) && attributes.schemaVersion < 3,
	migrate: ( attributes ) => ( {
		...buttonV5ToV6( buttonV4ToV5( buttonV3ToV4( buttonV2ToV3( attributes ) ) ) ),
		schemaVersion: 6,
	} ),
};

// Newest first: core walks the list in order and takes the first entry that parses and is
// eligible, so an older, looser shape placed first would swallow content the newer one owns.
/**
 * v3 — the `soft` preset, and a `preset` that seeded values rather than naming a mode. ADR-024.
 *
 * Only the name changes here. The values a v3 button holds stay exactly as they are: they are real
 * attributes, they still win over the site's preset, and no migration can tell one a designer chose
 * from one the old preset wrote. Guessing would delete work.
 */
const v3 = {
	attributes: { ...metadata.attributes, ...TEXT_TRANSITION },
	supports: metadata.supports,
	save: () => null,
	isEligible: ( attributes ) =>
		Number.isInteger( attributes.schemaVersion ) && attributes.schemaVersion < 4,
	migrate: ( attributes ) => ( { ...buttonV5ToV6( buttonV4ToV5( buttonV3ToV4( attributes ) ) ), schemaVersion: 6 } ),
};

/**
 * v4 — `transition` was text ("200ms"); v5 stores a number of ms (BRIEF-ROUND-DECISIONS §2), so the
 * panel's Duration control reads and writes it directly. Same duration on the page.
 */
const v4 = {
	attributes: { ...metadata.attributes, ...TEXT_TRANSITION },
	supports: metadata.supports,
	save: () => null,
	isEligible: ( attributes ) =>
		Number.isInteger( attributes.schemaVersion ) && attributes.schemaVersion < 5,
	migrate: ( attributes ) => ( { ...buttonV5ToV6( buttonV4ToV5( attributes ) ), schemaVersion: 6 } ),
};

// Newest first: core takes the first entry that parses and is eligible, so an older, looser shape
// placed first would swallow content the newer one owns.
/**
 * v5 — the Focus state stored its own values. Keyboard focus now looks like hover, plus the ring
 * (Michael, 2026-11-19), so a focus value moves to Hover where Hover has none.
 */
const v5 = {
	attributes: metadata.attributes,
	supports: metadata.supports,
	save: () => null,
	isEligible: ( attributes ) =>
		Number.isInteger( attributes.schemaVersion ) && attributes.schemaVersion < 6,
	migrate: ( attributes ) => ( { ...buttonV5ToV6( attributes ), schemaVersion: 6 } ),
};

export default [ v5, v4, v3, v2, v1 ];
