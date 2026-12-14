/**
 * The Row inspector, as data. ADR-019.
 *
 * Structure mirrors Text — same four tabs, same section chrome, same row header — because tab names
 * and order are library-wide: a designer who learns that spacing lives under Layout must be right on
 * every block. Section *membership* is what varies.
 *
 * **Row's defining section is Layout → Structure, and it holds the HTML tag control.** For Text that
 * was Styles → Text. The rule is that a block's defining section is the first section of its most
 * relevant tab, which is why Row opens on Layout with something useful rather than on Styles with a
 * background color.
 *
 * Six sections in Layout against Text's three inverts the balance deliberately. Row is a layout
 * block and the tab weighting should say so.
 */

import { __, sprintf } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import { useRefEffect } from '@wordpress/compose';
import { alignLeft, alignCenter, alignRight } from '@wordpress/icons';

import { MediaField } from '../../shared/MediaField.js';
import { SlidesField } from './SlidesField.js';
import { VideoField } from './VideoField.js';

import { UI, SHADOW_PRESETS, ColumnPresets, paletteFrom, contrastWarning, setExplicitAt } from '@jumpblocks/controls';

import { MARGIN_SIDES, PADDING_SIDES, RADIUS_CORNERS } from '../../shared/boxAttributes.js';
import { overlayControls } from '../../shared/sections/overlay.js';
import { hoverLiftSection } from '../../shared/sections/hoverLift.js';
import {
	borderSetting,
	boxSetting,
	colorSetting,
	dropdownSetting,
	gradientSetting,
	lengthSetting,
	shadowSetting,
	countSetting,
	durationSetting,
	lineSetting,
	switchSetting,
	textSetting,
	trackSetting,
} from '../../shared/ui.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';

/**
 * The Column layout tiles. The whole row goes away when the preview leaves Desktop, so if it holds
 * focus then, focus moves to the screen-size buttons instead of being lost.
 *
 * @param {Object} props `ColumnPresets` props.
 * @return {Element} The tiles.
 */
function DesktopLayouts( props ) {
	const ref = useRefEffect( ( node ) => {
		const row = node.closest( '[data-control]' );
		const inspector = node.closest( '.jb-inspector' );
		return () => {
			if ( row?.contains( row.ownerDocument.activeElement ) ) {
				inspector?.querySelector( '.jb-inspector__tools [aria-pressed="true"]' )?.focus();
			}
		};
	}, [] );
	return (
		<div ref={ ref }>
			<ColumnPresets { ...props } />
		</div>
	);
}

/**
 * Is the row pinned to a screen edge?
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when pinned.
 */
const isPinned = ( attributes ) => [ 'top', 'bottom' ].includes( attributes.pinned );

/**
 * A stored color value as a hex string, using the plugin's own palette.
 *
 * Returns undefined rather than guessing whenever the value is not a flat color — a `var()`, a
 * gradient stop or an unknown token. The contrast check treats "unknown" as "say nothing", because a
 * warning derived from a color we could not actually resolve is a false alarm, and false alarms are
 * how designers learn to ignore the real ones.
 *
 * @param {*}      value   Token id or `{ token, custom }`.
 * @param {Object} palette Slug => hex.
 * @return {string|undefined} Hex.
 */
export function resolveHex( value, palette ) {
	const custom = value && 'object' === typeof value ? value.custom : undefined;
	if ( 'string' === typeof custom && custom.startsWith( '#' ) ) {
		return custom;
	}

	const token = 'string' === typeof value ? value : value?.token;
	if ( 'string' === typeof token && token.startsWith( 'color.' ) ) {
		return palette?.[ token.slice( 'color.'.length ) ];
	}
	return undefined;
}

/**
 * The contrast problem this row currently has, if any.
 *
 * The **inherited** text color is what makes this worth checking: a designer sets a background and
 * the text keeps inheriting near-black, which is exactly the failure that prompted the feature.
 *
 * @param {Object} attributes Block attributes.
 * @param {Object} palette    Slug => hex.
 * @return {Object|null} Warning, or null.
 */
export function rowContrast( attributes, palette ) {
	if ( attributes.contrastDismissed ) {
		return null;
	}

	const background = resolveHex( attributes.backgroundColor, palette );
	const text =
		resolveHex( attributes.textColor, palette ) ??
		// Nothing set here, so the text inherits. `contrast` is the palette's body color.
		palette?.contrast;

	return contrastWarning( {
		background,
		text,
		type: attributes.backgroundType ?? 'color',
	} );
}

/**
 * The palette color that would actually fix it.
 *
 * Design's note said "Set text to white". Ours picks the better of the palette's two extremes and
 * names it, because `base` is not white in every palette a user can build — a button promising white
 * that produces beige is worse than no button.
 *
 * @param {Object} warning Contrast warning.
 * @param {Object} palette Slug => hex.
 * @return {Object|null} `{ slug, hex }`.
 */
export function readableTextFor( warning, palette ) {
	const candidates = [ 'base', 'contrast' ]
		.map( ( slug ) => ( { slug, hex: palette?.[ slug ] } ) )
		.filter( ( entry ) => entry.hex )
		.map( ( entry ) => ( {
			...entry,
			ratio: contrastWarning( { background: warning.background, text: entry.hex } )
				? 0
				: Number.POSITIVE_INFINITY,
		} ) );

	// Anything that clears the threshold will do; prefer the first that does.
	return candidates.find( ( entry ) => 0 !== entry.ratio ) ?? null;
}

export const TAGS = [ 'div', 'section', 'article', 'aside', 'header', 'footer', 'main', 'nav' ];

/**
 * Where a row stops being a row.
 *
 * `none` is offered because a row of logos or a stat strip genuinely should stay side by side on a
 * phone. It is not the default, and it should not be: the corpus says almost every real row stacks.
 */
