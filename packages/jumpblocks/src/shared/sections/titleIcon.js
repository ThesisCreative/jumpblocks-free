/**
 * An icon in a pane's title: Accordion panes and Tab panes (QA 2026-11-20).
 *
 * One icon per pane, before or after the title, drawn in the title's color at the title's size, so
 * it follows the title through Hover and Active without settings of its own. `render.php` of each
 * pane writes the same `<span class="jb-pane-icon">` this draws in the canvas.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { trackSetting } from '../ui.js';
import { ICON_CATEGORIES, ICON_SET } from '../icon-index.js';
import { IconMark, findIcon, pickerCategories, pickerIcons } from '../IconMark.js';

/**
 * An icon row (the library icon field). Shared by the Timeline and the panes.
 *
 * @param {Object}   options       Options.
 * @param {string}   options.id    Attribute.
 * @param {string}   options.label Label.
 * @param {Function} options.when  Show only when.
 * @return {Object} Descriptor.
 */
export const iconSetting = ( { id, label, when } ) => ( {
	id,
	library: true,
	label,
	keywords: 'icon marker symbol',
	when,
	render: ( ctx ) => (
		<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset }>
			<UI.IconField
				label={ label }
				value={ ctx.attributes[ id ] }
				icons={ pickerIcons() }
				categories={ pickerCategories( ICON_CATEGORIES ) }
				set={ ICON_SET }
				state={ ctx.state }
				onChange={ ( next ) => ctx.setAttributes( { [ id ]: next || undefined } ) }
			/>
		</UI.Row>
	),
} );

/**
 * The pane's Title icon section.
 *
 * @return {Object} Section.
 */
export function titleIconSection() {
	return {
		id: 'titleIcon',
		tab: 'styles',
		title: __( 'Title icon', 'jumpblocks' ),
		controls: [
			iconSetting( { id: 'titleIcon', label: __( 'Icon', 'jumpblocks' ) } ),
			trackSetting( {
				id: 'titleIconPosition',
				label: __( 'Position', 'jumpblocks' ),
				keywords: 'icon position before after title',
				defaultValue: 'before',
				options: [
					{ value: 'before', label: __( 'Before', 'jumpblocks' ) },
					{ value: 'after', label: __( 'After', 'jumpblocks' ) },
				],
				write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'after' === value ? 'after' : undefined } ),
				when: ( attributes ) => Boolean( attributes.titleIcon ),
			} ),
		],
	};
}

/**
 * The icon, when the pane has one at this side of its title.
 *
 * @param {Object} props            Props.
 * @param {Object} props.attributes Pane attributes.
 * @param {string} props.at         `before` or `after`.
 * @return {Element|null} The icon.
 */
export function PaneTitleIcon( { attributes, at } ) {
	const side = 'after' === attributes.titleIconPosition ? 'after' : 'before';
	const icon = attributes.titleIcon ? findIcon( attributes.titleIcon ) : null;
	if ( ! icon || side !== at ) {
		return null;
	}
	return (
		<span className="jb-pane-icon" data-at={ side } aria-hidden="true">
			<IconMark body={ icon.body } viewBox={ icon.viewBox } color={ icon.color } />
		</span>
	);
}
