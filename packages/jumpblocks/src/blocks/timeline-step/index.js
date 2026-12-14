/**
 * Timeline step (ADR-125): a marker and any blocks. Dynamic; the content is saved.
 */

import { createBlock, registerBlockType } from '@wordpress/blocks';
import { BlockControls, InnerBlocks, InspectorControls, useBlockProps, useInnerBlocksProps, store as blockEditorStore } from '@wordpress/block-editor';
import { Dropdown, ToolbarButton } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { starFilled } from '@wordpress/icons';

import { InspectorShell, UI, resolve, toCss, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import { iconSetting } from '../timeline/panels.js';
import { colorSetting, textSetting } from '../../shared/ui.js';
import { findIcon, iconSvgProps, pickerCategories, pickerIcons } from '../../shared/IconMark.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { timelineIcon } from '../../shared/icons.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { ToolbarAdd, ToolbarGroup } from '../../shared/toolbar/index.js';
import { ICON_CATEGORIES, ICON_SET } from '../../shared/icon-index.js';

const SCHEMA_VERSION = 1;

const TEMPLATE = [
	[ 'jumpblocks/text', { tagName: 'h3', placeholder: __( 'Step title', 'jumpblocks' ) } ],
	[ 'jumpblocks/text', { placeholder: __( 'What happens in this step.', 'jumpblocks' ) } ],
];

/**
 * @param {Object} options             Options.
 * @param {Array}  options.themeColors Our palette.
 * @param {string} options.marker      The parent Timeline's marker (context).
 * @return {Object[]} Sections.
 */
const stepPanels = ( { themeColors, marker } ) => {
	// A dot Timeline draws no text or icon, so their rows did nothing there (disco timeline-03).
	const notDot = () => 'dot' !== marker;
	return [
		{
			id: 'marker',
			tab: 'styles',
			title: __( 'Marker', 'jumpblocks' ),
			controls: [
			// A year or a label in place of the number (not on a dot Timeline).
				textSetting( { id: 'markerText', label: __( 'Marker text', 'jumpblocks' ), keywords: 'marker text year label number', placeholder: __( 'Number', 'jumpblocks' ), when: notDot } ),
				// Marker text wins over an icon (render.php), so the icon row steps aside while there is text.
				{ ...iconSetting( { id: 'markerIcon', label: __( 'Own icon', 'jumpblocks' ) } ), when: ( attributes ) => notDot() && ! attributes.markerText },
				colorSetting( { id: 'markerColor', label: __( 'Color', 'jumpblocks' ), keywords: 'marker fill', themeColors } ),
				colorSetting( { id: 'markerTextColor', label: __( 'Number and icon color', 'jumpblocks' ), keywords: 'marker text', themeColors, when: notDot } ),
			],
		},
		customCssSection(),
	];
};

/**
 * The marker this step draws, as `render.php` decides it.
 *
 * @param {Object} attributes Step attributes.
 * @param {Object} context    Timeline context.
 * @return {{kind: string, icon: Object|undefined, text: string}} Marker.
 */
function markerOf( attributes, context ) {
	const type = context[ 'jumpblocks/timelineMarker' ] ?? 'number';
	if ( 'dot' === type ) {
		return { kind: 'dot', text: '' };
	}
	const text = String( attributes.markerText ?? '' ).trim();
	if ( text ) {
		return { kind: 'text', text };
	}
	const icon = findIcon( attributes.markerIcon ?? context[ 'jumpblocks/timelineIcon' ] );
	if ( 'icon' === type || attributes.markerIcon ) {
		return icon ? { kind: 'icon', icon, text: '' } : { kind: 'number', text: '' };
	}
	return { kind: 'number', text: '' };
}

/**
 * The step's marker text and icon in a toolbar popover: the same two fields as the sidebar's
 * Marker section, with the same rule (text wins, so the icon steps aside while there is text).
 *
 * Controlled, with its own focus-outside rule: the icon field opens a second popover, and the
 * Dropdown's default rule would close this one (and with it the picker) the moment focus moved in.
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Step attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @return {Element} The control.
 */
function MarkerControl( { attributes, setAttributes } ) {
	const [ open, setOpen ] = useState( false );
	const label = __( 'Marker icon or text', 'jumpblocks' );
	return (
		<Dropdown
			className="jb-tb-marker"
			open={ open }
			onToggle={ setOpen }
			contentClassName="jb-tb-pop"
			popoverProps={ {
				placement: 'bottom-start',
				onFocusOutside: ( event ) => {
					if ( ! event?.target?.ownerDocument?.activeElement?.closest( '.jb-tb-marker, .jb-ui-popover' ) ) {
						setOpen( false );
					}
				},
			} }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<ToolbarButton
					className="jb-toolbar-button jb-tb-button"
					icon={ starFilled }
					label={ label }
					showTooltip
					onClick={ onToggle }
					aria-expanded={ isOpen }
					aria-haspopup="true"
				/>
			) }
			renderContent={ () => (
				<div className="jb-ui" style={ { minWidth: 260, padding: 8 } }>
					<UI.Row label={ __( 'Marker text', 'jumpblocks' ) }>
						<UI.Field
							label={ __( 'Marker text', 'jumpblocks' ) }
							placeholder={ __( 'Number', 'jumpblocks' ) }
							value={ attributes.markerText ?? '' }
							onChange={ ( next ) => setAttributes( { markerText: '' === next.trim() ? undefined : next } ) }
						/>
					</UI.Row>
					{ ! attributes.markerText && (
						<UI.Row label={ __( 'Own icon', 'jumpblocks' ) }>
							<UI.IconField
								label={ __( 'Own icon', 'jumpblocks' ) }
								value={ attributes.markerIcon }
								icons={ pickerIcons() }
								categories={ pickerCategories( ICON_CATEGORIES ) }
								set={ ICON_SET }
								onChange={ ( next ) => setAttributes( { markerIcon: next || undefined } ) }
							/>
						</UI.Row>
					) }
				</div>
			) }
		/>
	);
}

