/**
 * One menu item — a link, or a disclosure whose panel holds menu items, or any block with JumpBlocks Pro.
 *
 * ## Editing happens in place, not in a sidebar
 *
 * The label is a `RichText` on the item itself, so typing a menu is typing a menu. The destination
 * is core's `LinkControl` in a toolbar popover, which is where every other WordPress link lives —
 * a designer who has linked a paragraph has already learned this control, and it brings post
 * search, "create a new page", and the new-tab handling with it.
 *
 * ## The panel is opt-in, and it is what makes this block worth having
 *
 * Adding anything under an item turns it into a disclosure. `core/navigation-link` accepts only
 * more navigation links; this accepts any block, which is the difference between a submenu and a
 * mega menu and the reason this block exists at all.
 *
 * The canvas shows the panel open while the item is selected, and closed otherwise. A panel that
 * is always open makes a five-item menu unreadable; one that is never open cannot be edited.
 */

import { createBlock, registerBlockType } from '@wordpress/blocks';
import { applyFilters } from '@wordpress/hooks';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	RichText,
	store as blockEditorStore,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { Popover, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { addSubmenu, link as linkIcon, starFilled } from '@wordpress/icons';

import { IconPicker, InspectorShell, LinkControl, toCss } from '@jumpblocks/controls';

import metadata from './block.json';
import { navItemPanels } from './panels.js';
import { ICON_CATEGORIES, ICON_SET } from '../../shared/icon-index.js';

/**
 * The first tab is named for what it holds, under ADR-074.
 *
 * This block has no Styles tab at all — the parent Navigation owns every design value, which is the
 * whole argument of `panels.js` — so its first tab is an address, a target and a submenu width.
 * Calling that "Layout" names the tab after something it does not contain, and a designer opening a
 * menu item is looking for the link.
 *
 * `styles` stays in the list although nothing declares it: `InspectorShell` filters tabs down to the
 * ones a block actually has, so naming it here costs nothing and keeps the override a relabeling
 * rather than a second place that decides which tabs exist.
 */
const NAV_ITEM_TABS = [
	{ id: 'layout', label: __( 'Link', 'jumpblocks' ), icon: 'tabLink' },
	{ id: 'styles', label: __( 'Styles', 'jumpblocks' ) },
	{ id: 'advanced', label: __( 'Advanced', 'jumpblocks' ), short: __( 'Adv.', 'jumpblocks' ) },
];
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { IconMark, findIcon, pickerCategories, pickerIcons } from '../../shared/IconMark.js';
import { brandedCore } from '../../shared/icons.js';

const SCHEMA_VERSION = 1;

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @param {boolean}  props.isSelected    Whether this block is selected.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId, isSelected } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const [ linkOpen, setLinkOpen ] = useState( false );

	/*
	 * `hasChildren` decides whether this item is a link or a disclosure, and it is read from the
	 * editor's own block tree rather than from a `hasPanel` attribute the author toggles.
	 *
	 * The attribute version was written first and was wrong in a way worth recording: it let the
	 * two disagree. An item with `hasPanel: true` and nothing under it rendered a disclosure
	 * controlling an empty panel — a button that does nothing, announced to a screen reader as
	 * expandable. `render.php` asks the same question of the rendered children, so both contexts
	 * answer from the same fact instead of from a stored intention.
	 */
	const { hasChildren, allItems, isAncestorSelected } = useSelect(
		( select ) => {
			const { getBlocks, hasSelectedInnerBlock } = select( blockEditorStore );
			const children = getBlocks( clientId );
			return {
				hasChildren: children.length > 0,
				/*
				 * Which element the panel is, asked the same way `render.php` asks it: all menu
				 * items means a `<ul>`, anything else means a `<div>`. A `<li>` inside a `<div>`
				 * and a Row inside a `<ul>` are both invalid, and invalid list markup is the kind
				 * assistive technology reports wrongly rather than ignores.
				 */
				allItems: children.every( ( child ) => 'jumpblocks/nav-item' === child.name ),
				isAncestorSelected: hasSelectedInnerBlock( clientId, true ),
			};
		},
		[ clientId ],
	);

	const { insertBlock } = useDispatch( blockEditorStore );

	/*
	 * A panel in the canvas opens two ways, and it used to open only one.
	 *
	 * Selection was the whole mechanism: a panel was visible while its item or something inside it
	 * was selected, and shut the moment you clicked away. That is right for editing and useless for
	 * *looking* — a designer checking how a drawer reads at 390px cannot open a submenu and leave it
	 * open, and cannot close one to see the resting state either.
	 *
	 * So the caret is now a real control and selection still forces the panel open. Pinning it open
	 * survives clicking elsewhere; selecting inside a pinned-shut panel opens it anyway, because a
	 * cursor in an invisible block is the failure the header's tray guards against for the same
	 * reason.
	 */
	/*
	 * Three states, not two, and the middle one is the default.
	 *
	 * `null` means "follow selection", which is the behavior this had before the caret existed and
	 * is right until somebody expresses a preference. `true` and `false` are that preference, and
	 * they beat the item's own selection — because clicking the caret *also* selects the item, so a
	 * two-state pin could open a panel and then never close it: the first click opened it, the
	 * second set the pin to false, and `isSelected` forced it straight back open. Measured exactly
	 * that way.
	 *
	 * What no preference beats is something *inside* being selected. A pinned-shut panel holding the
	 * block you just picked in List View would put a cursor somewhere invisible, which is the failure
	 * the header's tray guards against for the same reason.
	 */
	const [ pinned, setPinned ] = useState( null );
	const open = isAncestorSelected || ( null === pinned ? isSelected : pinned );

	const themeColors = usePaletteColors();
	const icon = findIcon( attributes.iconName );

	const blockProps = useBlockProps( {
		className: [
			'jb-nav__item',
			hasChildren ? 'has-panel' : '',
			attributes.description ? 'has-description' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		// The page sets this through the item's instance rule; the canvas sets it inline.
		style: attributes.iconColor ? { '--jb-nav-icon-color': toCss( attributes.iconColor ) } : undefined,
	} );

	const innerBlocksProps = useInnerBlocksProps(
		{
			className: allItems ? 'jb-nav__panel jb-nav__submenu' : 'jb-nav__panel',
			// `hidden` rather than not rendering: the children stay mounted, so the editor's
			// selection, undo history and inserter keep working while the panel is shut.
			hidden: ! open,
		},
		{
			/*
			 * Free: a dropdown of menu items. JumpBlocks Pro widens this to any block, which is a mega
			 * panel (ADR-151). Editor only: saved panels keep rendering and stay editable without Pro,
			 * and the block's schema does not change.
			 */
			allowedBlocks: applyFilters( 'jumpblocks.navItem.panelBlocks', [ 'jumpblocks/nav-item' ] ),
			templateLock: false,
			renderAppender: InnerBlocks.ButtonBlockAppender,
		},
	);

	const Panel = allItems ? 'ul' : 'div';

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						className="jb-toolbar-button jb-tb-button"
						icon={ addSubmenu }
						label={
							hasChildren
								? __( 'Add to submenu', 'jumpblocks' )
								: __( 'Add a submenu', 'jumpblocks' )
						}
						showTooltip
						onClick={ () =>
							insertBlock(
								createBlock( 'jumpblocks/nav-item', { label: '' } ),
								undefined,
								clientId,
								true,
							)
						}
					/>
					<IconPicker
						value={ attributes.iconName }
						onChange={ ( next ) => setAttributes( { iconName: next || undefined } ) }
						icons={ pickerIcons() }
						categories={ pickerCategories( ICON_CATEGORIES ) }
						set={ ICON_SET }
						label={ __( 'Icon', 'jumpblocks' ) }
						placement="bottom-start"
						renderToggle={ ( { isOpen, onToggle } ) => (
							<ToolbarButton
								className="jb-toolbar-button jb-tb-button"
								icon={ starFilled }
								label={ __( 'Icon', 'jumpblocks' ) }
								showTooltip
								onClick={ onToggle }
								aria-expanded={ isOpen }
								aria-haspopup="dialog"
							/>
						) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					{ /* Link last (ADR-157). Not the kit's ToolbarLink: that drops `kind`, `id` and the title-as-label below. */ }
					<ToolbarButton
						className="jb-toolbar-button jb-tb-button"
						icon={ linkIcon }
						label={ __( 'Link', 'jumpblocks' ) }
						showTooltip
						onClick={ () => setLinkOpen( ( was ) => ! was ) }
					/>
				</ToolbarGroup>
			</BlockControls>

			<InspectorControls>
				<InspectorShell
					// The header names the block from it (breadcrumb, icon, title).
					clientId={ clientId }
					attributes={ attributes }
					setAttributes={ setAttributes }
					panels={ navItemPanels( { hasChildren, themeColors } ) }
					tabs={ NAV_ITEM_TABS }
				/>
			</InspectorControls>

			<li { ...blockProps }>
				{ /*
				 * The icon, before the label. On the page it sits *inside* the link; here the label
				 * is the `RichText` itself, so the icon is its sibling and `style.css` spaces the two
				 * the same way (`.jb-nav__item > .jb-nav__icon`).
				 */ }
				{ icon && (
					<span className="jb-nav__icon">
						<IconMark body={ icon.body } viewBox={ icon.viewBox } color={ icon.color } />
					</span>
				) }
				<RichText
					identifier="label"
					tagName="span"
					className="jb-nav__link"
					value={ attributes.label ?? '' }
					onChange={ ( next ) => setAttributes( { label: next } ) }
					placeholder={ __( 'Menu item', 'jumpblocks' ) }
					// A menu label is a label. Bold and italic inside one produce markup that
					// `render.php` escapes away, so offering them would be a control that
					// silently does nothing.
					allowedFormats={ [] }
					withoutInteractiveFormatting
				/>

				{ /*
				 * The caret is drawn by `style.css`'s `::after`, the same rule the page uses, so
				 * there is nothing to render into it. The editor always uses the *split* shape —
				 * an editable label beside a separate caret — because the label has to be a
				 * `RichText` whether or not the item also has a destination. `render.php` merges
				 * the two when the item has no URL; that is the one place the canvas and the page
				 * differ, and it differs in markup rather than in appearance.
				 */ }
				{ /*
				 * Drawn in the canvas because they are part of the item a designer is looking at.
				 * The badge sits where `render.php` puts it — inside the link — so the editor and
				 * the page agree about what the link contains, which is the parity rule this
				 * project keeps relearning.
				 */ }
				{ Boolean( attributes.badge ) && (
					<span className="jb-nav__badge">{ attributes.badge }</span>
				) }

				{ hasChildren && (
					/*
					 * A `<button>`, which is also what `render.php` emits — the span this replaced was
					 * `aria-hidden` decoration for a control that did nothing.
					 *
					 * `stopPropagation` so opening a panel is not also a selection: clicking the caret
					 * to look inside should not move the editor's focus to the item, and without it
					 * every open would select and every close would be undone by that selection.
					 */
					<button
						type="button"
						className="jb-nav__disclosure"
						aria-expanded={ open }
						/*
						 * `mousedown` is where the block editor selects a block, and it fires before
						 * `click`. Left alone, pressing the caret selected the item — which forces the
						 * panel open — and the `click` that followed then read that fresh `open` and
						 * closed it again. Net effect on a shut panel: it opened and shut within one
						 * press, and nothing appeared to happen. Measured, twice.
						 *
						 * Preventing the default on `mousedown` stops both the selection and the focus,
						 * so the handler below acts on the state the designer was actually looking at.
						 */
						onMouseDown={ ( event ) => {
							event.preventDefault();
							event.stopPropagation();
						} }
						onClick={ ( event ) => {
							event.stopPropagation();
							setPinned( ! open );
						} }
					>
						<span className="screen-reader-text">
							{ open
								? __( 'Close this panel in the canvas', 'jumpblocks' )
								: __( 'Open this panel in the canvas', 'jumpblocks' ) }
						</span>
					</button>
				) }

				{ Boolean( attributes.description ) && (
					<span className="jb-nav__description">{ attributes.description }</span>
				) }

				{ linkOpen && (
					<Popover
						placement="bottom-start"
						onClose={ () => setLinkOpen( false ) }
						focusOnMount="firstElement"
					>
						<LinkControl
							value={ {
								url: attributes.url,
								opensInNewTab: Boolean( attributes.newTab ),
								title: attributes.label,
							} }
							onChange={ ( next ) =>
								setAttributes( {
									url: next.url,
									newTab: next.opensInNewTab || undefined,
									/*
									 * `kind` and `id` are stored but never rendered. They are what
									 * a future "highlight the current page" needs in order to
									 * compare against the page being viewed — a URL string cannot
									 * do that reliably once permalinks, trailing slashes and
									 * protocol-relative forms are in play. Storing them now costs
									 * nothing; adding them later is a schema migration.
									 */
									kind: next.kind,
									id: next.id,
									// An empty label takes the linked thing's title, which is what
									// somebody picking "About" from the search results meant.
									label: attributes.label || next.title,
								} )
							}
							onRemove={ () => setAttributes( { url: undefined, kind: undefined, id: undefined } ) }
							forceIsEditingLink={ ! attributes.url }
						/>
					</Popover>
				) }

				{ hasChildren && <Panel { ...innerBlocksProps } /> }
			</li>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'nav-item', linkIcon ),
	edit: Edit,
	save: () => <InnerBlocks.Content />,
	// The list view shows the item's own label rather than "Menu item" twelve times over.
	__experimentalLabel: ( { label } ) => label || undefined,
} );
