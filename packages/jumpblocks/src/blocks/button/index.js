/**
 * Button+ — a link on the token system, with interaction states. ADR-023.
 *
 * **The Styles tab is state-scoped.** A sticky preview sits at the top of it showing the real button
 * in the state and screen size being edited, because the two states you most need to judge — hover
 * and focus — are the two you cannot trigger while your pointer is in the sidebar.
 *
 * The switcher sits below the preview and **outside** it, so collapsing the preview cannot strand
 * someone in Hover with no way back. Never hide a control with the thing it drives.
 */

import { registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { BlockControls, InspectorControls, RichText, useBlockProps } from '@wordpress/block-editor';
import { ToolbarButton } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { starFilled } from '@wordpress/icons';

import {
	InspectorShell,
	StateSwitcher,
	ScopePreview,
	IconPicker,
	useBreakpoint,
	buttonPresets,
	sampleStyle,
	DARK_SWATCH,
	BREAKPOINT_LABELS,
} from '@jumpblocks/controls';

import metadata from './block.json';
import { fallbackSave, withFallback } from '../../shared/fallbackSave.js';
import './style.css';
import deprecated from './deprecated/index.js';
import { applyPreset, buttonPanels, hasStateValues, presetClears, STATEFUL } from './panels.js';
import { buttonStyle, buttonRules, backgroundGates } from '../../shared/buttonStyle.js';
import { enterSplit } from '../../shared/enterSplit.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { buttonIcon } from '../../shared/icons.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { IconMark, findIcon, pickerCategories, pickerIcons } from '../../shared/IconMark.js';
import { ICON_CATEGORIES, ICON_SET } from '../../shared/icon-index.js';
import { ToolbarChoice, ToolbarGroup, ToolbarLink, ToolbarStyles, toolbarIcon } from '../../shared/toolbar/index.js';

const SCHEMA_VERSION = 6;

/** The toolbar's Icon menu: none, before, after (ADR-157). "Choose icon" is the picker beside it. */
const TOOLBAR_ICON = [
	{ value: 'none', label: __( 'No icon', 'jumpblocks' ), icon: toolbarIcon( 'kit:none' ) },
	{ value: 'before', label: __( 'Icon before', 'jumpblocks' ), icon: toolbarIcon( 'iconBefore' ) },
	{ value: 'after', label: __( 'Icon after', 'jumpblocks' ), icon: toolbarIcon( 'iconAfter' ) },
];

/**
 * What the state switcher's caption calls each state.
 */
const STATE_LABELS = {
	default: __( 'Initial', 'jumpblocks' ),
	hover: __( 'Hover', 'jumpblocks' ),
};

/** Initial and Hover: keyboard focus looks like hover, plus the ring (Michael, 2026-11-19). */
const BUTTON_STATES = [ 'default', 'hover' ];

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @param {Function} props.onReplace     Editor-provided; Enter makes the next button with it.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId, onReplace } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const themeColors = usePaletteColors();

	/*
	 * The site's resolved preset definitions, published with the editor by `Editor\Settings`.
	 *
	 * The tiles draw their samples from these rather than from a table in the controls package, so a
	 * tile shows what the page will actually render — which is the whole point of the preset being
	 * the site's to define (ADR-024).
	 */
	const buttonGlobals = window.jumpBlocksDesign?.buttons?.presets;
	const [ breakpoint ] = useBreakpoint();

	/*
	 * Block-local rather than a store: selecting a different button should start you back at Normal.
	 * A sticky global state would leave someone editing a hover they set on another block.
	 */
	const [ state, setState ] = useState( 'default' );

	const icon = findIcon( attributes.iconName );

	// Per block in this editor, not the stored id: a duplicated block shares its uniqueId until saved.
	const canvasClass = `jb-button-ed-${ clientId.slice( 0, 8 ) }`;
	const blockProps = useBlockProps( {
		// The same gate render.php writes, so style.css does the same thing in both contexts.
		'data-jb-icon': icon ? attributes.iconPosition ?? 'before' : undefined,
		'data-jb-width': 'full' === attributes.width ? 'full' : undefined,
		/*
		 * The preset gate, written here as well as in `render.php`.
		 *
		 * The canvas would look right without it — the editor draws colors as inline styles — but a
		 * gate present on the page and absent in the editor is how the last three parity bugs
		 * started, and here it decides which preset rules apply. A button with no preset renders as
		 * `primary` in both, for the same reason: every color default lives on a preset now.
		 */
		'data-preset': attributes.preset ?? 'primary',
		// The same gates render.php writes, so style.css paints the canvas the way it paints the
		// page. A gate present in one and absent in the other is how the last parity bugs started.
		...backgroundGates( attributes ),
		// Live in the canvas (2026-11-19): the button's look is a style block below, Initial plus a
		// Hover rule, so hovering it in the canvas shows the hover and its transition, as on the page.
		className: `jb-button ${ canvasClass }`,
	} );
	const canvasCss = buttonRules( attributes, `.jb-button.${ canvasClass }`, breakpoint );

	return (
		<>
			{ canvasCss && <style>{ canvasCss }</style> }
			<BlockControls>
				<ToolbarGroup>
					{ /* The sidebar's preset tiles; choosing one clears hand-set styles, as there (ADR-024). */ }
					<ToolbarStyles
						label={ __( 'Style', 'jumpblocks' ) }
						value={ attributes.preset }
						fallback="primary"
						options={ buttonPresets().map( ( p ) => ( {
							value: p.name,
							label: p.label,
							sample: (
								<span style={ p.dark ? DARK_SWATCH : undefined }>
									<span className="jb-button-preset__sample" style={ sampleStyle( p.name, buttonGlobals, themeColors ) }>
										{ __( 'Button', 'jumpblocks' ) }
									</span>
								</span>
							),
						} ) ) }
						onChange={ ( name ) =>
							applyPreset( setAttributes, presetClears( buttonPanels( { state: 'default', themeColors, buttonGlobals } ) ) )( { name } )
						}
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Icon', 'jumpblocks' ) }
						options={ TOOLBAR_ICON }
						// "Above text" has no toolbar choice; it reads as an icon before.
						value={ icon && ( 'after' === attributes.iconPosition ? 'after' : 'before' ) }
						fallback="none"
						onChange={ ( next ) =>
							setAttributes(
								'none' === next
									? { iconName: undefined }
									// "Before" is the default and was never stored.
									: { iconPosition: 'after' === next ? 'after' : undefined },
							)
						}
					/>
					{ /*
					 * shortcut: the kit's menu cannot host the picker, so "Choose icon" is the sidebar's
					 * IconPicker behind its own button beside the menu, not a fourth item in it.
					 */ }
					<IconPicker
						value={ attributes.iconName }
						onChange={ ( next ) => setAttributes( { iconName: next } ) }
						icons={ pickerIcons() }
						categories={ pickerCategories( ICON_CATEGORIES ) }
						set={ ICON_SET }
						label={ __( 'Choose icon', 'jumpblocks' ) }
						placement="bottom-start"
						renderToggle={ ( { isOpen, onToggle } ) => (
							<ToolbarButton
								className="jb-toolbar-button jb-tb-button"
								icon={ starFilled }
								label={ __( 'Choose icon', 'jumpblocks' ) }
								showTooltip
								onClick={ onToggle }
								aria-expanded={ isOpen }
								aria-haspopup="dialog"
							/>
						) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarLink
						url={ attributes.url }
						opensInNewTab={ '_blank' === attributes.linkTarget }
						onChange={ ( { url, opensInNewTab } ) =>
							setAttributes( { url: url ?? '', linkTarget: opensInNewTab ? '_blank' : '_self' } )
						}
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
					panels={ buttonPanels( { state, themeColors, buttonGlobals } ) }
					/*
					 * The Preset is the first choice anybody makes about a button, and it is on
					 * Styles along with the colors, the border, the focus ring, the type and the
					 * icon — eight sections against Layout's two.
					 *
					 * It also puts the panel where `scope` already is: the state track below renders
					 * on the Styles tab, so opening there means the preview is visible from the
					 * first click rather than after one.
					 */
					defaultTab="styles"
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
					scope={ {
						tab: 'styles',
						state,
						onState: setState,
						stateful: STATEFUL,
						render: (
							<>
								<ScopePreview
									state={ state }
									breakpoint={ breakpoint }
									labels={ { states: STATE_LABELS, breakpoints: BREAKPOINT_LABELS } }
								>
									{ /* The real button at its real size. Most of what makes a button
									     wrong is its proportions, which a fixed-size sample hides. */ }
									{ /*
									 * **`wp-block-jumpblocks-button` as well as `jb-button`.**
									 *
									 * Every rule in style.css keys off the generated block class, so
									 * a preview carrying only `jb-button` matched none of them: no
									 * transition, no `box-sizing`, no padding or radius falling back
									 * to the site globals, and no gradient — it showed inline styles
									 * and nothing else. The preview exists to judge states, so a
									 * preview that is not the real thing is worse than none.
									 */ }
									<span
										className="jb-button wp-block-jumpblocks-button"
										style={ buttonStyle( attributes, state, breakpoint ) }
										data-preset={ attributes.preset ?? 'primary' }
										data-jb-icon={
											icon ? attributes.iconPosition ?? 'before' : undefined
										}
										{ ...backgroundGates( attributes ) }
									>
										{ icon && 'after' !== attributes.iconPosition && (
											<IconMark
												body={ icon.body }
												viewBox={ icon.viewBox }
												color={ icon.color }
												title={ attributes.iconTitle }
											/>
										) }
										{ attributes.text || __( 'Button', 'jumpblocks' ) }
										{ icon && 'after' === attributes.iconPosition && (
											<IconMark
												body={ icon.body }
												viewBox={ icon.viewBox }
												color={ icon.color }
												title={ attributes.iconTitle }
											/>
										) }
									</span>
								</ScopePreview>

							</>
						),
						strip: (
							<StateSwitcher
								states={ BUTTON_STATES }
								value={ state }
								onChange={ setState }
								isSet={ ( name ) => hasStateValues( attributes, name ) }
							/>
						),
					} }
				/>
			</InspectorControls>

			{ /*
			 * `RichText` owns its element, so the icon cannot be a sibling *inside* it the way it is
			 * on the page. The anchor takes the block props; `RichText` renders as a span within it.
			 * The editor DOM differs from the front end by that one element, which is why
			 * `data-jb-icon` and the custom properties — the things style.css keys off — are written
			 * identically in both, and why the parity guard checks them.
			 *
			 * Clicking the padding rather than the glyphs must still put the caret in the label: the
			 * editable is only as wide as its text, where every core block is clickable across its
			 * whole width because its editable *is* the block. Delegating the click restores that
			 * without making the anchor a flex container, which would lay the editor out differently
			 * from the page (Principle 5).
			 */ }
			<a
				{ ...blockProps }
				href={ undefined }
				onClick={ ( event ) => {
					if ( event.target === event.currentTarget ) {
						event.currentTarget.querySelector( '.jb-button__label' )?.focus();
					}
					blockProps.onClick?.( event );
				} }
			>
				{ icon && 'after' !== attributes.iconPosition && (
					<IconMark body={ icon.body }
						viewBox={ icon.viewBox }
						color={ icon.color } title={ attributes.iconTitle } />
				) }
				<RichText
					tagName="span"
					className="jb-button__label"
					value={ attributes.text }
					onChange={ ( next ) => setAttributes( { text: next } ) }
					placeholder={ __( 'Add text…', 'jumpblocks' ) }
					withoutInteractiveFormatting
					/*
					 * Enter makes the next button in the group. `self`, because the group only
					 * accepts buttons; `inherit: 'none'`, because a new button must not silently
					 * arrive carrying the first one's `url` — a duplicated link is a bug you find in
					 * analytics rather than in the editor.
					 */
					{ ...enterSplit( {
						name: metadata.name,
						clientId,
						attributes,
						onReplace,
						identifier: 'text',
						continues: 'self',
					} ) }
				/>
				{ icon && 'after' === attributes.iconPosition && (
					<IconMark body={ icon.body }
						viewBox={ icon.viewBox }
						color={ icon.color } title={ attributes.iconTitle } />
				) }
			</a>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: buttonIcon,
	edit: Edit,
	save: fallbackSave( 'jumpblocks/button' ),
	deprecated: withFallback( metadata, deprecated ),
} );