function Edit( { attributes, setAttributes, clientId, context } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );
	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();

	const style = {};
	const color = toCss( resolve( attributes.markerColor, breakpoint ) );
	const text = toCss( resolve( attributes.markerTextColor, breakpoint ) );
	if ( color ) {
		style[ '--jb-tl-step-marker-color' ] = color;
	}
	if ( text ) {
		style[ '--jb-tl-step-marker-text' ] = text;
	}

	const blockProps = useBlockProps( { className: 'jb-timeline-step', style } );
	const contentProps = useInnerBlocksProps( { className: 'jb-timeline-step__content' }, { template: TEMPLATE } );
	const marker = markerOf( attributes, context );

	const { getBlockIndex, getBlockRootClientId } = useSelect( blockEditorStore );
	const { insertBlock } = useDispatch( blockEditorStore );
	const addAfter = () =>
		insertBlock( createBlock( metadata.name ), getBlockIndex( clientId ) + 1, getBlockRootClientId( clientId ) );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					{ /* A dot Timeline draws no text or icon (as the sidebar's Marker rows). */ }
					{ 'dot' !== ( context[ 'jumpblocks/timelineMarker' ] ?? 'number' ) && (
						<MarkerControl attributes={ attributes } setAttributes={ setAttributes } />
					) }
					<ToolbarAdd label={ __( 'Add step after', 'jumpblocks' ) } onClick={ addAfter } />
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls>
				<InspectorShell
					panels={ stepPanels( { themeColors, marker: context[ 'jumpblocks/timelineMarker' ] ?? 'number' } ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>
			<li { ...blockProps }>
				<span className="jb-timeline__marker" data-kind={ marker.kind } aria-hidden="true">
					{ 'text' === marker.kind && marker.text }
					{ 'icon' === marker.kind && (
						<svg xmlns="http://www.w3.org/2000/svg" { ...iconSvgProps( marker.icon ) } focusable="false" dangerouslySetInnerHTML={ { __html: marker.icon.body } } />
					) }
				</span>
				<div { ...contentProps } />
			</li>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: timelineIcon,
	edit: Edit,
	save: () => <InnerBlocks.Content />,
} );
