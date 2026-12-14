/**
 * Gallery schema deprecations.
 *
 * Core runs `applyBlockDeprecatedVersions()` on every parsed block that declares deprecations, and
 * for a dynamic block `isEligible` alone decides. It keys off the stored schema version.
 *
 * The editor migrates at parse and the PHP migrator at render, both through `galleryV1ToV2`
 * (seconds to milliseconds); `tests/fixtures/migrations/v1-to-v2.json` holds them to one answer.
 */

import metadata from './block.json';
import { galleryV1ToV2 } from '../../shared/migrations.mjs';

/**
 * v1 — `autoplayInterval` in seconds. Every current attribute is accepted (an unversioned block is
 * also what an agent or an import writes), and the step leaves a value already in ms alone.
 */
const v1 = {
	attributes: metadata.attributes,
	supports: metadata.supports,
	save: () => null,
	isEligible: ( attributes ) => ! Number.isInteger( attributes.schemaVersion ) || attributes.schemaVersion < 2,
	migrate: ( attributes ) => ( { ...galleryV1ToV2( attributes ), schemaVersion: 2 } ),
};

export default [ v1 ];
