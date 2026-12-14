/**
 * Text+'s inspector, declared as data.
 *
 * The shell (`InspectorShell`) needs to answer questions *about* controls without rendering them —
 * "which of these carry a value?" for the In Use tab, "which match 'space'?" for search. That is
 * only possible if a control is a described thing rather than anonymous JSX, so this file is the
 * description and `ControlRow` documents the descriptor shape.
 *
 * Sections are grouped by **intent**, not by CSS concept (spec §B.6). Kadence's General tab is
 * dissolved: tag, alignment and color are text properties and live with the others; Link is a
 * sub-object like Highlight. "Make the text smaller" and "make the highlight smaller" end up one
 * section apart instead of one tab apart.
 *
 * `keywords` matters more than it looks. Designers do not search our vocabulary — "space" has to
 * find margin *and* letter spacing, "color" has to find the link color, and nobody types
 * "textTransform".
 */

import { __, sprintf } from '@wordpress/i18n';
import { Button } from '@wordpress/components';

import { UI } from '@jumpblocks/controls';

import { typeControls } from '../../shared/sections/typography.js';
import { iconControls } from '../../shared/sections/icon.js';
import { MARGIN_SIDES, PADDING_SIDES, RADIUS_CORNERS } from '../../shared/boxAttributes.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import {
	borderSetting,
	boxSetting,
	colorSetting,
	fillSetting,
	gradientSetting,
	lengthSetting,
	switchSetting,
	textSetting,
	textShadowSetting,
	trackSetting,
} from '../../shared/ui.js';

/**
 * The nine tags, exported so `index.js` validates against the same list the panel offers.
 *
 * They were two separate arrays until 2026-08-03, when adding `span` and `div` here and not there
 * made the panel offer tags the block silently rendered as `<p>`. One list, one meaning.
 */
export const TAGS = [ 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'span', 'div' ];

/**
 * Orientation is stored as the two CSS properties it actually sets, rather than as a keyword we
 * would then have to translate in two languages.
 *
 * One control writes both, which is what a descriptor's `attributes` list is for. The alternative
 * — a single `orientation: "rotate-cw"` attribute — would need a keyword→declarations table
 * duplicated in `render.php` and in the editor preview, and those are exactly the pairs that
 * drift.
 *
 * `sideways-lr` is the only counter-clockwise value CSS offers. It is newer than the rest; the
 * spec asserts the computed value so a browser that ignores it fails the test rather than
 * silently rendering horizontal text.
 */
const ORIENTATIONS = [
	{
		value: 'horizontal',
		label: __( 'Horizontal', 'jumpblocks' ),
		writingMode: undefined,
		textOrientation: undefined,
	},
	{
		value: 'upright',
		label: __( 'Upright', 'jumpblocks' ),
		writingMode: 'vertical-rl',
		textOrientation: 'upright',
	},
	{
		value: 'rotate-cw',
		label: __( 'Rotated', 'jumpblocks' ),
		writingMode: 'vertical-rl',
		textOrientation: 'mixed',
	},
	{
		value: 'rotate-ccw',
		label: __( 'Rotated back', 'jumpblocks' ),
		writingMode: 'sideways-lr',
		textOrientation: 'mixed',
	},
];

/**
 * The highlight's own box attributes. Same physical/logical split as the block's, prefixed so the
 * two never collide.
 */
const HIGHLIGHT_RADIUS = {
	'top-left': 'highlightBorderStartStartRadius',
	'top-right': 'highlightBorderStartEndRadius',
	'bottom-right': 'highlightBorderEndEndRadius',
	'bottom-left': 'highlightBorderEndStartRadius',
};

const HIGHLIGHT_PADDING = {
	top: 'highlightPaddingBlockStart',
	right: 'highlightPaddingInlineEnd',
	bottom: 'highlightPaddingBlockEnd',
	left: 'highlightPaddingInlineStart',
};

/**
 * A gradient's stored parts, for either of the block's two gradients (ADR-096).
 *
 * @param {string} prefix `text` or `highlight`.
 * @return {Object} Part → attribute.
 */
const gradientNames = ( prefix ) => {
	const name = ( part ) => `${ prefix }Gradient${ part }`;
	return {
		type: name( 'Type' ),
		from: name( 'From' ),
		via: name( 'Via' ),
		to: name( 'To' ),
		angle: name( 'Angle' ),
		fromPosition: name( 'FromPosition' ),
		viaPosition: name( 'ViaPosition' ),
		toPosition: name( 'ToPosition' ),
	};
};

const hasBackgroundGradient = ( attributes ) => !! attributes.backgroundGradientType;
const hasHighlightBackgroundGradient = ( attributes ) => !! attributes.highlightBackgroundGradientType;

