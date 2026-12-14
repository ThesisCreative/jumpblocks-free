/**
 * Posts — a query loop with control over what each card shows. ADR-047.
 *
 * ## Why this block exists when `core/query` does
 *
 * `core/query` is real infrastructure and covers seven of the nine query controls here. What it does
 * not cover is the half a designer actually touches: its presentation model is a nested template of
 * `post-title` / `post-date` / `post-excerpt` blocks styled through core's supports, where this one
 * is a single block of toggles. Those are different products, and the one asked for is this one.
 *
 * The deeper reason is ADR-005's: core's layout has no breakpoint axis, so *Columns* and *Tablet
 * columns* — two of the first three controls on the panel — cannot be expressed in it at all.
 *
 * ## The two queries
 *
 * The page runs `WP_Query`; this runs the REST API. They cannot share code, so they share a shape:
 * `query.js` here and `Blocks\Posts\Query` there, each naming the other, with a spec that renders
 * both and compares the ids. Where the editor *cannot* match — a random sort, or "show unique",
 * which depends on blocks that have not rendered yet — it says so rather than showing something
 * plausible and wrong.
 */

import { registerBlockType } from '@wordpress/blocks';
import { BlockControls, InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { Spinner, Placeholder } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import { useState } from '@wordpress/element';
import { grid as gridIcon } from '@wordpress/icons';

import { InspectorShell, toCss, resolve, setAt, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import deprecated from './deprecated/index.js';
import './style.css';
import { postsPanels } from './panels.js';
import { restArgs, previewCaveat } from './query.js';
import { POSTS_STYLE_MAP, withMobileColumns } from './styles.js';
import { carouselRoot, CarouselFrame } from '../../shared/CarouselFrame.js';
import { isCarousel } from '../../shared/sections/carousel.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, ToolbarStyles, columnsIcon, toolbarIcon } from '../../shared/toolbar/index.js';
import { postsIcon } from '../../shared/icons.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { resolveBorders } from '../../shared/borderSides.js';

/**
 * Card style pictures for the toolbar: two cards, outlined (Boxed) or bare (Plain). Drawn, because
 * the menu sits outside the canvas iframe where the block stylesheet is not loaded.
 *
 * @param {Object}  props       Component props.
 * @param {boolean} props.boxed Draw the card outline.
 * @return {Element} The sample.
 */
const CardSample = ( { boxed } ) => (
	<svg width="48" height="30" viewBox="0 0 48 30" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
		{ boxed && <path d="M3 3h19v24H3zM26 3h19v24H26z" /> }
		<path d="M6 7h13v7H6zM29 7h13v7H29z" strokeOpacity=".4" />
		<path d="M6 19h10M6 23h7M29 19h10M29 23h7" />
	</svg>
);

const TOOLBAR_CARD_STYLES = [
	{ value: 'boxed', label: __( 'Boxed', 'jumpblocks' ), sample: <CardSample boxed /> },
	{ value: 'plain', label: __( 'Plain', 'jumpblocks' ), sample: <CardSample /> },
];

const TOOLBAR_ARRANGEMENTS = [
	{ value: 'grid', label: __( 'Grid', 'jumpblocks' ), icon: gridIcon },
	{ value: 'carousel', label: __( 'Carousel', 'jumpblocks' ), icon: toolbarIcon( 'carousel' ) },
];

// 1–4 on the bar; the sidebar's count goes to 6.
const TOOLBAR_COLUMNS = [ 1, 2, 3, 4 ].map( ( count ) => ( { value: count, label: count, icon: columnsIcon( count ) } ) );

const SCHEMA_VERSION = 2;

/**
 * The grid's own style, in the breakpoint being edited.
 *
 * Only the grid: everything inside a card is the site's type (ADR-046), so the block sets no font
 * and no color and the canvas inherits the same cascade the page will.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
function gridStyle( attributes, breakpoint ) {
	/*
	 * Driven by the shared map rather than by a hand-written list.
	 *
	 * The first version of this named two properties by hand, which is fine until the map grows and
	 * the canvas silently stops mirroring the page for everything added since. Reading the map means
	 * a new setting reaches both surfaces or neither, and `verify:blocks` holds the map itself
	 * against `render.php`.
	 */
	const style = {};
	// Per-side borders resolved to what each side draws (ADR-108), exactly as render.php does.
	const resolved = resolveBorders( attributes, [ 'card' ] );

	for ( const [ name, property ] of Object.entries( POSTS_STYLE_MAP ) ) {
		const stored = 'columns' === name ? withMobileColumns( resolved[ name ] ) : resolved[ name ];
		const value = toCss( resolve( stored, breakpoint ) );

		// An unset attribute must emit *nothing*. Writing an empty string defines the property as
		// empty, which is not the same as leaving it undefined — the `var()` fallback in `style.css`
		// is skipped and the declaration resolves to nothing at all.
		if ( undefined !== value && null !== value && '' !== value ) {
			style[ property ] = value;
		}
	}

	return style;
}

/**
 * One card, drawn from a REST record.
 *
 * The same class names and the same order as `render.php`, deliberately: a canvas that agreed in
 * content and disagreed in structure would be a preview of a different block.
 *
 * @param {Object} props            Component props.
 * @param {Object} props.post       REST record, embedded.
 * @param {Object} props.attributes Block attributes.
 * @return {Element} The card.
 */
function Card( { post, attributes } ) {
	const Title = attributes.titleTag ?? 'h2';
	const embedded = post._embedded ?? {};
	const media = embedded[ 'wp:featuredmedia' ]?.[ 0 ];
	const terms = ( embedded[ 'wp:term' ] ?? [] ).flat().filter( ( term ) => 'category' === term?.taxonomy );
	const author = embedded.author?.[ 0 ]?.name;

	const meta = [];
	if ( attributes.showAuthor && author ) {
		meta.push(
			`${ ( attributes.authorLabel ?? '' ).trim() } ${ author }`.trim(),
		);
	}
	if ( attributes.showDate ) {
		meta.push(
			new Date( post.date ).toLocaleDateString( undefined, {
				year: 'numeric',
				month: 'long',
				day: 'numeric',
			} ),
		);
	}

	return (
		<article className="jb-posts__card">
			{ attributes.showImage && media?.source_url && (
				<span className="jb-posts__media" data-ratio={ attributes.imageRatio ?? '3-2' }>
					<img className="jb-posts__image" src={ media.source_url } alt="" />
				</span>
			) }

			<div className="jb-posts__body">
				{ attributes.showCategory && terms.length > 0 && (
					<p className="jb-posts__categories">
						{ terms.map( ( term, index ) => (
							<span key={ term.id }>
								{ index > 0 && (
									<span className="jb-posts__divider">
										{ attributes.categoryDivider ?? '|' }
									</span>
								) }
								<span className="jb-posts__category">
									{ decodeEntities( term.name ) }
								</span>
							</span>
						) ) }
					</p>
				) }

				<Title className="jb-posts__title">
					{ decodeEntities( post.title?.rendered ?? '' ) }
				</Title>

				{ attributes.showMeta && meta.length > 0 && (
					<p className="jb-posts__meta">
						{ meta.map( ( item, index ) => (
							<span key={ item }>
								{ index > 0 && <span className="jb-posts__divider">•</span> }
								{ item }
							</span>
						) ) }
					</p>
				) }

				{ attributes.showExcerpt && (
					<p className="jb-posts__excerpt">
						{ decodeEntities(
							( post.excerpt?.rendered ?? '' ).replace( /<[^>]+>/g, '' ).trim(),
						) }
					</p>
				) }

				{ attributes.showReadMore && (
					<span className="jb-posts__more">
						{ ( attributes.readMoreText ?? '' ).trim() ||
							__( 'Read more', 'jumpblocks' ) }
					</span>
				) }
			</div>
		</article>
	);
}

/**
 * Gates for the title's own type and color (F63), as `render.php` writes them: present only when
 * the attribute is set, so an unset title is the site's heading for its level.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Data attributes.
 */
function titleGates( attributes ) {
	const gates = {};
	for ( const [ name, gate ] of [
		[ 'titleColor', 'data-title-color' ],
		[ 'titleFontSize', 'data-title-size' ],
		[ 'titleFontWeight', 'data-title-weight' ],
		[ 'titleLineHeight', 'data-title-leading' ],
	] ) {
		if ( undefined !== attributes[ name ] && null !== attributes[ name ] && '' !== attributes[ name ] ) {
			gates[ gate ] = '';
		}
	}
	return gates;
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	const themeColors = usePaletteColors();
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const [ breakpoint ] = useBreakpoint();
	// The state the arrow colors are edited in; the canvas previews it.
	const [ arrowState, setArrowState ] = useState( 'default' );

	const { posts, loading } = useSelect(
		( select ) => {
			const args = restArgs( attributes );
			const store = select( coreStore );

			return {
				posts: store.getEntityRecords( 'postType', attributes.postType ?? 'post', args ),
				loading: ! store.hasFinishedResolution( 'getEntityRecords', [
					'postType',
					attributes.postType ?? 'post',
					args,
				] ),
			};
		},
		[ attributes ],
	);

	const caveat = previewCaveat( attributes );
	const hasPosts = Boolean( posts && posts.length > 0 );

	/*
	 * One `useBlockProps` call, always.
	 *
	 * It is a hook, so branching around it changes the hook order between renders — and this block
	 * genuinely has three states (loading, empty, posts). The *props* vary instead: the grid's class
	 * and style only apply when there is a grid, and the empty and loading states share a plain
	 * wrapper so a message is never laid out as a third of a row.
	 */
	const cardStyle = 'plain' === attributes.cardStyle ? 'plain' : 'boxed';
	const columnsHere = Number( resolve( withMobileColumns( attributes.columns ), breakpoint ) ?? 3 );
	const carousel = hasPosts && isCarousel( attributes );
	const blockProps = useBlockProps( {
		...( carousel ? carouselRoot( attributes, arrowState ) : {} ),
		className: hasPosts ? `jb-posts${ carousel ? ' jb-carousel' : '' }` : 'jb-posts-notice',
		'data-jb-style': hasPosts ? cardStyle : undefined,
		...titleGates( attributes ),
		style: gridStyle( attributes, breakpoint ),
	} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarStyles
						label={ __( 'Card style', 'jumpblocks' ) }
						options={ TOOLBAR_CARD_STYLES }
						value={ cardStyle }
						onChange={ ( next ) => setAttributes( { cardStyle: next } ) }
					/>
					<ToolbarChoice
						label={ __( 'Arrangement', 'jumpblocks' ) }
						options={ TOOLBAR_ARRANGEMENTS }
						value={ attributes.arrangement }
						fallback="grid"
						onChange={ ( next ) => setAttributes( { arrangement: next } ) }
					/>
					<ToolbarChoice
						label={ __( 'Columns', 'jumpblocks' ) }
						options={ TOOLBAR_COLUMNS }
						// The count the canvas shows here: mobile is one unless set (withMobileColumns).
						icon={ columnsIcon( columnsHere ) }
						value={ columnsHere }
						responsive
						onChange={ ( next ) => setAttributes( { columns: setAt( attributes.columns, breakpoint, next ) } ) }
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
					panels={ postsPanels( { themeColors, arrowState, setArrowState } ) }
					/*
					 * Layout opens, because on this block the first decision is not how a card looks
					 * but what the list *is* — change the post type and every card changes. Styles
					 * only means something once the query returns something.
					 */
					defaultTab="layout"
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<div { ...blockProps }>
				{ hasPosts && (
					<CarouselFrame on={ carousel } attributes={ attributes } total={ posts.length }>
						{ posts.map( ( post ) => (
							<Card key={ post.id } post={ post } attributes={ attributes } />
						) ) }
					</CarouselFrame>
				) }

				{ ! hasPosts && loading && <Spinner /> }

				{ ! hasPosts && ! loading && (
					<Placeholder
						icon={ postsIcon.src }
						label={ __( 'Posts', 'jumpblocks' ) }
						instructions={ __(
							'Nothing matches this query yet. On the page the block renders nothing at all, rather than an empty frame.',
							'jumpblocks',
						) }
					/>
				) }
			</div>

			{ /*
			   * Two settings the editor cannot mirror, said out loud rather than approximated.
			   *
			   * A random sort has no REST equivalent, and "show unique" depends on blocks that have
			   * not rendered yet. Showing something plausible for either would be a preview that
			   * disagrees with the page and never admits it.
			   */ }
			{ caveat && hasPosts && (
				<p className="jb-posts-caveat">
					{ 'random' === caveat
						? __(
							'Sorted randomly on the page. This preview shows the newest instead — the order here is a sample, not what a visitor sees.',
							'jumpblocks',
						)
						: __(
							'“Skip posts shown above” depends on the blocks above this one, which the editor cannot know. The page may show different posts.',
							'jumpblocks',
						) }
				</p>
			) }
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: postsIcon,
	edit: Edit,
	save: () => null,
	deprecated,
} );
