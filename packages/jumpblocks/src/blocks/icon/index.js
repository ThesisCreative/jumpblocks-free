/**
 * Icon — one icon, on its own. ADR-050.
 *
 * ## Why a block, when four other blocks already draw icons
 *
 * Text, Button, List markers and the Accordion toggle all carry an icon, and each is right to: the
 * icon belongs *to* that thing and moves with it. What none of them can do is place an icon that
 * belongs to nothing — beside a heading it is not part of, above a paragraph, in a row of three
 * across a feature strip. `docs/block-priority.md` ranks this fifth, and the corpus agrees from the
 * other direction: `icon` and `iconSide` appear on 20% and 18% of *heading* blocks on the validated
 * site, which is a heading being used as an icon block because there was not one.
 *
 * ## One icon, not a container of them
 *
 * Kadence ships both `icon` (a container) and `single-icon` (one). We ship one, because a row of
 * icons is a Row of these — the same answer the Button pair already gives, and one fewer wrapper to
 * explain.
 *
 * ## No tooltip
 *
 * Kadence's has one. A hover-only label is unreachable on touch and unreachable by keyboard unless
 * it is also focusable, at which point it is a popover with a focus trap — and it would duplicate
 * the accessible name this block already carries. Left out deliberately rather than forgotten.
 */

