/**
 * Dragging a Row's top and bottom padding on the canvas. ADR-035.
 *
 * The same argument as the Divider+'s height: the question "is there enough air above this?" is
 * answered by looking, not by typing a number into a sidebar and looking back. It is also the
 * setting a designer changes most on a Row — padding is the highest-used attribute in the validated
 * corpus at 80%, ahead of every color and border.
 *
 * ## A token drags along its own scale
 *
 * The first version refused to touch a token. A pixel drag would convert `spacing.medium` to `44px`
 * and quietly break the thing tokens exist for, so the handle simply did not appear — which was the
 * right instinct and the wrong conclusion. **Every row on the first real page that used this stored
 * its padding as a token**, so the feature was absent exactly where it was wanted, with nothing
 * saying why. It was reported as "padding is not draggable".
 *
 * So a token drags *along the scale*: each step of the gesture moves to the next spacing slug, and
 * the readout names it. Nothing converts, nothing is lost, and the steps are the ones the design
 * system already says are the right sizes (ADR-103's scale; an old-scale value starts from the
 * current step nearest it).
 *
 * A pixel value, or an unset one, drags continuously as before. Any other unit — `rem`, `vh` — still
 * has no handle, because there is no honest way to move it with a pixel gesture and no scale to walk
 * instead.
 *
 * The mechanics follow `ColumnResizer`: pointer **capture** rather than document listeners, so a
 * pointer that leaves the row keeps being tracked and no moves are lost between `pointerdown` and an
 * effect attaching handlers.
 */

import { useRef, useState } from '@wordpress/element';
import { holdNativeDrag } from '../../shared/holdNativeDrag.js';
import { __ } from '@wordpress/i18n';

import {
	toCss,
	resolve,
	setAt,
	setCustom,
	SCALES,
	DEFAULTS,
	abbreviateSlug,
	currentTokenFor,
	figureFor,
} from '@jumpblocks/controls';

/**
 * Pixels per keyboard step; Shift is the coarse one, as everywhere else in the editor.
 */
const STEP = 4;
const STEP_COARSE = 20;

/**
 * Pixels of travel per token step.
 *
 * Large enough that a small correction does not skip a size, small enough that the whole
 * eight-step scale is reachable without a long drag.
 */
const TOKEN_TRAVEL = 28;

/**
 * The two edges, and the attribute each one moves.
 *
 * ## Both signs are positive, and that is the whole rule
 *
 * **You drag the band in the direction you want it to grow.** At the top, dragging down pushes the
 * content down and the band gets taller. At the bottom, dragging down pushes the Row's lower edge
 * down and the band gets taller. One sentence covers both handles, and it is the sentence a
 * designer already has in their hand when they grab one.
 *
 * The end edge shipped as `-1`, so the bottom band grew when you dragged *up* — away from the space
 * you were making. The comment beside it said "a downward move is also an increase", which is what
 * it should have done: the description was right and the number was wrong, and no test looked at
 * the end edge's direction at all.
 *
 * `sign` multiplies a `clientY` delta, and `clientY` grows downward — so positive is "down adds".
 */
const EDGES = [
	{
		edge: 'start',
		attribute: 'paddingBlockStart',
		label: __( 'Drag to change the space above the content', 'jumpblocks' ),
		sign: 1,
	},
	{
		edge: 'end',
		attribute: 'paddingBlockEnd',
		label: __( 'Drag to change the space below the content', 'jumpblocks' ),
		sign: 1,
	},
];

/**
 * A stored padding as a plain number of pixels.
 *
 * Unset counts as zero — a Row that has never had block padding is genuinely at zero, and starting a
 * drag from there is exactly right. A token or any non-pixel unit returns null, which is how the
 * caller knows not to offer a handle at all.
 *
 * @param {*} value Stored value at the active breakpoint.
 * @return {number|null} Pixels, or null when this value must not be dragged.
 */
export function draggablePixels( value ) {
	if ( undefined === value || null === value || '' === value ) {
		return 0;
	}

	const text = toCss( value );
	if ( 'string' !== typeof text ) {
		return null;
	}

	const match = text.match( /^(\d+(?:\.\d+)?)px$/ );
	return match ? Number( match[ 1 ] ) : null;
}

/**
 * How a stored padding can be dragged.
 *
 * @param {*} value Stored value at the active breakpoint.
 * @return {Object|null} `{ mode, index }` for a token, `{ mode, pixels }` for a length, or null when
 *                       the value must not be dragged at all.
 */
export function dragMode( value ) {
	// An old-scale step (ADR-103) starts the drag from the current step nearest it. It only changes
	// once the pointer actually moves a step, so grabbing a handle never rewrites anything.
	const current = 'string' === typeof value ? currentTokenFor( value ) : value;
	const index = SCALES.spacing.indexOf( String( current ?? '' ).replace( /^spacing\./, '' ) );
	if ( 'string' === typeof value && value.startsWith( 'spacing.' ) && index >= 0 ) {
		return { mode: 'token', index };
	}

	const pixels = draggablePixels( value );
	return null === pixels ? null : { mode: 'pixels', pixels };
}

/**
 * The two drag handles, drawn inside a selected Row.
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @param {string}   props.breakpoint    Active breakpoint.
 * @param {Function} props.onPreview     Receives `{ paddingBlockStart, paddingBlockEnd }` in px, or
 *                                       null when the drag ends.
 * @return {Element|null} The handles.
 */
