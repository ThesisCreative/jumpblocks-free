/**
 * The menu item's inspector, as data.
 *
 * Short on purpose. Every design value belongs to the navigation — one rule set for a twelve-item
 * menu rather than twelve — so what is left here is what is genuinely per-item: where it goes and
 * where it shows. How wide its panel is, and who sees it, are JumpBlocks Pro's (ADR-091).
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { ICON_CATEGORIES, ICON_SET } from '../../shared/icon-index.js';
import { pickerCategories, pickerIcons } from '../../shared/IconMark.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { colorSetting, switchSetting, textSetting } from '../../shared/ui.js';

/**
 * The menu item's panel on the settings UI library (Phase 3). The old help lines moved to the
 * docs; the placeholders say what each field is for.
 *
 * @param {Object}  options             Options.
 * @param {boolean} options.hasChildren The item has a submenu (its link is optional).
 * @param {Object}  options.themeColors Our palette.
 * @return {Object[]} Panels.
 */
export function navItemPanels( { hasChildren, themeColors } ) {
	return [
		{
			id: 'link',
			tab: 'layout',
			title: __( 'Link', 'jumpblocks' ),
			controls: [
				textSetting( {
					id: 'url',
					label: __( 'Address', 'jumpblocks' ),
					keywords: 'url link address href destination page',
					long: true,
					type: 'url',
					placeholder: hasChildren ? __( 'Optional: opens the submenu', 'jumpblocks' ) : 'https://',
				} ),
				switchSetting( { id: 'newTab', label: __( 'Open in a new tab', 'jumpblocks' ), keywords: 'new tab window target blank external', when: ( attributes ) => Boolean( attributes.url ) } ),
			],
		},
		{
			id: 'highlight',
			tab: 'layout',
			title: __( 'Highlight+', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'badge', label: __( 'Badge', 'jumpblocks' ), keywords: 'badge pill new sale tag label flag', placeholder: __( 'New', 'jumpblocks' ) } ),
				textSetting( { id: 'description', label: __( 'Description', 'jumpblocks' ), keywords: 'description subtitle summary text line mega menu', long: true, placeholder: __( 'Shown in submenus and the drawer', 'jumpblocks' ) } ),
			],
		},
		{
			id: 'rel',
			tab: 'advanced',
			title: __( 'Link relationship', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'rel', label: __( 'Relationship', 'jumpblocks' ), keywords: 'rel nofollow sponsored ugc noreferrer relationship seo', long: true, placeholder: 'nofollow sponsored', when: ( attributes ) => Boolean( attributes.url ) } ),
			],
		},
		{
			id: 'icon',
			tab: 'styles',
			title: __( 'Icon', 'jumpblocks' ),
			controls: [
				{
					id: 'iconName',
					library: true,
					label: __( 'Icon', 'jumpblocks' ),
					keywords: 'icon symbol glyph svg lucide custom mark',
					render: ( ctx ) => (
						<UI.Row label={ __( 'Icon', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<UI.IconField
								value={ ctx.attributes.iconName }
								onChange={ ( next ) => ctx.setAttributes( { iconName: next || undefined } ) }
								icons={ pickerIcons() }
								categories={ pickerCategories( ICON_CATEGORIES ) }
								set={ ICON_SET }
								state={ ctx.state }
							/>
						</UI.Row>
					),
				},
				colorSetting( { id: 'iconColor', label: __( 'Color', 'jumpblocks' ), keywords: 'icon fill', themeColors, when: ( attributes ) => Boolean( attributes.iconName ) } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}
