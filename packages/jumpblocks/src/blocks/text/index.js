/**
 * Text — a paragraph or heading on the type scale.
 */

import { registerBlockType } from '@wordpress/blocks';
import { useMemo, useState } from '@wordpress/element';
import { useRefEffect } from '@wordpress/compose';
import { MenuItem } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	BlockSettingsMenuControls,
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';

import { InspectorShell, UI, toCss, resolve, setAt, setAtState, useBreakpoint, resolveState, resolveStateAt, isSetAtState } from '@jumpblocks/controls';

/** This block's tabs. See the note at `InspectorShell`'s `tabs` prop. */
const TEXT_TABS = [
	{ id: 'styles', label: __( 'Text', 'jumpblocks' ), icon: 'tabText' },
	{ id: 'layout', label: __( 'Layout', 'jumpblocks' ) },
	{ id: 'advanced', label: __( 'Advanced', 'jumpblocks' ), short: __( 'Adv.', 'jumpblocks' ) },
];

import { gradientGates, gradientStyle } from '../../shared/gradientParts.js';
import metadata from './block.json';
import { fallbackSave, withFallback } from '../../shared/fallbackSave.js';
import deprecated from './deprecated/index.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';

/*
 * Stamped from here on. This block stored no schema version at all, which was harmless while it had
 * no migrations — and stopped being harmless the moment it gained one: with nothing stored, every
 * parse reads the content as v1 and re-runs a migration that has already been applied.
 */
const SCHEMA_VERSION = 2;
import { enterSplit } from '../../shared/enterSplit.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, toolbarIcon } from '../../shared/toolbar/index.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { registerHighlightFormat } from './highlight.js';
import { registerScreenReaderFormat } from './screenReaderText.js';
import { textPanels, TAGS, canWrapLink } from './panels.js';
// Imported so wp-scripts bundles it. A `style` entry in block.json alone does nothing: the
// build only emits CSS that JavaScript imports, so this file silently never loaded — the
// highlight showed the browser's default yellow in the editor and lost its padding on the page.
import './style.css';
import { textIcon } from '../../shared/icons.js';
import { IconMark, findIcon } from '../../shared/IconMark.js';
import { resolveBorders } from '../../shared/borderSides.js';