const COLLAPSE_AT = [
	{ value: 'none', label: __( 'Never', 'jumpblocks' ) },
	{ value: 'tablet', label: __( 'Tablet', 'jumpblocks' ) },
	{ value: 'mobile', label: __( 'Mobile', 'jumpblocks' ) },
];

/*
 * Icons, because the row directly above this one has them.
 *
 * Horizontal alignment drew four glyphs and Vertical drew four words, stacked immediately beneath —
 * two controls answering the same kind of question in two different visual languages, which is what
 * made the panel look unfinished. `@wordpress/icons` ships the vertical counterparts of the exact
 * glyphs Horizontal already uses, so the pair now reads as one idea.
 *
 * `Segmented` swaps to the icon variant on its own when a choice carries one, and keeps `label` as
 * the tooltip and accessible name — so this costs nothing in discoverability.
 */
/**
 * Background types with something for a parallax to move.
 *
 * Named once because two controls ask it — the Scrolling choice and the strength beneath it — and
 * when only the first asked, switching a row from Image back to Color left "Parallax strength"
 * on screen governing a background that cannot parallax. Attributes are deliberately *not* cleared
 * when a background type changes, so that a designer can switch back without retyping; the cost of
 * that rule is that every dependent control has to state the whole condition, not just its own half.
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when the row's background can move.
 */
const canParallax = ( attributes ) =>
	[ 'image', 'video', 'slider' ].includes( attributes.backgroundType );

/**
 * The nine edge shapes, mirroring `Styles\Dividers::SHAPES`.
 *
 * The path data is duplicated because the picker has to *draw* each option and PHP has to *mask*
 * with it. `dividers.spec.js` compares the two lists, since a shape added to one and not the other
 * is a tile that picks a name the renderer does not know.
 */
export const DIVIDER_SHAPES = [
	{ name: 'tilt', label: __( 'Tilt', 'jumpblocks' ), d: 'M0,40 L100,0 L100,40 Z' },
	{ name: 'tilt-reverse', label: __( 'Tilt reverse', 'jumpblocks' ), d: 'M0,0 L100,40 L0,40 Z' },
	{ name: 'curve', label: __( 'Curve', 'jumpblocks' ), d: 'M0,40 Q50,0 100,40 Z' },
	{ name: 'curve-asym', label: __( 'Curve, off-center', 'jumpblocks' ), d: 'M0,40 Q70,-6 100,26 L100,40 Z' },
	{ name: 'wave', label: __( 'Wave', 'jumpblocks' ), d: 'M0,26 Q25,6 50,26 T100,26 L100,40 L0,40 Z' },
	{ name: 'waves', label: __( 'Waves', 'jumpblocks' ), d: 'M0,28 Q12,14 25,28 T50,28 T75,28 T100,28 L100,40 L0,40 Z' },
	{ name: 'arrow', label: __( 'Arrow', 'jumpblocks' ), d: 'M0,0 L50,26 L100,0 L100,40 L0,40 Z' },
	{ name: 'split', label: __( 'Split', 'jumpblocks' ), d: 'M0,0 L46,34 L54,34 L100,0 L100,40 L0,40 Z' },
	{ name: 'mountains', label: __( 'Mountains', 'jumpblocks' ), d: 'M0,40 L22,14 L40,30 L64,6 L84,26 L100,16 L100,40 Z' },
];

/**
 * One edge's settings: shape (tiles), color, height, direction and the two flips. Top and bottom
 * are two parts of one section, under group headings (grammar §1).
 *
 * @param {string} edge        `Top` or `Bottom`.
 * @param {string} label       Group heading.
 * @param {Object} themeColors Our palette.
 * @return {Array} Control descriptors.
 */
function dividerControls( edge, label, themeColors ) {
	const attr = ( part ) => `divider${ edge }${ part }`;
	const has = ( attributes ) => 'string' === typeof attributes[ attr( 'Shape' ) ];
	const lower = label.toLowerCase();
	return [
		{ id: `divider${ edge }Heading`, label, heading: true, attributes: [] },
		{
			id: attr( 'Shape' ),
			library: true,
			label: __( 'Shape', 'jumpblocks' ),
			keywords: `divider edge shape svg curve wave tilt ${ lower }`,
			// Picture tiles, 3 across, first row + More (BRIEF §3). Reset removes the edge.
			render: ( ctx ) => (
				<UI.Row label={ __( 'Shape', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
					<UI.Tiles
						label={ `${ label } ${ __( 'edge shape', 'jumpblocks' ) }` }
						columns={ 3 }
						collapse
						state={ ctx.state }
						value={ ctx.attributes[ attr( 'Shape' ) ] }
						options={ DIVIDER_SHAPES.map( ( shape ) => ( {
							value: shape.name,
							label: shape.label,
							picture: (
								<svg className="jb-ui-tile__shape" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
									<path d={ shape.d } />
								</svg>
							),
						} ) ) }
						onChange={ ( next ) => ctx.setAttributes( { [ attr( 'Shape' ) ]: next } ) }
					/>
				</UI.Row>
			),
		},
		colorSetting( { id: attr( 'Color' ), label: __( 'Color', 'jumpblocks' ), keywords: `divider ${ lower }`, themeColors, when: has } ),
		lengthSetting( { id: attr( 'Height' ), label: __( 'Height', 'jumpblocks' ), keywords: `divider height depth ${ lower }`, units: [ 'px', 'vh' ], placeholder: '60', when: has } ),
		trackSetting( {
			id: attr( 'Direction' ),
			label: __( 'Direction', 'jumpblocks' ),
			keywords: `divider direction in out convex concave dome rise ${ lower }`,
			defaultValue: 'in',
			options: [
				{ value: 'in', label: __( 'In', 'jumpblocks' ) },
				{ value: 'out', label: __( 'Out', 'jumpblocks' ) },
			],
			when: has,
			write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'in' === value ? undefined : value } ),
		} ),
		switchSetting( { id: attr( 'Flip' ), label: __( 'Flip horizontally', 'jumpblocks' ), keywords: `divider flip mirror ${ lower }`, when: has } ),
		switchSetting( { id: attr( 'Invert' ), label: __( 'Cut out', 'jumpblocks' ), keywords: `divider invert flip vertical ${ lower }`, when: has } ),
	];
}

