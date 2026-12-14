/**
 * Button corners and fonts changed in the Site Editor, on the canvas at once (ADR-142).
 *
 * `BaseLayer` prints the theme's values when the page loads. Core redraws its own blocks as Styles
 * changes, before and after saving, so without this ours would keep the values the page loaded
 * with, and after a save the canvas and the site would differ until a reload.
 */

import { select, subscribe } from '@wordpress/data';
import { isRTL } from '@wordpress/i18n';

import { buttonCorners } from '../shared/buttonCorners.mjs';
import { themeFonts } from '../shared/themeFonts.mjs';

/** What follows the theme: not corners once Shape sets a size, nor a font JumpBlocks sets. */
const CORNERS = false !== window.jumpBlocksDesign?.themeCorners;
const FONTS = window.jumpBlocksDesign?.themeFonts ?? [];

/**
 * The values in Styles now, unsaved edits included.
 *
 * @return {Object|null} CSS values by custom property, or null until core has loaded both records.
 */
function current() {
	const core = select( 'core' );
	const id = core.__experimentalGetCurrentGlobalStylesId?.();
	const user = id && core.getEditedEntityRecord( 'root', 'globalStyles', id );
	const base = core.__experimentalGetCurrentThemeBaseGlobalStyles?.();
	if ( ! user || ! base ) {
		return null;
	}
	const corner = ( record ) => record.styles?.elements?.button?.border?.radius;
	return {
		...( CORNERS ? buttonCorners( corner( base ), corner( user ), isRTL() ) : {} ),
		...themeFonts( base.styles, user.styles, FONTS ),
	};
}

let properties = null;

/**
 * Write them on the canvas. `initial` is a custom property's unset, so the fallback applies.
 */
function apply() {
	for ( const frame of document.querySelectorAll( 'iframe[name="editor-canvas"]' ) ) {
		const root = frame.contentDocument?.documentElement;
		for ( const [ property, value ] of Object.entries( ( root && properties ) || {} ) ) {
			if ( root.style.getPropertyValue( property ) !== value ) {
				root.style.setProperty( property, value );
			}
		}
	}
}

// Styles can be edited only here.
const isSiteEditor = 'site-editor' === window.pagenow || document.body?.classList.contains( 'site-editor-php' );
if ( isSiteEditor && ( CORNERS || FONTS.length ) ) {
	subscribe( () => {
		properties = current() ?? properties;
		apply();
	}, 'core' );
	// The canvas is a new document after a template or a device change. Load does not bubble.
	document.addEventListener( 'load', apply, true );
}
