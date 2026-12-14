/**
 * Container — **retired**. Superseded by Row. ADR-019.
 *
 * Dynamic block (ADR-003): `save` returns InnerBlocks content only. Markup and instance CSS are
 * generated in render.php, so a token rename or a style fix never becomes a content migration.
 *
 * ## Why this block still exists
 *
 * It is hidden from the inserter and cannot be placed. It is still *registered*, because
 * unregistering a block does not remove it from content that already used it — it turns that
 * content into Gutenberg's "unexpected or invalid content" error. Block markup lives in the user's
 * posts, and that is the one place Principle 1's compatibility carve-out applies without exception.
 *
 * A block we could delete freely is one nobody ever placed, and the plugin cannot know that from
 * the inside. So: hidden, still rendering, one click from becoming a Row, and deleted at 1.0.
 */

import { registerBlockType, createBlock } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import {
	InnerBlocks,
	BlockControls,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl } from '@wordpress/components';
import { alignNone, stretchFullWidth, stretchWide } from '@wordpress/icons';

import {
	SpacingControl,
	BoxSpacingControl,
	BoxRadiusControl,
	ColorControl,
	toCss,
	NEXT_CONTROL_PROPS,
} from '@jumpblocks/controls';

import metadata from './block.json';
import deprecated from './deprecated/index.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, toolbarIcon } from '../../shared/toolbar/index.js';
import { containerIcon } from '../../shared/icons.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { PADDING_SIDES, RADIUS_CORNERS, partValues, partWriter } from '../../shared/boxAttributes.js';

const SCHEMA_VERSION = 2;

// The three widths `render.php` reads; unset is Content width.
const WIDTHS = [
	{ value: 'content', label: __( 'Content width', 'jumpblocks' ), icon: alignNone },
	{ value: 'wide', label: __( 'Wide', 'jumpblocks' ), icon: stretchWide },
	{ value: 'full', label: __( 'Full width', 'jumpblocks' ), icon: stretchFullWidth },
];

const TAGS = [ 'div', 'section', 'article', 'aside', 'header', 'footer', 'main' ];

/**
 * Preview styles for the editor canvas.
 *
 * Desktop values only. The editor's own device-preview modes resize the canvas so the real
 * media queries apply — we do not generate a second, class-swapped stylesheet for previews,
 * because one generator with two outputs is how preview and front end drift apart.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Inline style object.
 */
function previewStyle( attributes ) {
	const at = ( name ) => {
		const value = attributes[ name ];
		const desktop = value && typeof value === 'object' && ! value.token && ! value.custom
			? value.desktop
			: value;
		return toCss( desktop ) ?? undefined;
	};
	return {
		paddingBlockStart: at( 'paddingBlockStart' ),
		paddingBlockEnd: at( 'paddingBlockEnd' ),
		paddingInlineStart: at( 'paddingInlineStart' ),
		paddingInlineEnd: at( 'paddingInlineEnd' ),
		marginBlockStart: at( 'marginBlockStart' ),
		marginBlockEnd: at( 'marginBlockEnd' ),
		backgroundColor: at( 'backgroundColor' ),
		// Four longhands, matching render.php. Until v2 this was the `borderRadius` shorthand fed
		// from one attribute, which is exactly the lie the v2 split removed.
		borderStartStartRadius: at( 'borderStartStartRadius' ),
		borderStartEndRadius: at( 'borderStartEndRadius' ),
		borderEndStartRadius: at( 'borderEndStartRadius' ),
		borderEndEndRadius: at( 'borderEndEndRadius' ),
	};
}

