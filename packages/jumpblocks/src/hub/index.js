/**
 * JumpBlocks › Styles: one page, one canvas (STYLES-PAGE-SPEC, ADR-109).
 *
 * Three columns: the rail, the settings panel, and one long live style guide with every section on
 * it, numbered 01–12 in the rail's order.
 *
 * - **Rail → canvas:** choosing a section scrolls the canvas to it and opens its panel.
 * - **Canvas → rail and panel:** a section becomes current when its top passes 40% of the canvas.
 *   Scroll events are ignored for 900ms after a rail click, so the panel does not flicker through
 *   the sections on the way. While focus is inside the panel, scrolling moves only the rail, and the
 *   panel says so ("Still editing Colors. Show Typography").
 * - **Click to edit:** anything on the canvas carrying `data-edit` (`section` or `section:field`)
 *   opens that section, and that row when it names one. A row with focus outlines its element.
 * - **One screen picker** sets the canvas width. Laptop, Desktop and Large all edit desktop values;
 *   Tablet edits tablet and Phone edits mobile (ADR-109). It is a preview, Styles page only.
 * - **One units switch** (px | rem) changes how sizes read, never how they are saved.
 *
 * The data layer is unchanged: `useDesign()` still owns values, saving and In use.
 */

import { createRoot, useCallback, useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { BlockEditorProvider, BlockPreview } from '@wordpress/block-editor';
import { getBlockTypes } from '@wordpress/blocks';
import { TOKEN_GROUPS, fontStacks, toCss } from '@jumpblocks/controls';
import { Button, Icon, Notice, Spinner } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { applyFilters } from '@wordpress/hooks';

import { InUse } from './InUse.js';
import { SampleTable } from './SampleTable.js';
import { MotionStage } from './MotionStage.js';
import { Specimen } from './Specimen.js';
import { Swatches } from './Swatches.js';
import { SectionEditor, livePalette } from './easy/index.js';
import { PREVIEWS, effective } from './previews.js';
import { CANVAS } from './canvas.js';
import { THEME_CORNERS, followsThemeCorners, has } from './easy/helpers.js';
import { Rail, IN_USE } from './Rail.js';
import { linkDeclarations } from '../design/linkDeclarations.js';
import { orderedSections } from './sections.js';
import { iconFor, IN_USE_ICON } from './icons.js';
import { useDesign } from './useDesign.js';
import './style.css';

/*
 * Extra rail destinations: `{ id, label, icon, badge, render( { values, replace } ) }`. JumpBlocks Pro
 * adds Looks here (ADR-158); its bundle loads before this one, so the list is complete at load.
 */
const PANELS = applyFilters( 'jumpblocks.hub.panels', [] );

/*
 * The controls package's stylesheet is deliberately **not** imported here.
 *
 * wp-scripts' `splitChunks` names a shared CSS module after `chunks[0]`, so a stylesheet imported by
 * both this entry and `src/index.js` is emitted once into `style-index.css` and never into
 * `style-hub.css` — importing it here produces a build that looks correct and a screen with no CSS.
 * `Admin\Styles` enqueues that file directly instead.
 */

const SETTINGS = window.jumpBlocksHub?.settings ?? {};

const FONTS = window.jumpBlocksHub?.fonts ?? {};

const PALETTE_META = {
	groups: window.jumpBlocksHub?.paletteGroups ?? [],
	uses: window.jumpBlocksHub?.paletteUses ?? {},
};

/** The canvas screen sizes and the stored breakpoint each one edits (ADR-109). */
export const SCREENS = [
	{ id: 'phone', label: __( 'Phone', 'jumpblocks' ), width: 390, breakpoint: 'mobile' },
	{ id: 'tablet', label: __( 'Tablet', 'jumpblocks' ), width: 820, breakpoint: 'tablet' },
	{ id: 'laptop', label: __( 'Laptop', 'jumpblocks' ), width: 1280, breakpoint: 'desktop' },
	{ id: 'desktop', label: __( 'Desktop', 'jumpblocks' ), width: 1440, breakpoint: 'desktop' },
	{ id: 'large', label: __( 'Large', 'jumpblocks' ), width: 1920, breakpoint: 'desktop' },
];

/** A section becomes current when its top passes this share of the canvas height. */
const ACTIVE_LINE = 0.4;
/** How long after a rail click scrolling is ignored. */
const JUMP_LOCK_MS = 900;
const CLICK_LOCK_MS = 400;
/** Room above a section when the canvas scrolls to it. */
const JUMP_OFFSET = 56;

/**
 * A remembered per-viewer preference. Storage can throw (private windows), so every read and write
 * is guarded and the page works without it.
 *
 * @param {string} key      Storage key.
 * @param {string} fallback Default.
 * @return {[string, Function]} Value and setter.
 */
function usePreference( key, fallback ) {
	const [ value, setValue ] = useState( () => {
		try {
			return window.localStorage.getItem( key ) ?? fallback;
		} catch {
			return fallback;
		}
	} );
	const set = useCallback(
		( next ) => {
			setValue( next );
			try {
				window.localStorage.setItem( key, next );
			} catch {}
		},
		[ key ],
	);
	return [ value, set ];
}

/**
 * One section's live preview on the canvas.
 *
 * @param {Object}  props             Component props.
 * @param {Object}  props.section     The section.
 * @param {Object}  props.values      Its stored values.
 * @param {Object}  props.palette     Resolved palette.
 * @param {string}  props.role        The typography role being edited, to mark it.
 * @param {number}  props.width       Canvas width, for block previews.
 * @param {boolean} props.blocksReady JumpBlocks blocks are registered.
 * @param {Array}   props.liveStyles  Unsaved palette and links, for the preview iframe.
 * @param {string}  [props.focusKey]  The field being edited in this section, if any.
 * @param {Object}  [props.sections]  Every section's values, for a preview that borrows another's.
 * @return {Element|null} The preview.
 */
function SectionPreview( { section, values, palette, role, width, blocksReady, liveStyles, focusKey, sections } ) {
	const Canvas = CANVAS[ section.id ];
	const canvasValues = useMemo( () => {
		const out = {};
		( section.fields ?? [] ).forEach( ( field ) => {
			const stored = values?.[ field.key ];
			out[ field.key ] = has( stored ) ? stored : field.default ?? null;
		} );
		return out;
	}, [ section, values ] );
	const preview = useMemo( () => {
		const build = PREVIEWS[ section.id ];
		if ( ! build || ! blocksReady ) {
			return null;
		}
		try {
			return build( effective( section, values ?? {} ), {
				palette,
				section,
				meta: PALETTE_META,
				fonts: { ...FONTS, ...fontStacks() },
			} );
		} catch {
			// A preview that throws is a bug in that preview, not a reason to blank the page.
			return null;
		}
	}, [ section, values, palette, blocksReady ] );

	if ( Canvas ) {
		return (
			<div className="jumpblocks-hub__preview jb-canvas" data-section={ section.id }>
				<Canvas values={ canvasValues } palette={ palette } screen={ width } active={ focusKey } sections={ sections } />
			</div>
		);
	}

	if ( ! preview ) {
		return (
			<p className="jumpblocks-hub__no-preview">
				{ sprintf(
					/* translators: %s: section name. */
					__( 'Nothing to preview for %s yet.', 'jumpblocks' ),
					section.title,
				) }
			</p>
		);
	}

	return (
		<div className="jumpblocks-hub__preview" data-section={ section.id }>
			{ 'swatches' === preview.type && <Swatches groups={ preview.groups } /> }
			{ 'specimen' === preview.type && <Specimen rows={ preview.rows } selected={ role } /> }
			{ 'samples' === preview.type && (
				<SampleTable columns={ preview.columns } groups={ preview.groups } />
			) }
			{ 'motion' === preview.type && (
				<MotionStage transition={ preview.transition } animation={ preview.animation } />
			) }
			{ ! preview.type && <BlockPreview blocks={ preview } viewportWidth={ width } additionalStyles={ liveStyles } /> }
		</div>
	);
}

/**
 * The site-wide defaults the base layer declares on `:root` in terms of a palette color — the
 * default button preset, gradients, the outline color. A custom property's `var()` resolves where it
 * is declared, so on `:root` these are fixed to the **saved** palette; re-declared on the canvas,
 * they resolve against the live one instead. Read from the stylesheet itself, so nothing restates it.
 *
 * @return {string} Declarations.
 */
function colorDerivedDefaults() {
	const css = document.getElementById( 'jumpblocks-tokens-inline-css' )?.textContent ?? '';
	const out = [];
	for ( const [ , selector, body ] of css.matchAll( /([^{}]*)\{([^{}]*)\}/g ) ) {
		if ( ! selector.includes( ':root' ) ) {
			continue;
		}
		for ( const [ , property, value ] of body.matchAll( /(--jb--[\w-]+)\s*:\s*([^;]+)/g ) ) {
			if ( ! property.startsWith( TOKEN_GROUPS.color ) && /var\(\s*--jb--color--/.test( value ) ) {
				out.push( `${ property }:${ value.trim() };` );
			}
		}
	}
	return out.join( '' );
}

/**
 * The Shape section's unsaved radii as the tokens the blocks read.
 *
 * @param {Object} shape Shape section values.
 * @return {string} Declarations.
 */
function shapeDeclarations( shape = {} ) {
	return [ [ 'radiusSmall', 'small' ], [ 'radiusMedium', 'medium' ], [ 'radiusLarge', 'large' ] ]
		.map( ( [ key, slug ] ) => {
			const value = toCss( shape?.[ key ] );
			return value ? `--jb--radius--${ slug }:${ value };` : '';
		} )
		.join( '' );
}

/**
 * The theme's button corners, on only while unset corners follow them: an unsaved Shape turns them off.
 *
 * @param {Object} [shape] Shape section values.
 * @return {string} Declarations.
 */
function themeCornerDeclarations( shape ) {
	const on = followsThemeCorners( shape );
	return Object.entries( THEME_CORNERS )
		.map( ( [ suffix, value ] ) => `--jb--button-theme-${ suffix }:${ on ? value : 'initial' };` )
		.join( '' );
}

function Hub() {
	const {
		registry,
		palette,
		governed,
		values,
		dirty,
		saving,
		error,
		setField,
		getField,
		counts,
		save,
		reset,
		resetAll,
		replaceValues,
		exportDocument,
		importDocument,
	} = useDesign();

	const sections = useMemo( () => orderedSections( registry ), [ registry ] );
	const liveColors = values.palette?.colors;
	const live = useMemo( () => livePalette( palette, liveColors ?? {} ), [ palette, liveColors ] );
	/*
	 * The canvas draws with the page's stylesheet, which carries the **saved** palette and links on
	 * `:root`. Unsaved edits — a picked color, a Look applied — are re-declared on the canvas and in
	 * every preview iframe, so the samples read them by inheritance the same way the page will after
	 * Save. Without this the panel showed the new colors and the canvas kept the old ones.
	 */
	const liveLinks = values.links;
	// The Shape section's radii, live too: a button on "Shape" follows them (QA 2026-11-20).
	const liveShape = values.shape;
	const derived = useMemo( colorDerivedDefaults, [] );
	const liveVars = useMemo(
		() =>
			derived +
			Object.entries( live )
				.map( ( [ slug, value ] ) => `${ TOKEN_GROUPS.color }${ slug }:${ value };` )
				.join( '' ) + linkDeclarations( liveLinks ) + shapeDeclarations( liveShape ) + themeCornerDeclarations( liveShape ),
		[ derived, live, liveLinks, liveShape ],
	);
	const liveStyles = useMemo( () => [ { css: `:root,body{${ liveVars }}` } ], [ liveVars ] );

	// `active` is the panel's section; `railActive` is the rail's highlight. They part only while the
	// editing lock holds the panel on one section and the canvas scrolls to another.
	const [ active, setActive ] = useState( () => sections[ 0 ]?.id ?? IN_USE );
	const [ railActive, setRailActive ] = useState( active );
	const [ focusKey, setFocusKey ] = useState( null );
	const [ showAll, setShowAll ] = useState( null );
	const [ editing, setEditing ] = useState( false );
	const [ specimenRole, setSpecimenRole ] = useState( null );

	const [ screen, setScreen ] = usePreference( 'jumpblocks.styles.screen', 'desktop' );
	const [ units, setUnits ] = usePreference( 'jumpblocks.styles.units', 'px' );
	const current = SCREENS.find( ( entry ) => entry.id === screen ) ?? SCREENS[ 3 ];

	const canvas = useRef( null );
	const panel = useRef( null );
	const jumpUntil = useRef( 0 );

	// The save model (R11): the footer says what is pending, fades once saved, and is absent clean.
	const wasDirty = useRef( false );
	let barState = 'is-idle';
	if ( dirty ) {
		barState = 'is-dirty';
	} else if ( wasDirty.current ) {
		barState = 'is-saved';
	}
	wasDirty.current = wasDirty.current || dirty;

	const section = useMemo(
		() => registry.find( ( entry ) => entry.id === active ) ?? null,
		[ registry, active ],
	);
	const extraPanel = PANELS.find( ( entry ) => entry.id === active );

	const scrollToSection = useCallback( ( sectionId ) => {
		const node = canvas.current?.querySelector( `[data-canvas-section="${ sectionId }"]` );
		if ( ! node ) {
			return;
		}
		jumpUntil.current = Date.now() + JUMP_LOCK_MS;
		canvas.current.scrollTo( { top: node.offsetTop - JUMP_OFFSET, behavior: 'smooth' } );
	}, [] );

	// Rail (or search, or In use) → panel, and the canvas follows.
	const select = useCallback(
		( sectionId, fieldKey = null ) => {
			setActive( sectionId );
			setRailActive( sectionId );
			setFocusKey( fieldKey );
			// Naming one setting opens all settings; a plain rail click leaves the easy editor.
			setShowAll( ( prev ) => ( fieldKey ? { section: sectionId, n: ( prev?.n ?? 0 ) + 1 } : null ) );
			setEditing( false );
			if ( IN_USE !== sectionId && ! PANELS.some( ( entry ) => entry.id === sectionId ) ) {
				scrollToSection( sectionId );
			}
		},
		[ scrollToSection ],
	);

	// Canvas → rail and panel.
	const onScroll = useCallback( () => {
		const node = canvas.current;
		if ( ! node || Date.now() < jumpUntil.current ) {
			return;
		}
		const line = node.scrollTop + ( node.clientHeight * ACTIVE_LINE );
		let found = null;
		node.querySelectorAll( '[data-canvas-section]' ).forEach( ( el ) => {
			if ( el.offsetTop <= line ) {
				found = el.dataset.canvasSection;
			}
		} );
		// In use and Pro's panels aren't on the canvas, so scrolling it never takes the panel away from them.
		if ( ! found || IN_USE === active || PANELS.some( ( entry ) => entry.id === active ) ) {
			return;
		}
		setRailActive( found );
		// The editing lock: while focus is in the panel, only the rail moves.
		if ( ! editing ) {
			setActive( found );
			setFocusKey( null );
		}
	}, [ editing, active ] );

	// The editing lock follows focus into and out of the panel.
	useEffect( () => {
		const node = panel.current;
		if ( ! node ) {
			return undefined;
		}
		const on = () => setEditing( true );
		const off = ( event ) => {
			if ( ! node.contains( event.relatedTarget ) ) {
				setEditing( false );
			}
		};
		node.addEventListener( 'focusin', on );
		node.addEventListener( 'focusout', off );
		return () => {
			node.removeEventListener( 'focusin', on );
			node.removeEventListener( 'focusout', off );
		};
	}, [] );

	// Click to edit: the nearest `data-edit` names the section, and maybe the row.
	const onCanvasClick = useCallback( ( event ) => {
		const target = event.target.closest( '[data-edit], [data-canvas-section]' );
		if ( ! target ) {
			return;
		}
		const [ sectionId, fieldKey ] = ( target.dataset.edit ?? target.dataset.canvasSection ).split( ':' );
		// A scroll still settling when the click lands would hand the panel straight back to the
		// section on the active line; the click wins.
		jumpUntil.current = Date.now() + CLICK_LOCK_MS;
		setActive( sectionId );
		setRailActive( sectionId );
		setFocusKey( fieldKey ?? null );
		setEditing( false );
	}, [] );

	// Panel → canvas: the focused row's element is outlined.
	useEffect( () => {
		const node = canvas.current;
		if ( ! node ) {
			return;
		}
		node.querySelectorAll( '.is-edit-target' ).forEach( ( el ) => el.classList.remove( 'is-edit-target' ) );
		if ( focusKey ) {
			node.querySelectorAll( `[data-edit="${ active }:${ focusKey }"]` ).forEach( ( el ) =>
				el.classList.add( 'is-edit-target' ),
			);
		}
	}, [ active, focusKey ] );

	const blocksReady = useMemo(
		() => getBlockTypes().some( ( type ) => type.name.startsWith( 'jumpblocks/' ) ),
		[],
	);

	const changedHere = counts.inUse?.[ active ] ?? 0;
	const railSection = registry.find( ( entry ) => entry.id === railActive );

	return (
		<div className="jumpblocks-hub jb-styles" data-units={ units }>
			<Rail
				registry={ registry }
				active={ railActive }
				counts={ counts.inUse }
				onSelect={ select }
				onExport={ exportDocument }
				onImport={ importDocument }
				panels={ PANELS }
			/>

			<aside className="jumpblocks-hub__sidebar jb-styles__panel" ref={ panel }>
				{ /* The editing lock's note: the canvas moved on while a field here had focus. */ }
				{ editing && railActive !== active && railSection && (
					<p className="jb-styles__lock-note">
						{ sprintf(
							/* translators: %s: the section being edited. */
							__( 'Still editing %s.', 'jumpblocks' ),
							section?.title ?? __( 'In use', 'jumpblocks' ),
						) }{ ' ' }
						<Button variant="link" onClick={ () => select( railActive ) }>
							{ sprintf(
								/* translators: %s: the section on screen. */
								__( 'Show %s', 'jumpblocks' ),
								railSection.title,
							) }
						</Button>
					</p>
				) }

				<div className="jb-styles__panel-body">
					{ extraPanel && (
						<>
							<div className="jumpblocks-hub__panel-head">
								<h2 className="jumpblocks-hub__panel-title">
									<Icon className="jumpblocks-hub__panel-icon" icon={ extraPanel.icon } size={ 28 } />
									<span>{ extraPanel.label }</span>
								</h2>
							</div>
							{ extraPanel.render( { values, replace: replaceValues } ) }
						</>
					) }
					{ ! extraPanel && IN_USE === active ? (
						<>
							<div className="jumpblocks-hub__panel-head">
								<h2 className="jumpblocks-hub__panel-title">
									<Icon className="jumpblocks-hub__panel-icon" icon={ IN_USE_ICON } size={ 28 } />
									<span>{ __( 'In use', 'jumpblocks' ) }</span>
								</h2>
							</div>
							<InUse
								registry={ registry }
								values={ values }
								onSelect={ select }
								onResetAll={ resetAll }
							/>
						</>
					) : (
						! extraPanel && section && (
							<SectionEditor
								key={ section.id }
								section={ section }
								palette={ palette }
								colors={ values.palette?.colors ?? {} }
								labels={ values.palette?.labels ?? {} }
								allValues={ values }
								showAll={ showAll?.section === section.id ? showAll.n : 0 }
								units={ units }
								breakpoint={ current.breakpoint }
								status={
									changedHere
										? sprintf(
											/* translators: %d: number of changed settings. */
											__( '%d changed', 'jumpblocks' ),
											changedHere,
										)
										: __( 'Theme defaults', 'jumpblocks' )
								}
								icon={ iconFor( section.id ) }
								governed={ Object.keys( governed?.[ section.id ] ?? {} ) }
								focusKey={ focusKey }
								onFocusField={ setFocusKey }
								onPreset={ setSpecimenRole }
								getField={ ( key, scope ) => getField( section.id, key, scope ) }
								setField={ ( key, next, scope ) => setField( section.id, key, next, scope ) }
							/>
						)
					) }
				</div>

				{ /* One Save per screen (R11): status, Discard, Save, at the panel's foot. */ }
				<div className={ `jb-unsaved jumpblocks-hub__savebar jb-styles__footer ${ barState }` }>
					<span className="jumpblocks-hub__dirty" role="status">
						{ dirty
							? sprintf(
								/* translators: 1: number of unsaved changes, 2: number of sections. */
								_n( '%1$d unsaved change in %2$d section', '%1$d unsaved changes in %2$d sections', counts.changed, 'jumpblocks' ),
								counts.changed,
								counts.sectionsChanged,
							)
							: __( 'All changes saved', 'jumpblocks' ) }
					</span>
					<Button variant="tertiary" disabled={ ! dirty || saving } onClick={ reset }>
						{ __( 'Discard', 'jumpblocks' ) }
					</Button>
					<Button className="jb-unsaved__save" disabled={ ! dirty || saving } onClick={ save }>
						{ saving ? <Spinner /> : __( 'Save', 'jumpblocks' ) }
					</Button>
				</div>
			</aside>

			<main className="jumpblocks-hub__canvas jb-styles__canvas" aria-label={ __( 'Your site’s styles', 'jumpblocks' ) }>
				<div className="jb-styles__bar">
					<span className="jb-styles__bar-title">{ __( 'Your site’s styles', 'jumpblocks' ) }</span>
					<div className="jb-styles__screens" role="group" aria-label={ __( 'Screen size', 'jumpblocks' ) }>
						{ SCREENS.map( ( entry ) => (
							<Button
								key={ entry.id }
								className="jb-styles__screen"
								aria-pressed={ entry.id === current.id }
								onClick={ () => setScreen( entry.id ) }
							>
								<span>{ entry.label }</span>
								<span className="jb-styles__screen-width">{ entry.width }</span>
							</Button>
						) ) }
					</div>
					<div className="jb-styles__units" role="group" aria-label={ __( 'Units', 'jumpblocks' ) }>
						{ [ 'px', 'rem' ].map( ( unit ) => (
							<Button
								key={ unit }
								className="jb-styles__unit"
								aria-pressed={ unit === units }
								onClick={ () => setUnits( unit ) }
							>
								{ unit }
							</Button>
						) ) }
					</div>
				</div>

				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }

				{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- every target is also reachable from the rail and panel. */ }
				<div className="jb-styles__scroll" ref={ canvas } onScroll={ onScroll } onClick={ onCanvasClick }>
					<style>{ `.jb-styles__page{${ liveVars }}` }</style>
					<div className="jb-styles__page" style={ { '--jb-styles-width': `${ current.width }px` } }>
						{ sections.map( ( entry, index ) => (
							<section
								key={ entry.id }
								className={ entry.id === railActive ? 'jb-styles__section is-current' : 'jb-styles__section' }
								data-canvas-section={ entry.id }
								aria-labelledby={ `jb-styles-h-${ entry.id }` }
							>
								<header className="jb-styles__section-head">
									<span className="jb-styles__section-num">{ String( index + 1 ).padStart( 2, '0' ) }</span>
									<h2 id={ `jb-styles-h-${ entry.id }` }>{ entry.title }</h2>
								</header>
								<SectionPreview
									section={ entry }
									values={ values[ entry.id ] }
									palette={ live }
									role={ 'typography' === entry.id ? specimenRole : null }
									width={ current.width }
									blocksReady={ blocksReady }
									liveStyles={ liveStyles }
									focusKey={ active === entry.id ? focusKey : null }
									sections={ values }
								/>
							</section>
						) ) }
						{ /* Spare room, so the last section can reach the 40% line. */ }
						<div className="jb-styles__end" aria-hidden="true" />
					</div>
				</div>
			</main>
		</div>
	);
}

// The id `Admin\Styles` prints, read from the PHP rather than guessed.
const root = document.getElementById( 'jumpblocks-styles' );
if ( root ) {
	createRoot( root ).render(
		/*
		 * `BlockEditorProvider` with no blocks of its own: the previews need the editor's stores and
		 * settings, not a document. `SETTINGS` carries the iframed asset list.
		 */
		<BlockEditorProvider value={ [] } settings={ SETTINGS }>
			<Hub />
		</BlockEditorProvider>,
	);
}
