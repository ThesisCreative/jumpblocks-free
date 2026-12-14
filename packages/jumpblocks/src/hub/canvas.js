/**
 * Canvas previews for the sections ADR-109 added (STYLES-PAGE-SPEC §4).
 *
 * Each draws its section live from the values being edited. Every element carries `data-edit`
 * (`section:field`) and `data-edit-label`, so clicking it opens that row in the panel and hovering
 * it names what it edits. A value nobody set shows a neutral sample and says it follows the theme.
 */

import { useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon } from '@jumpblocks/controls';

import { cornerSizes, has, pxOf, slugOf } from './easy/helpers.js';
import { gradientName } from './easy/more.js';

const color = ( value, palette, fallback ) => {
	const slug = slugOf( value );
	if ( 'none' === slug ) {
		return 'transparent';
	}
	return slug ? palette[ slug ] ?? fallback : value ?? fallback;
};
const len = ( value, fallback ) => ( has( value ) ? pxOf( value ) ?? fallback : fallback );

/**
 * A preset's gradient as CSS.
 *
 * @param {Object} values  Section values with defaults.
 * @param {string} id      Preset id.
 * @param {Object} palette Live palette.
 * @return {string} CSS.
 */
function gradient( values, id, palette ) {
	const stops = [ values[ `${ id }From` ], values[ `${ id }Via` ], values[ `${ id }To` ] ].filter( has ).map( ( value ) => color( value, palette, '#ccc' ) );
	return 'radial' === values[ `${ id }Type` ]
		? `radial-gradient(circle, ${ stops.join( ', ' ) })`
		: `linear-gradient(${ values[ `${ id }Angle` ] ?? '180deg' }, ${ stops.join( ', ' ) })`;
}

function Gradients( { values, palette } ) {
	const names = Object.fromEntries( [ 'g1', 'g2', 'g3', 'g4' ].map( ( id ) => [ id, gradientName( values.names, id ) ] ) );
	const role = ( key ) => gradient( values, values[ key ] ?? 'g1', palette );
	return (
		<div className="jb-canvas-gradients">
			<div className="jb-canvas-grid is-4">
				{ Object.entries( names ).map( ( [ id, name ] ) => (
					<div key={ id } className="jb-canvas-tile" data-edit={ `gradients:${ id }` } data-edit-label={ sprintf( /* translators: %s: gradient name. */ __( 'Edit %s', 'jumpblocks' ), name ) }>
						<span className="jb-canvas-tile__swatch" style={ { background: gradient( values, id, palette ) } } />
						<span className="jb-canvas-tile__name">{ name }</span>
					</div>
				) ) }
			</div>
			<div className="jb-canvas-hero">
				<span className="jb-canvas-hero__text" style={ { backgroundImage: role( 'roleText' ) } } data-edit="gradients:roleText" data-edit-label={ __( 'Edit Text', 'jumpblocks' ) }>
					{ __( 'A gradient heading', 'jumpblocks' ) }
				</span>
				<span className="jb-canvas-hero__button" style={ { background: role( 'roleButton' ) } } data-edit="gradients:roleButton" data-edit-label={ __( 'Edit Buttons', 'jumpblocks' ) }>
					{ __( 'Gradient button', 'jumpblocks' ) }
				</span>
			</div>
			<div className="jb-canvas-overlay" style={ { background: role( 'roleBackground' ) } } data-edit="gradients:roleBackground" data-edit-label={ __( 'Edit Backgrounds', 'jumpblocks' ) }>
				<em>{ __( 'Background', 'jumpblocks' ) }</em>
			</div>
			<div className="jb-canvas-overlay" data-edit="gradients:roleOverlay" data-edit-label={ __( 'Edit Image overlays', 'jumpblocks' ) }>
				<span style={ { background: role( 'roleOverlay' ) } } />
				<em>{ __( 'Image overlay', 'jumpblocks' ) }</em>
			</div>
		</div>
	);
}

function Stripe( { size, label, edit } ) {
	return (
		<div className="jb-canvas-stripe" style={ { height: Math.max( size, 4 ) } } data-edit={ edit } data-edit-label={ label }>
			<span>{ `${ label } · ${ Math.round( size ) } px` }</span>
		</div>
	);
}

