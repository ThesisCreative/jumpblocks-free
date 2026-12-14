/**
 * Row — the layout primitive. ADR-019.
 *
 * Dynamic block (ADR-003): `save` returns InnerBlocks content only. Markup and instance CSS are
 * generated in render.php, so a token rename or a layout fix never becomes a content migration.
 *
 * ## `columns` counts tracks, not children. ADR-020.
 *
 * Children wrap, so a four-track row holds any number of Columns and the fifth starts a new line.
 * That makes the stepper an ordinary attribute writer: it no longer deletes blocks, and the
 * confirmation dialog that guarded it is gone rather than made safer.
 *
 * The one remaining touch on content is topping up — raising the count adds empty Columns so the new
 * track is not blank, because a control that appears to do nothing is worse than one that surprises.
 */

import { registerBlockType, createBlock } from '@wordpress/blocks';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import {
	InnerBlocks,
	BlockControls,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
// Width uses core's own width drawings, as Group does (ADR-157); the other icons come from the kit.
import { alignNone, stretchFullWidth, stretchWide } from '@wordpress/icons';

import {
	BREAKPOINTS,
	InspectorShell,
	ColumnPresets,
	toCss,
	resolve,
	setAt,
	setExplicitAt,
	useBreakpoint,
	defaultWidths,
	MIN_COLUMNS,
	MAX_COLUMNS,
	NARROW_TRACK,
} from '@jumpblocks/controls';

import metadata from './block.json';
import deprecated from './deprecated/index.js';

/**
 * The max-width the canvas should show for a given `width` (ADR-021).
 *
 * Mirrors the switch in `render.php`, reading the same content and wide values the renderer does —
 * shipped with the editor by `Editor\Settings`. Two implementations of one rule is how the canvas
 * and the page end up disagreeing, so if this ever drifts from PHP it is a bug in *both*.
 *
 * `full` returns `none` rather than the negative-margin escape the front end uses: inside the editor
 * that would pull the Row out of the canvas frame, which is a different lie from the one it fixes.
 *
 * @param {Object}   attributes Block attributes.
 * @param {Function} at         Reads a responsive value at the current breakpoint.
 * @return {string|undefined} A CSS max-width.
 */
/**
 * The media background, drawn on the canvas exactly as `Blocks\Media` draws it on the page.
 *
 * A video plays here. That is deliberate rather than incidental: the designer is choosing a video
 * for how it looks behind their text, and a still frame cannot answer that question.
 *
 * **The slideshow does not advance.** It shows its first slide and stops, which is the one place
 * this preview departs from the page — and it departs on purpose. A background rotating every seven
 * seconds while someone is trying to write on top of it makes the row unusable to edit, and the
 * motion is the one property of a slideshow that a static canvas can describe in words instead. The
 * panel says a pause control will appear; the order and framing of the slides, which is what the
 * designer is actually composing, is exactly what is shown.
 *
 * @param {Object} props            Component props.
 * @param {Object} props.attributes Block attributes.
 * @return {Element|null} The media layer.
 */
function MediaPreview( { attributes } ) {
	const type = attributes.backgroundType;

	if ( 'video' === type ) {
		const source = attributes.backgroundVideoSource ?? 'local';

		if ( 'local' === source ) {
			return attributes.backgroundVideoUrl ? (
				<div className="jb-row__media" data-media="video" aria-hidden="true">
					{ /* eslint-disable-next-line jsx-a11y/media-has-caption -- Decorative, and `aria-hidden` exactly as the front end renders it. */ }
					<video
						className="jb-row__video"
						src={ attributes.backgroundVideoUrl }
						autoPlay
						loop
						muted
						playsInline
					/>
				</div>
			) : null;
		}

		const id =
			'youtube' === source
				? attributes.backgroundVideoYouTubeId
				: attributes.backgroundVideoVimeoId;

		if ( ! id ) {
			return null;
		}

		/*
		 * A still, not the player — the player cannot run here.
		 *
		 * The editor canvas is a `blob:` document, so the browser has no HTTP referrer to give
		 * YouTube and the embed dies with "Video player configuration error, Error 153". Measured
		 * three ways in the canvas — `youtube-nocookie.com`, the same with `&origin=`, and
		 * `youtube.com` with `&origin=` — and all three failed identically. It is not a parameter we
		 * are missing; it is the document the editor renders into.
		 *
		 * So the canvas shows the video's own poster frame. Framing, cropping, the overlay on top and
		 * the contrast of text over it are all accurate, which is what a designer is judging. The one
		 * thing missing is the motion, and the panel says so — the same trade the slideshow makes by
		 * showing its first slide and not advancing.
		 *
		 * A designer-set poster wins over the service's thumbnail: it is an explicit choice, and for
		 * Vimeo it is the only still available without an API round trip.
		 */
		const poster = safeImageUrl( attributes.backgroundVideoPosterUrl );
		const still =
			poster ??
			( 'youtube' === source ? `https://i.ytimg.com/vi/${ id }/maxresdefault.jpg` : null );

		if ( ! still ) {
			return (
				<div className="jb-row__media" data-media="video-still" aria-hidden="true">
					<span className="jb-row__still-note">
						{ __( 'Video plays on the published page', 'jumpblocks' ) }
					</span>
				</div>
			);
		}

		return (
			<div className="jb-row__media" data-media="video-still" data-fit="cover" aria-hidden="true">
				<img
					className="jb-row__image"
					src={ still }
					alt=""
					/*
					 * `maxresdefault` does not exist for every video and 404s to a placeholder, so a
					 * failed load falls back to `hqdefault`, which YouTube generates for all of them.
					 */
					onError={ ( event ) => {
						const fallback = `https://i.ytimg.com/vi/${ id }/hqdefault.jpg`;
						if ( ! poster && event.target.src !== fallback ) {
							event.target.src = fallback;
						}
					} }
				/>
			</div>
		);
	}

	if ( 'image' === type ) {
		if ( ! attributes.backgroundParallax ) {
			return null;
		}

		const url = safeImageUrl( attributes.backgroundImageUrl );
		if ( ! url ) {
			return null;
		}

		// `object-fit` from the base `backgroundSize`, the same mapping `Blocks\Media` applies.
		const size = attributes.backgroundSize;
		const base = 'object' === typeof size && null !== size ? size.desktop : size;
		const FIT = { contain: 'contain', auto: 'none' };
		const fit = FIT[ base ] ?? 'cover';

		return (
			<div className="jb-row__media" data-media="image" data-fit={ fit } aria-hidden="true">
				<img className="jb-row__image" src={ url } alt="" />
			</div>
		);
	}

	if ( 'slider' !== type ) {
		return null;
	}

	const slides = ( Array.isArray( attributes.backgroundSlides )
		? attributes.backgroundSlides
		: []
	).filter( ( slide ) =>
		'color' === slide?.type ? !! slide.color : !! slide?.imageId,
	);

	if ( 0 === slides.length ) {
		return null;
	}

	return (
		<div className="jb-row__media" data-media="slider" aria-hidden="true">
			<div className="jb-row__slides">
				{ slides.map( ( slide, index ) =>
					'color' === slide.type ? (
						<div
							// eslint-disable-next-line react/no-array-index-key -- Position is the slide's identity; it has no id.
							key={ index }
							className={ `jb-row__slide${ 0 === index ? ' is-active' : '' }` }
							data-slide="color"
							style={ { backgroundColor: slide.color } }
						/>
					) : (
						<div
							// eslint-disable-next-line react/no-array-index-key -- Position is the slide's identity; it has no id.
							key={ index }
							className={ `jb-row__slide${ 0 === index ? ' is-active' : '' }` }
							data-slide="image"
						>
							<img className="jb-row__slide-image" src={ slide.imageUrl } alt="" />
						</div>
					),
				) }
			</div>
		</div>
	);
}

/**
 * The width choices offered on the toolbar.
 *
 * The three presets only. `custom` is a number and belongs to the panel that can edit one.
 */
const TOOLBAR_WIDTHS = [
	// Default is unset: the site's Row default (ADR-123).
	{ value: 'default', label: __( 'Default width', 'jumpblocks' ), icon: alignNone },
	{ value: 'wide', label: __( 'Wide width', 'jumpblocks' ), icon: stretchWide },
	{ value: 'full', label: __( 'Full width', 'jumpblocks' ), icon: stretchFullWidth },
];

/**
 * Vertical alignment: the same four choices and drawings as the panel, so the two surfaces agree.
 */
const TOOLBAR_ALIGN = [
	{ value: 'start', label: __( 'Top', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignTop' ) },
	{ value: 'center', label: __( 'Middle', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignMiddle' ) },
	{ value: 'end', label: __( 'Bottom', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignBottom' ) },
	{ value: 'stretch', label: __( 'Stretch', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignStretch' ) },
];

/**
 * The splits offered on the toolbar, for the Row's current count only. Counts without a list are
 * equal columns only.
 */
const TOOLBAR_SPLITS = {
	2: [ [ 1, 1 ], [ 1, 2 ], [ 2, 1 ], [ 1, 3 ], [ 3, 1 ] ],
	3: [ [ 1, 1, 1 ], [ 1, 2, 1 ], [ 2, 1, 1 ], [ 1, 1, 2 ] ],
	4: [ [ 1, 1, 1, 1 ], [ 2, 1, 1, 2 ] ],
};

const splitsFor = ( count ) => TOOLBAR_SPLITS[ count ] ?? [ Array( Math.max( 1, count ) ).fill( 1 ) ];

// Compared as shares, so stored `[ 25, 50, 25 ]` matches the `[ 1, 2, 1 ]` choice.
const splitKey = ( widths ) => {
	const total = widths.reduce( ( a, b ) => a + b, 0 ) || 1;
	return widths.map( ( width ) => ( width / total ).toFixed( 3 ) ).join( ':' );
};

function previewMaxWidth( attributes, at ) {
	const widths = window.jumpBlocksDesign?.widths ?? {};

	// Unset is Default: the site's Row default, else Layout (ADR-123).
	switch ( attributes.width ?? widths.rowDefault ?? 'medium' ) {
		case 'full':
			// No max-width (the base rule's fallback); the content box then centers in the canvas.
			return undefined;
		case 'medium':
			return widths.medium ?? undefined;
		case 'wide':
			return widths.wide ?? undefined;
		case 'custom':
			return at( 'maxWidth' );
		default:
			return widths.content ?? undefined;
	}
}

/**
 * The Row's width as the page resolves it: stored, else the site's Row default, else Layout.
 *
 * @param {Object} attributes Row attributes.
 * @return {string} `medium`, `wide`, `full`, `custom` or `content`.
 */
export function effectiveWidth( attributes ) {
	return attributes.width ?? window.jumpBlocksDesign?.widths?.rowDefault ?? 'medium';
}

/**
 * Row › Content width, as `render.php` emits it (ADR-127). Unset is Layout, the stylesheet's
 * fallback; a Default (Layout) Row has none.
 *
 * @param {Object}   attributes Row attributes.
 * @param {Function} at         Responsive reader.
 * @return {string|undefined} The `--jb-row-content` value.
 */
function previewContentWidth( attributes, at ) {
	if ( 'medium' === effectiveWidth( attributes ) ) {
		return undefined;
	}
	switch ( attributes.contentWidth ) {
		case 'wide':
			return window.jumpBlocksDesign?.widths?.wide ?? '80rem';
		case 'row':
			return '100000px';
		case 'custom':
			return at( 'contentMaxWidth' );
		default:
			return undefined;
	}
}
import { liftGates, liftStyle } from '../../shared/sections/hoverLift.js';
import { rowPanels, TAGS, DIVIDER_SHAPES, rowContrast } from './panels.js';
import { ColumnResizer } from './ColumnResizer.js';
import { PaddingHandles } from './PaddingHandles.js';
import { writeAutomatically } from '../../shared/automaticWrites.mjs';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarAdd, ToolbarChoice, ToolbarGroup, addText, splitIcon, toolbarIcon } from '../../shared/toolbar/index.js';
import { containerIcon } from '../../shared/icons.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
// Imported so wp-scripts bundles it: a `style` entry in block.json alone emits nothing, because the
// build only picks up CSS that JavaScript imports.
import './style.css';
import { resolveBorders } from '../../shared/borderSides.js';

const SCHEMA_VERSION = 3;

/**
 * The grid template for a set of widths.
 *
 * Mirrors `Styles\Layout::css()`. The two are held together by `row-layout.spec.js`, which compares
 * the editor's inline template against the generated stylesheet's — the same cross-language mirror
 * problem the style maps have, and the same answer.
 *
 * @param {*}      widths  Stored `columnWidths`.
 * @param {number} columns Column count.
 * @return {string} A `grid-template-columns` value.
 */
export function gridTemplate( widths, columns ) {
	const count = Math.max( MIN_COLUMNS, Math.min( MAX_COLUMNS, columns || 1 ) );
	const usable =
		Array.isArray( widths ) &&
		widths.length === count &&
		widths.every( ( width ) => 'number' === typeof width && width > 0 )
			? widths
			: defaultWidths( count );

	// `fr`, not percentages: the grid subtracts the gap from the tracks itself. Percentages plus a
	// gap overflow the row, which is the bug every hand-rolled column system ships first.
	return usable.map( ( width ) => `${ width }fr` ).join( ' ' );
}

/**
 * The track list for a row that scrolls sideways instead of stacking (2026-11-14). Mirrors
 * `Layout::scroll_css()`: each track keeps its weight and gets its share of the minimum width.
 *
 * @param {*}      widths   Stored `columnWidths`.
 * @param {number} columns  Desktop column count.
 * @param {string} minWidth Stored `scrollMinWidth`, `1100px` or `68rem`.
 * @return {string|null} A `grid-template-columns` value, or null when the minimum is not usable.
 */
export function scrollTemplate( widths, columns, minWidth ) {
	const match = /^(\d+(?:\.\d+)?)(px|rem)$/.exec( String( minWidth ?? '' ).trim() );
	if ( ! match || columns < 1 ) {
		return null;
	}
	const px = 'rem' === match[ 2 ] ? Number( match[ 1 ] ) * 16 : Number( match[ 1 ] );
	if ( ! ( px > 0 && px <= 4000 ) ) {
		return null;
	}
	const weights = gridTemplate( widths, columns )
		.split( ' ' )
		.map( ( track ) => parseFloat( track ) );
	const sum = weights.reduce( ( total, weight ) => total + weight, 0 );

	return weights
		.map( ( weight ) => `minmax(${ Math.round( ( px * weight * 100 ) / sum ) / 100 }px, ${ weight }fr)` )
		.join( ' ' );
}

/**
 * The stored image URL, but only if it is one.
 *
 * The **front end never reads this attribute** — `Styles\Background` resolves the attachment id
 * instead, so no stored string reaches the page's CSS. The editor previews from it, which quietly
 * made the editor the one place a hostile value *did* reach a stylesheet: a `javascript:` URL went
 * straight into `background-image: url(...)`.
 *
 * That asymmetry was the bug. The reasoning that produced the id-based renderer has to apply to the
 * mirror as well, or the mirror is the hole.
 *
 * @param {*} url Stored `backgroundImageUrl`.
 * @return {string|undefined} The URL, or undefined when it is not a usable one.
 */
function safeImageUrl( url ) {
	if ( 'string' !== typeof url || '' === url ) {
		return undefined;
	}
	// Characters that would let a value escape `url("…")` and inject declarations of its own.
	if ( /["'()\\]/.test( url ) ) {
		return undefined;
	}
	// A media-library URL is absolute http(s) or site-root relative. Nothing else is one, and
	// `javascript:`, `data:` and `vbscript:` are all excluded by requiring those two shapes.
	return /^https?:\/\//i.test( url ) || url.startsWith( '/' ) ? url : undefined;
}

/**
 * An outward edge's gates (F68), as `render.php` writes them on the divider span.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} edge       `top` or `bottom`.
 * @return {Object} Data attributes.
 */
function dividerGates( attributes, edge ) {
	const name = 'top' === edge ? 'Top' : 'Bottom';
	if ( 'out' !== attributes[ `divider${ name }Direction` ] ) {
		return {};
	}
	return {
		'data-direction': 'out',
		'data-own-color': attributes[ `divider${ name }Color` ] ? undefined : '',
	};
}

/**
 * One edge's mask, color and transform, mirroring `Styles\Dividers::css()`.
 *
 * The SVG is built here rather than fetched, so the editor draws the same geometry the page masks
 * with. The two path tables are compared by `dividers.spec.js` — a shape in one and not the other is
 * a tile that picks a name the renderer does not know.
 *
 * @param {Object}   attributes Block attributes.
 * @param {string}   edge       `Top` or `Bottom`.
 * @param {Function} at         Reads an attribute at the active breakpoint.
 * @return {Object} Inline custom properties.
 */
function dividerStyle( attributes, edge, at ) {
	const shape = DIVIDER_SHAPES.find( ( s ) => s.name === attributes[ `divider${ edge }Shape` ] );
	if ( ! shape ) {
		return {};
	}

	const key = edge.toLowerCase();
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40" ' +
		`preserveAspectRatio="none"><path d="${ shape.d }" fill="#000"/></svg>`;

	const transform = [];
	if ( attributes[ `divider${ edge }Flip` ] ) {
		transform.push( 'scaleX(-1)' );
	}
	/*
	 * The top edge takes the baseline flip, not the bottom — see the long note in
	 * `Styles\Dividers`. Every shape path fills downward, which is already what a bottom edge
	 * wants, so flipping the bottom swapped the divider color with the row's background on both
	 * edges. Mirrored here because the canvas draws this itself.
	 */
	// `out` (F68) moves the baseline flip to the other edge, as `Styles\Dividers` does.
	const out = 'out' === attributes[ `divider${ edge }Direction` ];
	if ( ( ( 'top' === key ) !== out ) !== !! attributes[ `divider${ edge }Invert` ] ) {
		transform.push( 'scaleY(-1)' );
	}

	return {
		[ `--jb-row-divider-${ key }` ]: `url("data:image/svg+xml,${ encodeURIComponent( svg ) }")`,
		[ `--jb-row-divider-${ key }-color` ]: at( `divider${ edge }Color` ),
		[ `--jb-row-divider-${ key }-height` ]: at( `divider${ edge }Height` ),
		[ `--jb-row-divider-${ key }-transform` ]: transform.length
			? transform.join( ' ' )
			: undefined,
	};
}

/**
 * Preview styles for the editor canvas.
 *
 * Reads at the **active breakpoint** rather than desktop-only, because the row's whole job is
 * arrangement and a designer switching to mobile has to see the stack. Everything here is a
 * parent-only declaration, which is what makes an inline mirror possible at all — see
 * `Styles\Layout` for why that decided grid over flex.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style object.
 */
function previewStyle( attributes, breakpoint ) {
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	attributes = resolveBorders( attributes, [ '' ] );

	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) ) ?? undefined;

	const previewImage = ( attrs ) => {
		if ( 'image' !== attrs.backgroundType ) {
			return undefined;
		}
		const url = safeImageUrl( attrs.backgroundImageUrl );
		return url ? `url("${ url }")` : undefined;
	};

	/*
	 * The column count at the breakpoint being previewed (ADR-048), mirroring `Styles\Layout`.
	 *
	 * An explicit count wins; otherwise `collapseAt` decides, as it always did. Custom column widths
	 * belong to the desktop count — a `58 / 42` pair says nothing about three tracks — so a
	 * breakpoint that changes the count previews equal tracks, which is what the page renders.
	 *
	 * Walked down from desktop because the page's `max-width` queries stack up the same way: a screen
	 * that says nothing, or repeats the count above it, keeps the tracks above it.
	 */
	const desktopColumns = Number( resolve( attributes.columns, 'desktop' ) ?? 1 );
	const collapse = attributes.collapseAt ?? 'tablet';
	let columns = desktopColumns;
	let equalTracks = false;
	for ( const name of BREAKPOINTS.slice( 1, BREAKPOINTS.indexOf( breakpoint ) + 1 ) ) {
		const stacks = desktopColumns > 1 && ( name === collapse || ( 'mobile' === name && 'tablet' === collapse ) );
		const count = Number( attributes.columns?.[ name ] ?? ( stacks ? 1 : columns ) );
		if ( count !== columns ) {
			columns = count;
			equalTracks = true;
		}
	}

	const stacked = equalTracks && 1 === columns;
	const reversed = stacked && 'reverse' === attributes.collapseOrder;

	// Below its breakpoint a scrolling row keeps its desktop tracks, as `Layout::scroll_css()` does.
	const scrolls =
		( 'tablet' === attributes.scrollBelow && 'desktop' !== breakpoint ) ||
		( 'mobile' === attributes.scrollBelow && 'mobile' === breakpoint );
	const scrolled = scrolls
		? scrollTemplate( attributes.columnWidths, desktopColumns, attributes.scrollMinWidth )
		: null;

	let template;
	if ( scrolled ) {
		template = scrolled;
	} else if ( stacked ) {
		template = '1fr';
	} else if ( equalTracks ) {
		template = `repeat(${ columns }, minmax(0, 1fr))`;
	} else {
		template = gridTemplate( attributes.columnWidths, columns );
	}

	return {
		display: reversed && ! scrolled ? 'flex' : undefined,
		flexDirection: reversed && ! scrolled ? 'column-reverse' : undefined,
		overflowX: scrolled ? 'auto' : undefined,
		gridTemplateColumns: template,
		justifyContent: at( 'justifyContent' ),
		alignItems: at( 'alignItems' ),
		// Vertical also packs stacked rows, as `render.php` does; Match heights is exempt (ADR-113).
		alignContent: attributes.equalHeight ? undefined : at( 'alignItems' ),
		/*
		 * `--jb-row-max-width`, not `maxWidth` — and the difference is a regression this once was.
		 *
		 * ADR-029 moved the row's width onto a custom property applied with `!important`, so that a
		 * theme rule could not out-specify it. That rule out-specifies the *canvas* too: the editor
		 * kept setting `max-width` inline, our own `!important` beat it, and every Content and Wide
		 * row rendered unconstrained in the editor while the page constrained it correctly.
		 * Measured: inline `max-width: 1200px`, computed `none`.
		 *
		 * Feeding the same property the renderer feeds means there is one thing to out-specify and
		 * both contexts hold it.
		 */
		'--jb-row-max-width': previewMaxWidth( attributes, at ),
		'--jb-row-content': previewContentWidth( attributes, at ),
		minHeight: at( 'minHeight' ),
		// The same property render.php feeds (ADR-123: a Column reads it).
		'--jb-row-column-gap': at( 'columnGap' ),
		rowGap: at( 'rowGap' ),
		'--jb-row-rule-width': at( 'columnRuleWidth' ),
		'--jb-row-rule-style': at( 'columnRuleStyle' ),
		'--jb-row-rule-color': at( 'columnRuleColor' ),
		// The same properties `render.php` feeds, so the canvas inherits the same top-level default.
		// Unitless, and multiplied into a percentage by the stylesheet — the same shape render.php sends.
		'--jb-row-parallax-depth': attributes.backgroundParallax
			? attributes.backgroundParallaxDepth ?? 18
			: undefined,
		'--jb-row-pad-bs': at( 'paddingBlockStart' ),
		'--jb-row-pad-be': at( 'paddingBlockEnd' ),
		'--jb-row-pad-is': at( 'paddingInlineStart' ),
		'--jb-row-pad-ie': at( 'paddingInlineEnd' ),
		/*
		 * The block padding a second time, under names the **editor chrome** can read.
		 *
		 * `--jb-row-pad-*` is registered `inherits: false`, because a nested Row was picking up its
		 * parent's padding and drawing ~300px of dead space. That fix is right and it took the
		 * padding handles and the column resizer with it: both sit inside the Row and sized
		 * themselves from `var( --jb-row-pad-bs )`, which a child can no longer see. The handle fell
		 * back to its 16px minimum and the resizer to `top: 0`, so the Row reported a 60px padding
		 * band and offered 16px of it.
		 *
		 * These stay inheriting, and every Row sets all of them explicitly — `0px` when there is no
		 * padding — so a nested Row never reads its parent's. Editor-only: `render.php` has no
		 * chrome to size and emits nothing here.
		 */
		'--jb-row-chrome-bs': at( 'paddingBlockStart' ) || '0px',
		'--jb-row-chrome-be': at( 'paddingBlockEnd' ) || '0px',
		/*
		 * The block axis travels as custom properties, the inline axis as real properties — because
		 * that is exactly how `style.css` reads them.
		 *
		 * `margin-block-*` is applied from `var( --jb-row-margin-block-*, 0 )` with `!important`
		 * (ADR-030), and **`!important` in a stylesheet beats a normal inline declaration**. Setting
		 * `marginBlockStart` here therefore did nothing at all: the canvas showed a margin of zero
		 * while the page rendered the designer's value, which is the editor lying about what ships.
		 * The identical mistake was found and fixed for `max-width` under ADR-029; margin was missed
		 * in that pass.
		 *
		 * The inline axis has no `!important`, so it stays a plain property — see the note in
		 * `render.php` for why it must.
		 */
		'--jb-row-margin-block-start': at( 'marginBlockStart' ),
		'--jb-row-margin-block-end': at( 'marginBlockEnd' ),
		'--jb-row-margin-is': at( 'marginInlineStart' ),
		'--jb-row-margin-ie': at( 'marginInlineEnd' ),
		backgroundColor: at( 'backgroundColor' ),
		color: at( 'textColor' ),
		// The same global names `render.php` writes, so the canvas cascades exactly as the page does.
		'--jb--link-color': at( 'linkColor' ),
		'--jb--link-hover-color': at( 'linkHoverColor' ),
		// A Row's link color reaches heading links; the site's does not (text/style.css).
		'--jb--section-link-color': at( 'linkColor' ) ? 'var(--jb--link-color)' : undefined,
		zIndex: at( 'zIndex' ),

		/*
		 * The background, overlay and shadow are all **composed by `style.css`** from these
		 * properties, in the editor exactly as on the page. Setting them inline is the whole reason
		 * the stylesheet composes rather than the generator: a `linear-gradient(...)` string could
		 * not pass `Styles\Value`'s allow-list, and a rule the generator emitted would exist on the
		 * front end and nowhere here.
		 */
		'--jb-row-bg-size': at( 'backgroundSize' ),
		'--jb-row-bg-repeat': at( 'backgroundRepeat' ),
		'--jb-row-bg-attach': at( 'backgroundAttachment' ),
		'--jb-row-bg-x': at( 'backgroundPositionX' ),
		'--jb-row-bg-y': at( 'backgroundPositionY' ),
		// The URL the picker stored. The *page* never uses this — it resolves the attachment id
		// through `Styles\Background` — but the editor has it to hand and needs no round trip.
		'--jb-row-image': previewImage( attributes ),

		'--jb-row-grad-angle': at( 'backgroundGradientAngle' ),
		'--jb-row-grad-from': at( 'backgroundGradientFrom' ),
		'--jb-row-grad-from-pos': at( 'backgroundGradientFromPosition' ),
		'--jb-row-grad-via': at( 'backgroundGradientVia' ),
		...liftStyle( attributes, toCss, 'row' ),
		'--jb-row-grad-to': at( 'backgroundGradientTo' ),
		'--jb-row-grad-to-pos': at( 'backgroundGradientToPosition' ),

		'--jb-row-overlay-color': at( 'overlayColor' ),
		'--jb-row-overlay-angle': at( 'overlayGradientAngle' ),
		'--jb-row-overlay-from': at( 'overlayGradientFrom' ),
		'--jb-row-overlay-from-pos': at( 'overlayGradientFromPosition' ),
		'--jb-row-overlay-to': at( 'overlayGradientTo' ),
		'--jb-row-overlay-to-pos': at( 'overlayGradientToPosition' ),
		'--jb-row-overlay-opacity': at( 'overlayOpacity' ),
		'--jb-row-overlay-blend': at( 'overlayBlend' ),

		'--jb-row-shadow-x': at( 'shadowX' ),
		'--jb-row-shadow-y': at( 'shadowY' ),
		'--jb-row-shadow-blur': at( 'shadowBlur' ),
		'--jb-row-shadow-spread': at( 'shadowSpread' ),
		'--jb-row-shadow-color': at( 'shadowColor' ),

		...dividerStyle( attributes, 'Top', at ),
		...dividerStyle( attributes, 'Bottom', at ),
		borderColor: at( 'borderColor' ),
		borderStyle: at( 'borderStyle' ),
		borderBlockStartColor: at( 'borderBlockStartColor' ),
		borderInlineEndColor: at( 'borderInlineEndColor' ),
		borderBlockEndColor: at( 'borderBlockEndColor' ),
		borderInlineStartColor: at( 'borderInlineStartColor' ),
		borderBlockStartStyle: at( 'borderBlockStartStyle' ),
		borderInlineEndStyle: at( 'borderInlineEndStyle' ),
		borderBlockEndStyle: at( 'borderBlockEndStyle' ),
		borderInlineStartStyle: at( 'borderInlineStartStyle' ),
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
 * Seed a brand-new Row with real spacing.
 *
 * A row with no space in it looks broken and teaches the designer nothing about the scale, so one
 * arrives with medium padding and a medium row gap.
 *
 * **Written as attributes, not declared as `block.json` defaults**, and the difference is the whole
 * point. Our cascade treats a declared default as *not set* (`valueUnlessDefault`), so defaults
 * would render spacing the panel insisted was absent — no cascade dot, nothing to reset, and a
 * value the In Use tab could not see. A declared default also applies retroactively to every Row
 * already on the site, which is a content change nobody asked for.
 *
 * Keyed on `uniqueId` being absent, which is true exactly once: the moment a block is inserted.
 *
 * @param {Object} options            Options.
 * @param {Object} options.attributes Block attributes.
 * @param {string} options.clientId   Block client id.
 */
function useRowDefaults( { attributes, clientId } ) {
	const registry = useRegistry();
	const fresh = ! attributes.uniqueId;
	useEffect( () => {
		if ( fresh ) {
			/*
			 * Only what is not already set. A Row from a **pattern** is also fresh (patterns carry no
			 * `uniqueId`), and it arrives with its own spacing: seeding over it replaced a pattern's
			 * `x-large` padding or `0` gap with `medium` the moment it was inserted (found building
			 * the Steps timeline pattern, 2026-11-14).
			 */
			const seed = {
				paddingBlockStart: 'spacing.xs',
				paddingBlockEnd: 'spacing.xs',
				rowGap: 'spacing.xs',
				columnGap: 'spacing.xs',
			};
			// No width is seeded: unset is Default, which follows Styles › Widths › Row default (ADR-123).
			// Vertical, column and row spacing, from Styles › Spacing when set (ADR-109).
			const spacing = window.jumpBlocksDesign?.spacing ?? {};
			// A token stays a token; a length becomes the attribute's custom envelope.
			const asAttribute = ( value ) => ( /^spacing\./.test( value ) ? value : { custom: value } );
			if ( spacing.sectionPadding ) {
				seed.paddingBlockStart = asAttribute( spacing.sectionPadding );
				seed.paddingBlockEnd = asAttribute( spacing.sectionPadding );
			}
			if ( spacing.columnSpacing ) {
				seed.columnGap = asAttribute( spacing.columnSpacing );
			}
			if ( spacing.rowSpacing ) {
				seed.rowGap = asAttribute( spacing.rowSpacing );
			}
			writeAutomatically( registry, clientId, ( current ) => {
				const missing = Object.entries( seed ).filter( ( [ name ] ) => undefined === current[ name ] );
				return missing.length ? Object.fromEntries( missing ) : null;
			} );
		}
		// Runs once, when the block is new. `fresh` flips to false on the same commit that
		// `useUniqueId` writes the id.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );
}

/**
 * Whether this Row may be full width — that is, whether every Row above it is also full.
 *
 * `full` bleeds to the **viewport**. A Row inside a Column that is not itself full has no viewport
 * to bleed to: it leaves its container and lands off-screen. So the option is only real at the top
 * of the document, or under an unbroken chain of full Rows.
 *
 * The whole chain, not just the parent, because a demoted Row is not full in effect however it is
 * stored — and the editor, unlike `render.php`, can see all of its ancestors cheaply.
 *
 * @param {string} clientId This block's client id.
 * @return {boolean} True when full width is available.
 */
function useCanBeFullWidth( clientId ) {
	return useSelect(
		( select ) => {
			const { getBlockParentsByBlockName, getBlockAttributes } = select( 'core/block-editor' );
			const ancestors = getBlockParentsByBlockName( clientId, 'jumpblocks/row', false );

			const rowDefault = window.jumpBlocksDesign?.widths?.rowDefault ?? 'medium';
			return ancestors.every( ( id ) => 'full' === ( getBlockAttributes( id )?.width ?? rowDefault ) );
		},
		[ clientId ],
	);
}

/**
 * Whether this Row is inside a header, and so may be shown in its drawer (2026-11-21).
 *
 * The page repeats such a Row's breakpoint rules as container queries on the drawer's width
 * (`Styles\Layout::css()`); the canvas does the same through `--jb-row-tray-*` and the editor
 * stylesheet `Admin\Canvas` adds, so a Row in a narrow canvas drawer previews its narrow layout.
 *
 * @param {string} clientId This block's client id.
 * @return {boolean} True inside a header.
 */
function useInHeader( clientId ) {
	return useSelect(
		( select ) => select( 'core/block-editor' ).getBlockParentsByBlockName( clientId, 'jumpblocks/header' ).length > 0,
		[ clientId ],
	);
}

function Edit( { attributes, setAttributes, clientId, isSelected } ) {
	useRowDefaults( { attributes, clientId } );
	useUniqueId( { clientId, attributes, setAttributes } );
	const canBeFullWidth = useCanBeFullWidth( clientId );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );
	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();

	// Widths mid-drag. The attribute is written once on release, so one gesture is one undo step.
	const [ draftWidths, setDraftWidths ] = useState( null );
	// Padding being dragged, in pixels, keyed by attribute. `null` between drags.
	const [ draftPadding, setDraftPadding ] = useState( null );
	const rowRef = useRef( null );

	/*
	 * The narrowest track as the canvas actually lays it out, in px (ADR-099). Read from the
	 * computed `grid-template-columns`, which the browser resolves to pixels, so it accounts for the
	 * Row's real width, gap and proportions without this file re-deriving any of them.
	 */
	const [ narrowest, setNarrowest ] = useState( null );
	useEffect( () => {
		const node = rowRef.current;
		const view = node?.ownerDocument?.defaultView;
		if ( ! node || ! view?.ResizeObserver ) {
			return undefined;
		}
		const measure = () => {
			const tracks = view
				.getComputedStyle( node )
				.gridTemplateColumns.split( ' ' )
				.map( parseFloat )
				.filter( ( n ) => ! Number.isNaN( n ) );
			setNarrowest( tracks.length > 1 ? Math.min( ...tracks ) : null );
		};
		measure();
		const observer = new view.ResizeObserver( measure );
		observer.observe( node );
		return () => observer.disconnect();
	}, [ attributes.columns, attributes.columnWidths ] );

	const columnBlocks = useSelect(
		( select ) => select( 'core/block-editor' ).getBlocks( clientId ),
		[ clientId ],
	);
	const { insertBlocks } = useDispatch( 'core/block-editor' );

	// The desktop count is the structural one: it is how many Column blocks the row wants to hold.
	// A narrower breakpoint only changes how many tracks those blocks flow into.
	const columns = Number( resolve( attributes.columns, 'desktop' ) ?? 1 );
	const columnsHere = Number( resolve( attributes.columns, breakpoint ) ?? 1 );

	// Advice past six columns only: a narrow track in a 1–6 Row is a choice nobody asked us to judge.
	const narrowTrack =
		columnsHere > 6 && null !== narrowest && narrowest < NARROW_TRACK ? Math.round( narrowest ) : null;

	/**
	 * Set the number of **tracks**. ADR-020, made responsive by ADR-048.
	 *
	 * This used to insert and delete Column blocks to keep child count equal to track count, which
	 * made it the only control on the block that could destroy content. Children now wrap, so the
	 * count is one attribute and reducing it reflows rather than deletes.
	 *
	 * The one remaining touch on content is topping up: raising the count adds empty Columns so the
	 * new track is not blank. Without it the row would look unchanged, and a control that appears to
	 * do nothing is worse than one that surprises you.
	 *
	 * @param {number} next Target track count.
	 */
	const setColumns = ( next ) => {
		/*
		 * Away from desktop this is a *style* change and nothing else — no blocks are added, no
		 * widths rewritten. The children already wrap (ADR-020), so asking for two tracks on a
		 * tablet reflows the four columns that exist rather than moving any of them.
		 *
		 * That is what made this control responsive at all. The note that used to sit on it — "a row
		 * with three columns on desktop and two on tablet needs three column blocks to exist and one
		 * of them to move, which is a content change" — was true when it was written and stopped
		 * being true when the count and the child list were separated. Nobody revisited it.
		 */
		if ( 'desktop' !== breakpoint ) {
			setAttributes( { columns: setExplicitAt( attributes.columns, breakpoint, next ) } );
			return;
		}
		setDesktopColumns( next );
	};

	/**
	 * The desktop count, its default widths, and any Columns it needs.
	 *
	 * @param {number} next Target track count.
	 */
	const setDesktopColumns = ( next ) => {
		if ( next > columnBlocks.length ) {
			insertBlocks(
				Array.from( { length: next - columnBlocks.length }, () =>
					createBlock( 'jumpblocks/column' ),
				),
				columnBlocks.length,
				clientId,
				false,
			);
		}

		setAttributes( {
			columns: setExplicitAt( attributes.columns, 'desktop', next ),
			columnWidths: defaultWidths( next ),
		} );
	};

	/**
	 * Set the Row's desktop layout, whatever size is being previewed. A first layout always does this:
	 * it is the Row's shape, and the shape is the desktop one (ADR-048, amended 2026-11-30).
	 *
	 * @param {number[]} widths The chosen widths.
	 */
	const chooseLayout = ( widths ) => {
		setDesktopColumns( widths.length );
		setAttributes( { columnWidths: widths } );
	};

	/**
	 * Append one column, keeping the proportions already set.
	 *
	 * Not `setColumns( columns + 1 )`, which resets every width to an equal share — a designer who
	 * had built a 2:1 row and pressed "+" would lose the 2:1. The new column takes the width of the
	 * last one, so `[ 2, 1 ]` becomes `[ 2, 1, 1 ]` and the existing columns keep their relationship
	 * to each other. The tablet and mobile counts stay too (ADR-048).
	 */
	const addColumn = () => {
		const next = Math.min( MAX_COLUMNS, columns + 1 );
		if ( next === columns ) {
			return;
		}

		const widths = attributes.columnWidths ?? defaultWidths( columns );

		insertBlocks( createBlock( 'jumpblocks/column' ), columnBlocks.length, clientId, false );
		setAttributes( {
			columns: setExplicitAt( attributes.columns, 'desktop', next ),
			columnWidths: [ ...widths, widths[ widths.length - 1 ] ?? 1 ],
		} );
	};

	// A row whose every column is empty has no height and would render as nothing at all. The class
	// is editor-only — `render.php` never sets it — and gives the block a shape to be inserted into.
	const isEmpty = columnBlocks.every( ( column ) => 0 === column.innerBlocks.length );

	// The row previews from the drag while one is in progress, so the columns move under the pointer
	// rather than jumping when it is released.
	const shownAttributes =
		null === draftWidths ? attributes : { ...attributes, columnWidths: draftWidths };

	/*
	 * The gates, mirroring `render.php`. Each `data-*` both selects a rule in `style.css` and
	 * switches the feature on, so an absent one means the feature is off *and* its configuration is
	 * still there — turning a gradient back on restores its stops and angle.
	 */
	const background = attributes.backgroundType ?? 'color';
	const shadowGate = attributes.shadowInset ? 'inset' : 'outer';

	/*
	 * A Row that has never been shaped shows the layout chooser instead of its columns.
	 *
	 * The first decision about a Row is how many columns and in what proportion, and until now that
	 * was made in a sidebar the designer had not looked at yet. `columnWidths` being absent is what
	 * marks a Row as unshaped — picking any layout writes it, including the single-bar tile, which
	 * *is* the "start with one column" escape hatch rather than a second button beside it.
	 */
	const unshaped = isEmpty && ! Array.isArray( attributes.columnWidths );

	// The split the toolbar draws: the desktop widths, or equal columns where a smaller screen has its own count.
	const shownSplit = unshaped || columnsHere === columns ? attributes.columnWidths ?? defaultWidths( columns ) : defaultWidths( columnsHere );
	const splits = splitsFor( columnsHere );

	const contrast = rowContrast( attributes, themeColors );

	const rowPreview = previewStyle( shownAttributes, breakpoint );
	const inHeader = useInHeader( clientId );
	const trayLayout = {};
	if ( inHeader ) {
		trayLayout[ '--jb-row-tray-tablet' ] = previewStyle( shownAttributes, 'tablet' ).gridTemplateColumns;
		trayLayout[ '--jb-row-tray-mobile' ] = previewStyle( shownAttributes, 'mobile' ).gridTemplateColumns;
	}
	const blockProps = useBlockProps( {
		ref: rowRef,
		className: [
			'jb-row-block',
			isEmpty ? 'is-empty' : '',
			// While the chooser is up it is the whole UI: the empty column tracks behind it are noise
			// competing with the one decision being asked for.
			unshaped ? 'is-choosing' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		/*
		 * Marks a row previewing one track, so a sticky Column inside goes static as it does on the
		 * page, where `Styles\Layout` writes the same rule into the collapse query (ADR-118).
		 */
		'data-jb-stacked':
			'1fr' === rowPreview.gridTemplateColumns ? '1' : undefined,
		'data-jb-tray-layout': inHeader ? '' : undefined,
		style: {
			...rowPreview,
			...trayLayout,
			/*
			 * The drag preview, layered over the stored value. Written as the same custom properties
			 * `style.css` reads, so the row moves under the pointer exactly as the page will render
			 * it rather than by some editor-only approximation.
			 */
			/*
			 * The handle hands back a finished CSS value — `48px`, or `spacing.medium` resolved to
			 * its custom property — because a token drag walks the scale rather than converting to
			 * pixels. Appending `px` here, as this once did, turned `spacing.medium` into
			 * `spacing.mediumpx` and previewed nothing.
			 */
			...( draftPadding?.paddingBlockStart !== undefined && {
				'--jb-row-pad-bs': toCss( draftPadding.paddingBlockStart ),
				// The handle grows with the band it is dragging, rather than staying the size
				// the band was when the drag began.
				'--jb-row-chrome-bs': toCss( draftPadding.paddingBlockStart ) || '0px',
			} ),
			...( draftPadding?.paddingBlockEnd !== undefined && {
				'--jb-row-pad-be': toCss( draftPadding.paddingBlockEnd ),
				'--jb-row-chrome-be': toCss( draftPadding.paddingBlockEnd ) || '0px',
			} ),
		},
		// The named widths measure the columns; the Row adds its padding (ADR-127), as on the page.
		'data-width': [ 'medium', 'wide' ].includes( effectiveWidth( attributes ) ) ? effectiveWidth( attributes ) : undefined,
		'data-background': 'color' === background ? undefined : background,
		'data-gradient-type':
			'gradient' === background ? attributes.backgroundGradientType ?? 'linear' : undefined,
		'data-gradient-via':
			'gradient' === background && attributes.backgroundGradientVia ? '' : undefined,
		/*
		 * The same gate the page emits. The canvas scrolls, so the effect is real here rather than
		 * simulated — which is the point: a designer picking a depth is choosing how far the
		 * background travels, and a still preview cannot answer that.
		 */
		'data-parallax':
			attributes.backgroundParallax &&
			[ 'image', 'video', 'slider' ].includes( background )
				? 'on'
				: undefined,
		/*
		 * The same gate `render.php` writes: a Row carrying any corner radius clips its children,
		 * so a Column's own background cannot square off the corner again. Presence, not value —
		 * a radius set only at one breakpoint still means this Row is a rounded box.
		 */
		'data-jb-clip': [
			'borderStartStartRadius',
			'borderStartEndRadius',
			'borderEndStartRadius',
			'borderEndEndRadius',
		].some( ( corner ) => undefined !== attributes[ corner ] && null !== attributes[ corner ] )
			? '1'
			: undefined,
		'data-overlay': attributes.overlayType,
		'data-equal-height': attributes.equalHeight ? '1' : undefined,
		// Column dividers, the same gate render.php writes (disco-adv row-02).
		'data-jb-rule': attributes.columnRuleWidth || attributes.columnRuleColor ? '' : undefined,
		'data-shadow': attributes.shadowEnabled ? shadowGate : undefined,
		...liftGates( attributes ),
	} );

	/*
	 * A Row that has never been shaped shows the layout chooser instead of its columns.
	 *
	 * The first decision about a Row is how many columns and in what proportion, and until now that
	 * was made in a sidebar the designer had not looked at yet. `columnWidths` being absent is what
	 * marks a Row as unshaped — picking any layout writes it, including the single-bar tile, which
	 * *is* the "start with one column" escape hatch rather than a second button beside it.
	 */

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		allowedBlocks: [ 'jumpblocks/column' ],
		// A row is a container for columns, and a row with no column is not a row. One column is
		// what the Container it replaces was.
		template: [ [ 'jumpblocks/column', {} ] ],
		templateLock: false,
		orientation: 'horizontal',
	} );

	const Tag = TAGS.includes( attributes.tagName ) ? attributes.tagName : 'div';

	/*
	 * The edge shapes, drawn beside the inner blocks exactly as `render.php` draws them. Pulling
	 * `children` out of the inner-blocks props is what lets a sibling sit alongside them — the
	 * alternative is a wrapper element that exists in the editor and not on the page, which is the
	 * shape of every preview-versus-page bug this project has had.
	 */
	const { children, ...rowProps } = innerBlocksProps;
	const dividers = [ 'top', 'bottom' ].filter( ( edge ) =>
		DIVIDER_SHAPES.some(
			( s ) => s.name === attributes[ `divider${ edge[ 0 ].toUpperCase() }${ edge.slice( 1 ) }Shape` ],
		),
	);

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					{ /*
					 * Column layout: the splits for the count shown, drawn to their widths. The widths
					 * belong to the desktop count (ADR-048); a smaller screen with its own count draws
					 * equal columns, and a pick there changes only its count, as before.
					 */ }
					<ToolbarChoice
						label={ __( 'Column layout', 'jumpblocks' ) }
						icon={ splitIcon( shownSplit ) }
						options={ splits.map( ( parts ) => ( {
							value: parts,
							label: parts.join( ':' ),
							icon: splitIcon( parts ),
						} ) ) }
						value={ splits.find( ( parts ) => splitKey( parts ) === splitKey( shownSplit ) ) }
						onChange={ ( parts ) => {
							if ( unshaped || columnsHere === columns ) {
								chooseLayout( parts );
							} else {
								setColumns( parts.length );
							}
						} }
					/>
					<ToolbarChoice
						label={ __( 'Width', 'jumpblocks' ) }
						icon={ toolbarIcon( 'expand' ) }
						// Full width is only for a Row whose every Row above is full too.
						options={ TOOLBAR_WIDTHS.map( ( choice ) => ( { ...choice, disabled: 'full' === choice.value && ! canBeFullWidth } ) ) }
						value={ attributes.width }
						fallback="default"
						onChange={ ( next ) => setAttributes( { width: 'default' === next ? undefined : next } ) }
					/>
					<ToolbarChoice
						label={ __( 'Vertical position', 'jumpblocks' ) }
						options={ TOOLBAR_ALIGN }
						// Unset already stretches, so the menu says so — same rule as the panel.
						value={ resolve( attributes.alignItems, breakpoint ) }
						fallback="stretch"
						responsive
						// Writes at the breakpoint being edited; choosing the current one again clears it.
						onChange={ ( next ) =>
							setAttributes( {
								alignItems: setAt(
									attributes.alignItems,
									breakpoint,
									next === resolve( attributes.alignItems, breakpoint ) ? undefined : next,
								),
							} )
						}
					/>
				</ToolbarGroup>

				<ToolbarGroup>
					<ToolbarAdd
						label={ __( 'Add column', 'jumpblocks' ) }
						text={ addText( __( 'Column', 'jumpblocks' ) ) }
						onClick={ addColumn }
						disabled={ columns >= MAX_COLUMNS }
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
					panels={ rowPanels( { themeColors, columns: columnsHere, breakpoint, setColumns, canBeFullWidth, narrowTrack } ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<Tag { ...rowProps }>
				{ /*
				 * The warning, mirrored once on the canvas while the Row is selected. The panel note
				 * is the detail; this is the part a designer sees without opening a sidebar, which
				 * is where the problem was created.
				 */ }
				{ contrast && (
					<span className="jb-row__contrast" contentEditable={ false }>
						{ sprintf(
							/* translators: %s: the measured contrast ratio. */
							__( 'Text here is %s:1 — hard to read', 'jumpblocks' ),
							contrast.ratio,
						) }
					</span>
				) }
				{ unshaped && (
					<div className="jb-row__chooser">
						<span className="jb-row__chooser-title">
							{ __( 'Choose a layout', 'jumpblocks' ) }
						</span>
						<ColumnPresets
							variant="chooser"
							value={ attributes.columnWidths }
							onChange={ chooseLayout }
						/>
					</div>
				) }
				{ /*
				   * The gutter handles, on the same terms as the padding ones: **only while the Row
				   * is selected.** They were unconditional, so every multi-column Row on a page drew
				   * a line down each gutter whether or not anyone was working in it — reading as part
				   * of the design rather than as a tool, which is exactly what editor chrome must not
				   * do. Selection is the signal the rest of the editor already uses.
				   *
				   * Desktop only: the widths they drag are the desktop ones (ADR-048).
				   */ }
				{ isSelected && ! unshaped && columns > 1 && 'desktop' === breakpoint && (
					<ColumnResizer
						clientId={ clientId }
						rowRef={ rowRef }
						widths={ shownAttributes.columnWidths ?? defaultWidths( columns ) }
						onPreview={ setDraftWidths }
						onCommit={ ( next ) => {
							setDraftWidths( null );
							setAttributes( { columnWidths: next } );
						} }
					/>
				) }
				<MediaPreview attributes={ attributes } />

				{ /*
				   * Padding handles, on the two edges a designer adjusts most. Only while selected —
				   * a page of rows each showing two grips is a page of grips.
				   */ }
				{ isSelected && (
					<PaddingHandles
						attributes={ attributes }
						setAttributes={ setAttributes }
						breakpoint={ breakpoint }
						onPreview={ setDraftPadding }
					/>
				) }
				{ dividers.map( ( edge ) => (
					<span
						key={ edge }
						className="jb-row__divider"
						data-edge={ edge }
						{ ...dividerGates( attributes, edge ) }
						aria-hidden="true"
					/>
				) ) }
				{ children }
			</Tag>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	deprecated,
	icon: containerIcon,
	edit: Edit,
	save: () => <InnerBlocks.Content />,
} );