/**
 * A group heading row (grammar §1).
 *
 * @param {string} id    Row id.
 * @param {string} label Heading.
 * @return {Object} Descriptor.
 */
const heading = ( id, label ) => ( { id, label, heading: true, attributes: [] } );

/**
 * Can the wrap link actually be applied?
 *
 * Exported and shared because three places need the same answer — the editor's wrapper attribute,
 * the panel's warning, and (mirrored in PHP) the renderer. `TAGS` existing twice is how the tag
 * control ended up offering options the block silently ignored; this is the same shape of risk.
 *
 * Declined rather than applied destructively when the text already contains a link: nested anchors
 * are invalid HTML, browsers recover by closing the outer one early, and the two honest fixes are
 * to strip the inner links or to skip the wrapper. Skipping is the one that does not delete
 * something the user typed.
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when the wrapper will be emitted.
 */
export function canWrapLink( attributes ) {
	const url = String( attributes.wrapLinkUrl ?? '' ).trim();
	return '' !== url && ! /<a[\s>]/i.test( String( attributes.content ?? '' ) );
}

/** Characters per line beyond which the readability alert speaks (the common 45–90 guidance). */
const READABLE_CHARS = 90;

/**
 * The site's Reading width in px, under the Reading step (`42rem` → `672 px`).
 *
 * @return {string|undefined} Note.
 */
const readingNote = () => {
	const m = /^([\d.]+)(px|rem)?$/.exec( String( window.jumpBlocksDesign?.widths?.content ?? '42rem' ) );
	return m ? `${ Math.round( parseFloat( m[ 1 ] ) * ( 'rem' === m[ 2 ] ? 16 : 1 ) ) } px` : undefined;
};

/**
 * Text+'s panel (Settings UI grammar §7, Phase 3 of the Nov 19 standardization). Every row is a
 * library setting; stored attribute names and values are unchanged.
 *
 * @param {Object}  options                      Options.
 * @param {Array}   options.themeColors          Our palette, slug → hex.
 * @param {boolean} options.hasGradient          A text gradient is switched on.
 * @param {number}  options.lineChars            Characters per line measured in the canvas, or null.
 * @param {boolean} options.hasHighlightGradient A highlight gradient is switched on.
 * @return {Array} Section descriptors.
 */