function Spacing( { values, palette, sections } ) {
	const unset = ( key ) => ! has( values[ key ] );
	const theme = __( 'theme', 'jumpblocks' );
	const label = ( key, name ) => ( unset( key ) ? `${ name } (${ theme })` : name );
	return (
		<div className="jb-canvas-stack">
			<div className="jb-canvas-section">
				<Stripe size={ len( values.sectionPadding, 16 ) } label={ label( 'sectionPadding', __( 'Vertical spacing', 'jumpblocks' ) ) } edit="spacing:sectionPadding" />
				<div
					className="jb-canvas-cards"
					style={ { columnGap: len( values.columnSpacing, 16 ), rowGap: len( values.rowSpacing, 16 ) } }
				>
					{ [ 1, 2, 3, 4 ].map( ( n ) => (
						<div key={ n } className="jb-canvas-card" style={ { padding: len( values.cardPadding, 16 ) } } data-edit="spacing:cardPadding" data-edit-label={ __( 'Edit Inside cards', 'jumpblocks' ) }>
							<div className="jb-canvas-card__content">
								<strong>{ __( 'A card title', 'jumpblocks' ) }</strong>
								<span>{ __( 'A line of card text sits inside the padding.', 'jumpblocks' ) }</span>
							</div>
						</div>
					) ) }
				</div>
				<div className="jb-canvas-legend">
					<span data-edit="spacing:columnSpacing" data-edit-label={ __( 'Edit Column spacing', 'jumpblocks' ) }>
						{ `${ label( 'columnSpacing', __( 'Column spacing', 'jumpblocks' ) ) } · ${ Math.round( len( values.columnSpacing, 16 ) ) } px` }
					</span>
					<span data-edit="spacing:rowSpacing" data-edit-label={ __( 'Edit Row spacing', 'jumpblocks' ) }>
						{ `${ label( 'rowSpacing', __( 'Row spacing', 'jumpblocks' ) ) } · ${ Math.round( len( values.rowSpacing, 16 ) ) } px` }
					</span>
					<span data-edit="spacing:cardPadding" data-edit-label={ __( 'Edit Inside cards', 'jumpblocks' ) }>
						{ `${ label( 'cardPadding', __( 'Inside cards', 'jumpblocks' ) ) } · ${ Math.round( len( values.cardPadding, 16 ) ) } px` }
					</span>
				</div>
				<Stripe size={ len( values.sectionPadding, 16 ) } label={ label( 'sectionPadding', __( 'Vertical spacing', 'jumpblocks' ) ) } edit="spacing:sectionPadding" />
			</div>
			<div className="jb-canvas-text">
				<p>{ __( 'A paragraph of text, the way a post reads.', 'jumpblocks' ) }</p>
				<Stripe size={ len( values.paragraphs, 16 ) } label={ label( 'paragraphs', __( 'Between paragraphs', 'jumpblocks' ) ) } edit="spacing:paragraphs" />
				<p>{ __( 'A second paragraph follows it.', 'jumpblocks' ) }</p>
				<Stripe size={ len( values.beforeHeadings, 24 ) } label={ label( 'beforeHeadings', __( 'Before headings', 'jumpblocks' ) ) } edit="spacing:beforeHeadings" />
				<h3>{ __( 'A heading', 'jumpblocks' ) }</h3>
				{ /* Drawn the way Content › Lists sets lists, so the two previews agree. */ }
				<ul className="jb-canvas-list" style={ listStyle( sections?.content, palette ) }>
					{ /*
					   The gap drawn as a band above each later item, so a step of 4px reads; unset is
					   List+'s own 0.5rem (QA 2026-11-20 — it was a bare 4px margin, and None drew 4).
					 */ }
					{ [ __( 'A list item', 'jumpblocks' ), __( 'Another list item', 'jumpblocks' ), __( 'A third list item', 'jumpblocks' ) ].map( ( text, n ) => (
						<li
							key={ text }
							className={ n ? 'has-gap' : undefined }
							style={ n ? { marginTop: len( values.listItems, 8 ), '--jb-canvas-gap': `${ len( values.listItems, 8 ) }px` } : undefined }
							data-edit="spacing:listItems"
							data-edit-label={ __( 'Edit Between list items', 'jumpblocks' ) }
						>
							{ text }
						</li>
					) ) }
				</ul>
				<span className="jb-canvas-note" data-edit="spacing:listItems" data-edit-label={ __( 'Edit Between list items', 'jumpblocks' ) }>
					{ `${ label( 'listItems', __( 'Between list items', 'jumpblocks' ) ) } · ${ Math.round( len( values.listItems, 8 ) ) } px` }
				</span>
				{ /* Above and below, as the page applies it (QA 2026-11-20: only the space above was drawn). */ }
				<Stripe size={ len( values.aroundMedia, 24 ) } label={ label( 'aroundMedia', __( 'Around images & quotes', 'jumpblocks' ) ) } edit="spacing:aroundMedia" />
				<div className="jb-canvas-image" />
				<Stripe size={ len( values.aroundMedia, 24 ) } label={ label( 'aroundMedia', __( 'Around images & quotes', 'jumpblocks' ) ) } edit="spacing:aroundMedia" />
				<p>{ __( 'The text carries on below.', 'jumpblocks' ) }</p>
			</div>
		</div>
	);
}

