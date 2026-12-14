/**
 * Push an unsaved palette into the editor canvas.
 *
 * This is where the token architecture pays off. Because every block resolves color through
 * `var(--jb--color--*)` on `:root`, previewing a change is one custom-property write — no
 * re-render, no state threaded into blocks, no preview mode. Blocks do not know this is
 * happening.
 *
 * It has to reach the canvas *iframe*, not the admin document: since WordPress 6.3 the post
 * editor renders content in an iframe, so styling `document.documentElement` would recolor the
 * sidebar and leave the actual content untouched — which is the exact "editor lies" failure
 * Principle 5 exists to prevent. Both are handled, because the canvas is only iframed in some
 * contexts.
 */

import { useEffect } from '@wordpress/element';
import { TOKEN_GROUPS } from '@jumpblocks/controls';

import { linkDeclarations } from './linkDeclarations.js';

const STYLE_ID = 'jumpblocks-palette-preview';

/**
 * Every document the editor canvas might live in.
 *
 * @return {Document[]} Documents to style.
 */
function canvasDocuments() {
	const documents = [ document ];

	for ( const frame of document.querySelectorAll( 'iframe[name="editor-canvas"]' ) ) {
		try {
			if ( frame.contentDocument ) {
				documents.push( frame.contentDocument );
			}
		} catch {
			// Cross-origin frames are not ours to style. Nothing to do, and nothing to report.
		}
	}

	return documents;
}

/**
 * Mirror a resolved palette onto the editor canvas as custom properties.
 *
 * @param {Object<string, string>} resolved Slug → color.
 * @param {boolean}                enabled  Whether to apply the preview.
 * @param {Object}                 [links]  Site-wide link defaults.
 */
export function useLivePreview( resolved, enabled = true, links ) {
	useEffect( () => {
		if ( ! enabled || ! resolved ) {
			return undefined;
		}

		const palette = Object.entries( resolved )
			.map( ( [ slug, value ] ) => `${ TOKEN_GROUPS.color }${ slug }:${ value };` )
			.join( '' );

		// Link defaults are site-wide, so they preview through the same `--jb--*` properties the
		// server emits on `:root`. Without this the Links panel would be the one section of the
		// sidebar that showed no effect until save — which is the mismatch Principle 5 forbids,
		// and it would look like the setting did not work.
		const declarations = palette + linkDeclarations( links );

		const css = `:root{${ declarations }}`;
		const applied = [];

		for ( const doc of canvasDocuments() ) {
			let style = doc.getElementById( STYLE_ID );
			if ( ! style ) {
				style = doc.createElement( 'style' );
				style.id = STYLE_ID;
				doc.head.appendChild( style );
			}
			style.textContent = css;
			applied.push( style );
		}

		return () => {
			// Remove rather than blank: leaving an empty override element behind would make the
			// next mount think a preview is already installed.
			for ( const style of applied ) {
				style.remove();
			}
		};
	}, [ resolved, enabled, links ] );
}