import { registerBlockType } from '@wordpress/blocks';
import { BlockControls, InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { ToolbarButton } from '@wordpress/components';
import { starFilled } from '@wordpress/icons';

import {
	IconPicker,
	InspectorShell,
	resolve,
	setAt,
	toCss,
	useBreakpoint,
} from '@jumpblocks/controls';

import metadata from './block.json';
import deprecated from './deprecated/index.js';

/*
 * Read from a constant, not from `metadata.attributes.schemaVersion.default`.
 *
 * That default was both the value stamped and a `default` on the attribute — which core's serializer
 * omits, so the version vanished from saved content at exactly the moment it was current. It is the
 * trap `useSchemaVersion`'s own docblock documents, and this block was the one instance of it. The
 * default is gone from `block.json` with this line.
 */
const SCHEMA_VERSION = 2;
import './style.css';
import { iconPanels } from './panels.js';
import { findIcon, iconSvgProps, pickerCategories, pickerIcons } from '../../shared/IconMark.js';
import { ICON_CATEGORIES, ICON_SET } from '../../shared/icon-index.js';
import { ToolbarChoice, ToolbarGroup, ToolbarLink, toolbarIcon } from '../../shared/toolbar/index.js';
import { iconBlockIcon } from '../../shared/icons.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { ICON_STYLE_MAP, PLACEMENT_MAP, placement } from './styles.js';
import { resolveBorders } from '../../shared/borderSides.js';

/** Placement on the toolbar, with the sidebar's values and drawings (ADR-157). */
const TOOLBAR_ALIGN = [
	{ value: 'flex-start', label: __( 'Align left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
	{ value: 'center', label: __( 'Align center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
	{ value: 'flex-end', label: __( 'Align right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
];

/**
 * The canvas style, driven by the shared map so the preview cannot drift from the page.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Current breakpoint.
 * @return {Object} Inline style.
 */
function iconStyle( attributes, breakpoint ) {
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	attributes = resolveBorders( attributes, [ '' ] );
	attributes = { ...attributes, ...placement( attributes.alignment ) };

	const style = {};

	for ( const [ name, property ] of Object.entries( { ...ICON_STYLE_MAP, ...PLACEMENT_MAP } ) ) {
		const value = toCss( resolve( attributes[ name ], breakpoint ) );

		// An unset attribute must emit nothing. An empty string *defines* the property as empty,
		// which skips the `var()` fallback in `style.css` and collapses the declaration.
		if ( undefined !== value && null !== value && '' !== value ) {
			style[ property ] = value;
		}
	}

	return style;
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @return {Element} The edit view.
 */
function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();
	// The state the Colors section is editing; the canvas previews it.
	const [ iconState, setIconState ] = useState( 'default' );

	/*
	 * The shared `findIcon( name )`, which knows custom icons (ADR-097). The controls package's
	 * three-argument `findIcon( icons, set, value )` returned `undefined` when called with one, so
	 * the canvas once showed "Pick an icon" forever while the page rendered correctly.
	 */
	const chosen = findIcon( attributes.iconName );
	const blockProps = useBlockProps( {
		className: 'jb-icon-block',
		style: iconStyle( attributes, breakpoint ),
		'data-jb-preview-state': 'hover' === iconState ? 'hover' : undefined,
	} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					{ /* The sidebar's picker, opened from the bar. */ }
					<IconPicker
						value={ attributes.iconName }
						onChange={ ( next ) => setAttributes( { iconName: next } ) }
						icons={ pickerIcons() }
						categories={ pickerCategories( ICON_CATEGORIES ) }
						set={ ICON_SET }
						label={ __( 'Change icon', 'jumpblocks' ) }
						placement="bottom-start"
						renderToggle={ ( { isOpen, onToggle } ) => (
							<ToolbarButton
								className="jb-toolbar-button jb-tb-button"
								icon={ starFilled }
								label={ __( 'Change icon', 'jumpblocks' ) }
								showTooltip
								onClick={ onToggle }
								aria-expanded={ isOpen }
								aria-haspopup="dialog"
							/>
						) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					{ /* Per screen, as the sidebar's Horizontal is. */ }
					<ToolbarChoice
						label={ __( 'Align', 'jumpblocks' ) }
						responsive
						options={ TOOLBAR_ALIGN }
						value={ resolve( attributes.alignment, breakpoint ) }
						fallback="flex-start"
						onChange={ ( next ) => setAttributes( { alignment: setAt( attributes.alignment, breakpoint, next ) } ) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarLink
						url={ attributes.linkUrl }
						opensInNewTab={ attributes.linkTarget }
						onChange={ ( { url, opensInNewTab } ) => setAttributes( { linkUrl: url, linkTarget: opensInNewTab || undefined } ) }
					/>
				</ToolbarGroup>
				<StyleClipboardMenu
					blockName={ metadata.name }
					blockTitle={ metadata.title }
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</BlockControls>

			<InspectorControls>
				<InspectorShell
					panels={ iconPanels( { themeColors, iconState, setIconState } ) }
					// Layout opens: the first decision is which icon, and nothing else means
					// anything until there is one.
					/*
					 * Styles now that the glyph, its size and its weight live there with the colors
					 * and the frame. Layout is a placement toggle and a spacing box — the last two
					 * things anybody opens an icon to change.
					 */
					defaultTab="styles"
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<div { ...blockProps }>
				{ /*
				   * With no icon chosen the block draws a placeholder rather than nothing.
				   *
				   * `render.php` renders *nothing at all* in that case, which is right for the page
				   * — an empty box with a border and a background is a thing a designer would have
				   * to explain to themselves. But a block that vanishes from the canvas the moment
				   * it is inserted cannot be configured, so the editor shows what the page will not.
				   * That is the one place these two deliberately disagree, and it is stated here so
				   * the next reader does not "fix" it.
				   */ }
				{ chosen ? (
					/*
					 * Drawn with the same attributes `Icons\Library::render()` puts on the page,
					 * rather than through the controls package's `<Icon>` — that one hardcodes a
					 * stroke width and takes a numeric size, so it could not honor
					 * `--jb-icon-size` or `--jb-icon-stroke` and the canvas would show a weight the
					 * page does not. `stroke-width` is kept as a presentation attribute for the
					 * same reason the renderer keeps it: a CSS declaration beats it, so the custom
					 * property still wins, and an icon with no stylesheet still looks like an icon.
					 */
					<svg
						xmlns="http://www.w3.org/2000/svg"
						className="jb-icon__svg"
						{ ...iconSvgProps( chosen ) }
						aria-hidden="true"
						focusable="false"
						dangerouslySetInnerHTML={ { __html: chosen.body } }
					/>
				) : (
					<span className="jb-icon__placeholder">
						{ __( 'Pick an icon', 'jumpblocks' ) }
					</span>
				) }
			</div>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: iconBlockIcon,
	edit: Edit,
	// Dynamic, and it holds no children — so there is genuinely nothing to save.
	save: () => null,
	deprecated,
} );
