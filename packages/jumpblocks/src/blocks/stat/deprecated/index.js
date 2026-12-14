/**
 * Stat+ schema deprecations.
 *
 * v1 → v2 removes Trend (Michael, QA 2026-12-04): a Text+ label with an icon does the same job with
 * more freedom. The editor migrates at parse and the PHP migrator at render, both through
 * `statV1ToV2`; `tests/fixtures/migrations/v1-to-v2.json` holds the two to the same answer.
 *
 * @see packages/jumpblocks/src/blocks/tabs/deprecated/index.js for why every current attribute is kept.
 */

import { InnerBlocks } from '@wordpress/block-editor';

import metadata from '../block.json';
import { statV1ToV2 } from '../../../shared/migrations.mjs';

/** v1 — the trend arrow, its words and its color. Declared so the parser keeps them for the migration to drop. */
const v1 = {
	attributes: {
		...metadata.attributes,
		trend: { type: 'string', enum: [ 'none', 'up', 'down' ], default: 'none' },
		trendText: { type: 'string' },
		trendColor: { type: [ 'string', 'object' ] },
	},
	supports: metadata.supports,
	save: () => <InnerBlocks.Content />,
	isEligible: ( attributes ) =>
		! Number.isInteger( attributes.schemaVersion ) || attributes.schemaVersion < 2,
	migrate: ( attributes ) => ( { ...statV1ToV2( attributes ), schemaVersion: 2 } ),
};

export default [ v1 ];
