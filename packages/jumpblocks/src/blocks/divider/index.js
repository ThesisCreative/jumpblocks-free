/**
 * Divider+. ADR-035.
 *
 * The block whose whole purpose is a measurement, so the measurement is draggable. Typing `160px`
 * into a sidebar to judge a gap is the wrong instrument: the question "is this enough air?" is
 * answered by looking, and a designer answers it a dozen times per page.
 *
 * The drag follows the Row's gutter resizer exactly — pointer capture rather than document
 * listeners, a live preview held in state, one commit on release — because that component already
 * learned the lessons this one would otherwise repeat.
 */

import { registerBlockType } from '@wordpress/blocks';
import { useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { BlockControls, InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { alignNone, stretchFullWidth, stretchWide } from '@wordpress/icons';

import {
	InspectorShell,
	toCss,
	resolve,
	setAt,
	useBreakpoint,
} from '@jumpblocks/controls';

import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, toolbarIcon } from '../../shared/toolbar/index.js';
import { holdNativeDrag } from '../../shared/holdNativeDrag.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { dividerPanels } from './panels.js';
import { dividerIcon } from '../../shared/icons.js';
import metadata from './block.json';

/*
 * The stylesheet is imported, not merely declared in `block.json`.
 *
 * `block.json`'s `style` field names the *built* file; webpack only emits it if something in the
 * entry graph imports the source. Four blocks in this project have shipped with a `style.css` that
 * was never built, rendering unstyled while every file looked correct — `verify:blocks` now fails
 * the build for exactly this.
 */
import './style.css';

/**
 * Container width, on the toolbar.
 *
 * The same three the Row offers, with the same glyphs, because it is the same decision — a divider
 * that has to line up with the Row above it should be set the same way.
 */
const TOOLBAR_WIDTHS = [
	{ value: 'content', label: __( 'Content width', 'jumpblocks' ), icon: alignNone },
	{ value: 'wide', label: __( 'Wide', 'jumpblocks' ), icon: stretchWide },
	{ value: 'full', label: __( 'Full width', 'jumpblocks' ), icon: stretchFullWidth },
];

/**
 * Where the line sits inside that width, with the sidebar's drawings (ADR-157).
 */
const TOOLBAR_ALIGN = [
	{ value: 'start', label: __( 'Align left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
	{ value: 'center', label: __( 'Align center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
	{ value: 'end', label: __( 'Align right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
];

/**
 * The four line styles.
 */
const TOOLBAR_STYLES = [
	{ value: 'solid', label: __( 'Solid', 'jumpblocks' ), icon: toolbarIcon( 'lineSolid' ) },
	{ value: 'dashed', label: __( 'Dashed', 'jumpblocks' ), icon: toolbarIcon( 'lineDashed' ) },
	{ value: 'dotted', label: __( 'Dotted', 'jumpblocks' ), icon: toolbarIcon( 'lineDotted' ) },
	{ value: 'double', label: __( 'Double', 'jumpblocks' ), icon: toolbarIcon( 'lineDouble' ) },
];

/**
 * Pixels per keyboard step. Shift is the coarse one, matching every other stepper in the editor.
 */
const STEP = 4;
const STEP_COARSE = 20;

/**
 * Smallest height worth allowing.
 *
 * Not zero: a block with no height cannot be selected on the canvas or dragged back, so zero is a
 * one-way door reachable by accident. The line still shows at 4px, which is the point of the floor.
 */
const MIN_HEIGHT = 4;

/**
 * The height as a plain number of pixels, whatever unit the designer stored.
 *
 * Dragging is a pixel gesture, so a height in `rem` or `vh` cannot be dragged without silently
 * rewriting the unit. Returning null for those is what lets the caller hide the handle rather than
 * offer one that would do something surprising.
 *
 * @param {*} value Stored height at the active breakpoint.
 * @return {number|null} Pixels, or null when the value is not in pixels.
 */
function pixelHeight( value ) {
	const text = toCss( value );
	if ( 'string' !== typeof text ) {
		return null;
	}

	const match = text.match( /^(\d+(?:\.\d+)?)px$/ );
	return match ? Number( match[ 1 ] ) : null;
}

/**
 * Inline style mirroring what `render.php` emits, so the canvas and the page agree.
 *
 * @param {Object}      attributes Block attributes.
 * @param {string}      breakpoint Active breakpoint.
 * @param {number|null} draft      In-progress drag height, in pixels.
 * @return {Object} Inline style object.
 */
function previewStyle( attributes, breakpoint, draft ) {
	const at = ( name ) => toCss( resolve( attributes[ name ], breakpoint ) ) ?? undefined;

	/*
	 * Resolved from the site's own widths, published to the editor as `jumpBlocksDesign` — the same
	 * source `render.php` reads through `Design::values()`. `full` gets no measure at all; the
	 * canvas cannot honestly preview a viewport-wide bleed inside its own narrower column, so it
	 * fills that column, exactly as the Row's preview does.
	 */
	const widths = window.jumpBlocksDesign?.widths ?? {};
	const width = attributes.width ?? 'content';
	const maxWidth = 'full' === width ? 'none' : widths[ width ] ?? undefined;

	return {
		'--jb-divider-max-width': maxWidth,
		'--jb-divider-height': null === draft ? at( 'height' ) : `${ draft }px`,
		'--jb-divider-thickness': at( 'dividerThickness' ),
		'--jb-divider-width': at( 'dividerWidth' ),
		'--jb-divider-position': at( 'dividerPosition' ),
		'--jb-divider-color': at( 'dividerColor' ),
		'--jb-divider-grad-from': at( 'dividerGradientFrom' ),
		'--jb-divider-grad-via': at( 'dividerGradientVia' ),
		'--jb-divider-grad-to': at( 'dividerGradientTo' ),
		'--jb-divider-grad-from-pos': at( 'dividerGradientFromPosition' ),
		'--jb-divider-grad-via-pos': at( 'dividerGradientViaPosition' ),
		'--jb-divider-grad-to-pos': at( 'dividerGradientToPosition' ),
		'--jb-divider-grad-angle': at( 'dividerGradientAngle' ),
		/*
		 * Custom properties, not `marginBlockStart`. `style.css` applies the block axis from a
		 * property with `!important`, and `!important` in a stylesheet beats a normal inline
		 * declaration — so setting the real property here would draw zero in the canvas while the
		 * page drew the designer's value (the ADR-029 trap, found again on the Row).
		 */
		'--jb-divider-margin-bs': at( 'marginBlockStart' ),
		'--jb-divider-margin-be': at( 'marginBlockEnd' ),
	};
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @param {string}   props.clientId      Block client id.
 * @param {boolean}  props.isSelected    Whether the block is selected.
 * @return {Element} The block.
 */
function Edit( { attributes, setAttributes, clientId, isSelected } ) {
	useUniqueId( { clientId, attributes, setAttributes } );

	const [ breakpoint ] = useBreakpoint();
	const themeColors = usePaletteColors();

	// The height being previewed mid-drag. `null` means "not dragging", not "zero".
	const [ draft, setDraft ] = useState( null );
	const drag = useRef( null );

	const pixels = pixelHeight( resolve( attributes.height, breakpoint ) );

	const enabled = false !== ( attributes.dividerEnabled ?? true );

	const commit = ( height ) => {
		setAttributes( {
			height: setAt( attributes.height, breakpoint, `${ Math.round( height ) }px` ),
		} );
		setDraft( null );
		drag.current?.release?.();
		drag.current = null;
	};

	/**
	 * Arrow keys resize too, so the handle is not a mouse-only control.
	 *
	 * @param {KeyboardEvent} event Key event.
	 */
	const nudge = ( event ) => {
		const DIRECTION = { ArrowDown: 1, ArrowUp: -1 };
		const direction = DIRECTION[ event.key ];

		if ( ! direction || null === pixels ) {
			return;
		}

		event.preventDefault();
		const step = event.shiftKey ? STEP_COARSE : STEP;
		commit( Math.max( MIN_HEIGHT, pixels + ( direction * step ) ) );
	};

	const blockProps = useBlockProps( {
		className: 'jb-divider-block',
		style: previewStyle( attributes, breakpoint, draft ),
		'data-divider': enabled ? 'on' : undefined,
		'data-divider-style': enabled ? attributes.dividerStyle ?? 'solid' : undefined,
		'data-align': resolve( attributes.dividerAlign, breakpoint ) ?? 'center',
		'data-width':
			'full' === ( attributes.width ?? 'content' ) && 'vertical' !== attributes.orientation ? 'full' : undefined,
		// Vertical, as `render.php` writes it (client pilot).
		'data-orientation': 'vertical' === attributes.orientation ? 'vertical' : undefined,
		'data-position': 'vertical' === attributes.orientation && undefined !== attributes.dividerPosition && '' !== attributes.dividerPosition ? '' : undefined,
		// The gates render.php writes for a gradient line (C2).
		'data-gradient': enabled && 'linear' === attributes.dividerGradientType ? 'linear' : undefined,
		'data-gradient-via': enabled && 'linear' === attributes.dividerGradientType && attributes.dividerGradientVia ? '1' : undefined,
	} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Line style', 'jumpblocks' ) }
						options={ TOOLBAR_STYLES }
						value={ attributes.dividerStyle }
						fallback="solid"
						onChange={ ( next ) => setAttributes( { dividerStyle: next } ) }
						// Nothing to style while there is no line.
						disabled={ ! enabled }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Width', 'jumpblocks' ) }
						icon={ toolbarIcon( 'expand' ) }
						options={ TOOLBAR_WIDTHS }
						value={ attributes.width }
						fallback="content"
						onChange={ ( next ) => setAttributes( { width: next } ) }
					/>
					<ToolbarChoice
						label={ __( 'Line alignment', 'jumpblocks' ) }
						options={ TOOLBAR_ALIGN }
						value={ resolve( attributes.dividerAlign, breakpoint ) }
						fallback="center"
						// At the breakpoint being edited, as every responsive toolbar control does.
						onChange={ ( next ) => setAttributes( { dividerAlign: setAt( attributes.dividerAlign, breakpoint, next ) } ) }
						responsive
						disabled={ ! enabled }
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
					panels={ dividerPanels( { themeColors } ) }
					// The line is the block. Its style, color, thickness and width are all one tab
					// over from where the panel used to open.
					defaultTab="styles"
				/>
			</InspectorControls>

			<div { ...blockProps }>
				{ enabled && (
					<hr
						className="jb-divider__line"
						aria-orientation={ 'vertical' === attributes.orientation ? 'vertical' : undefined }
					/>
				) }

				{ /*
				   * The handle appears only while the block is selected and only when the height is
				   * in pixels. A height in `rem` or `vh` is a deliberate choice, and a drag that
				   * silently rewrote it to pixels would throw that choice away without saying so.
				   */ }
				{ isSelected && null !== pixels && (
					<button
						type="button"
						className={ drag.current ? 'jb-divider__resizer is-active' : 'jb-divider__resizer' }
						aria-label={ __( 'Resize height', 'jumpblocks' ) }
						/*
						 * Pointer capture, not document listeners: it keeps tracking when the pointer
						 * leaves the block, and it leaves no window between `pointerdown` and an
						 * effect where the first moves of a drag go missing. The Row's resizer
						 * learned that the expensive way.
						 */
						onPointerDown={ ( event ) => {
							event.preventDefault();
							event.stopPropagation();
							event.currentTarget.setPointerCapture( event.pointerId );
							// The block's own drag must not take over the gesture (see holdNativeDrag).
							drag.current = { startY: event.clientY, from: pixels, release: holdNativeDrag( event.currentTarget ) };
							setDraft( pixels );
						} }
						onPointerMove={ ( event ) => {
							const state = drag.current;
							if ( state ) {
								setDraft(
									Math.max( MIN_HEIGHT, Math.round( state.from + ( event.clientY - state.startY ) ) ),
								);
							}
						} }
						onPointerUp={ () => commit( draft ?? pixels ) }
						onPointerCancel={ () => commit( draft ?? pixels ) }
						onKeyDown={ nudge }
					>
						<span className="jb-divider__resizer-grip" aria-hidden="true" />
					</button>
				) }

				{ /*
				   * The number, while it is changing. Shown during the drag only — a permanent
				   * readout would be a label on every divider on the page, competing with the
				   * content it exists to separate.
				   */ }
				{ null !== draft && (
					<span className="jb-divider__readout" aria-hidden="true">
						{ sprintf(
							/* translators: %d: height in pixels. */
							__( '%dpx', 'jumpblocks' ),
							draft,
						) }
					</span>
				) }
			</div>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: dividerIcon,
	edit: Edit,
	// Dynamic, and it holds no children — so there is genuinely nothing to save.
	save: () => null,
} );
