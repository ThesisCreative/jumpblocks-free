/**
 * The header — one row, reflowed into a drawer, with sticky and transparent states.
 *
 * ## The canvas shows the header at rest, and says so
 *
 * Sticky and transparent are things a header *becomes* while a visitor scrolls. The canvas cannot
 * scroll a page that is not there, so previewing them means the state track: selecting **Stuck**
 * shows the stuck colors on the bar in place. That is the same bargain the Button+'s Hover makes
 * and it is honest — the panel says which state it is showing.
 *
 * The drawer is never collapsed in the canvas. See `header-drawer/index.js`.
 */

import { registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { useRefEffect } from '@wordpress/compose';
import { alignNone, header as headerIcon, stretchFullWidth, stretchWide } from '@wordpress/icons';

import {
	InspectorShell,
	StateSwitcher,
	isSetAtState,
	toCss,
	resolve,
	resolveStateAt,
	useBreakpoint,
} from '@jumpblocks/controls';

/*
 * The stylesheet is imported, not merely declared. `block.json`'s `style` names the *built* file,
 * and wp-scripts only emits CSS that JavaScript imports — a declared-but-unimported stylesheet
 * compiles to nothing and the block renders unstyled while every gate still passes. This project
 * has shipped that bug three times.
 */
import './style.css';

import metadata from './block.json';
import deprecated from './deprecated/index.js';
import { headerPanels, HEADER_STATES } from './panels.js';
import { burgerStyle, closeGate, triggerGate } from '../../shared/triggers.js';
import { effectsStyle, useDrawerSettings } from '../../shared/useDrawerSettings.js';
import { collapsesInCanvas, useCanvasFit, useCanvasHeaderBottom, useCanvasTray } from '../../shared/useCanvasTray.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, ToolbarSwitch, pinIcon, toolbarIcon } from '../../shared/toolbar/index.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { brandedCore } from '../../shared/icons.js';

/**
 * The text trigger's gate, as `Drawer::button()` writes it: absent for an icon trigger, otherwise
 * where the icon sits beside the label (2026-11-14).
 *
 * @param {Object} drawer The drawer's attributes.
 * @return {string|undefined} `before`, `after`, `none`, or nothing.
 */
const triggerLabelGate = ( drawer ) => {
	if ( ! drawer.triggerLabel?.trim() ) {
		return undefined;
	}
	return [ 'after', 'none' ].includes( drawer.triggerIcon ) ? drawer.triggerIcon : 'before';
};

const SCHEMA_VERSION = 5;

/** Attributes that carry the appearance-state axis, for the switcher's dots. */
const STATEFUL = [
	'backgroundColor',
	'textColor',
	'borderBlockEndWidth',
	'borderBlockEndColor',
	'shadowColor',
];

/**
 * The header's width limit, from the site's width settings as `render.php` reads them.
 *
 * @param {Object} attributes Block attributes.
 * @return {string|undefined} CSS, or nothing for Full.
 */
const maxWidthOf = ( attributes ) =>
	[ 'content', 'wide' ].includes( attributes.width ) ? toCss( window.jumpBlocksDesign?.widths?.[ attributes.width ] ) ?? undefined : undefined;

/**
 * The custom properties the canvas sets, mirroring `render.php`'s style map.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} state      The appearance state being previewed.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
export function headerStyle( attributes, state, breakpoint ) {
	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) );
	const atS = ( name ) => toCss( resolveStateAt( attributes[ name ], state, breakpoint ) );

	return {
		'--jb-header-margin-block-start': at( 'marginBlockStart' ),
		'--jb-header-margin-block-end': at( 'marginBlockEnd' ),

		'--jb-header-max-width': maxWidthOf( attributes ),
		'--jb-header-min-height': at( 'minHeight' ),
		'--jb-header-gap': at( 'gap' ),
		'--jb-header-toggle-side': at( 'toggleSide' ),
		'--jb-header-align': at( 'verticalAlignment' ),
		'--jb-header-pad-bs': at( 'paddingBlockStart' ),
		'--jb-header-pad-be': at( 'paddingBlockEnd' ),
		'--jb-header-pad-is': at( 'paddingInlineStart' ),
		'--jb-header-pad-ie': at( 'paddingInlineEnd' ),

		'--jb-header-drawer-width': at( 'drawerWidth' ),
		'--jb-header-drawer-bg': at( 'drawerBackground' ),

		'--jb-header-bg': atS( 'backgroundColor' ),
		'--jb-header-color': atS( 'textColor' ),

		// The site-wide names, scoped to this header — see `render.php` for why they are not
		// `--jb-header-font-*`.
		'--jb--type-family': at( 'fontFamily' ),
		'--jb--type-size': at( 'fontSize' ),
		'--jb--type-weight': at( 'fontWeight' ),
		'--jb--type-line-height': at( 'lineHeight' ),
		'--jb--type-letter-spacing': at( 'letterSpacing' ),
		'--jb--type-transform': at( 'textTransform' ),
		'--jb-header-border-width': atS( 'borderBlockEndWidth' ),
		'--jb-header-border-color': atS( 'borderBlockEndColor' ),

		'--jb-header-shadow-x': atS( 'shadowX' ),
		'--jb-header-shadow-y': atS( 'shadowY' ),
		'--jb-header-shadow-blur': atS( 'shadowBlur' ),
		'--jb-header-shadow-spread': atS( 'shadowSpread' ),
		'--jb-header-shadow-color': atS( 'shadowColor' ),

		'--jb-header-stuck-min-height': at( 'stickyShrink' ),
	};
}

/**
 * The `data-*` gates, identical in both contexts.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Data attributes.
 */
export function headerGates( attributes ) {
	const collapse = attributes.collapseAt ?? 'mobile';
	const sticky = attributes.sticky ?? 'off';

	// Spread is retired (Menu position, Michael 2026-12-10): a saved `between` draws as Center, as render.php does.
	const justify = 'between' === attributes.justifyContent ? 'menu-center' : attributes.justifyContent ?? 'end';

	const gates = {
		'data-jb-collapse': [ 'never', 'tablet', 'mobile', 'fit', 'always' ].includes( collapse ) ? collapse : 'mobile',
		'data-jb-side': 'left' === attributes.drawerSide ? 'left' : 'right',
		'data-jb-justify': [ 'start', 'center', 'between', 'end', 'menu-center' ].includes( justify )
			? justify
			: 'end',
	};

	// Content and Wide measure the content, unless saved before they did (ADR-144).
	if ( maxWidthOf( attributes ) && true !== attributes.widthIncludesPadding ) {
		gates[ 'data-jb-measure' ] = 'content';
	}

	if ( 'off' !== sticky ) {
		gates[ 'data-jb-sticky' ] = [ 'on', 'after-scroll' ].includes( sticky ) ? sticky : 'off';
	}

	if ( false !== ( attributes.drawerScrim ?? true ) ) {
		gates[ 'data-jb-scrim' ] = '1';
	}

	// Logo position (ADR-129), the same gate `render.php` writes.
	if ( 'center' === attributes.logoPosition || 'stacked' === attributes.logoPosition ) {
		gates[ 'data-jb-logo' ] = 'center';
		if ( 'stacked' === attributes.logoPosition ) {
			gates[ 'data-jb-stacked' ] = '';
		} else if ( attributes.splitMenu ) {
			gates[ 'data-jb-split' ] = '';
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
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const [ state, setState ] = useState( 'default' );
	// Destructured: `useBreakpoint()` returns `[ breakpoint, setBreakpoint ]`, and assigning the
	// pair made every responsive value on this block resolve against an array — so it returned
	// undefined and the canvas drew nothing, while the page was correct all along.
	const [ breakpoint ] = useBreakpoint();
	const themeColors = usePaletteColors();

	/*
	 * The canvas collapses when the *selected viewport* says so, not when the iframe measures so.
	 *
	 * `--jb-header-collapsed` is the same property the media queries set on the page, so every
	 * `@container style()` rule below them produces the drawer here with nothing reimplemented. The
	 * property is set inline rather than through a class for exactly that reason: a second mechanism
	 * meaning the same thing is how the canvas and the page start disagreeing.
	 *
	 * ## It is written on both branches, and that is the point
	 *
	 * Setting it only when collapsed looked sufficient and was inert: core's device preview resizes
	 * the canvas iframe, so the media queries had already fired and the new value changed nothing —
	 * the guard passed with this line deleted. What it misses is the other direction. On a laptop the
	 * canvas iframe is routinely under 1024px while the device selector says Desktop, so a header set
	 * to collapse at tablet drew its drawer in a canvas labelled Desktop. Writing `0` as well makes
	 * the selected viewport the only answer, which is what the switcher claims to be.
	 */
	const collapse = attributes.collapseAt ?? 'mobile';

	/*
	 * A ref held in state rather than a `useRef`, because the measurement has to re-run when the
	 * element first arrives. `useRef` mutates without re-rendering, so the observer would be set up
	 * against `null` on the only render that happens.
	 */
	const [ element, setElement ] = useState( null );
	const doesNotFit = useCanvasFit( { element, active: 'fit' === collapse } );

	// Auto Detect also folds at Mobile whatever fits, as `style.css` has it on the page.
	const collapsed = 'fit' === collapse ? doesNotFit || collapsesInCanvas( 'mobile', breakpoint ) : collapsesInCanvas( collapse, breakpoint );

	/*
	 * Drawer extras (ADR-120) are a tray at every width, so the canvas has one to open and shut on
	 * a wide screen too: the extras box, which `style.css` draws as the tray while not collapsed.
	 */
	const { drawerId, extrasId } = useSelect(
		( select ) => {
			const drawerBlock = select( 'core/block-editor' )
				.getBlocks( clientId )
				.find( ( block ) => 'jumpblocks/header-drawer' === block.name );
			return {
				drawerId: drawerBlock?.clientId,
				extrasId: drawerBlock?.innerBlocks.find( ( child ) => 'jumpblocks/header-drawer-extras' === child.name )
					?.clientId,
			};
		},
		[ clientId ],
	);
	const hasExtras = !! extrasId;
	const hasTray = collapsed || hasExtras;
	// The tray is the Drawer when collapsed, and the extras box alone while the bar is a bar.
	const [ trayOpen, toggleTray ] = useCanvasTray( {
		clientId,
		breakpoint,
		collapsed: hasTray,
		trayClientId: collapsed ? drawerId : extrasId,
	} );
	const headerBottom = useCanvasHeaderBottom( { element, active: hasTray } );

	/*
	 * The button is drawn here and configured on the Drawer, so this header reads down into its own
	 * child for the two settings — the drawer's value, then its own for content saved before the
	 * move. `useDrawerSettings` explains why it is this way round rather than block context.
	 */
	/*
	 * Shutting the tray must not move the selection.
	 *
	 * Selecting the Drawer is what opens the tray, and pressing this burger used to select the
	 * *Header* — so the drawer's settings and a shut drawer could not both be on screen. Which is
	 * exactly the pairing you need to choose the **open** button's design, because that shape only
	 * exists while the tray is closed.
	 *
	 * A React `onMouseDown` handler cannot stop this. The editor selects on `focusin`, and core
	 * listens for it with a native listener on the block's own element — which sits *inside* React's
	 * root container, so it has already run by the time a synthetic handler is called. The listener
	 * therefore has to be native too, and on the button, where it runs at the target before the
	 * event reaches any ancestor.
	 *
	 * Focus still lands on the button, so keyboard operation is untouched; only the editor's reading
	 * of that focus as "the visitor means to edit the header" is suppressed.
	 */
	const keepSelection = useRefEffect( ( node ) => {
		const stop = ( event ) => event.stopPropagation();

		node.addEventListener( 'mousedown', stop );
		node.addEventListener( 'focusin', stop );

		return () => {
			node.removeEventListener( 'mousedown', stop );
			node.removeEventListener( 'focusin', stop );
		};
	}, [] );

	const drawer = useDrawerSettings( clientId );
	const trigger = triggerGate( drawer.triggerStyle ?? attributes.triggerStyle );
	const close = closeGate( drawer.closeIcon ?? attributes.closeIcon );
	// The same two properties `Blocks\Drawer` writes on the page, on the same element.
	const burger = burgerStyle( drawer, breakpoint );

	const blockProps = useBlockProps( {
		className: [
			'jb-header',
			'is-editing',
			// The canvas paints the state being edited, which is what makes Stuck previewable at
			// all — there is no scroll position in an editor canvas to derive it from.
			'sticky' === state ? 'is-stuck' : '',
			'transparent' === state ? 'is-transparent' : '',
			hasTray && trayOpen ? 'is-drawer-open' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style: {
			...headerStyle( attributes, state, breakpoint ),
			// The drawer's page effects, painted by this element — see `effectsStyle`.
			...effectsStyle( drawer ),
			'--jb-header-collapsed': collapsed ? '1' : '0',
			// Where the bar ends, for a tray that opens below it, as the runtime measures on the page.
			'--jb-header-bottom': headerBottom,
		},
		ref: setElement,
		// The selected device, read by `editor/canvas.css` and `useCanvasFit` to leave out of the bar
		// what the page hides on that device. Canvas only; the page uses media queries.
		'data-jb-canvas-device': breakpoint,
		...headerGates( attributes ),
	} );

	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'jb-header__bar' },
		{
			templateLock: false,
			orientation: 'horizontal',
			template: [
				[ 'jumpblocks/header-drawer', {}, [ [ 'jumpblocks/navigation', {} ] ] ],
			],
		},
	);

	/*
	 * The bar's children are unpacked so the toggle can sit beside them, in `render.php`'s order —
	 * content first, burger last. Spreading `innerBlocksProps` onto a `<div>` with its own children
	 * would hand React two sources of children and drop the blocks.
	 */
	const { children: barChildren, ...barProps } = innerBlocksProps;

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Logo position', 'jumpblocks' ) }
						value={ attributes.logoPosition }
						fallback="start"
						onChange={ ( logoPosition ) => setAttributes( { logoPosition } ) }
						options={ [
							{ value: 'start', label: __( 'Logo left', 'jumpblocks' ), icon: toolbarIcon( 'logoStart' ) },
							{ value: 'center', label: __( 'Logo centered', 'jumpblocks' ), icon: toolbarIcon( 'logoCenter' ) },
							{ value: 'stacked', label: __( 'Stacked', 'jumpblocks' ), icon: toolbarIcon( 'logoStacked' ) },
						] }
					/>
					<ToolbarChoice
						label={ __( 'Width', 'jumpblocks' ) }
						icon={ toolbarIcon( 'expand' ) }
						value={ attributes.width }
						fallback="full"
						// As the sidebar writes it: a new width drops the old measure (ADR-144).
						onChange={ ( width ) => ( width !== ( attributes.width ?? 'full' ) ) && setAttributes( { width, widthIncludesPadding: undefined } ) }
						options={ [
							{ value: 'content', label: __( 'Content width', 'jumpblocks' ), icon: alignNone },
							{ value: 'wide', label: __( 'Wide', 'jumpblocks' ), icon: stretchWide },
							{ value: 'full', label: __( 'Full width', 'jumpblocks' ), icon: stretchFullWidth },
						] }
					/>
					<ToolbarSwitch
						label={ __( 'Sticky', 'jumpblocks' ) }
						icon={ pinIcon }
						checked={ 'off' !== ( attributes.sticky ?? 'off' ) }
						// On is the sidebar's "Always"; "On scroll" stays a sidebar choice.
						onChange={ ( on ) => setAttributes( { sticky: on ? 'on' : 'off' } ) }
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
					// The header names the block from it (breadcrumb, icon, title).
					clientId={ clientId }
					attributes={ attributes }
					setAttributes={ setAttributes }
					panels={ headerPanels( { state, themeColors } ) }
					defaultTab="layout"
					scope={ {
						tab: 'styles',
						state,
						onState: setState,
						stateful: STATEFUL,
						strip: (
							<StateSwitcher
								value={ state }
								onChange={ setState }
								states={ HEADER_STATES }
								isSet={ ( which ) =>
									STATEFUL.some( ( name ) => isSetAtState( attributes[ name ], which ) )
								}
								label={ __( 'State', 'jumpblocks' ) }
							/>
						),
					} }
				/>
			</InspectorControls>

			{ /*
			 * A `<div>`, matching `render.php`. The banner landmark belongs to the header template
			 * part this block lives in; a second `<header>` inside it is three axe violations.
			 */ }
			<div { ...blockProps }>
				<div { ...barProps }>
					{ barChildren }
					{ /*
					 * The burger, and in the canvas it *works*.
					 *
					 * It used not to be drawn at all, because nothing could collapse here and a
					 * control for a drawer that will never exist is noise. Now that the canvas
					 * collapses, it is the affordance that already means this, sitting where the
					 * page puts it — so it is the control rather than a new one in the toolbar.
					 *
					 * `.jb-header__toggle` is `display: none` until the container query turns it on,
					 * which is the same rule the page obeys: no editor-only visibility logic.
					 */ }
					<button
						className="jb-header__toggle"
						type="button"
						aria-expanded={ trayOpen }
						// The same two gates `render.php` writes, so `style.css` draws and morphs the
						// burger in the canvas exactly as it does on the page.
						data-jb-trigger={ trigger }
						data-jb-close={ close }
						data-jb-trigger-label={ triggerLabelGate( drawer ) }
						style={ burger }
						ref={ keepSelection }
						onClick={ toggleTray }
					>
						<span className="jb-header__toggle-bar" aria-hidden="true" />
						{ drawer.triggerLabel?.trim() ? (
							<span className="jb-header__toggle-label">{ drawer.triggerLabel.trim() }</span>
						) : (
							<span className="screen-reader-text">
								{ trayOpen
									? __( 'Close the drawer preview', 'jumpblocks' )
									: __( 'Open the drawer preview', 'jumpblocks' ) }
							</span>
						) }
					</button>
				</div>
			</div>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'header', headerIcon ),
	edit: Edit,
	deprecated,
	save: () => <InnerBlocks.Content />,
} );
