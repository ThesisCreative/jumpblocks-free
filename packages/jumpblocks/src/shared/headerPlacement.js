/**
 * Hide in bar / Hide in drawer: where a block shows in a header (2026-11-21, ADR-128).
 *
 * Offered only on a block that is inside a `jumpblocks/header`, in the block's own Advanced ›
 * Visibility section, right after the screen-size switches (Michael 2026-12-10: "Hide in bar and Hide
 * in drawer can move to Adv. tab › Visibility"). Before, they were a Layout section, "In the header",
 * beside Push to end.
 *
 * Push to end is gone from the panel: since Menu position (2026-12-10) everything after the menu sits
 * at the bar's end by itself. `pushToEnd` stays declared on the blocks so saved markup keeps
 * validating; nothing reads it.
 *
 * One filter adds the switches to every block that declares the attributes, rather than each block's
 * panels remembering to.
 */

import { __ } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { select } from '@wordpress/data';
import { getBlockType } from '@wordpress/blocks';

import { switchSetting } from './ui.js';

/**
 * Whether a block is inside a header.
 *
 * @param {string} clientId The block.
 * @return {boolean} True inside a `jumpblocks/header`.
 */
const inHeader = ( clientId ) =>
	Boolean( clientId ) && select( 'core/block-editor' ).getBlockParentsByBlockName( clientId, 'jumpblocks/header' ).length > 0;

/**
 * The two switches.
 *
 * @return {Array} Control descriptors.
 */
export const headerPlacementControls = () => [
	switchSetting( {
		id: 'hideInRail',
		label: __( 'Hide in bar', 'jumpblocks' ),
		keywords: 'hide show visibility header rail bar menu drawer only placement',
	} ),
	switchSetting( {
		id: 'hideInDrawer',
		label: __( 'Hide in drawer', 'jumpblocks' ),
		keywords: 'hide show visibility header drawer tray slide out menu rail only placement',
	} ),
];

addFilter( 'jumpblocks.panelSections', 'jumpblocks/header-placement', ( sections, name, clientId ) => {
	if ( ! getBlockType( name )?.attributes?.hideInRail || ! inHeader( clientId ) ) {
		return sections;
	}
	if ( ! sections.some( ( section ) => 'visibility' === section?.id ) ) {
		return [ ...sections, { id: 'visibility', tab: 'advanced', title: __( 'Visibility', 'jumpblocks' ), controls: headerPlacementControls() } ];
	}
	return sections.map( ( section ) => {
		if ( 'visibility' !== section?.id ) {
			return section;
		}
		// After the screen-size switches; Pro's audience rules and motion keep their place after these.
		const at = section.controls.findIndex( ( control ) => 'hideOnMobile' === control.id ) + 1 || section.controls.length;
		return { ...section, controls: [ ...section.controls.slice( 0, at ), ...headerPlacementControls(), ...section.controls.slice( at ) ] };
	} );
} );