const BACKGROUND_SIZE = [
	{ value: 'cover', label: __( 'Cover', 'jumpblocks' ) },
	{ value: 'contain', label: __( 'Contain', 'jumpblocks' ) },
	{ value: 'auto', label: __( 'Actual size', 'jumpblocks' ) },
];

/**
 * The blend modes worth offering.
 *
 * Not all sixteen CSS provides. `hue`, `saturation`, `color` and `luminosity` almost never do what a
 * designer expects over a photograph, and a list of sixteen is a list nobody reads to the end.
 */
const TEXT_ALIGN = [
	{ value: 'left', label: __( 'Left', 'jumpblocks' ), icon: alignLeft },
	{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: alignCenter },
	{ value: 'right', label: __( 'Right', 'jumpblocks' ), icon: alignRight },
];

/**
 * Build the Row panel descriptors.
 *
 * @param {Object}   options             Options.
 * @param {Array}    options.themeColors Host-theme palette, offered beside ours.
 * @param {number}   options.columns     Current column count.
 * @param {string}   options.breakpoint  Screen size being edited.
 * @param {Function} options.setColumns  Changes the count *and* the child blocks together.
 * @return {Array} Section descriptors.
 */
/**
 * The note under the autoplay toggle.
 *
 * Said here rather than left to be discovered: the pause button is not a setting, and a designer who
 * turns autoplay on should know a control appears on their row. See `Blocks\Media::pause()` for why
 * it cannot be switched off.
 *
 * @param {Object} attributes Block attributes.
 * @return {string|undefined} The note, when autoplay is on.
 */
/**
 * The line under the poster field, when the poster is doing the editor's job rather than the page's.
 *
 * A local video shows its poster to visitors; an embedded player draws its own first frame, so a
 * poster set for YouTube or Vimeo is only ever seen while editing. Saying which is which is the
 * difference between a useful control and a mysterious one.
 *
 * @param {Object} attributes Block attributes.
 * @return {string|undefined} The note, for embedded sources.
 */

/**
 * Open a box control in the mode its values are already in.
 *
 * `uiState` was a fixed `{ mode: 'steps' }`, so a block whose padding held pixel values opened
 * showing the step picker — the values were there and the control was not drawing them. Seeding
 * from the attributes is what `ControlRow` supports the function form for, and what the radius
 * control already does with `linked`.
 *
 * @param {string[]} names Attribute names the control writes.
 * @return {Function} A `uiState` initializer.
 */

/**
 * A site width in px for the Width menu (`42rem` → `672 px`), from Styles › Widths.
 *
 * @param {string} name `content`, `medium` or `wide`.
 * @return {string|undefined} Note.
 */
/** The site widths' names (Styles › Widths, ADR-123). */
const WIDTH_NAMES = { content: __( 'Reading', 'jumpblocks' ), medium: __( 'Layout', 'jumpblocks' ), wide: __( 'Wide', 'jumpblocks' ), full: __( 'Full', 'jumpblocks' ) };

const widthNote = ( name ) => {
	if ( 'full' === name ) {
		return __( 'Screen', 'jumpblocks' );
	}
	const value = window.jumpBlocksDesign?.widths?.[ name ];
	const m = /^([\d.]+)(px|rem)?$/.exec( String( value ?? '' ) );
	if ( ! m ) {
		return value || undefined;
	}
	return `${ Math.round( parseFloat( m[ 1 ] ) * ( 'rem' === m[ 2 ] ? 16 : 1 ) ) } px`;
};

/**
 * The Row's width as the page resolves it (unset: the site's Row default, else Layout).
 *
 * @param {Object} attributes Row attributes.
 * @return {string} Width.
 */
const rowWidthOf = ( attributes ) => attributes.width ?? window.jumpBlocksDesign?.widths?.rowDefault ?? 'medium';

/**
 * Content width does something only on a Row wider than the Layout box (ADR-127).
 *
 * @param {Object} attributes Row attributes.
 * @return {boolean} Whether to offer it.
 */
const hasContentWidth = ( attributes ) => 'medium' !== rowWidthOf( attributes ) && 'content' !== rowWidthOf( attributes );

/**
 * Row › Content width (ADR-127): where the columns sit inside the Row. Layout (unset) · Wide · Same
 * as row · Custom, offering only choices up to the Row's own width (no Wide on a Wide Row).
 *
 * @return {Object} Descriptor.
 */
const contentWidthSetting = () => {
	const options = ( attributes ) => dropdownSetting( {
		id: 'contentWidth',
		label: __( 'Content width', 'jumpblocks' ),
		keywords: 'content width inner columns box layout wide fill same as row kadence',
		inline: true,
		placeholder: __( 'Layout', 'jumpblocks' ),
		items: [
			{ value: 'default', label: __( 'Layout', 'jumpblocks' ), note: widthNote( 'medium' ) },
			...( 'wide' === rowWidthOf( attributes ) ? [] : [ { value: 'wide', label: __( 'Wide', 'jumpblocks' ), note: widthNote( 'wide' ) } ] ),
			{ value: 'row', label: __( 'Same as row', 'jumpblocks' ) },
			{ value: 'custom', label: __( 'Custom', 'jumpblocks' ) },
		],
		// "Layout" is no stored value.
		write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'default' === value ? undefined : value } ),
		when: hasContentWidth,
	} );
	return { ...options( {} ), render: ( ctx ) => options( ctx.attributes ).render( ctx ) };
};

