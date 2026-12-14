/**
 * `save` and the deprecation every fallback block shares (ADR-139).
 *
 * `fallbackSave( name, withInner )` writes `fallbackHtml()` around the inner blocks.
 *
 * `withFallback( metadata, deprecated )` puts one entry in front of a block's deprecations that accepts
 * **any** saved HTML: none (everything saved before ADR-139), a stale fallback (attributes changed over
 * REST), or one an older generator wrote. Without it each of those would open as "This block contains
 * unexpected or invalid content". The fallback is derived from attributes, so whatever was stored is
 * replaced by the current one on the next save, never trusted.
 *
 * How it works, against core's parser (WordPress 7.1.5, `applyBlockDeprecatedVersions` in
 * `wp-includes/js/dist/blocks.js`): a block that fails validation is offered to **every** deprecation,
 * `isEligible` ignored, and the loop does not stop at the first match. This entry reads the stored HTML
 * into a sourced attribute and saves it back verbatim, so it always validates (given the block's
 * `apiVersion`, below). Its `migrate` runs the first schema migration the block is eligible for, because
 * the version entries after it can no longer validate a block whose HTML is not empty: they save nothing.
 */

import { RawHTML } from '@wordpress/element';
import { InnerBlocks } from '@wordpress/block-editor';

import { fallbackHtml } from './fallback.mjs';

const STORED = 'jbStoredHtml';

/**
 * A block's `save`.
 *
 * @param {string}  name      Block name.
 * @param {boolean} withInner Whether the block has inner blocks.
 * @return {Function} save.
 */
export function fallbackSave( name, withInner = false ) {
	return ( { attributes } ) => {
		const html = fallbackHtml( name, attributes );
		if ( ! withInner ) {
			return html ? <RawHTML>{ html.lead }</RawHTML> : null;
		}
		return (
			<>
				{ html?.lead ? <RawHTML>{ html.lead }</RawHTML> : null }
				<InnerBlocks.Content />
				{ html?.tail ? <RawHTML>{ html.tail }</RawHTML> : null }
			</>
		);
	};
}

/**
 * The block's deprecations, with the catch-all in front.
 *
 * @param {Object} metadata   block.json.
 * @param {Array}  deprecated The block's schema deprecations, newest first.
 * @return {Array} Deprecations.
 */
export function withFallback( metadata, deprecated = [] ) {
	const catchAll = {
		attributes: Object.assign(
			{},
			metadata.attributes,
			...deprecated.map( ( entry ) => entry.attributes ?? {} ),
			{ [ STORED ]: { type: 'string', source: 'html' } },
		),
		supports: metadata.supports,
		// Core builds a deprecation's block type without the block's apiVersion. Below 2, getSaveElement()
		// adds the generated class name to the saved root, which wraps the stored HTML in a <div> and fails.
		apiVersion: metadata.apiVersion,
		save: ( { attributes } ) => ( attributes[ STORED ] ? <RawHTML>{ attributes[ STORED ] }</RawHTML> : null ),
		// Also taken by a block that validates but is due a schema migration: one written with a correct
		// fallback and no schemaVersion (an agent's) passes the current save, and no version entry can
		// validate it any more, so without this its migration would be skipped silently.
		isEligible: ( attributes, innerBlocks, context ) =>
			deprecated.some( ( entry ) => entry.isEligible?.( attributes, innerBlocks, context ) ),
		migrate: ( attributes, innerBlocks ) => {
			const rest = { ...attributes };
			delete rest[ STORED ];
			const version = deprecated.find( ( entry ) => entry.isEligible?.( rest, innerBlocks ) );
			return version?.migrate ? version.migrate( rest, innerBlocks ) : rest;
		},
	};
	return [ catchAll, ...deprecated ];
}