export function textPanels( { themeColors, hasGradient, hasHighlightGradient, lineChars = null } ) {
	return [
		{
			id: 'textType',
			tab: 'styles',
			title: __( 'Text type', 'jumpblocks' ),
			controls: [
				{
					id: 'tagName',
					library: true,
					label: __( 'HTML tag', 'jumpblocks' ),
					keywords: 'heading level paragraph semantic h1 h2 h3 span div',
					render: ( ctx ) => (
						<UI.HtmlTag value={ ctx.attributes.tagName ?? 'p' } state={ ctx.state } onReset={ ctx.reset } onChange={ ( next ) => ctx.setAttributes( { tagName: next } ) } />
					),
				},
				{
					id: 'textAlign',
					library: true,
					label: __( 'Text alignment', 'jumpblocks' ),
					keywords: 'left center right align justify alignment',
					responsive: true,
					render: ( ctx ) => (
						<UI.Alignment
							kind="text"
							iconOnly
							value={ ctx.at( ctx.attributes.textAlign ) }
							state={ ctx.state }
							onReset={ ctx.reset }
							onChange={ ( next ) => ctx.setAttributes( { textAlign: ctx.put( ctx.attributes.textAlign, next ) } ) }
						/>
					),
				},
			],
		},

		{
			// The text's own typography and paint. The id stays `typography` so search and In Use
			// find it as before.
			id: 'typography',
			tab: 'styles',
			title: __( 'Typography', 'jumpblocks' ),
			controls: [
				// Line height and letter spacing per screen, like Font size (disco-adv text-01 / blk-14).
				...typeControls( { responsive: [ 'lineHeight', 'letterSpacing' ] } ),
				// Fill first, then only the control the fill uses (Michael, 2026-11-19).
				fillSetting( { id: 'textGradientType', typeName: 'textGradientType', label: __( 'Text fill', 'jumpblocks' ) } ),
				hasGradient
					? gradientSetting( { id: 'textGradient', names: gradientNames( 'text' ), role: 'text', themeColors } )
					: colorSetting( { id: 'textColor', label: __( 'Color', 'jumpblocks' ), keywords: 'foreground text', themeColors } ),
				// Background: Color or Gradient, as the text fill (Michael, QA 2026-12-04).
				fillSetting( { id: 'backgroundGradientType', typeName: 'backgroundGradientType', label: __( 'Background fill', 'jumpblocks' ), keywords: 'background' } ),
				gradientSetting( { id: 'backgroundGradient', names: gradientNames( 'background' ), role: 'background', themeColors, keywords: 'background', when: hasBackgroundGradient } ),
				colorSetting( { id: 'backgroundColor', label: __( 'Background', 'jumpblocks' ), keywords: 'fill background', themeColors, when: ( attributes ) => ! hasBackgroundGradient( attributes ) } ),
			],
		},

		{
			/*
			 * Everything about the highlight in one section (Michael, 2026-11-19): its color first,
			 * then its box, then its typography under a group heading. The id stays `highlight`.
			 */
			id: 'highlight',
			tab: 'styles',
			title: __( 'Highlight+', 'jumpblocks' ),
			controls: [
				// Highlight+'s main job is the words' color: the fill first (Color by default), then
				// only the control it uses, then the box (Michael, 2026-11-19).
				fillSetting( { id: 'highlightGradientType', typeName: 'highlightGradientType', label: __( 'Highlight fill', 'jumpblocks' ), keywords: 'highlight mark' } ),
				hasHighlightGradient
					? gradientSetting( { id: 'highlightGradient', names: gradientNames( 'highlight' ), role: 'highlight', themeColors, keywords: 'highlight mark' } )
					: colorSetting( { id: 'highlightColor', label: __( 'Color', 'jumpblocks' ), keywords: 'mark highlight text', themeColors } ),
				fillSetting( { id: 'highlightBackgroundGradientType', typeName: 'highlightBackgroundGradientType', label: __( 'Background fill', 'jumpblocks' ), keywords: 'highlight mark background' } ),
				gradientSetting( { id: 'highlightBackgroundGradient', names: gradientNames( 'highlightBackground' ), role: 'background', themeColors, keywords: 'highlight mark background', when: hasHighlightBackgroundGradient } ),
				colorSetting( { id: 'highlightBackgroundColor', label: __( 'Background', 'jumpblocks' ), keywords: 'mark highlight background fill', themeColors, when: ( attributes ) => ! hasHighlightBackgroundGradient( attributes ) } ),
				borderSetting( { prefix: 'highlight', keywords: 'highlight mark', themeColors } ),
				boxSetting( { id: 'highlightPadding', label: __( 'Padding', 'jumpblocks' ), keywords: 'highlight mark space spacing inset', map: HIGHLIGHT_PADDING, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'highlightRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'highlight mark rounded corner radius', map: HIGHLIGHT_RADIUS, kind: 'corners', steps: UI.RADIUS_STEPS } ),

				// Last, under its own heading: a group heading covers every row after it.
				heading( 'groupHighlightType', __( 'Typography', 'jumpblocks' ) ),
				...typeControls( {
					prefix: 'highlight',
					only: [ 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform' ],
					responsive: [ 'letterSpacing' ],
					keywords: 'highlight mark',
				} ),
			],
		},

		{
			id: 'icon',
			tab: 'styles',
			title: __( 'Icon', 'jumpblocks' ),
			controls: [ ...iconControls( { themeColors, verticalAlign: true, badge: true, hoverRows: true, layout: true, defaultColor: 'color.primary' } ) ],
		},

		{
			id: 'border',
			tab: 'styles',
			title: __( 'Border', 'jumpblocks' ),
			controls: [
				borderSetting( { keywords: 'stroke outline rule', themeColors } ),
				boxSetting( { id: 'borderRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'rounded corner radius', map: RADIUS_CORNERS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
			],
		},

		{
			id: 'link',
			tab: 'styles',
			title: __( 'Link', 'jumpblocks' ),
			controls: [
				textSetting( {
					id: 'wrapLinkUrl',
					label: __( 'Link the whole block', 'jumpblocks' ),
					keywords: 'link url href anchor wrap whole clickable',
					long: true,
					type: 'url',
					placeholder: 'https://…',
					// The old warning, as the field's error (grammar §5): a link inside a link is not
					// valid HTML, so the whole-block link is skipped.
					error: ( attributes ) =>
						attributes.wrapLinkUrl && ! canWrapLink( attributes ) ? __( 'Not applied: this text already contains a link.', 'jumpblocks' ) : '',
				} ),
				switchSetting( { id: 'wrapLinkNewTab', label: __( 'Open in a new tab', 'jumpblocks' ), keywords: 'link target blank new tab window' } ),
				colorSetting( { id: 'linkColor', label: __( 'Link color', 'jumpblocks' ), keywords: 'anchor href', themeColors, site: true } ),
				colorSetting( { id: 'linkHoverColor', label: __( 'Link color on hover', 'jumpblocks' ), keywords: 'hover anchor', themeColors, site: true } ),
				trackSetting( {
					id: 'linkStyle',
					label: __( 'Underline', 'jumpblocks' ),
					keywords: 'underline decoration link',
					site: true,
					options: [
						{ value: 'underline', label: __( 'On', 'jumpblocks' ) },
						{ value: 'none', label: __( 'Off', 'jumpblocks' ) },
						{ value: 'underline-on-hover', label: __( 'On hover', 'jumpblocks' ) },
					],
				} ),
			],
		},

		{
			id: 'textEffects',
			tab: 'styles',
			title: __( 'Text effects', 'jumpblocks' ),
			controls: [ textShadowSetting( { themeColors } ) ],
		},

		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'padding', label: __( 'Padding', 'jumpblocks' ), keywords: 'space spacing gap inset', map: PADDING_SIDES, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'margin', label: __( 'Margin', 'jumpblocks' ), keywords: 'space spacing gap outset offset', map: MARGIN_SIDES, steps: UI.SPACING_STEPS } ),
			],
		},

		{
			id: 'alignmentDirection',
			tab: 'layout',
			title: __( 'Alignment & direction', 'jumpblocks' ),
			controls: [
				// Long lines: a suggestion, as the contrast alert is, never a constraint (ADR-123). Only
				// while no max width is set; Dismiss keeps it away for this block.
				{
					id: 'readability',
					label: __( 'Readability', 'jumpblocks' ),
					header: false,
					attributes: [],
					hidden: ( attributes ) => ! lineChars || lineChars <= READABLE_CHARS || undefined !== attributes.maxWidth || attributes.readabilityDismissed,
					render: ( { setAttributes } ) => (
						<div className="jb-contrast">
							<p className="jb-contrast__title">{ __( 'Long lines are harder to read', 'jumpblocks' ) }</p>
							<p className="jb-contrast__detail">
								{ sprintf(
									/* translators: 1: characters per line, 2: comfortable maximum. */
									__( 'About %1$d characters per line. Up to %2$d reads comfortably.', 'jumpblocks' ),
									lineChars,
									READABLE_CHARS,
								) }
							</p>
							<div className="jb-contrast__actions">
								<Button variant="link" onClick={ () => setAttributes( { maxWidth: 'reading' } ) }>
									{ __( 'Use Reading width', 'jumpblocks' ) }
								</Button>
								<Button variant="link" className="jb-contrast__dismiss" onClick={ () => setAttributes( { readabilityDismissed: true } ) }>
									{ __( 'Dismiss', 'jumpblocks' ) }
								</Button>
							</div>
						</div>
					),
				},
				// Reading is the one step (the site's Reading width, ADR-123), never set by default;
				// Custom is any length.
				lengthSetting( {
					id: 'maxWidth',
					label: __( 'Max width', 'jumpblocks' ),
					keywords: 'measure line length width constrain reading',
					steps: [ { value: 'reading', label: __( 'Reading', 'jumpblocks' ), sub: readingNote() } ],
					units: [ 'px', 'rem', 'em', '%', 'ch' ],
				} ),
				{
					id: 'orientation',
					attributes: [ 'writingMode', 'textOrientation' ],
					library: true,
					label: __( 'Text orientation', 'jumpblocks' ),
					keywords: 'vertical rotate writing mode sideways',
					responsive: true,
					render: ( ctx ) => {
						const { attributes, setAttributes } = ctx;
						const mode = ctx.at( attributes.writingMode );
						const orientation = ctx.at( attributes.textOrientation );
						const current = ORIENTATIONS.find( ( o ) => o.writingMode === ( mode ?? undefined ) && o.textOrientation === ( orientation ?? undefined ) )?.value;
						return (
							// Four names don't fit a 248px track, so a dropdown (grammar §4); the longest fits 120px.
							<UI.Row label={ __( 'Text orientation', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset } layout="inline">
								<UI.Dropdown
									label={ __( 'Text orientation', 'jumpblocks' ) }
									state={ ctx.state }
									value={ 'horizontal' === current ? undefined : current }
									placeholder={ __( 'Horizontal', 'jumpblocks' ) }
									items={ ORIENTATIONS.map( ( o ) => ( { value: o.value, label: o.label } ) ) }
									onChange={ ( next ) => {
										const entry = ORIENTATIONS.find( ( o ) => o.value === next );
										setAttributes( {
											writingMode: ctx.put( attributes.writingMode, entry.writingMode ),
											textOrientation: ctx.put( attributes.textOrientation, entry.textOrientation ),
										} );
									} }
								/>
							</UI.Row>
						);
					},
				},
				lengthSetting( {
					id: 'maxHeight',
					label: __( 'Max height', 'jumpblocks' ),
					keywords: 'height constrain clip vertical orientation',
					placeholder: __( 'None', 'jumpblocks' ),
				} ),
			],
		},

		visibilitySection(),
		customCssSection(),
	];
}

export default textPanels;
