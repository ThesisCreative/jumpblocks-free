/**
 * The Styles page's section order and groups (STYLES-PAGE-SPEC §1.1, ADR-109).
 *
 * One list drives the rail, the canvas and its 01–12 numbering, so the three never disagree. A
 * section the registry has but this list does not name (a third-party one) goes at the end of
 * Elements rather than disappearing.
 */

import { __ } from '@wordpress/i18n';

export const GROUPS = [
	{
		id: 'foundations',
		label: __( 'Foundations', 'jumpblocks' ),
		sections: [ 'palette', 'gradients', 'typography', 'spacing', 'widths', 'shape' ],
	},
	{
		id: 'elements',
		label: __( 'Elements', 'jumpblocks' ),
		sections: [ 'links', 'buttons', 'icons', 'content', 'focus' ],
	},
	{
		id: 'behavior',
		label: __( 'Behavior', 'jumpblocks' ),
		sections: [ 'motion' ],
	},
];

/**
 * The registry, grouped and ordered as the page shows it. Only sections the registry actually has
 * appear, so a section that is not built yet (or not active) leaves no gap.
 *
 * @param {Object[]} registry Registered sections.
 * @return {Object[]} `{ id, label, sections: [ section… ] }`, with empty groups dropped.
 */
export function groupRegistry( registry ) {
	const byId = Object.fromEntries( registry.map( ( section ) => [ section.id, section ] ) );
	const named = new Set( GROUPS.flatMap( ( group ) => group.sections ) );
	const extra = registry.filter( ( section ) => ! named.has( section.id ) );

	return GROUPS.map( ( group ) => ( {
		...group,
		sections: [
			...group.sections.map( ( id ) => byId[ id ] ).filter( Boolean ),
			...( 'elements' === group.id ? extra : [] ),
		],
	} ) ).filter( ( group ) => group.sections.length );
}

/**
 * The page's sections in canvas order, flattened.
 *
 * @param {Object[]} registry Registered sections.
 * @return {Object[]} Sections.
 */
export function orderedSections( registry ) {
	return groupRegistry( registry ).flatMap( ( group ) => group.sections );
}