/**
 * Turn scrolling on or off. On starts from 1100px so the row scrolls the moment it is chosen; a
 * scroll with no width would be a setting that does nothing.
 *
 * @param {Function} setAttribute Single-attribute setter.
 * @param {Object}   attributes   Block attributes.
 * @param {string}   next         `none`, `tablet` or `mobile`.
 */
const setScroll = ( setAttribute, attributes, next ) => {
	setAttribute( 'scrollBelow', 'none' === next ? undefined : next );
	if ( 'none' !== next && ! attributes.scrollMinWidth ) {
		setAttribute( 'scrollMinWidth', '1100px' );
	}
};

export function rowPanels( {
	themeColors,
	columns,
	breakpoint,
	setColumns,
	canBeFullWidth = true,
	narrowTrack = null,
} ) {
	const isImage = ( attributes ) => 'image' === attributes.backgroundType;
	const isSlider = ( attributes ) => 'slider' === attributes.backgroundType;
	const isVideo = ( attributes ) => 'video' === attributes.backgroundType;
	/**
	 * An existing picker inside a library row (image, video, slides): kept as is for now.
	 *
	 * @param {Object}   descriptor Descriptor fields.
	 * @param {Function} render     `( ctx ) => Element`.
	 * @return {Object} Descriptor.
	 */
	const wrapped = ( descriptor, render ) => ( {
		...descriptor,
		library: true,
		render: ( ctx ) => (
			<UI.Row label={ descriptor.label } state={ ctx.state } onReset={ ctx.reset }>
				{ render( ctx ) }
			</UI.Row>
		),
	} );
	const NONE_LIGHT_DARK = [
		{ value: 'none', label: __( 'None', 'jumpblocks' ) },
		{ value: 'light', label: __( 'Light', 'jumpblocks' ) },
		{ value: 'dark', label: __( 'Dark', 'jumpblocks' ) },
	];

	return [
		/* ---------------------------------------------------------------- Layout */
		{
			id: 'structure',
			tab: 'layout',
			title: __( 'Structure', 'jumpblocks' ),
			controls: [
				dropdownSetting( {
					id: 'tagName',
					label: __( 'HTML tag', 'jumpblocks' ),
					keywords: 'semantic element section article nav header footer',
					inline: true,
					placeholder: '<div>',
					items: TAGS.map( ( tag ) => ( { value: tag, label: `<${ tag }>` } ) ),
				} ),
				{
					id: 'columns',
					library: true,
					label: __( 'Columns', 'jumpblocks' ),
					keywords: 'column count split grid',
					responsive: true,
					// A count: the stepper, inline (grammar §6). Changing it resets the widths to an even
					// split; the narrow-columns advice stays, as a warning about this row.
					render: ( ctx ) => (
						<>
							<UI.Count label={ __( 'Columns', 'jumpblocks' ) } value={ columns } min={ 1 } max={ 8 } state={ ctx.state } onReset={ () => ctx.setAttributes( { columns: setExplicitAt( ctx.attributes.columns, ctx.breakpoint, undefined ) } ) } onChange={ setColumns } />
							{ null !== narrowTrack && (
								<p className="jb-panel-hint is-warning" data-jb-narrow-track>
									{ sprintf(
										/* translators: %d: the narrowest column's width in pixels. */
										__( 'Columns are %dpx wide here: fine for steps or logos, narrow for text.', 'jumpblocks' ),
										narrowTrack,
									) }
								</p>
							) }
						</>
					),
				},
				wrapped(
					{
						id: 'columnWidths',
						label: __( 'Column layout', 'jumpblocks' ),
						keywords: 'width proportion split ratio preset layout',
						when: () => columns > 1,
						// Desktop only (ADR-048), and not found by search elsewhere: the widths it writes, and
						// its Reset clears, are the desktop ones.
						hidden: () => 'desktop' !== breakpoint,
					},
					( ctx ) => <DesktopLayouts columns={ columns } value={ ctx.attributes.columnWidths } onChange={ ( next ) => ctx.setAttributes( { columnWidths: next } ) } />,
				),
				lengthSetting( { id: 'columnGap', label: __( 'Column gap', 'jumpblocks' ), keywords: 'gutter space between columns horizontal', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em', '%' ] } ),
				lengthSetting( { id: 'rowGap', label: __( 'Row gap', 'jumpblocks' ), keywords: 'gutter space between rows vertical stacked wrapped', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em', '%' ] } ),
				trackSetting( {
					id: 'collapseAt',
					label: __( 'Collapse at', 'jumpblocks' ),
					keywords: 'stack responsive breakpoint mobile tablet wrap',
					defaultValue: 'tablet',
					options: COLLAPSE_AT,
					when: () => columns > 1,
				} ),
				trackSetting( {
					id: 'collapseOrder',
					label: __( 'Collapse order', 'jumpblocks' ),
					keywords: 'stack order reverse flip',
					defaultValue: 'normal',
					options: [
						{ value: 'normal', label: __( 'Normal', 'jumpblocks' ) },
						{ value: 'reverse', label: __( 'Reverse', 'jumpblocks' ) },
					],
					when: ( attributes ) => columns > 1 && 'none' !== ( attributes.collapseAt ?? 'tablet' ),
				} ),
				trackSetting( {
					id: 'scrollBelow',
					label: __( 'Scroll sideways on', 'jumpblocks' ),
					keywords: 'scroll sideways horizontal swipe overflow timeline steps',
					defaultValue: 'none',
					options: [
						{ value: 'none', label: __( 'Never', 'jumpblocks' ) },
						{ value: 'tablet', label: __( 'Tablet', 'jumpblocks' ) },
						{ value: 'mobile', label: __( 'Mobile', 'jumpblocks' ) },
					],
					// On starts from 1100px, so the row scrolls the moment it is chosen.
					write: ( setAttributes, attributes ) => ( name, value ) => setScroll( ( n, v ) => setAttributes( { [ n ]: v } ), attributes, value ?? 'none' ),
				} ),
				lengthSetting( { id: 'scrollMinWidth', label: __( 'Scroll width', 'jumpblocks' ), keywords: 'scroll minimum width sideways', units: [ 'px', 'rem' ], responsive: false, when: ( attributes ) => Boolean( attributes.scrollBelow ) } ),
			],
		},

		{
			id: 'alignment',
			tab: 'layout',
			title: __( 'Alignment', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'justifyContent',
					label: __( 'Horizontal', 'jumpblocks' ),
					keywords: 'justify align horizontal distribute',
					responsive: true,
					// Columns are `fr` tracks that always fill the row (Styles\Layout), so this has no free
					// space to move anything in. Shown only while a stored value needs clearing (disco row-01).
					when: ( { justifyContent: value } ) => Boolean( value ) && ( 'object' !== typeof value || Object.keys( value ).length > 0 ),
					options: [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
						{ value: 'space-between', label: __( 'Spread', 'jumpblocks' ), icon: 'alignSpread' },
					],
				} ),
				// Stretch is what an unset row already does (a grid), so it is the outlined default.
				trackSetting( {
					id: 'alignItems',
					label: __( 'Vertical', 'jumpblocks' ),
					keywords: 'align vertical middle top bottom stretch',
					responsive: true,
					defaultValue: 'stretch',
					options: [
						{ value: 'start', label: __( 'Top', 'jumpblocks' ), icon: 'alignTop' },
						{ value: 'center', label: __( 'Middle', 'jumpblocks' ), icon: 'alignMiddle' },
						{ value: 'end', label: __( 'Bottom', 'jumpblocks' ), icon: 'alignBottom' },
						{ value: 'stretch', label: __( 'Stretch', 'jumpblocks' ), icon: 'alignStretch' },
					],
				} ),
				switchSetting( { id: 'equalHeight', label: __( 'Columns match row height', 'jumpblocks' ), keywords: 'match heights equal height match cards boxes fill stretch background same' } ),
				textSetting( { id: 'zIndex', label: __( 'Z-index', 'jumpblocks' ), keywords: 'stack order overlap layer depth', placeholder: __( 'Auto', 'jumpblocks' ) } ),
			],
		},

		{
			id: 'sizing',
			tab: 'layout',
			title: __( 'Sizing', 'jumpblocks' ),
			controls: [
				// Default · Wide · Full · Custom (ADR-123). Default is unset and follows Styles › Widths ›
				// Row default; columns sit in the Layout box whatever the width.
				dropdownSetting( {
					id: 'width',
					label: __( 'Width', 'jumpblocks' ),
					keywords: 'content width wide full layout default theme constrain inherit align',
					inline: true,
					placeholder: sprintf(
						/* translators: %s: the site's row default, e.g. Layout. */
						__( 'Default (%s)', 'jumpblocks' ),
						WIDTH_NAMES[ window.jumpBlocksDesign?.widths?.rowDefault ?? 'medium' ] ?? __( 'Layout', 'jumpblocks' ),
					),
					items: [
						{ value: 'default', label: __( 'Default', 'jumpblocks' ), note: widthNote( window.jumpBlocksDesign?.widths?.rowDefault ?? 'medium' ) },
						{ value: 'wide', label: __( 'Wide', 'jumpblocks' ), note: widthNote( 'wide' ) },
						...( canBeFullWidth ? [ { value: 'full', label: __( 'Full', 'jumpblocks' ), note: __( 'Screen', 'jumpblocks' ) } ] : [] ),
						{ value: 'custom', label: __( 'Custom', 'jumpblocks' ) },
					],
					// "Default" is no stored value.
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'default' === value ? undefined : value } ),
				} ),
				lengthSetting( { id: 'maxWidth', label: __( 'Max width', 'jumpblocks' ), keywords: 'content width measure constrain custom', placeholder: __( 'None', 'jumpblocks' ), when: ( attributes ) => 'custom' === attributes.width } ),
				contentWidthSetting(),
				lengthSetting( { id: 'contentMaxWidth', label: __( 'Content max width', 'jumpblocks' ), keywords: 'content width inner columns custom', placeholder: widthNote( 'medium' ), when: ( attributes ) => hasContentWidth( attributes ) && 'custom' === attributes.contentWidth } ),
				lengthSetting( { id: 'minHeight', label: __( 'Min. height', 'jumpblocks' ), keywords: 'minimum height tall hero vh viewport', placeholder: __( 'Auto', 'jumpblocks' ) } ),
			],
		},

		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'padding', label: __( 'Padding', 'jumpblocks' ), keywords: 'space spacing inset', map: PADDING_SIDES, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'margin', label: __( 'Margin', 'jumpblocks' ), keywords: 'space spacing outset offset overlap negative', map: MARGIN_SIDES, steps: UI.SPACING_STEPS } ),
			],
		},

		/*
		 * Pin to screen (disco-adv row-04 / blk-03 / blkai-05). The six `pinned*` attributes shipped with
		 * ADR-066 §3b and a runtime, and had no control: an announcement bar was AI-only. The canvas keeps
		 * the row in place so it stays editable; the hint says so (Principle 5).
		 */
		{
			id: 'pinned',
			tab: 'layout',
			title: __( 'Pin to screen', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'pinned',
					label: __( 'Pin to', 'jumpblocks' ),
					keywords: 'pin pinned sticky fixed announcement bar banner notice top bottom screen edge',
					defaultValue: 'none',
					options: [
						{ value: 'none', label: __( 'Off', 'jumpblocks' ) },
						{ value: 'top', label: __( 'Top', 'jumpblocks' ) },
						{ value: 'bottom', label: __( 'Bottom', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'none' === value ? undefined : value } ),
				} ),
				{
					id: 'pinnedNote',
					attributes: [],
					library: true,
					label: __( 'Pinned', 'jumpblocks' ),
					keywords: 'pin pinned announcement',
					when: isPinned,
					render: () => <p className="jb-panel-hint">{ __( 'On the page this section stays on the screen edge over the content. The editor keeps it in place so you can edit it.', 'jumpblocks' ) }</p>,
				},
				trackSetting( {
					id: 'pinnedTrigger',
					label: __( 'Appears', 'jumpblocks' ),
					keywords: 'pin show appear load scroll trigger announcement',
					defaultValue: 'load',
					options: [
						{ value: 'load', label: __( 'On load', 'jumpblocks' ) },
						{ value: 'scroll', label: __( 'After scrolling', 'jumpblocks' ) },
					],
					when: isPinned,
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'load' === value ? undefined : value } ),
				} ),
				countSetting( { id: 'pinnedScrollOffset', label: __( 'Scroll distance (px)', 'jumpblocks' ), keywords: 'pin scroll offset distance pixels', min: 0, max: 5000, step: 50, defaultValue: 300, when: ( attributes ) => isPinned( attributes ) && 'scroll' === attributes.pinnedTrigger } ),
				switchSetting( { id: 'pinnedDismissible', label: __( 'Can be closed', 'jumpblocks' ), keywords: 'pin close dismiss x button announcement', when: isPinned } ),
				trackSetting( {
					id: 'pinnedRemember',
					label: __( 'Stays closed', 'jumpblocks' ),
					keywords: 'pin remember dismiss closed session days cookie storage',
					defaultValue: 'never',
					options: [
						{ value: 'never', label: __( 'Until reload', 'jumpblocks' ) },
						{ value: 'session', label: __( 'This visit', 'jumpblocks' ) },
						{ value: 'days', label: __( 'For days', 'jumpblocks' ) },
					],
					when: ( attributes ) => isPinned( attributes ) && !! attributes.pinnedDismissible,
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'never' === value ? undefined : value } ),
				} ),
				countSetting( { id: 'pinnedRememberDays', label: __( 'Days', 'jumpblocks' ), keywords: 'pin remember days', min: 1, max: 365, step: 1, defaultValue: 30, when: ( attributes ) => isPinned( attributes ) && !! attributes.pinnedDismissible && 'days' === attributes.pinnedRemember } ),
			],
		},

		/* ---------------------------------------------------------------- Styles */
		{
			id: 'background',
			tab: 'styles',
			title: __( 'Background', 'jumpblocks' ),
			controls: [
				{
					id: 'backgroundType',
					library: true,
					label: __( 'Background', 'jumpblocks' ),
					keywords: 'color fill gradient image photo picture video mp4 youtube vimeo slider slides slideshow carousel',
					// The five-type track, icon over label, Color the default (grammar §6). Stored as
					// before (`slider` for Slides).
					render: ( ctx ) => (
						<UI.BackgroundType
							value={ 'slider' === ctx.attributes.backgroundType ? 'slides' : ctx.attributes.backgroundType }
							state={ ctx.state }
							onReset={ ctx.reset }
							onChange={ ( next ) => ctx.setAttributes( { backgroundType: 'slides' === next ? 'slider' : next } ) }
						/>
					),
				},
				// The color stays under an image or gradient: it shows while an image loads.
				colorSetting( { id: 'backgroundColor', label: __( 'Color', 'jumpblocks' ), keywords: 'fill', themeColors, responsive: true } ),
				gradientSetting( {
					id: 'backgroundGradient',
					names: {
						type: 'backgroundGradientType',
						from: 'backgroundGradientFrom',
						via: 'backgroundGradientVia',
						to: 'backgroundGradientTo',
						angle: 'backgroundGradientAngle',
						fromPosition: 'backgroundGradientFromPosition',
						toPosition: 'backgroundGradientToPosition',
					},
					themeColors,
					role: 'background',
					when: ( attributes ) => 'gradient' === attributes.backgroundType,
				} ),
				wrapped(
					{ id: 'backgroundImage', attributes: [ 'backgroundImageId', 'backgroundImageUrl' ], label: __( 'Image', 'jumpblocks' ), keywords: 'photo picture media upload focal', when: isImage },
					( { attributes, setAttributes } ) => (
						<MediaField
							id={ attributes.backgroundImageId }
							url={ attributes.backgroundImageUrl }
							x={ attributes.backgroundPositionX }
							y={ attributes.backgroundPositionY }
							onSelect={ ( media ) => setAttributes( { backgroundImageId: media.id, backgroundImageUrl: media.url } ) }
							onClear={ () => setAttributes( { backgroundImageId: undefined, backgroundImageUrl: undefined } ) }
							onFocal={ ( focal ) => setAttributes( { backgroundPositionX: focal.x, backgroundPositionY: focal.y } ) }
						/>
					),
				),
				trackSetting( {
					id: 'backgroundSize',
					label: __( 'Fit', 'jumpblocks' ),
					keywords: 'cover contain fit scale image size',
					responsive: true,
					defaultValue: 'cover',
					options: BACKGROUND_SIZE,
					when: isImage,
				} ),
				dropdownSetting( {
					id: 'backgroundRepeat',
					label: __( 'Repeat', 'jumpblocks' ),
					keywords: 'tile repeat pattern',
					responsive: true,
					placeholder: __( 'No repeat', 'jumpblocks' ),
					items: [
						{ value: 'no-repeat', label: __( 'No repeat', 'jumpblocks' ) },
						{ value: 'repeat', label: __( 'Repeat', 'jumpblocks' ) },
						{ value: 'repeat-x', label: __( 'Repeat across', 'jumpblocks' ) },
						{ value: 'repeat-y', label: __( 'Repeat down', 'jumpblocks' ) },
					],
					when: isImage,
				} ),
				wrapped(
					{
						id: 'backgroundVideo',
						attributes: [ 'backgroundVideoSource', 'backgroundVideoId', 'backgroundVideoUrl', 'backgroundVideoYouTubeId', 'backgroundVideoVimeoId', 'backgroundVideoLoop', 'backgroundVideoMuted', 'backgroundVideoControls' ],
						label: __( 'Video', 'jumpblocks' ),
						keywords: 'video mp4 youtube vimeo movie clip loop mute background',
						when: isVideo,
					},
					( { attributes, setAttributes } ) => <VideoField attributes={ attributes } setAttributes={ setAttributes } />,
				),
				wrapped(
					{ id: 'backgroundVideoPoster', attributes: [ 'backgroundVideoPosterId', 'backgroundVideoPosterUrl' ], label: __( 'Poster', 'jumpblocks' ), keywords: 'poster placeholder still first frame preview video thumbnail', when: isVideo },
					( { attributes, setAttributes } ) => (
						<MediaField
							id={ attributes.backgroundVideoPosterId }
							url={ attributes.backgroundVideoPosterUrl }
							x={ undefined }
							y={ undefined }
							onSelect={ ( media ) => setAttributes( { backgroundVideoPosterId: media.id, backgroundVideoPosterUrl: media.url } ) }
							onClear={ () => setAttributes( { backgroundVideoPosterId: undefined, backgroundVideoPosterUrl: undefined } ) }
							onFocal={ () => {} }
						/>
					),
				),
				wrapped(
					{ id: 'backgroundSlides', label: __( 'Slides', 'jumpblocks' ), keywords: 'slide slides slideshow carousel gallery rotate images', when: isSlider },
					( { attributes, setAttributes } ) => (
						<SlidesField slides={ attributes.backgroundSlides } palette={ paletteFrom( themeColors ) } onChange={ ( next ) => setAttributes( { backgroundSlides: next } ) } />
					),
				),
				trackSetting( {
					id: 'backgroundSliderTransition',
					label: __( 'Transition', 'jumpblocks' ),
					keywords: 'fade slide transition animation slideshow',
					defaultValue: 'fade',
					options: [
						{ value: 'fade', label: __( 'Cross-fade', 'jumpblocks' ) },
						{ value: 'slide', label: __( 'Slide', 'jumpblocks' ) },
					],
					when: isSlider,
				} ),
				// How long one change takes: rendered (Blocks\Media) and AI-only until now (disco-adv row-07).
				durationSetting( { id: 'backgroundSliderSpeed', label: __( 'Transition speed', 'jumpblocks' ), keywords: 'slider slideshow speed duration transition fade', defaultValue: 400, when: isSlider } ),
				{
					// Unset means on; off is stored as false (as before).
					id: 'backgroundSliderAutoplay',
					library: true,
					label: __( 'Advance automatically', 'jumpblocks' ),
					keywords: 'autoplay auto play advance rotate timer slideshow pause',
					when: isSlider,
					render: ( ctx ) => (
						<UI.Row label={ __( 'Advance automatically', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset } layout="inline">
							<UI.Switch
								label={ __( 'Advance automatically', 'jumpblocks' ) }
								state={ ctx.state }
								checked={ false !== ( ctx.attributes.backgroundSliderAutoplay ?? true ) }
								onChange={ ( next ) => ctx.setAttributes( { backgroundSliderAutoplay: next ? undefined : false } ) }
							/>
						</UI.Row>
					),
				},
				{
					// Seconds steps 3 · 5 · 7 · 10 s + Custom (BRIEF §2); already stored in ms.
					id: 'backgroundSliderInterval',
					library: true,
					label: __( 'Time per slide', 'jumpblocks' ),
					keywords: 'speed interval delay duration seconds slideshow timing',
					when: ( attributes ) => isSlider( attributes ) && false !== ( attributes.backgroundSliderAutoplay ?? true ),
					render: ( ctx ) => (
						<UI.Duration
							seconds
							label={ __( 'Time per slide', 'jumpblocks' ) }
							value={ ctx.attributes.backgroundSliderInterval }
							defaultValue={ 7000 }
							state={ ctx.state }
							onReset={ ctx.reset }
							onChange={ ( next ) => ctx.setAttributes( { backgroundSliderInterval: next } ) }
						/>
					),
				},
				trackSetting( { id: 'backgroundSliderArrows', label: __( 'Arrows', 'jumpblocks' ), keywords: 'arrows previous next controls slideshow navigation', defaultValue: 'none', options: NONE_LIGHT_DARK, when: isSlider } ),
				trackSetting( { id: 'backgroundSliderDots', label: __( 'Dots', 'jumpblocks' ), keywords: 'dots indicators pagination bullets slideshow', defaultValue: 'none', options: NONE_LIGHT_DARK, when: isSlider } ),
				{
					// One three-way choice writing two attributes (attachment is CSS; parallax is ours).
					id: 'backgroundAttachment',
					attributes: [ 'backgroundAttachment', 'backgroundParallax' ],
					library: true,
					label: __( 'Scrolling', 'jumpblocks' ),
					keywords: 'fixed parallax scroll attachment depth motion',
					when: canParallax,
					render: ( ctx ) => (
						<UI.Row label={ __( 'Scrolling', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
							<UI.Track
								label={ __( 'Scrolling', 'jumpblocks' ) }
								state={ ctx.state }
								defaultValue="scroll"
								value={ ctx.attributes.backgroundParallax ? 'parallax' : ctx.attributes.backgroundAttachment }
								options={ [
									{ value: 'scroll', label: __( 'Scrolls', 'jumpblocks' ) },
									{ value: 'fixed', label: __( 'Fixed', 'jumpblocks' ) },
									{ value: 'parallax', label: __( 'Parallax', 'jumpblocks' ) },
								] }
								onChange={ ( next ) =>
									ctx.setAttributes( {
										backgroundParallax: 'parallax' === next ? true : undefined,
										backgroundAttachment: 'fixed' === next ? 'fixed' : undefined,
									} )
								}
							/>
						</UI.Row>
					),
				},
				trackSetting( {
					id: 'backgroundParallaxDepth',
					label: __( 'Parallax strength', 'jumpblocks' ),
					keywords: 'parallax depth strength intensity subtle normal high amount motion',
					defaultValue: 18,
					options: [
						{ value: 8, label: __( 'Subtle', 'jumpblocks' ) },
						{ value: 18, label: __( 'Normal', 'jumpblocks' ) },
						{ value: 30, label: __( 'High', 'jumpblocks' ) },
					],
					when: ( attributes ) => true === attributes.backgroundParallax && canParallax( attributes ),
				} ),
			],
		},

		{
			id: 'overlay',
			tab: 'styles',
			title: __( 'Overlay', 'jumpblocks' ),
			controls: [ ...overlayControls( { themeColors, positions: true } ) ],
		},

		{
			id: 'border',
			tab: 'styles',
			title: __( 'Borders & shadows', 'jumpblocks' ),
			controls: [
				borderSetting( { keywords: 'stroke outline rule', themeColors } ),
				// Lines between the columns, gone when the Row stacks (disco-adv row-02 / blk-02, client review JB-4).
				lineSetting( { id: 'columnRule', label: __( 'Column dividers', 'jumpblocks' ), names: { width: 'columnRuleWidth', style: 'columnRuleStyle', color: 'columnRuleColor' }, keywords: 'separator separators divider line between columns vertical rule', themeColors, responsive: true } ),
				boxSetting( { id: 'borderRadius', label: __( 'Corners', 'jumpblocks' ), keywords: 'rounded corner radius', map: RADIUS_CORNERS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				// The None tile replaces the on/off switch (BRIEF §1); the preset name is stored.
				shadowSetting( {
					id: 'shadowPreset',
					label: __( 'Shadow', 'jumpblocks' ),
					names: { enabled: 'shadowEnabled', preset: 'shadowPreset', color: 'shadowColor', x: 'shadowX', y: 'shadowY', blur: 'shadowBlur', spread: 'shadowSpread' },
					presets: SHADOW_PRESETS,
					themeColors,
				} ),
				switchSetting( { id: 'shadowInset', label: __( 'Inset shadow', 'jumpblocks' ), keywords: 'inner inset shadow', when: ( attributes ) => !! attributes.shadowEnabled } ),
			],
		},

		{
			id: 'dividers',
			tab: 'styles',
			title: __( 'Row edge shapes', 'jumpblocks' ),
			controls: [
				...dividerControls( 'Top', __( 'Top', 'jumpblocks' ), themeColors ),
				...dividerControls( 'Bottom', __( 'Bottom', 'jumpblocks' ), themeColors ),
			],
		},

		{
			id: 'textlinks',
			tab: 'styles',
			title: __( 'Text & links', 'jumpblocks' ),
			controls: [
				{
					// A real warning about this row's colors, with its fix: kept (it is not instruction text).
					id: 'contrastWarning',
					label: __( 'Contrast', 'jumpblocks' ),
					header: false,
					hidden: ( attributes ) => ! rowContrast( attributes, themeColors ),
					render: ( { attributes, setAttributes } ) => {
						const warning = rowContrast( attributes, themeColors );
						if ( ! warning ) {
							return null;
						}
						const fix = readableTextFor( warning, themeColors );
						return (
							<div className="jb-contrast">
								<p className="jb-contrast__title">{ __( 'Text here is hard to read', 'jumpblocks' ) }</p>
								<p className="jb-contrast__detail">
									{ sprintf(
										/* translators: 1: text color, 2: background color, 3: measured ratio, 4: required ratio. */
										__( '%1$s on %2$s is %3$s:1. WCAG AA wants %4$s:1.', 'jumpblocks' ),
										warning.text,
										warning.background,
										warning.ratio,
										warning.threshold,
									) }
								</p>
								<div className="jb-contrast__actions">
									{ fix && (
										<Button variant="link" onClick={ () => setAttributes( { textColor: `color.${ fix.slug }` } ) }>
											{ sprintf( /* translators: %s: a palette color name. */ __( 'Set text to %s', 'jumpblocks' ), fix.slug ) }
										</Button>
									) }
									<Button variant="link" className="jb-contrast__dismiss" onClick={ () => setAttributes( { contrastDismissed: true } ) }>
										{ __( 'Dismiss', 'jumpblocks' ) }
									</Button>
								</div>
							</div>
						);
					},
				},
				colorSetting( { id: 'textColor', label: __( 'Text color', 'jumpblocks' ), keywords: 'foreground', themeColors, responsive: true } ),
				colorSetting( { id: 'linkColor', label: __( 'Link color', 'jumpblocks' ), keywords: 'link anchor href', themeColors } ),
				colorSetting( { id: 'linkHoverColor', label: __( 'Link color on hover', 'jumpblocks' ), keywords: 'link anchor hover focus', themeColors } ),
			],
		},

		/* -------------------------------------------------------------- Advanced */
		hoverLiftSection( { themeColors } ),
		visibilitySection(),
		customCssSection(),
	].filter( Boolean );
}

export { TEXT_ALIGN };