/** Width colors, UI-RULES-widths §3. */
const WIDTH_COLORS = { screen: '#8c8f94', wide: '#7B5CC4', medium: '#0E8A7E', content: '#2271B1', padding: '#C26A12' };

/**
 * Widths: the decided preview (UI-RULES-widths §4). A sample page laid out at the chosen screen's
 * real width — header at Wide, a Full Row whose text wraps at Text width, a Medium Row of three
 * cards, a Wide Row of four — scaled to fit with `transform: scale()`, with rulers above it, dashed
 * guides at every width's edges and the side padding hatched at both edges.
 *
 * A width wider than the screen minus its padding fills the screen, and its ruler says so with the
 * size it actually gets.
 *
 * @param {Object} props          Component props.
 * @param {Object} props.values   Widths values, defaults filled in.
 * @param {number} props.screen   The screen width being previewed, px.
 * @param {string} [props.active] The width being edited: `content`, `medium`, `wide` or `sidePadding`.
 * @return {Element} The preview.
 */
function Widths( { values, screen = 1440, active } ) {
	const root = useRef();
	const page = useRef();
	const [ box, setBox ] = useState( { width: 0, height: 0 } );

	// The scale follows the canvas, not the window: a ResizeObserver, as the decided version asks.
	useLayoutEffect( () => {
		const measure = () =>
			setBox( { width: root.current?.clientWidth ?? 0, height: page.current?.offsetHeight ?? 0 } );
		measure();
		const observer = new window.ResizeObserver( measure );
		observer.observe( root.current );
		observer.observe( page.current );
		return () => observer.disconnect();
	}, [] );

	const pad = len( values.sidePadding, 24 );
	const room = Math.max( 0, screen - ( 2 * pad ) );
	const set = {
		content: len( values.content, 672 ),
		medium: len( values.medium, 1024 ),
		wide: len( values.wide, 1280 ),
	};
	const fit = ( key ) => Math.min( set[ key ], room );
	const scale = box.width ? Math.min( 1, box.width / screen ) : 1;
	const focus = active && 'sidePadding' !== active ? active : null;
	const names = { screen: __( 'Screen', 'jumpblocks' ), wide: __( 'Wide', 'jumpblocks' ), medium: __( 'Layout', 'jumpblocks' ), content: __( 'Reading', 'jumpblocks' ) };
	const edits = { wide: 'widths:wide', medium: 'widths:medium', content: 'widths:content' };

	const ruler = ( key ) => {
		const width = 'screen' === key ? screen : fit( key );
		const fills = 'screen' !== key && set[ key ] > room;
		const text = fills
			? sprintf( /* translators: 1: width name, 2: px it gets. */ __( '%1$s · fills screen · %2$d px', 'jumpblocks' ), names[ key ], Math.round( room ) )
			: sprintf( /* translators: 1: width name, 2: px. */ __( '%1$s · %2$d px', 'jumpblocks' ), names[ key ], Math.round( width ) );
		return (
			<div
				key={ key }
				className={ focus && key !== focus && 'screen' !== key ? 'jb-widths__ruler is-dim' : 'jb-widths__ruler' }
				style={ { '--jb-w': `${ width * scale }px`, '--jb-c': WIDTH_COLORS[ key ] } }
				{ ...( edits[ key ] ? { 'data-edit': edits[ key ], 'data-edit-label': sprintf( /* translators: %s: width name. */ __( 'Edit %s width', 'jumpblocks' ), names[ key ] ) } : {} ) }
			>
				<span className="jb-widths__line" />
				<span className="jb-widths__pill">{ text }</span>
			</div>
		);
	};

	const guide = ( key ) => {
		const half = fit( key ) / 2;
		return [ -half, half ].map( ( offset ) => (
			<span
				key={ `${ key }${ offset }` }
				className="jb-widths__guide"
				style={ { left: `calc( 50% + ${ offset }px )`, borderColor: WIDTH_COLORS[ key ], opacity: ! focus || focus === key ? 1 : 0.3 } }
			/>
		) );
	};

	const percent = Math.round( scale * 100 );
	return (
		<div className="jb-widths" ref={ root }>
			<div className="jb-widths__rulers">{ [ 'screen', 'wide', 'medium', 'content' ].map( ruler ) }</div>
			<div className="jb-widths__frame" style={ { width: screen * scale } }>
				<div className="jb-widths__bar">
					<span className="jb-widths__dots" aria-hidden="true" />
					{ 1 === scale
						? __( 'Actual size', 'jumpblocks' )
						: sprintf( /* translators: %s: scale, e.g. 53%. */ __( 'Not to scale · %s', 'jumpblocks' ), `${ percent }%` ) }
				</div>
				<div className="jb-widths__viewport" style={ { height: box.height * scale } }>
					<div className="jb-widths__page" ref={ page } style={ { width: screen, transform: `scale( ${ scale } )` } }>
						<span className="jb-widths__pad is-start" style={ { width: pad } } data-edit="widths:sidePadding" data-edit-label={ __( 'Edit Side padding', 'jumpblocks' ) } />
						<span className="jb-widths__pad is-end" style={ { width: pad } } data-edit="widths:sidePadding" data-edit-label={ __( 'Edit Side padding', 'jumpblocks' ) } />
						{ [ 'wide', 'medium', 'content' ].flatMap( guide ) }
						<div className="jb-widths__header" style={ { width: fit( 'wide' ) } }>
							<span className="jb-widths__logo" />
							<span className="jb-widths__nav"><i /><i /><i /><i /></span>
						</div>
						<div className="jb-widths__full">
							<div className="jb-widths__text" style={ { width: fit( 'content' ) } } data-edit="widths:content" data-edit-label={ __( 'Edit Reading width', 'jumpblocks' ) }>
								<h3>{ __( 'A heading sits here', 'jumpblocks' ) }</h3>
								<p>{ __( 'A Text set to Reading width wraps here. In a Full Row only the background goes edge to edge; columns stay in the Layout box.', 'jumpblocks' ) }</p>
							</div>
						</div>
						<div className="jb-widths__row" style={ { width: fit( 'medium' ) } } data-edit="widths:medium" data-edit-label={ __( 'Edit Layout width', 'jumpblocks' ) }>
							<span className="jb-widths__tag">{ __( 'Layout: where every Row’s columns sit', 'jumpblocks' ) }</span>
							<div className="jb-widths__cards is-3">
								{ [ __( 'Starter', 'jumpblocks' ), __( 'Growth', 'jumpblocks' ), __( 'Scale', 'jumpblocks' ) ].map( ( name, index ) => (
									<div key={ name } className={ 1 === index ? 'jb-widths__card is-featured' : 'jb-widths__card' }>
										<strong>{ name }</strong>
										<i /><i /><i />
									</div>
								) ) }
							</div>
						</div>
						<div className="jb-widths__row" style={ { width: fit( 'wide' ) } } data-edit="widths:wide" data-edit-label={ __( 'Edit Wide width', 'jumpblocks' ) }>
							<span className="jb-widths__tag">{ __( 'Wide Row', 'jumpblocks' ) }</span>
							<div className="jb-widths__cards is-4">
								{ [ 1, 2, 3, 4 ].map( ( n ) => <div key={ n } className="jb-widths__image" /> ) }
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}

/** A List+ marker as `list-style-type`, for the Content canvas. */
const LIST_MARKERS = { disc: 'disc', circle: 'circle', square: 'square', arrow: '"→ "', dash: '"— "', none: 'none' };

/**
 * A list as Content › Lists sets it: marker, marker color, indent. Shared by the Content and
 * Spacing previews, so a list looks the same in both.
 *
 * @param {Object} [content] Content section values.
 * @param {Object} palette   Live palette.
 * @return {Object} Style.
 */
function listStyle( content = {}, palette = {} ) {
	return {
		paddingInlineStart: len( content.listIndent, 24 ),
		listStyleType: LIST_MARKERS[ content.listMarker ] ?? 'disc',
		'--jb-marker': color( content.listColor, palette, 'currentColor' ),
	};
}

const SHADOWS = { none: 'none', soft: '0 6px 20px rgba(0,0,0,.08)', lifted: '0 14px 34px rgba(0,0,0,.16)', crisp: '0 2px 0 rgba(0,0,0,.18), 0 0 0 1px rgba(0,0,0,.08)' };

function Shape( { values } ) {
	const sizes = cornerSizes( ( key ) => values[ key ] );
	const shadow = SHADOWS[ values.shadow ] ?? SHADOWS.soft;
	return (
		<div className="jb-canvas-grid is-4">
			{ [ [ __( 'Small', 'jumpblocks' ), sizes[ 0 ] ], [ __( 'Medium', 'jumpblocks' ), sizes[ 1 ] ], [ __( 'Large', 'jumpblocks' ), sizes[ 2 ] ] ].map( ( [ name, size ] ) => (
				<div key={ name } className="jb-canvas-shape" style={ { borderRadius: size } } data-edit="shape:corners" data-edit-label={ __( 'Edit Corners', 'jumpblocks' ) }>
					<strong>{ name }</strong>
					<span>{ size }</span>
				</div>
			) ) }
			<div className="jb-canvas-shape is-card" style={ { borderRadius: sizes[ 2 ], boxShadow: shadow } } data-edit="shape:shadow" data-edit-label={ __( 'Edit Shadow', 'jumpblocks' ) }>
				<strong>{ __( 'Card', 'jumpblocks' ) }</strong>
				<span>{ has( values.shadow ) ? values.shadow : __( 'theme', 'jumpblocks' ) }</span>
			</div>
		</div>
	);
}

function Content( { values, palette } ) {
	const quoteColor = color( values.quoteColor, palette, palette.secondary );
	const quoteStyle = values.quoteStyle ?? 'border';
	return (
		<div className="jb-canvas-columns">
			<figure className="jb-canvas-figure" data-edit="content:captionSize" data-edit-label={ __( 'Edit Captions', 'jumpblocks' ) }>
				<div className="jb-canvas-image" />
				<figcaption style={ { fontSize: len( values.captionSize, 14 ), color: color( values.captionColor, palette, '#646970' ), textAlign: values.captionAlign ?? 'left', fontStyle: values.captionStyle ?? 'normal' } }>
					{ __( 'A caption under an image', 'jumpblocks' ) }
				</figcaption>
			</figure>
			<blockquote
				className={ `jb-canvas-quote is-${ quoteStyle }` }
				style={ { '--jb-quote-color': quoteColor, borderInlineStartWidth: 'border' === quoteStyle ? len( values.quoteBorder, 4 ) : 0, fontSize: len( values.quoteSize, 20 ), fontStyle: false === values.quoteItalic ? 'normal' : 'italic' } }
				data-edit="content:quoteStyle"
				data-edit-label={ __( 'Edit Quotes', 'jumpblocks' ) }
			>
				{ __( '“Good design is as little design as possible.”', 'jumpblocks' ) }
			</blockquote>
			<table className="jb-canvas-table" data-edit="content:tableStripe" data-edit-label={ __( 'Edit Tables', 'jumpblocks' ) }>
				<tbody>
					{ [ 1, 2, 3, 4 ].map( ( n ) => (
						<tr key={ n } style={ { background: 0 === n % 2 ? color( values.tableStripe, palette, 'color-mix(in srgb, currentColor 7%, transparent)' ) : undefined } }>
							{ [ 'A', 'B', 'C' ].map( ( c ) => (
								<td key={ c } style={ { padding: has( values.tablePadding ) ? len( values.tablePadding, 10 ) : '0.65rem 0.9rem' } }>{ `${ c }${ n }` }</td>
							) ) }
						</tr>
					) ) }
				</tbody>
			</table>
			<ul className="jb-canvas-list" style={ listStyle( values, palette ) } data-edit="content:listColor" data-edit-label={ __( 'Edit Lists', 'jumpblocks' ) }>
				<li>{ __( 'First item', 'jumpblocks' ) }</li>
				<li>{ __( 'Second item', 'jumpblocks' ) }</li>
				<li>{ __( 'Third item', 'jumpblocks' ) }</li>
			</ul>
		</div>
	);
}

function Focus( { values, palette } ) {
	const ringColor = color( values.color, palette, palette.contrast );
	const width = `${ len( values.thickness, 2 ) }px`;
	const offset = `${ len( values.gap, 2 ) }px`;
	// The same rules as `BaseLayer`: Glow is a solid ring plus a halo, Double needs 3px.
	const ring = {
		outlineColor: ringColor,
		outlineWidth: 'double' === values.style ? `max(3px, ${ width })` : width,
		outlineOffset: offset,
		outlineStyle: 'glow' === values.style ? 'solid' : values.style ?? 'solid',
		boxShadow: 'glow' === values.style ? `0 0 ${ len( values.softness, 10 ) }px calc(${ offset } + ${ width }) color-mix(in srgb, ${ ringColor } 60%, transparent)` : undefined,
		borderRadius: 'square' === values.corners ? 0 : 6,
	};
	return (
		<div className="jb-canvas-focus" data-edit="focus:color" data-edit-label={ __( 'Edit Focus ring', 'jumpblocks' ) }>
			<span className="jb-canvas-focus__button" style={ ring }>{ __( 'A focused button', 'jumpblocks' ) }</span>
			<a href="#jb-canvas-focus" onClick={ ( event ) => event.preventDefault() } style={ { ...ring, borderRadius: 'square' === values.corners ? 0 : 3 } }>{ __( 'A focused link', 'jumpblocks' ) }</a>
			<p className="jb-easy-note">{ has( values.color ) ? __( 'Shown only for keyboard focus.', 'jumpblocks' ) : __( 'Following the theme until a ring is set.', 'jumpblocks' ) }</p>
		</div>
	);
}

function Icons( { values } ) {
	const library = values.library ?? {};
	const slugs = Object.keys( library );
	if ( ! slugs.length ) {
		return (
			<p className="jb-easy-note" data-edit="icons:library" data-edit-label={ __( 'Edit Your icons', 'jumpblocks' ) }>
				{ __( 'No uploaded icons yet. Upload SVGs in the panel; they appear under Custom in every icon picker.', 'jumpblocks' ) }
			</p>
		);
	}
	// The icons themselves, at two sizes, in the text color — how a block will draw them.
	return (
		<div className="jb-canvas-icons" data-edit="icons:library" data-edit-label={ __( 'Edit Your icons', 'jumpblocks' ) }>
			<div className="jb-canvas-icons__grid">
				{ slugs.map( ( slug ) => (
					<figure key={ slug } className="jb-canvas-icons__item">
						<Icon body={ library[ slug ].body } viewBox={ library[ slug ].viewBox } color={ library[ slug ].color } size={ 32 } />
						<figcaption>{ library[ slug ].label || slug }</figcaption>
					</figure>
				) ) }
			</div>
			<p className="jb-easy-note">
				{ sprintf(
					/* translators: %d: number of uploaded icons. */
					__( '%d uploaded icons, under Custom in every icon picker.', 'jumpblocks' ),
					slugs.length,
				) }
			</p>
		</div>
	);
}

/** Canvas previews by section id. */
export const CANVAS = {
	gradients: Gradients,
	spacing: Spacing,
	widths: Widths,
	shape: Shape,
	content: Content,
	focus: Focus,
	icons: Icons,
};
