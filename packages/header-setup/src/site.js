/**
 * The site's published pages and saved menus, for the wizard's questions. Both shells use it
 * (ADR-129 §5).
 */

import { useEffect, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';

/**
 * Load the site's pages (`{ id, title, slug, parent }`) and `wp_navigation` menus
 * (`{ id, title, labels }`, `labels` being the top-level link words for the width estimate).
 *
 * @return {{pages: Array, menus: Array, loaded: boolean}} What the site has.
 */
export function useSiteData() {
	const [ site, setSite ] = useState( { pages: [], menus: [], loaded: false } );
	useEffect( () => {
		Promise.all( [
			/*
			 * Every page: `-1` has apiFetch follow the pagination. By ID, then sorted here, because
			 * most pages share one `menu_order`, and MySQL may order ties differently on each request,
			 * which would repeat some pages and drop others.
			 */
			apiFetch( { path: '/wp/v2/pages?per_page=-1&status=publish&orderby=id&order=asc&_fields=id,title,slug,parent,menu_order' } ).then( ( pages ) =>
				pages.sort( ( a, b ) => a.menu_order - b.menu_order ),
			),
			apiFetch( { path: '/wp/v2/navigation?per_page=100&_fields=id,title,content&context=edit' } ).catch( () => [] ),
		] )
			.then( ( [ pages, menus ] ) =>
				setSite( {
					pages: pages.map( ( p ) => ( { id: p.id, title: decodeEntities( p.title?.rendered ?? '' ), slug: p.slug, parent: p.parent } ) ),
					menus: menus.map( ( m ) => ( {
						id: m.id,
						title: decodeEntities( m.title?.rendered || m.title?.raw || __( '(untitled menu)', 'jumpblocks' ) ),
						labels: [ ...( m.content?.raw ?? '' ).matchAll( /"label":"([^"]+)"/g ) ].map( ( x ) => x[ 1 ] ),
					} ) ),
					loaded: true,
				} ),
			)
			.catch( () => setSite( { pages: [], menus: [], loaded: true } ) );
	}, [] );
	return site;
}
