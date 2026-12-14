/**
 * The Pro teaser at the foot of a free block's inspector (ADR-104, R12).
 *
 * **One compact row per block**, naming every Pro section that block would gain, with one link —
 * never a stub per feature and never a disabled control. A Pro feature shown as a greyed-out
 * control reads as a broken free one.
 *
 * The map is what JumpBlocks Pro adds to each block (its `attributes.json`, 2026-11-15). It is
 * written out here rather than read from Pro, because free never loads Pro's files; Pro removes the
 * row outright when it is active.
 */

import { addFilter } from '@wordpress/hooks';
import { __ } from '@wordpress/i18n';

const ANIMATION = __( 'Scroll animation', 'jumpblocks' );
const AUDIENCE = __( 'Audience rules', 'jumpblocks' );

const ANIMATED = [
	'accordion',
	'button',
	'buttons',
	'column',
	'divider',
	'gallery',
	'header',
	'icon',
	'image',
	'list',
	'navigation',
	'posts',
	'row',
	'table',
	'tabs',
	'text',
];

const AUDIENCE_ONLY = [ 'accordion-pane', 'header-drawer', 'list-item', 'tab-pane', 'nav-item' ];

const EXTRAS = {
	'jumpblocks/text': [ __( 'Icon animation', 'jumpblocks' ) ],
	'jumpblocks/list': [ __( 'Item sequence', 'jumpblocks' ) ],
	'jumpblocks/nav-item': [ __( 'Mega menu width', 'jumpblocks' ) ],
};

/**
 * The Pro sections a block would gain, in display order.
 *
 * @param {string} name Block name.
 * @return {string[]} Section names, empty when Pro adds nothing to it.
 */
export function proSectionsFor( name ) {
	const slug = String( name ?? '' ).replace( /^jumpblocks\//, '' );
	const sections = [];
	if ( ANIMATED.includes( slug ) ) {
		sections.push( ANIMATION );
	}
	sections.push( ...( EXTRAS[ name ] ?? [] ) );
	if ( ANIMATED.includes( slug ) || AUDIENCE_ONLY.includes( slug ) ) {
		sections.push( AUDIENCE );
	}
	return sections;
}

addFilter( 'jumpblocks.proTeaser', 'jumpblocks/pro-teaser', ( teaser, name ) => {
	const sections = proSectionsFor( name );
	const url = window.jumpBlocksDesign?.proUrl;
	return sections.length && url ? { sections, url } : teaser;
} );
