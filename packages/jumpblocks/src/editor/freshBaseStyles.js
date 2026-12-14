/**
 * Reload core's copy of the theme's styles after a Global Styles save (ADR-064).
 *
 * Core fetches the theme's palette once per page load. Saving a color moves it into the design
 * document and clears it from the saved styles, so the editor fell back to that first copy. Core's
 * color panel saves the whole palette, so changing a second color sent the first one's old value
 * back, and the server could not tell it from an edit (WordPress 7.1.5).
 */

import apiFetch from '@wordpress/api-fetch';
import { dispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';

const RECORD = /\/wp\/v2\/global-styles\/\d+(?:[?&]|$)/;

apiFetch.use( async ( options, next ) => {
	const response = await next( options );
	const target = decodeURIComponent( options.path ?? options.url ?? '' );

	if ( 'GET' !== ( options.method ?? 'GET' ).toUpperCase() && RECORD.test( target ) ) {
		dispatch( coreStore ).invalidateResolution( '__experimentalGetCurrentThemeBaseGlobalStyles', [] );
	}

	return response;
} );
