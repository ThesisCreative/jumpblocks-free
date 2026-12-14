/**
 * Timeline+ (ADR-125): steps along a line the block draws. Dynamic; the steps are saved.
 */

import { registerBlockType, createBlock } from '@wordpress/blocks';
import { BlockControls, InnerBlocks, InspectorControls, useBlockProps, useInnerBlocksProps, store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { row as rowIcon, stack as stackIcon, starFilled } from '@wordpress/icons';

import { InspectorShell, resolve, toCss, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import './style.css';
import { timelinePanels } from './panels.js';
import { timelineIcon } from '../../shared/icons.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarAdd, ToolbarChoice, ToolbarGroup, addText, toolbarIcon } from '../../shared/toolbar/index.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { useUniqueId } from '../../shared/useUniqueId.js';

const SCHEMA_VERSION = 1;

/** Attribute → custom property, as `render.php` maps them. */
export const TIMELINE_STYLE_MAP = {
	markerSize: '--jb-tl-marker-size',
	markerColor: '--jb-tl-marker-color',
	markerTextColor: '--jb-tl-marker-text',
	markerBorderWidth: '--jb-tl-marker-border',
	lineWidth: '--jb-tl-line-width',
	lineColor: '--jb-tl-line-color',
	stepGap: '--jb-tl-step-gap',
	contentGap: '--jb-tl-content-gap',
	maxWidth: '--jb-tl-max-width',
	marginBlockStart: '--jb-tl-margin-bs',
	marginBlockEnd: '--jb-tl-margin-be',
};

/**
 * One step's starting content: a heading and a sentence.
 *
 * @param {string} title Heading.
 * @param {string} text  Sentence.
 * @return {Array} Inner block template.
 */
const step = ( title, text ) => [
	'jumpblocks/timeline-step',
	{},
	[
		[ 'jumpblocks/text', { tagName: 'h3', content: title } ],
		[ 'jumpblocks/text', { content: text } ],
	],
];

const TEMPLATE = [
	step( __( 'Discover', 'jumpblocks' ), __( 'We learn what you need and what success looks like.', 'jumpblocks' ) ),
	step( __( 'Design', 'jumpblocks' ), __( 'A plan and a design you approve before anything is built.', 'jumpblocks' ) ),
	step( __( 'Deliver', 'jumpblocks' ), __( 'Built, tested and handed over, with support after launch.', 'jumpblocks' ) ),
];

/**
 * The orientation the canvas draws at a screen size: a horizontal Timeline stacks below its
 * breakpoint, as the page's media query does.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Previewed screen size.
 * @return {string} `vertical` or `horizontal`.
 */
function orientationAt( attributes, breakpoint ) {
	if ( 'horizontal' !== attributes.orientation ) {
		return 'vertical';
	}
	const stack = attributes.stackAt ?? 'tablet';
	if ( ( 'tablet' === stack && 'desktop' !== breakpoint ) || ( 'mobile' === stack && 'mobile' === breakpoint ) ) {
		return 'vertical';
	}
	return 'horizontal';
}

/**
 * The wrapper's inline style: every mapped value, the counter start and the line style.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Previewed screen size.
 * @return {Object} Style.
 */
function previewStyle( attributes, breakpoint ) {
	const style = {};
	for ( const [ name, property ] of Object.entries( TIMELINE_STYLE_MAP ) ) {
		const value = toCss( resolve( attributes[ name ], breakpoint ) );
		if ( undefined !== value && null !== value && '' !== value ) {
			style[ property ] = value;
		}
	}
	style[ '--jb-tl-start' ] = String( ( attributes.numberStart ?? 1 ) - 1 );
	if ( [ 'solid', 'dashed', 'dotted' ].includes( attributes.lineStyle ) ) {
		style[ '--jb-tl-line-style' ] = attributes.lineStyle;
	}
	return style;
}

/**
 * The marker style, shape and content alignment gates, as `render.php` writes them.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Data attributes.
 */
function markerGates( attributes ) {
	return {
		'data-marker-style': 'outline' === attributes.markerStyle ? 'outline' : undefined,
		'data-marker-shape': [ 'rounded', 'square', 'hexagon', 'diamond' ].includes( attributes.markerShape ) ? attributes.markerShape : undefined,
		'data-align': 'center' === attributes.contentAlign ? 'center' : undefined,
	};
}

function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );
	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();
	const { insertBlock } = useDispatch( blockEditorStore );

	const blockProps = useBlockProps( {
		className: 'jb-timeline-block',
		style: previewStyle( attributes, breakpoint ),
		'data-orientation': orientationAt( attributes, breakpoint ),
		'data-marker': [ 'number', 'icon', 'dot' ].includes( attributes.markerType ) ? attributes.markerType : 'number',
		...markerGates( attributes ),
	} );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		allowedBlocks: [ 'jumpblocks/timeline-step' ],
		template: TEMPLATE,
		orientation: 'horizontal' === attributes.orientation ? 'horizontal' : 'vertical',
	} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Orientation', 'jumpblocks' ) }
						value={ attributes.orientation }
						fallback="vertical"
						onChange={ ( orientation ) => setAttributes( { orientation } ) }
						options={ [
							{ value: 'vertical', label: __( 'Vertical', 'jumpblocks' ), icon: stackIcon },
							{ value: 'horizontal', label: __( 'Horizontal', 'jumpblocks' ), icon: rowIcon },
						] }
					/>
					<ToolbarChoice
						label={ __( 'Marker type', 'jumpblocks' ) }
						value={ attributes.markerType }
						fallback="number"
						onChange={ ( markerType ) => setAttributes( { markerType } ) }
						options={ [
							{ value: 'number', label: __( 'Number', 'jumpblocks' ), icon: toolbarIcon( 'hash' ) },
							{ value: 'icon', label: __( 'Icon', 'jumpblocks' ), icon: starFilled },
							{ value: 'dot', label: __( 'Dot', 'jumpblocks' ), icon: toolbarIcon( 'dot' ) },
						] }
					/>
					<ToolbarChoice
						label={ __( 'Marker shape', 'jumpblocks' ) }
						value={ attributes.markerShape }
						fallback="circle"
						onChange={ ( markerShape ) => setAttributes( { markerShape } ) }
						options={ [
							{ value: 'circle', label: __( 'Circle', 'jumpblocks' ), icon: toolbarIcon( 'circle' ) },
							{ value: 'rounded', label: __( 'Rounded', 'jumpblocks' ), icon: toolbarIcon( 'rounded' ) },
							{ value: 'square', label: __( 'Square', 'jumpblocks' ), icon: toolbarIcon( 'square' ) },
							{ value: 'hexagon', label: __( 'Hexagon', 'jumpblocks' ), icon: toolbarIcon( 'hexagon' ) },
							{ value: 'diamond', label: __( 'Diamond', 'jumpblocks' ), icon: toolbarIcon( 'diamond' ) },
						] }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarAdd
						label={ __( 'Add step', 'jumpblocks' ) }
						text={ addText( __( 'Step', 'jumpblocks' ) ) }
						// The step's own template fills it with a title and a line.
						onClick={ () => insertBlock( createBlock( 'jumpblocks/timeline-step' ), undefined, clientId ) }
					/>
				</ToolbarGroup>
				<StyleClipboardMenu blockName={ metadata.name } blockTitle={ metadata.title } attributes={ attributes } setAttributes={ setAttributes } />
			</BlockControls>
			<InspectorControls>
				<InspectorShell
					panels={ timelinePanels( { themeColors } ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>
			<ol { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: timelineIcon,
	edit: Edit,
	save: () => <InnerBlocks.Content />,
	/*
	 * Two inserter entries, not four (Michael, 2026-11-23). "Steps, down", "Steps, across",
	 * "Timeline with icons" and "Timeline with dots" were one block four ways; down or across is
	 * Layout › Direction, and dots, icons or numbers is Styles › Markers. `isActive` names a block by
	 * its marker, so List View and the block card say Steps+ or Timeline+ as it changes.
	 */
	variations: [
		{
			name: 'steps',
			title: __( 'Steps+', 'jumpblocks' ),
			description: __( 'Numbered steps, down the page or across it (Layout › Direction).', 'jumpblocks' ),
			keywords: [ __( 'steps', 'jumpblocks' ), __( 'process', 'jumpblocks' ), __( 'numbered', 'jumpblocks' ), __( 'across', 'jumpblocks' ), __( 'horizontal', 'jumpblocks' ) ],
			attributes: { orientation: 'vertical', markerType: 'number' },
			isDefault: true,
			isActive: ( attributes ) => 'number' === ( attributes.markerType ?? 'number' ),
			scope: [ 'inserter', 'transform' ],
		},
		{
			name: 'timeline',
			title: __( 'Timeline+', 'jumpblocks' ),
			description: __( 'Moments along a line, marked with dots or icons (Styles › Markers).', 'jumpblocks' ),
			keywords: [ __( 'timeline', 'jumpblocks' ), __( 'milestones', 'jumpblocks' ), __( 'history', 'jumpblocks' ), __( 'dots', 'jumpblocks' ), __( 'icons', 'jumpblocks' ) ],
			attributes: { orientation: 'vertical', markerType: 'dot' },
			isActive: ( attributes ) => 'number' !== ( attributes.markerType ?? 'number' ),
			scope: [ 'inserter', 'transform' ],
		},
	],
	transforms: {
		from: [
			{
				/*
				 * A Row that used the traveling dot (ADR-102) becomes a Timeline: each Column a step,
				 * its blocks kept, and the dot moved onto the Timeline (proposals 2026-11-17, B2).
				 */
				type: 'block',
				blocks: [ 'jumpblocks/row' ],
				isMatch: ( attributes ) => Boolean( attributes.travel ),
				transform: ( attributes, innerBlocks ) =>
					createBlock(
						'jumpblocks/timeline',
						{
							orientation: 'vertical' === attributes.travel ? 'vertical' : 'horizontal',
							travelDot: true,
							lineDraw: true,
							runDuration: attributes.travelDuration ?? undefined,
						},
						innerBlocks.map( ( column ) =>
							createBlock(
								'jumpblocks/timeline-step',
								{},
								column.innerBlocks.map( ( inner ) => createBlock( inner.name, inner.attributes, inner.innerBlocks ) ),
							),
						),
					),
			},
		],
	},
} );