export function PaddingHandles( { attributes, setAttributes, breakpoint, onPreview } ) {
	const [ active, setActive ] = useState( null );
	// The number under the pointer right now, so the readout shows what the drag is doing rather
	// than what was stored before it started.
	const [ preview, setPreview ] = useState( null );
	const drag = useRef( null );

	const stored = ( name ) => dragMode( resolve( attributes[ name ], breakpoint ) );

	const write = ( attribute, next ) =>
		setAttributes( {
			[ attribute ]: setAt( attributes[ attribute ], breakpoint, next ),
		} );

	const finish = () => {
		drag.current?.release?.();
		onPreview( null );
		setPreview( null );
		setActive( null );
		drag.current = null;
	};

	/**
	 * What a gesture of `delta` pixels means for this attribute, in its own terms.
	 *
	 * A token walks its scale and stays a token; a length moves continuously and stays a length.
	 * Neither turns into the other, which is the whole point.
	 *
	 * @param {Object} state Drag state captured at pointer-down.
	 * @param {number} delta Pixels moved, already signed for the edge.
	 * @return {{value: *, readout: string}} The value to preview or store, and what to show.
	 */
	const advance = ( state, delta ) => {
		if ( 'token' === state.mode ) {
			const steps = Math.round( delta / TOKEN_TRAVEL );
			const index = Math.min(
				SCALES.spacing.length - 1,
				Math.max( 0, state.index + steps ),
			);
			const slug = SCALES.spacing[ index ];
			return {
				value: `spacing.${ slug }`,
				readout: `${ abbreviateSlug( slug ) } · ${ figureFor( DEFAULTS.spacing[ slug ] ) }`,
			};
		}

		/*
		 * `setCustom`, not a bare `'80px'` string.
		 *
		 * The panel's own box control only *displays* a value it considers manual, which it defines
		 * as `{ custom: '80px' }` — the expanded form that also remembers any token the value came
		 * from. Writing the bare string stored the right number and made it invisible in the
		 * sidebar's custom mode: the field read as unset while the canvas showed the padding, which
		 * is how it was reported ("the value disappears").
		 *
		 * A token drag needs none of this: `spacing.x-large` *is* the canonical shorthand.
		 */
		const pixels = Math.max( 0, Math.round( state.pixels + delta ) );
		return {
			value: setCustom( state.current, `${ pixels }px` ),
			readout: `${ pixels }px`,
		};
	};

	return (
		<>
			{ EDGES.map( ( { edge, attribute, label, sign } ) => {
				const from = stored( attribute );

				/*
				 * `rem`, `vh`, or anything else a pixel gesture cannot honor and no scale can walk.
				 * Offer nothing rather than something that would rewrite the designer's choice on
				 * contact.
				 */
				if ( null === from ) {
					return null;
				}

				const begin = ( event ) => {
					event.preventDefault();
					event.stopPropagation();
					event.currentTarget.setPointerCapture( event.pointerId );
					drag.current = {
						// The block's own drag must not take over the gesture (see holdNativeDrag).
						release: holdNativeDrag( event.currentTarget ),
						attribute,
						...from,
						// Kept so a pixel drag can retain the token this value came from.
						current: resolve( attributes[ attribute ], breakpoint ),
						startY: event.clientY,
						sign,
					};
					setActive( edge );
				};

				const move = ( event ) => {
					const state = drag.current;
					if ( ! state ) {
						return;
					}

					const next = advance( state, state.sign * ( event.clientY - state.startY ) );
					setPreview( next.readout );
					onPreview( { [ state.attribute ]: next.value } );
				};

				const end = ( event ) => {
					const state = drag.current;
					const delta = state ? state.sign * ( event.clientY - state.startY ) : 0;
					/*
					 * A token gesture that never reached a step writes nothing. Without this, a
					 * click on a handle over an old-scale value (ADR-103) stored the current step
					 * nearest it — a published page changed by a click that moved nothing.
					 */
					const moved = ! state || 'token' !== state.mode || 0 !== Math.round( delta / TOKEN_TRAVEL );
					if ( state && moved ) {
						write( state.attribute, advance( state, delta ).value );
					}
					finish();
				};

				return (
					<button
						key={ edge }
						type="button"
						className={
							active === edge ? 'jb-row__pad-handle is-active' : 'jb-row__pad-handle'
						}
						data-edge={ edge }
						aria-label={ label }
						onPointerDown={ begin }
						onPointerMove={ move }
						onPointerUp={ end }
						onPointerCancel={ finish }
						onKeyDown={ ( event ) => {
							const DIRECTION = { ArrowDown: 1, ArrowUp: -1 };
							const direction = DIRECTION[ event.key ];
							if ( ! direction ) {
								return;
							}

							event.preventDefault();
							// A token step is one slug; a length steps in pixels, coarser with Shift.
							let step = TOKEN_TRAVEL;
							if ( 'token' !== from.mode ) {
								step = event.shiftKey ? STEP_COARSE : STEP;
							}

							write(
								attribute,
								advance(
									{ ...from, sign },
									direction * step * sign,
								).value,
							);
						} }
					>
						<span className="jb-row__pad-grip" aria-hidden="true" />

						{ active === edge && null !== preview && (
							<span className="jb-row__pad-readout">{ preview }</span>
						) }
					</button>
				);
			} ) }
		</>
	);
}

export default PaddingHandles;