/** Toolbar choices (ADR-157): the tag, the type-scale size, and text alignment with the sidebar's drawings. */
const TOOLBAR_TAGS = [ 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div' ].map( ( value ) => ( {
	value,
	label: 'p' === value ? 'P' : value.replace( /^h/, 'H' ),
} ) );
const TOOLBAR_SIZES = [ { value: undefined, label: __( 'Default', 'jumpblocks' ) }, ...UI.FONT_SIZE_STEPS ];
const TOOLBAR_ALIGN = [
	{ value: 'start', label: __( 'Align left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
	{ value: 'center', label: __( 'Align center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
	{ value: 'end', label: __( 'Align right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
];

/**
 * Is a middle stop stored for this gradient? `render.php` asks the same question (ADR-096).
 *
 * CSS cannot leave out a stop whose variable is unset, so the three-stop rule is gated by a data
 * attribute rather than by the variable. No middle color, no attribute, and the two-stop gradient
 * is exactly what it was before the middle stop existed.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} prefix     `text` or `highlight`.
 * @return {boolean} True when the middle stop should render.
 */
function gradientVia( attributes, prefix ) {
	const value = attributes[ `${ prefix }GradientVia` ];
	return undefined !== value && null !== value && '' !== value;
}

/**
 * The editor preview reflects the **active breakpoint**, not desktop.
 *
 * It used to always show desktop. That was merely incomplete while the canvas never moved; once
 * the breakpoint switcher started resizing the canvas it became actively misleading — a mobile
 * canvas showing desktop values looks like a faithful preview and is not. A fluid `clamp()` makes
 * it worse, because it *does* shrink with the canvas, so the wrong value looks like the right one
 * responding.
 *
 * Instance CSS is generated server-side and does not exist in the editor, so this inline style is
 * the only thing standing between the designer and a lie (Principle 5).
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style for the block wrapper.
 */
function previewStyle( attributes, breakpoint ) {
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	attributes = resolveBorders( attributes, [ '', 'highlight' ] );

	// A state map (`{ default, hover }`) reads its resting state, as the page does (C1).
	const at = ( name ) => resolveStateAt( attributes[ name ], 'default', breakpoint );
	const css = ( name ) => toCss( at( name ) ) ?? undefined;

	return {
		fontSize: css( 'fontSize' ),
		fontFamily: css( 'fontFamily' ),
		fontWeight: at( 'fontWeight' ) ?? undefined,
		lineHeight: at( 'lineHeight' ) ?? undefined,
		letterSpacing: css( 'letterSpacing' ),
		textTransform: at( 'textTransform' ) ?? undefined,
		fontStyle: at( 'fontStyle' ) ?? undefined,
		textDecoration: at( 'textDecoration' ) ?? undefined,
		color: css( 'textColor' ),
		backgroundColor: css( 'backgroundColor' ),
		// Max width › Reading (ADR-123): the site's Reading width, as render.php writes it.
		maxWidth: 'reading' === at( 'maxWidth' ) ? 'var(--jb--widths--content, 42rem)' : css( 'maxWidth' ),
		paddingBlockStart: css( 'paddingBlockStart' ),
		paddingBlockEnd: css( 'paddingBlockEnd' ),
		paddingInlineStart: css( 'paddingInlineStart' ),
		paddingInlineEnd: css( 'paddingInlineEnd' ),
		borderBlockStartWidth: css( 'borderBlockStartWidth' ),
		borderInlineEndWidth: css( 'borderInlineEndWidth' ),
		borderBlockEndWidth: css( 'borderBlockEndWidth' ),
		borderInlineStartWidth: css( 'borderInlineStartWidth' ),
		borderStyle: at( 'borderStyle' ) ?? undefined,
		borderColor: css( 'borderColor' ),
		borderBlockStartColor: css( 'borderBlockStartColor' ),
		borderInlineEndColor: css( 'borderInlineEndColor' ),
		borderBlockEndColor: css( 'borderBlockEndColor' ),
		borderInlineStartColor: css( 'borderInlineStartColor' ),
		borderBlockStartStyle: at( 'borderBlockStartStyle' ) ?? undefined,
		borderInlineEndStyle: at( 'borderInlineEndStyle' ) ?? undefined,
		borderBlockEndStyle: at( 'borderBlockEndStyle' ) ?? undefined,
		borderInlineStartStyle: at( 'borderInlineStartStyle' ) ?? undefined,
		borderStartStartRadius: css( 'borderStartStartRadius' ),
		borderStartEndRadius: css( 'borderStartEndRadius' ),
		borderEndStartRadius: css( 'borderEndStartRadius' ),
		borderEndEndRadius: css( 'borderEndEndRadius' ),
		marginBlockStart: css( 'marginBlockStart' ),
		marginBlockEnd: css( 'marginBlockEnd' ),
		marginInlineStart: css( 'marginInlineStart' ),
		marginInlineEnd: css( 'marginInlineEnd' ),
		textAlign: at( 'textAlign' ) ?? undefined,
		// Component properties for elements inside the block. The server emits these too; setting
		// them here is what makes the editor match the page, because the server's instance CSS
		// does not exist in the editor.
		'--jb-icon-size': css( 'iconSize' ),
		'--jb-icon-color': css( 'iconColor' ),
		'--jb-icon-hover-color': css( 'iconHoverColor' ),
		'--jb-icon-gap': css( 'iconGap' ),
		'--jb-icon-pad-bs': css( 'iconPaddingBlockStart' ),
		'--jb-icon-pad-be': css( 'iconPaddingBlockEnd' ),
		'--jb-icon-pad-is': css( 'iconPaddingInlineStart' ),
		'--jb-icon-pad-ie': css( 'iconPaddingInlineEnd' ),
		'--jb-icon-valign': at( 'iconVerticalAlign' ) ?? undefined,
		'--jb-icon-bg': css( 'iconBackgroundColor' ),
		'--jb-icon-bg-hover': css( 'iconBackgroundHoverColor' ),
		'--jb-icon-radius-ss': css( 'iconRadiusStartStart' ),
		'--jb-icon-radius-se': css( 'iconRadiusStartEnd' ),
		'--jb-icon-radius-ee': css( 'iconRadiusEndEnd' ),
		'--jb-icon-radius-es': css( 'iconRadiusEndStart' ),
		'--jb-link-color': css( 'linkColor' ),
		// The split attribute, else a hover entry in a state-map linkColor (C1).
		'--jb-link-hover-color': css( 'linkHoverColor' ) ?? ( isSetAtState( attributes.linkColor, 'hover' ) ? toCss( resolve( resolveState( attributes.linkColor, 'hover' ), breakpoint ) ) ?? undefined : undefined ),
		// Matches render.php: the hover half rides on a data attribute, not this value.
		'--jb-link-decoration':
			'underline-on-hover' === at( 'linkStyle' ) ? 'none' : at( 'linkStyle' ) ?? undefined,
		'--jb-highlight-color': css( 'highlightColor' ),
		'--jb-highlight-bg': css( 'highlightBackgroundColor' ),
		'--jb-highlight-font-size': css( 'highlightFontSize' ),
		'--jb-highlight-font-family': css( 'highlightFontFamily' ),
		'--jb-highlight-font-weight': at( 'highlightFontWeight' ) ?? undefined,
		'--jb-highlight-line-height': at( 'highlightLineHeight' ) ?? undefined,
		'--jb-highlight-letter-spacing': css( 'highlightLetterSpacing' ),
		'--jb-highlight-text-transform': at( 'highlightTextTransform' ) ?? undefined,
		'--jb-highlight-border-bs': css( 'highlightBorderBlockStartWidth' ),
		'--jb-highlight-border-ie': css( 'highlightBorderInlineEndWidth' ),
		'--jb-highlight-border-be': css( 'highlightBorderBlockEndWidth' ),
		'--jb-highlight-border-is': css( 'highlightBorderInlineStartWidth' ),
		'--jb-highlight-border-style': at( 'highlightBorderStyle' ) ?? undefined,
		'--jb-highlight-border-color': css( 'highlightBorderColor' ),
		'--jb-highlight-border-bs-color': css( 'highlightBorderBlockStartColor' ),
		'--jb-highlight-border-ie-color': css( 'highlightBorderInlineEndColor' ),
		'--jb-highlight-border-be-color': css( 'highlightBorderBlockEndColor' ),
		'--jb-highlight-border-is-color': css( 'highlightBorderInlineStartColor' ),
		'--jb-highlight-border-bs-style': at( 'highlightBorderBlockStartStyle' ) ?? undefined,
		'--jb-highlight-border-ie-style': at( 'highlightBorderInlineEndStyle' ) ?? undefined,
		'--jb-highlight-border-be-style': at( 'highlightBorderBlockEndStyle' ) ?? undefined,
		'--jb-highlight-border-is-style': at( 'highlightBorderInlineStartStyle' ) ?? undefined,
		'--jb-highlight-radius-ss': css( 'highlightBorderStartStartRadius' ),
		'--jb-highlight-radius-se': css( 'highlightBorderStartEndRadius' ),
		'--jb-highlight-radius-es': css( 'highlightBorderEndStartRadius' ),
		'--jb-highlight-radius-ee': css( 'highlightBorderEndEndRadius' ),
		'--jb-highlight-pad-bs': css( 'highlightPaddingBlockStart' ),
		'--jb-highlight-pad-be': css( 'highlightPaddingBlockEnd' ),
		'--jb-highlight-pad-is': css( 'highlightPaddingInlineStart' ),
		'--jb-highlight-pad-ie': css( 'highlightPaddingInlineEnd' ),
		'--jb-grad-angle': css( 'textGradientAngle' ),
		'--jb-grad-from': css( 'textGradientFrom' ),
		'--jb-grad-from-pos': css( 'textGradientFromPosition' ),
		'--jb-grad-to': css( 'textGradientTo' ),
		'--jb-grad-to-pos': css( 'textGradientToPosition' ),
		'--jb-grad-via': css( 'textGradientVia' ),
		'--jb-grad-via-pos': css( 'textGradientViaPosition' ),
		'--jb-hl-grad-angle': css( 'highlightGradientAngle' ),
		'--jb-hl-grad-from': css( 'highlightGradientFrom' ),
		'--jb-hl-grad-from-pos': css( 'highlightGradientFromPosition' ),
		'--jb-hl-grad-via': css( 'highlightGradientVia' ),
		'--jb-hl-grad-via-pos': css( 'highlightGradientViaPosition' ),
		'--jb-hl-grad-to': css( 'highlightGradientTo' ),
		'--jb-hl-grad-to-pos': css( 'highlightGradientToPosition' ),
		...gradientStyle( 'background', 'jb-bg-grad', css ),
		...gradientStyle( 'highlightBackground', 'jb-hlbg-grad', css ),
		writingMode: at( 'writingMode' ) ?? undefined,
		textOrientation: at( 'textOrientation' ) ?? undefined,
		maxHeight: css( 'maxHeight' ),
		// Gated the same way `render.php` gates it, so the toggle means the same thing in both.
		...( attributes.textShadowEnabled
			? {
				'--jb-shadow-x': css( 'textShadowX' ),
				'--jb-shadow-y': css( 'textShadowY' ),
				'--jb-shadow-blur': css( 'textShadowBlur' ),
				'--jb-shadow-color': css( 'textShadowColor' ),
			}
			: {} ),
	};
}

function Edit( { attributes, setAttributes, clientId, onReplace } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );
	const themeColors = usePaletteColors();

	const [ breakpoint ] = useBreakpoint();
	const Tag = TAGS.includes( attributes.tagName ) ? attributes.tagName : 'p';
	const set = ( name ) => ( value ) => setAttributes( { [ name ]: value } );

	const icon = findIcon( attributes.iconName );

	// Characters per line, measured in the canvas, for the readability alert (ADR-123).
	const [ lineChars, setLineChars ] = useState( null );
	const measureRef = useRefEffect( ( el ) => {
		const measure = () => {
			const size = parseFloat( el.ownerDocument.defaultView.getComputedStyle( el ).fontSize ) || 16;
			// Long enough to wrap more than once, or a short line is no reading problem.
			const long = ( el.textContent ?? '' ).length > 160;
			// An average character is about half the font size wide.
			setLineChars( long ? Math.round( el.clientWidth / ( size * 0.5 ) ) : null );
		};
		measure();
		const observer = new el.ownerDocument.defaultView.ResizeObserver( measure );
		observer.observe( el );
		return () => observer.disconnect();
	}, [] );

	const blockProps = useBlockProps( {
		ref: measureRef,
		style: previewStyle( attributes, breakpoint ),
		// The same gate `render.php` writes, so style.css does the same thing in both contexts —
		// which is the point of composing the gradient in CSS rather than in two languages.
		'data-gradient': [ 'linear', 'radial' ].includes( attributes.textGradientType )
			? attributes.textGradientType
			: undefined,
		// The middle stop and the highlight gradient are gated the same way, from the helpers
		// `render.php` mirrors (ADR-096).
		'data-gradient-via': gradientVia( attributes, 'text' ) ? '1' : undefined,
		'data-highlight-gradient': [ 'linear', 'radial' ].includes(
			attributes.highlightGradientType,
		)
			? attributes.highlightGradientType
			: undefined,
		'data-highlight-gradient-via': gradientVia( attributes, 'highlight' ) ? '1' : undefined,
		...gradientGates( attributes, 'background', 'bg-gradient' ),
		...gradientGates( attributes, 'highlightBackground', 'highlight-bg-gradient' ),
		'data-link-hover':
			'underline-on-hover' === attributes.linkStyle ? 'underline' : undefined,
		// The wrap link. The editor renders no real anchor — a nested editable anchor fights
		// RichText — so this attribute carries the appearance, and `render.php` writes both it and
		// the anchor. The gate is mirrored exactly; `canWrapLink` is the one definition.
		'data-jb-wrap-link': canWrapLink( attributes ) ? '1' : undefined,
		// Drives icon layout in style.css, and is written from the same condition `render.php`
		// uses — an unknown name means no icon and therefore no marker, in both contexts.
		'data-jb-icon': icon ? attributes.iconPosition ?? 'before' : undefined,
		// Beside: as `render.php` writes it. The editor's `.jb-text__body` is already the words' box.
		'data-jb-icon-layout': icon && 'beside' === attributes.iconLayout ? 'beside' : undefined,
	} );

	// The highlight's look is block-level, so it belongs in the inspector rather than in the format
	// toolbar — a format button toggles *which words*, the panel decides *how they look*.

	// Rebuilt only when the palette or a gradient switch changes. The descriptors close
	// over `themeColors`, so a new array every render would remount every control in the panel.
	const hasGradient = !! attributes.textGradientType;
	const hasHighlightGradient = !! attributes.highlightGradientType;

	// Rounded, so the panel rebuilds when the reading changes meaningfully, not on every pixel.
	const lineBucket = lineChars ? Math.round( lineChars / 5 ) * 5 : null;
	const panels = useMemo(
		() =>
			textPanels( { themeColors, hasGradient, hasHighlightGradient, lineChars: lineBucket } ),
		[ themeColors, hasGradient, hasHighlightGradient, lineBucket ],
	);

	/*
	 * "Edit as HTML" (2026-11-16, Michael; Kadence has it). Core's own item is off for this block
	 * (`supports.html: false`) and could not help anyway: it edits the *saved* markup, and Text+ is
	 * dynamic — its HTML is the `content` attribute. So the block offers its own, in the same menu
	 * and with core's wording, and edits that attribute. What the box accepts is what RichText
	 * produces; `render.php` runs it through `wp_kses()` like any post content, so the box cannot add
	 * anything the page would not already filter.
	 */
	const [ htmlMode, setHtmlMode ] = useState( false );

	return (
		<>
			<BlockSettingsMenuControls>
				{ ( { selectedClientIds, onClose } ) =>
					1 === selectedClientIds?.length && clientId === selectedClientIds[ 0 ] ? (
						<MenuItem
							onClick={ () => {
								setHtmlMode( ( on ) => ! on );
								onClose();
							} }
						>
							{ htmlMode ? __( 'Edit visually', 'jumpblocks' ) : __( 'Edit as HTML', 'jumpblocks' ) }
						</MenuItem>
					) : null
				}
			</BlockSettingsMenuControls>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Tag', 'jumpblocks' ) }
						showText
						options={ TOOLBAR_TAGS }
						value={ Tag }
						onChange={ set( 'tagName' ) }
					/>
					{ /* The resting state's size, at the active breakpoint; a hover size is the sidebar's. */ }
					<ToolbarChoice
						label={ __( 'Size', 'jumpblocks' ) }
						showText
						responsive
						options={ TOOLBAR_SIZES }
						value={ resolve( resolveState( attributes.fontSize, 'default' ), breakpoint ) }
						onChange={ ( next ) =>
							setAttributes( {
								fontSize: setAtState(
									attributes.fontSize,
									'default',
									setAt( resolveState( attributes.fontSize, 'default' ), breakpoint, next ),
								),
							} )
						}
					/>
				</ToolbarGroup>
				{ /*
				  * Writes at the *active* breakpoint rather than always at desktop. The canvas
				  * resizes with the breakpoint switcher, so a toolbar that silently wrote desktop
				  * while showing a mobile canvas would be the editor lying about what it changed.
				  */ }
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Align text', 'jumpblocks' ) }
						responsive
						options={ TOOLBAR_ALIGN }
						// Blocks saved by the old core toolbar hold left/right.
						value={ { left: 'start', right: 'end' }[ resolve( attributes.textAlign, breakpoint ) ] ?? resolve( attributes.textAlign, breakpoint ) }
						fallback="start"
						onChange={ ( next ) => setAttributes( { textAlign: setAt( attributes.textAlign, breakpoint, next ) } ) }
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
					/*
					 * The Text block leads with Text, not with Layout.
					 *
					 * Its first tab holds the type, the font, the highlight, the icon, the border
					 * and the link — which is nearly everything a designer opens this block to
					 * change. Calling that "Styles" and seating it second, behind spacing and
					 * orientation, puts the least-used tab first.
					 *
					 * The shell's general rule is that tab order is fixed, because tabs that move
					 * between blocks have to be re-read each time. This is the exception it takes:
					 * the label changes with the block's subject, and the order follows the label.
					 */
					tabs={ TEXT_TABS }
					panels={ panels }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			{ /*
			 * `RichText` owns its element, so the icon cannot be a sibling *inside* it the way it
			 * is on the page. The wrapper takes the block props and the tag; `RichText` renders as
			 * a plain span within it. The rendered DOM differs from the front end by one element,
			 * which is why `data-jb-icon` and the custom properties — the things style.css keys
			 * off — are written identically in both, and why the parity guard checks them.
			 */ }
			{ /*
			 * Clicking anywhere in the block puts the caret in the text.
			 *
			 * The editable is a `<span>` *inside* the block element rather than being the block
			 * element itself, because the icon has to be its sibling — `RichText` owns its own tag.
			 * That means the editable is only as wide as its glyphs: clicking the other 600px of the
			 * block focused the wrapper, and on an empty block there was nothing to hit at all. Every
			 * core block is clickable across its whole width because its editable *is* the block.
			 *
			 * Delegating the click restores that without making the wrapper a flex container, which
			 * would change how the text wraps and would make the editor lay out differently from the
			 * page (Principle 5).
			 */ }
			{ htmlMode ? (
				<div { ...blockProps } className={ `${ blockProps.className ?? '' } jb-text-html` }>
					<textarea
						className="jb-text-html__input"
						aria-label={ __( 'Text as HTML', 'jumpblocks' ) }
						// Editor-only, so inline rather than in style.css, which ships to every page.
						style={ { display: 'block', width: '100%', boxSizing: 'border-box', padding: '12px', fontFamily: 'Menlo, Consolas, monospace', fontSize: '13px', lineHeight: 1.6, color: '#1e1e1e', background: '#fff', border: '1px solid #1e1e1e', borderRadius: '2px' } }
						value={ attributes.content ?? '' }
						rows={ Math.max( 3, String( attributes.content ?? '' ).split( '\n' ).length + 1 ) }
						onChange={ ( event ) => setAttributes( { content: event.target.value } ) }
						// eslint-disable-next-line jsx-a11y/no-autofocus -- Opened on purpose from the block menu.
						autoFocus
					/>
				</div>
			) : (
				<Tag
					{ ...blockProps }
					onClick={ ( event ) => {
						if ( event.target === event.currentTarget ) {
							event.currentTarget.querySelector( '.jb-text__body' )?.focus();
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
						className="jb-text__body"
						value={ attributes.content }
						onChange={ set( 'content' ) }
						placeholder={ __( 'Write something…', 'jumpblocks' ) }
						/*
						 * Enter means next, not line break. `inherit: 'all'` so splitting a styled
						 * heading gives two headings that match — everything crosses except the
						 * `uniqueId`, which must not, and the content itself.
						 */
						{ ...enterSplit( {
							name: metadata.name,
							clientId,
							attributes,
							onReplace,
							inherit: 'all',
						} ) }
					/>
					{ icon && 'after' === attributes.iconPosition && (
						<IconMark body={ icon.body }
							viewBox={ icon.viewBox }
							color={ icon.color } title={ attributes.iconTitle } />
					) }
				</Tag>
			) }
		</>
	);
}

registerHighlightFormat();
registerScreenReaderFormat();

registerBlockType( metadata.name, {
	...metadata,
	icon: textIcon,
	edit: Edit,
	save: fallbackSave( 'jumpblocks/text' ),
	deprecated: withFallback( metadata, deprecated ),
} );