function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );
	const themeColors = usePaletteColors();

	const blockProps = useBlockProps( { style: previewStyle( attributes ) } );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		template: [ [ 'jumpblocks/text', {} ] ],
	} );

	const Tag = TAGS.includes( attributes.tagName ) ? attributes.tagName : 'div';

	const set = ( name ) => ( value ) => setAttributes( { [ name ]: value } );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Width', 'jumpblocks' ) }
						icon={ toolbarIcon( 'expand' ) }
						options={ WIDTHS }
						value={ attributes.width }
						fallback="content"
						onChange={ ( next ) => setAttributes( { width: 'content' === next ? undefined : next } ) }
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
				<PanelBody title={ __( 'Layout', 'jumpblocks' ) }>
					<SelectControl
						label={ __( 'HTML element', 'jumpblocks' ) }
						value={ Tag }
						options={ TAGS.map( ( tag ) => ( { label: `<${ tag }>`, value: tag } ) ) }
						onChange={ set( 'tagName' ) }
						{ ...NEXT_CONTROL_PROPS }
					/>
				</PanelBody>

				<PanelBody title={ __( 'Spacing', 'jumpblocks' ) }>
					<BoxSpacingControl
						label={ __( 'Padding', 'jumpblocks' ) }
						values={ partValues( attributes, PADDING_SIDES ) }
						onChange={ partWriter( setAttributes, PADDING_SIDES ) }
					/>
					{ /*
					 * Margin keeps two single controls rather than a box: the container has only
					 * block-axis margins today. Showing four fields where two are permanently dead
					 * would be a control that lies about what the block can do.
					 */ }
					<SpacingControl label={ __( 'Margin top', 'jumpblocks' ) } value={ attributes.marginBlockStart } onChange={ set( 'marginBlockStart' ) } />
					<SpacingControl label={ __( 'Margin bottom', 'jumpblocks' ) } value={ attributes.marginBlockEnd } onChange={ set( 'marginBlockEnd' ) } />
				</PanelBody>

				<PanelBody title={ __( 'Background', 'jumpblocks' ) } initialOpen={ false }>
					<ColorControl value={ attributes.backgroundColor } onChange={ set( 'backgroundColor' ) } themeColors={ themeColors } />
				</PanelBody>

				<PanelBody title={ __( 'Border', 'jumpblocks' ) } initialOpen={ false }>
					<BoxRadiusControl
						label={ __( 'Corner radius', 'jumpblocks' ) }
						values={ partValues( attributes, RADIUS_CORNERS ) }
						onChange={ partWriter( setAttributes, RADIUS_CORNERS ) }
					/>
				</PanelBody>
			</InspectorControls>

			<Tag { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: containerIcon,
	edit: Edit,
	save: () => <InnerBlocks.Content />,
	deprecated,
	transforms: {
		to: [
			{
				type: 'block',
				blocks: [ 'jumpblocks/row' ],
				/**
				 * Convert a Container into a one-column Row.
				 *
				 * The children are wrapped in a Column rather than becoming the Row's own
				 * children, because a Row holds Columns — the same two levels a Row has at any
				 * count, so a converted Container behaves like one that was built as a Row.
				 *
				 * `uniqueId` is deliberately **not** carried across: it scopes the generated CSS,
				 * and reusing it would give the new block the old block's stylesheet.
				 *
				 * @param {Object} attributes  Container attributes.
				 * @param {Array}  innerBlocks Its children.
				 * @return {Object} The Row.
				 */
				transform: ( attributes, innerBlocks ) => {
					const {
						uniqueId: unusedId,
						schemaVersion: unusedVersion,
						blockGap,
						...carried
					} = attributes;

					return createBlock(
						'jumpblocks/row',
						{
							...carried,
							columns: 1,
							columnWidths: [ 100 ],
							// A container's `blockGap` spaced its stacked children, which is what
							// `rowGap` does on a one-column Row.
							//
							// This transform is now the *only* place the value means anything. The
							// container emitted `--jb-block-gap` and no stylesheet ever read it, so
							// the control spaced nothing — found by the "written and never read"
							// gate. Making it work needs `display: flex` on the container, and this
							// block is retired (ADR-021): it exists so saved content keeps
							// rendering, and must not gain a layout model it never had. So the
							// control and the emission are gone, the attribute stays, and a value
							// somebody set before today still becomes a real gap on conversion.
							...( undefined === blockGap ? {} : { rowGap: blockGap } ),
						},
						[ createBlock( 'jumpblocks/column', {}, innerBlocks ) ],
					);
				},
			},
		],
	},
} );
