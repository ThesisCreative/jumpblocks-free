/**
 * Column — one cell of a Row. ADR-019.
 *
 * The column has **no width control**, deliberately. Widths belong to the Row, which states all of
 * them in one `grid-template-columns`; a width here would be a second place to set one value and
 * there is no correct answer when the two disagree.
 *
 * Its inspector is therefore short, and that is the design rather than an omission: a column is a
 * place to put blocks, and almost everything a designer wants to say about the arrangement is a
 * property of the row around it.
 */

import { registerBlockType } from '@wordpress/blocks';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import {
	InnerBlocks,
	BlockControls,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';

import { InspectorShell, toCss, useBreakpoint, UI, SHADOW_PRESETS, resolveStateAt, isSetAtState, resolve, setAt } from '@jumpblocks/controls';

import metadata from './block.json';
import deprecated from './deprecated/index.js';
import { fallbackSave, withFallback } from '../../shared/fallbackSave.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, ToolbarLink, toolbarIcon } from '../../shared/toolbar/index.js';
import { columnIcon } from '../../shared/icons.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { MARGIN_SIDES, PADDING_SIDES, RADIUS_CORNERS } from '../../shared/boxAttributes.js';
import {
	borderSetting,
	boxSetting,
	colorSetting,
	dropdownSetting,
	lengthSetting,
	shadowSetting,
	switchSetting,
	textSetting,
	trackSetting,
} from '../../shared/ui.js';
import { MediaField } from '../../shared/MediaField.js';
import './style.css';
import { hoverLiftSection, liftGates, liftStyle } from '../../shared/sections/hoverLift.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { overlayControls, overlayHoverControls } from '../../shared/sections/overlay.js';

const SCHEMA_VERSION = 2;

/**
 * Does this column actually render a link?
 *
 * The one definition, mirrored by `render.php`. Both a URL *and* a label are required — see the
 * Link section for why a label with no name is not shipped — and having the condition in one place
 * is what keeps the canvas's hover styling and the page's anchor from disagreeing.
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when the column is a link.
 */
function linkIsLive( attributes ) {
	return Boolean( attributes.linkUrl?.trim() && attributes.linkLabel?.trim() );
}

/**
 * The Link section — a whole column that is one link.
 *
 * ## Why this is a layout capability and not a button
 *
 * The validated site's entire section navigation is five columns, each carrying a link, a hover
 * background and a height. A linked, hoverable box is a *layout* primitive on a real site, and
 * saying "use a button" produces something that is not the same object — a button is a control
 * inside a box, this is the box.
 *
 * ## Why a stretched overlay rather than an anchor around the content
 *
 * A column holds arbitrary blocks, and arbitrary blocks include links and buttons. An `<a>` around
 * them is invalid HTML — the parser unnests it — and the result is unpredictable rather than merely
 * imperfect. So the link is a sibling that covers the column, and `style.css` lifts anything
 * interactive back above it, so a button inside a linked column is still a button.
 *
 * ## Why the label is required
 *
 * The overlay has no text of its own. Without a label it would be an anchor with no accessible
 * name, which a screen reader announces as "link" and nothing else, and which fails axe. Rather
 * than render that, **no label means no link**, and the panel says so where the decision is made.
 * A field that silently produces broken output is worse than a field that refuses.
 *
 * @return {Object} A panel section.
 */
function linkSection() {
	return {
		id: 'link',
		tab: 'advanced',
		title: __( 'Link', 'jumpblocks' ),
		controls: [
			textSetting( { id: 'linkUrl', label: __( 'Link', 'jumpblocks' ), keywords: 'link url href clickable card box navigation', long: true, type: 'url', placeholder: 'https://' } ),
			switchSetting( { id: 'linkTarget', label: __( 'Open in a new tab', 'jumpblocks' ), keywords: 'target blank new tab window', when: ( attributes ) => Boolean( attributes.linkUrl ) } ),
			// No label, no link: the label field's error says so (Phase 2 decision, 2026-11-19).
			textSetting( {
				id: 'linkLabel',
				label: __( 'Link label', 'jumpblocks' ),
				keywords: 'accessible name label screen reader aria accessibility warning',
				long: true,
				placeholder: __( 'Where the link goes', 'jumpblocks' ),
				when: ( attributes ) => Boolean( attributes.linkUrl ),
				error: ( attributes ) => ( attributes.linkUrl && ! attributes.linkLabel?.trim() ? __( 'Needed: without a label the column is not linked.', 'jumpblocks' ) : '' ),
			} ),
		],
	};
}

/**
 * Preview styles for the editor canvas.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style object.
 */
function previewStyle( attributes, breakpoint ) {
	/*
	 * A value may be a state map (`{ default, hover }`, Styles\States), which the page resolves and
	 * the canvas used to hand to CSS as an object — drawing nothing (proposals 2026-11-17, C1). The
	 * canvas reads the resting state; a hover entry feeds the hover property when no split
	 * `…Hover` attribute is set, as the page does.
	 */
	const at = ( name, state = 'default' ) => toCss( resolveStateAt( attributes[ name ], state, breakpoint ) ) ?? undefined;
	const hoverOf = ( name ) => at( `${ name }Hover` ) ?? ( isSetAtState( attributes[ name ], 'hover' ) ? at( name, 'hover' ) : undefined );
	return {
		justifyContent: at( 'justifyContent' ),
		minHeight: at( 'minHeight' ),
		textAlign: at( 'textAlign' ),
		paddingBlockStart: at( 'paddingBlockStart' ),
		paddingBlockEnd: at( 'paddingBlockEnd' ),
		/*
		 * The inline padding as custom properties rather than as the longhands, matching
		 * `render.php`. Writing the longhand here is what broke content-edge alignment in the
		 * canvas: an inline `padding-inline-start` beats the `[data-content-edge]` rule at any
		 * specificity, so the page drew the inset and the editor drew the designer's padding.
		 */
		'--jb-column-pad-is': at( 'paddingInlineStart' ),
		'--jb-column-pad-ie': at( 'paddingInlineEnd' ),
		marginBlockStart: at( 'marginBlockStart' ),
		marginBlockEnd: at( 'marginBlockEnd' ),
		marginInlineStart: at( 'marginInlineStart' ),
		marginInlineEnd: at( 'marginInlineEnd' ),

		/*
		 * Color and its hover as custom properties rather than as `background-color` directly, so
		 * `style.css` composes them and `:hover` works in the canvas without the editor having to
		 * simulate a state it cannot observe. The same reasoning that moved Highlight+ off
		 * descendant selectors: a rule both contexts can run beats a rule one context generates.
		 */
		'--jb-column-bg': at( 'backgroundColor' ),
		'--jb-column-bg-hover': hoverOf( 'backgroundColor' ),
		...liftStyle( attributes, toCss, 'column' ),
		'--jb-column-text': at( 'textColor' ),
		'--jb-column-text-hover': hoverOf( 'textColor' ),

		// The editor previews from the stored URL; the page resolves the attachment id. See
		// `MediaField` for why those are two different values doing two different jobs.
		'--jb-column-image': attributes.backgroundImageUrl
			? `url("${ attributes.backgroundImageUrl }")`
			: undefined,
		'--jb-column-bg-size': at( 'backgroundSize' ),
		'--jb-column-bg-repeat': at( 'backgroundRepeat' ),
		'--jb-column-bg-x': at( 'backgroundPositionX' ),
		'--jb-column-bg-y': at( 'backgroundPositionY' ),

		// Sticky, overlay and resting shadow (ADR-118), as the custom properties `render.php` writes.
		'--jb-column-sticky-offset': at( 'stickyOffset' ),
		'--jb-column-overlay-color': at( 'overlayColor' ),
		'--jb-column-overlay-angle': at( 'overlayGradientAngle' ),
		'--jb-column-overlay-from': at( 'overlayGradientFrom' ),
		'--jb-column-overlay-from-pos': at( 'overlayGradientFromPosition' ),
		'--jb-column-overlay-to': at( 'overlayGradientTo' ),
		'--jb-column-overlay-to-pos': at( 'overlayGradientToPosition' ),
		'--jb-column-overlay-opacity': at( 'overlayOpacity' ),
		'--jb-column-overlay-blend': at( 'overlayBlend' ),
		'--jb-column-overlay-color-hover': at( 'overlayColorHover' ),
		'--jb-column-overlay-from-hover': at( 'overlayGradientFromHover' ),
		'--jb-column-overlay-from-pos-hover': at( 'overlayGradientFromPositionHover' ),
		'--jb-column-overlay-to-hover': at( 'overlayGradientToHover' ),
		'--jb-column-overlay-to-pos-hover': at( 'overlayGradientToPositionHover' ),
		'--jb-column-overlay-opacity-hover': at( 'overlayOpacityHover' ),
		'--jb-column-shadow-x': at( 'shadowX' ),
		'--jb-column-shadow-y': at( 'shadowY' ),
		'--jb-column-shadow-blur': at( 'shadowBlur' ),
		'--jb-column-shadow-spread': at( 'shadowSpread' ),
		'--jb-column-shadow-color': at( 'shadowColor' ),

		borderColor: at( 'borderColor' ),
		borderStyle: at( 'borderStyle' ),
		borderBlockStartWidth: at( 'borderBlockStartWidth' ),
		borderInlineEndWidth: at( 'borderInlineEndWidth' ),
		borderBlockEndWidth: at( 'borderBlockEndWidth' ),
		borderInlineStartWidth: at( 'borderInlineStartWidth' ),
		borderStartStartRadius: at( 'borderStartStartRadius' ),
		borderStartEndRadius: at( 'borderStartEndRadius' ),
		borderEndStartRadius: at( 'borderEndStartRadius' ),
		borderEndEndRadius: at( 'borderEndEndRadius' ),
	};
}

/**
 * Does the column place its own content (Middle, Bottom or Spread, at any screen size)?
 *
 * @param {*} justify Stored `justifyContent` (a value, or one per screen size).
 * @return {boolean} True when it does.
 */
/** Content position, with the panel's values and drawings. */
const TOOLBAR_JUSTIFY = [
	{ value: 'flex-start', label: __( 'Top', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignTop' ) },
	{ value: 'center', label: __( 'Middle', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignMiddle' ) },
	{ value: 'flex-end', label: __( 'Bottom', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignBottom' ) },
	{ value: 'space-between', label: __( 'Spread', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignSpread' ) },
];

const placesContent = ( justify ) =>
	( justify && 'object' === typeof justify ? Object.values( justify ) : [ justify ] ).some( ( v ) =>
		[ 'center', 'flex-end', 'space-between' ].includes( v ),
	);

/**
 * The Column's panel, on the settings UI library (Phase 3).
 *
 * @param {Object} options             Options.
 * @param {Array}  options.themeColors Our palette.
 * @return {Array} Section descriptors.
 */
function columnPanels( { themeColors } ) {
	return [
		{
			id: 'alignment',
			tab: 'layout',
			title: __( 'Alignment', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'justifyContent',
					label: __( 'Vertical', 'jumpblocks' ),
					keywords: 'align vertical top middle bottom',
					responsive: true,
					options: [
						{ value: 'flex-start', label: __( 'Top', 'jumpblocks' ), icon: 'alignTop' },
						{ value: 'center', label: __( 'Middle', 'jumpblocks' ), icon: 'alignMiddle' },
						{ value: 'flex-end', label: __( 'Bottom', 'jumpblocks' ), icon: 'alignBottom' },
						{ value: 'space-between', label: __( 'Spread', 'jumpblocks' ), icon: 'alignSpread' },
					],
				} ),
				trackSetting( {
					id: 'textAlign',
					label: __( 'Text alignment', 'jumpblocks' ),
					keywords: 'align text left center right',
					responsive: true,
					iconOnly: true,
					options: [
						{ value: 'left', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'right', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
					],
				} ),
			],
		},
		{
			id: 'sizing',
			tab: 'layout',
			title: __( 'Sizing', 'jumpblocks' ),
			controls: [
				// The background (color, image, gradient, overlay) reaches the parent Row's edge on that
				// side; the content stays in its track (ADR-123). Stored as contentEdge, as before.
				trackSetting( {
					id: 'contentEdge',
					label: __( 'Extend background', 'jumpblocks' ),
					keywords: 'extend background bleed split half full width edge page align to page width',
					defaultValue: 'none',
					options: [
						{ value: 'none', label: __( 'No', 'jumpblocks' ) },
						{ value: 'start', label: __( 'Left', 'jumpblocks' ) },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ) },
						{ value: 'both', label: __( 'Both', 'jumpblocks' ) },
					],
				} ),
				lengthSetting( { id: 'minHeight', label: __( 'Min. height', 'jumpblocks' ), keywords: 'minimum height tall vh viewport card equal', placeholder: __( 'Auto', 'jumpblocks' ) } ),
			],
		},
		{
			id: 'sticky',
			tab: 'layout',
			title: __( 'Sticky', 'jumpblocks' ),
			controls: [
				switchSetting( { id: 'sticky', label: __( 'Stick while scrolling', 'jumpblocks' ), keywords: 'sticky fixed sidebar scroll pin follow position', on: 'top' } ),
				lengthSetting( { id: 'stickyOffset', label: __( 'Extra offset', 'jumpblocks' ), keywords: 'sticky offset top gap distance header', placeholder: '0', when: ( attributes ) => 'top' === attributes.sticky } ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'padding', label: __( 'Padding', 'jumpblocks' ), keywords: 'space spacing inset', map: PADDING_SIDES, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'margin', label: __( 'Margin', 'jumpblocks' ), keywords: 'space spacing outset negative overlap pull', map: MARGIN_SIDES, steps: UI.SPACING_STEPS } ),
			],
		},
		{
			id: 'background',
			tab: 'styles',
			title: __( 'Background', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'backgroundColor', label: __( 'Background', 'jumpblocks' ), keywords: 'fill', themeColors, responsive: true } ),
				colorSetting( { id: 'backgroundColorHover', label: __( 'Background on hover', 'jumpblocks' ), keywords: 'fill hover interactive link card', themeColors, responsive: true } ),
				{
					id: 'backgroundImage',
					attributes: [ 'backgroundImageId', 'backgroundImageUrl' ],
					library: true,
					label: __( 'Image', 'jumpblocks' ),
					keywords: 'image photo picture media background',
					// The existing picker inside a library row, for now; it sits over the color.
					render: ( { attributes, setAttributes, state, reset } ) => (
						<UI.Row label={ __( 'Image', 'jumpblocks' ) } state={ state } onReset={ reset }>
							<MediaField
								id={ attributes.backgroundImageId }
								url={ attributes.backgroundImageUrl }
								x={ attributes.backgroundPositionX }
								y={ attributes.backgroundPositionY }
								onSelect={ ( { id, url } ) => setAttributes( { backgroundImageId: id, backgroundImageUrl: url } ) }
								onClear={ () => setAttributes( { backgroundImageId: undefined, backgroundImageUrl: undefined } ) }
								onFocal={ ( { x, y } ) => setAttributes( { backgroundPositionX: x, backgroundPositionY: y } ) }
							/>
						</UI.Row>
					),
				},
				trackSetting( {
					id: 'backgroundSize',
					label: __( 'Fit', 'jumpblocks' ),
					keywords: 'cover contain fit scale image size',
					responsive: true,
					defaultValue: 'cover',
					options: [
						{ value: 'cover', label: __( 'Cover', 'jumpblocks' ) },
						{ value: 'contain', label: __( 'Contain', 'jumpblocks' ) },
						{ value: 'auto', label: __( 'Original', 'jumpblocks' ) },
					],
					when: ( attributes ) => Boolean( attributes.backgroundImageId ),
				} ),
				dropdownSetting( {
					id: 'backgroundRepeat',
					label: __( 'Repeat', 'jumpblocks' ),
					keywords: 'tile repeat pattern',
					responsive: true,
					placeholder: __( 'No repeat', 'jumpblocks' ),
					items: [
						{ value: '', label: __( 'No repeat', 'jumpblocks' ) },
						{ value: 'repeat', label: __( 'Tile', 'jumpblocks' ) },
						{ value: 'repeat-x', label: __( 'Tile across', 'jumpblocks' ) },
						{ value: 'repeat-y', label: __( 'Tile down', 'jumpblocks' ) },
					],
					when: ( attributes ) => Boolean( attributes.backgroundImageId ),
				} ),
			],
		},
		{
			id: 'overlay',
			tab: 'styles',
			title: __( 'Overlay', 'jumpblocks' ),
			controls: [ ...overlayControls( { themeColors, positions: true } ), ...overlayHoverControls( { themeColors } ) ],
		},
		{
			id: 'border',
			tab: 'styles',
			title: __( 'Borders & shadows', 'jumpblocks' ),
			controls: [
				borderSetting( { keywords: 'stroke outline rule', themeColors } ),
				boxSetting( { id: 'borderRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'rounded corner radius', map: RADIUS_CORNERS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				shadowSetting( {
					id: 'shadowPreset',
					label: __( 'Shadow', 'jumpblocks' ),
					names: { enabled: 'shadowEnabled', preset: 'shadowPreset', color: 'shadowColor', x: 'shadowX', y: 'shadowY', blur: 'shadowBlur', spread: 'shadowSpread' },
					presets: SHADOW_PRESETS,
					themeColors,
				} ),
			],
		},
		{
			id: 'text',
			tab: 'styles',
			title: __( 'Text', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'textColor', label: __( 'Text color', 'jumpblocks' ), keywords: 'foreground', themeColors, responsive: true } ),
				colorSetting( { id: 'textColorHover', label: __( 'Text color on hover', 'jumpblocks' ), keywords: 'foreground hover interactive', themeColors, responsive: true } ),
			],
		},
		linkSection(),
		hoverLiftSection( { themeColors } ),
		visibilitySection(),
		customCssSection(),
	].filter( Boolean );
}

function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );
	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();

	// An empty column gets a centered inserter rather than the row-level appender in a corner, which
	// in a three-column layout could not say *which* column it would fill.
	const isEmpty = useSelect(
		( select ) => 0 === select( 'core/block-editor' ).getBlocks( clientId ).length,
		[ clientId ],
	);

	const blockProps = useBlockProps( {
		className: isEmpty ? 'jb-column-block is-empty' : 'jb-column-block',
		style: previewStyle( attributes, breakpoint ),
		// The same gate `render.php` writes, so `style.css` behaves identically in both contexts.
		'data-jb-link': linkIsLive( attributes ) ? '1' : undefined,
		...liftGates( attributes ),
		// Sticky, overlay and resting shadow (ADR-118): the gates `render.php` writes.
		'data-jb-sticky': 'top' === attributes.sticky ? 'top' : undefined,
		'data-overlay': [ 'color', 'gradient' ].includes( attributes.overlayType ) ? attributes.overlayType : undefined,
		'data-jb-shadow': attributes.shadowEnabled ? '' : undefined,
		// The column aligns its own content: Match heights leaves its blocks unstretched (render.php).
		'data-jb-valign': placesContent( attributes.justifyContent ) ? '' : undefined,
		// `none` writes nothing, matching `render.php` — the stylesheet gates on the attribute
		// existing at all.
		'data-content-edge':
			'none' === ( attributes.contentEdge ?? 'none' ) ? undefined : attributes.contentEdge,
	} );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		templateLock: false,
		renderAppender: isEmpty ? InnerBlocks.ButtonBlockAppender : undefined,
	} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Content position', 'jumpblocks' ) }
						options={ TOOLBAR_JUSTIFY }
						value={ resolve( attributes.justifyContent, breakpoint ) }
						fallback="flex-start"
						responsive
						onChange={ ( next ) => setAttributes( { justifyContent: setAt( attributes.justifyContent, breakpoint, next ) } ) }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					{ /* The label stays a sidebar field: without one the column is not linked (see linkIsLive). */ }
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
					panels={ columnPanels( { themeColors } ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
					emptyNote={ __( 'Nothing set here yet — this column inherits from the Row.', 'jumpblocks' ) }
				/>
			</InspectorControls>

			<div { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: columnIcon,
	/*
	 * **No `__experimentalLabel`.** ADR-020.
	 *
	 * Design asked List View to mark empty columns. That hook is a pure function of the block's own
	 * attributes, so it needed emptiness stored *as an attribute* — and writing that attribute the
	 * moment a block was inserted re-rendered the column's subtree, which stole focus from the block
	 * the user had just added. Typing into a fresh Text+ was impossible.
	 *
	 * A List View nicety is not worth breaking the primary interaction of the editor, and there is
	 * no version of "write content, re-render the thing containing it" that is safe here. The label
	 * needs a mechanism that can read the store, which this hook is not.
	 */

	edit: Edit,
	save: fallbackSave( 'jumpblocks/column', true ),
	deprecated: withFallback( metadata, deprecated ),
} );
