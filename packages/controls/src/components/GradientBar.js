/**
 * The gradient's live bar (ADR-106): the gradient itself, drawn left to right, with a handle on each
 * stop.
 *
 * - **Click a handle** (or press Enter or Space on it) to open that stop's color picker beside it.
 * - **Drag a handle**, or use the arrow keys (Shift for 10%), to move its stop. A press that moves
 *   less than 3px is a click, not a drag.
 * - **Click the bar** to add the middle stop, where a block stores one. "Add middle stop" says the
 *   same for the keyboard: the bar is the button, and the handles sit beside it rather than inside
 *   it, so no interactive element nests in another.
 * - **Delete or Backspace** on the middle handle removes the middle stop.
 *
 * A stop whose block stores no position draws its handle where CSS puts it (0%, 50%, 100%) and does
 * not move. The bar never invents an attribute.
 */

import { useRef, useState } from '@wordpress/element';
import { Popover } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

const clamp = ( n, min, max ) => Math.min( max, Math.max( min, n ) );

/** How far a press may travel and still count as a click. */
const CLICK_SLOP = 3;

/**
 * @param {Object}   props                Component props.
 * @param {Object[]} props.stops          `{ key, label, color, position, movable }`, left to right.
 *                                        `color` is CSS, or null when the stop is unset.
 * @param {Function} props.onMove         `( key, position ) => void`, position 0–100.
 * @param {Function} [props.onAdd]        `( position ) => void`. Absent when no middle stop can be
 *                                        added.
 * @param {Function} [props.onRemove]     `( key ) => void`, for the middle stop.
 * @param {Function} [props.renderPicker] `( key, onClose ) => Element`: the stop's color picker.
 * @return {Element} The bar.
 */
export function GradientBar( { stops, onMove, onAdd, onRemove, renderPicker } ) {
	const track = useRef();
	const root = useRef();
	const handles = useRef( {} );
	const press = useRef( null );
	const [ openKey, setOpenKey ] = useState( null );
	// The popover closes on any press outside it — including on its own handle, whose press then
	// arrives as a click. Remembering what just closed keeps that click from reopening it.
	const closed = useRef( { key: null, at: 0 } );

	const pctAt = ( clientX ) => {
		const box = track.current.getBoundingClientRect();
		return Math.round( clamp( ( ( clientX - box.left ) / box.width ) * 100, 0, 100 ) );
	};

	// A stop never passes its neighbors, so the drawn order is always the stored order.
	const bounds = ( index ) => [
		index > 0 ? stops[ index - 1 ].position : 0,
		index < stops.length - 1 ? stops[ index + 1 ].position : 100,
	];

	const move = ( index, next ) => {
		const [ min, max ] = bounds( index );
		onMove( stops[ index ].key, clamp( next, min, max ) );
	};

	const toggle = ( key, byPointer = false ) => {
		if ( ! renderPicker ) {
			return;
		}
		if ( byPointer && closed.current.key === key && Date.now() - closed.current.at < 300 ) {
			return;
		}
		setOpenKey( ( current ) => ( current === key ? null : key ) );
	};

	const close = () => {
		closed.current = { key: openKey, at: Date.now() };
		setOpenKey( null );
	};

	const fill = stops
		.map( ( stop ) => `${ stop.color ?? 'transparent' } ${ stop.position }%` )
		.join( ', ' );

	const Track = onAdd ? 'button' : 'div';
	const open = stops.find( ( stop ) => stop.key === openKey );

	return (
		<div className="jb-gradient" ref={ root }>
			<div className="jb-gradient__bar">
				<Track
					ref={ track }
					className="jb-gradient__track"
					style={ { '--jb-gradient-fill': `linear-gradient(90deg, ${ fill })` } }
					{ ...( onAdd
						? {
							type: 'button',
							'aria-label': __( 'Add middle stop', 'jumpblocks' ),
							onClick: ( event ) =>
								onAdd( event.detail ? pctAt( event.clientX ) : 50 ),
						}
						: { 'aria-hidden': true } ) }
				/>
				{ stops.map( ( stop, index ) => (
					<span
						key={ stop.key }
						ref={ ( node ) => {
							handles.current[ stop.key ] = node;
						} }
						role="slider"
						tabIndex={ 0 }
						className={ [
							'jb-gradient__stop',
							! stop.movable && 'is-fixed',
							! stop.color && 'is-unset',
							openKey === stop.key && 'is-open',
						]
							.filter( Boolean )
							.join( ' ' ) }
						style={ { left: `${ stop.position }%`, '--jb-stop-color': stop.color ?? 'transparent' } }
						aria-label={ stop.label }
						// A slider cannot carry aria-expanded, so the picker is announced as the key that
						// opens it.
						aria-keyshortcuts={ renderPicker ? 'Enter' : undefined }
						aria-valuemin={ 0 }
						aria-valuemax={ 100 }
						aria-valuenow={ stop.position }
						aria-valuetext={ sprintf(
							/* translators: 1: stop name (From, Middle, To), 2: position in percent. */
							__( '%1$s at %2$d%%', 'jumpblocks' ),
							stop.label,
							stop.position,
						) }
						aria-readonly={ stop.movable ? undefined : true }
						onPointerDown={ ( event ) => {
							event.preventDefault();
							event.currentTarget.focus();
							event.currentTarget.setPointerCapture( event.pointerId );
							press.current = { x: event.clientX, dragged: false };
						} }
						onPointerMove={ ( event ) => {
							const p = press.current;
							if ( ! p || ! event.currentTarget.hasPointerCapture( event.pointerId ) ) {
								return;
							}
							if ( ! p.dragged && Math.abs( event.clientX - p.x ) < CLICK_SLOP ) {
								return;
							}
							p.dragged = true;
							if ( stop.movable ) {
								move( index, pctAt( event.clientX ) );
							}
						} }
						onPointerUp={ () => {
							const p = press.current;
							press.current = null;
							if ( p && ! p.dragged ) {
								toggle( stop.key, true );
							}
						} }
						onKeyDown={ ( event ) => {
							if ( [ 'Enter', ' ' ].includes( event.key ) ) {
								event.preventDefault();
								toggle( stop.key );
								return;
							}
							if ( onRemove && 'via' === stop.key && [ 'Delete', 'Backspace' ].includes( event.key ) ) {
								event.preventDefault();
								setOpenKey( null );
								onRemove( stop.key );
								return;
							}
							if ( ! stop.movable ) {
								return;
							}
							const step = event.shiftKey ? 10 : 1;
							const keys = {
								ArrowLeft: stop.position - step,
								ArrowDown: stop.position - step,
								ArrowRight: stop.position + step,
								ArrowUp: stop.position + step,
								Home: bounds( index )[ 0 ],
								End: bounds( index )[ 1 ],
							};
							if ( event.key in keys ) {
								event.preventDefault();
								move( index, keys[ event.key ] );
							}
						} }
					/>
				) ) }
			</div>

			{ open && renderPicker && (
				// R10: the picker floats beside its trigger, over the canvas, never pushing the panel.
				<Popover
					// Anchored to the bar, not the handle: left of the sidebar, over the canvas, as
					// every other color picker opens. The open handle carries the ring.
					anchor={ root.current }
					placement="left"
					offset={ 28 }
					className="jb-gradient__popover"
					onClose={ close }
					focusOnMount="firstElement"
				>
					{ renderPicker( open.key, () => {
						setOpenKey( null );
						handles.current[ open.key ]?.focus();
					} ) }
				</Popover>
			) }
		</div>
	);
}

export default GradientBar;
