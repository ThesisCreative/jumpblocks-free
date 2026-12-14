/**
 * Drag the gutter to change two columns' widths. ADR-019 phase 2.
 *
 * ## Measured, not calculated
 *
 * The handles sit at the **measured** center of each gutter, read from the column elements' own
 * bounding boxes. The obvious alternative is arithmetic —
 * `left: calc((100% - gaps) * fraction + …)` — and the design bundle records that an earlier
 * prototype did exactly that and landed up to 21px off.
 *
 * It is off because the formula has to know the row's padding, its gap, its border and its box
 * sizing, and it is wrong the moment any of them is a token that resolves to something unexpected.
 * The columns already know where they are. Asking them costs one `ResizeObserver`.
 *
 * ## The drag is local until it is finished
 *
 * Pointer movement updates component state and the row previews from it. The block attribute is
 * written **once, on release**. Writing on every move would put fifty entries in the undo history
 * for one gesture, and a designer who wanted the drag undone would have to press undo fifty times.
 */

import { useRegistry } from '@wordpress/data';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { holdNativeDrag } from '../../shared/holdNativeDrag.js';

/**
 * The smallest a column may be dragged to.
 *
 * Below about five percent a column cannot hold anything and the handle becomes impossible to grab
 * again, so the drag stops rather than letting a designer create a state they cannot leave.
 */
const MIN_WIDTH = 5;

/**
 * Snap steps: coarse by default, fine on demand.
 *
 * Kadence offers locked 5% or free `NN.NN%`. Coarse-to-fine beats coarse-to-infinite — 5% lands on
 * the numbers designers actually name, 1% covers the rest, and **neither produces `33.33333%` in
 * the markup**. Both stay whole numbers.
 */
export const SNAP_COARSE = 5;
export const SNAP_FINE = 1;

/**
 * Widths after moving one gutter.
 *
 * Pure, and exported for its own test: this is the arithmetic that decides what a drag *means*, and
 * asserting it through a synthesised pointer gesture would test the browser more than the rule.
 *
 * The pair's total is invariant — dragging the first gutter of a three-column row must not resize
 * the third column. Only the two either side of the handle move.
 *
 * @param {number[]} widths  Current widths.
 * @param {number}   index   Gutter index; the handle between `index` and `index + 1`.
 * @param {number}   deltaPx Pointer movement in pixels.
 * @param {number}   trackPx Combined pixel width of the two columns.
 * @param {number}   [step]  Snap increment.
 * @return {number[]} The next widths.
 */
export function widthsAfterDrag( widths, index, deltaPx, trackPx, step = SNAP_COARSE ) {
	if ( ! Array.isArray( widths ) || index < 0 || index + 1 >= widths.length || trackPx <= 0 ) {
		return widths;
	}

	const total = widths[ index ] + widths[ index + 1 ];
	const moved = widths[ index ] + ( ( deltaPx / trackPx ) * total );

	// Snapped, then clamped — in that order. Clamping first and snapping after can push a column
	// back below the minimum, which is how a 5% floor becomes a 0% column.
	const snapped = Math.round( moved / step ) * step;
	const left = Math.round( Math.min( Math.max( snapped, MIN_WIDTH ), total - MIN_WIDTH ) );

	const next = [ ...widths ];
	next[ index ] = left;
	next[ index + 1 ] = total - left;
	return next;
}

/**
 * @param {Object}   props           Component props.
 * @param {string}   props.clientId  The Row's client id.
 * @param {Object}   props.rowRef    Ref to the row element.
 * @param {number[]} props.widths    Current widths.
 * @param {Function} props.onPreview Receives in-progress widths, or null when the drag ends.
 * @param {Function} props.onCommit  Receives the final widths, once.
 * @return {Element|null} The handles.
 */
export function ColumnResizer( { clientId, rowRef, widths, onPreview, onCommit } ) {
	const [ gutters, setGutters ] = useState( [] );
	const [ active, setActive ] = useState( null );
	// Alt/⌥ held right now. Tracked in state rather than read at commit time so the pill can show
	// the step *while* the modifier is down.
	const [ fine, setFine ] = useState( false );
	const drag = useRef( null );

	const step = fine ? SNAP_FINE : SNAP_COARSE;

	/**
	 * Where each gutter's center is, relative to the row.
	 */
	const measure = useCallback( () => {
		const row = rowRef.current;
		if ( ! row ) {
			return;
		}

		// The column *blocks*, not every child: the dividers, the chooser and the block appender are
		// children too, and none of them has a gutter beside it.
		const all = Array.from( row.children ).filter(
			( child ) =>
				child.classList.contains( 'block-editor-block-list__block' ) ||
				child.classList.contains( 'jb-column-block' ),
		);

		/*
		 * **Only the first line.** Children wrap now (ADR-020), so a seven-child four-track row has
		 * three children on line two — and the gap between child 4 and child 5 is not a gutter at
		 * all, it is a line break. Measuring every adjacent pair would put a resize handle there.
		 *
		 * The first line is identified by its top offset rather than by counting to `columns`,
		 * because that stays correct while the browser is mid-reflow.
		 */
		const firstTop = all.length ? Math.round( all[ 0 ].getBoundingClientRect().top ) : 0;
		const columns = all.filter(
			( child ) => Math.round( child.getBoundingClientRect().top ) === firstTop,
		);

		if ( columns.length < 2 ) {
			setGutters( [] );
			return;
		}

		const rowBox = row.getBoundingClientRect();
		const next = [];
		for ( let i = 0; i < columns.length - 1; i++ ) {
			const left = columns[ i ].getBoundingClientRect();
			const right = columns[ i + 1 ].getBoundingClientRect();
			next.push( {
				index: i,
				center: ( ( left.right + right.left ) / 2 ) - rowBox.left,
				trackPx: left.width + right.width,
			} );
		}
		/*
		 * Only commit a *changed* measurement.
		 *
		 * `setGutters` with a fresh array every time re-renders, the re-render is observed by the
		 * `ResizeObserver` above, and that measures again — a loop that never settles. Nothing looks
		 * broken, but no element in the row is ever stable, so clicking into a block to type could
		 * not land.
		 *
		 * Compared on the rounded values that actually drive the render; sub-pixel jitter from a
		 * reflow is not a change worth a paint.
		 */
		setGutters( ( prev ) => {
			const same =
				prev.length === next.length &&
				prev.every(
					( gutter, i ) =>
						Math.round( gutter.center ) === Math.round( next[ i ].center ) &&
						Math.round( gutter.trackPx ) === Math.round( next[ i ].trackPx ),
				);
			return same ? prev : next;
		} );
	}, [ rowRef ] );

	useLayoutEffect( () => {
		measure();
	}, [ measure, widths ] );

	useEffect( () => {
		const row = rowRef.current;
		if ( ! row || 'undefined' === typeof ResizeObserver ) {
			return undefined;
		}
		// The row resizes when the sidebar opens, when the device preview changes, and when a
		// column's content reflows. A handle that stays where it was is a handle that lies.
		const observer = new ResizeObserver( measure );
		observer.observe( row );
		return () => observer.disconnect();
	}, [ rowRef, measure ] );

	/*
	 * The handles go away when the preview leaves Desktop. A drag in progress is dropped, and a
	 * focused handle hands focus to its Row, so the keyboard stays where it was. Only while the Row is
	 * still selected, since focusing a block selects it; and only while this document has focus, since
	 * focusing inside the canvas iframe would pull it off the toolbar button just pressed.
	 */
	const registry = useRegistry();
	useLayoutEffect( () => {
		const row = rowRef.current;
		return () => {
			if ( drag.current ) {
				drag.current.release?.();
				drag.current = null;
				onPreview( null );
			}
			const doc = row?.ownerDocument;
			const handle = doc?.hasFocus() && doc.activeElement;
			if (
				handle &&
				handle.parentElement === row &&
				handle.classList.contains( 'jb-row__resizer' ) &&
				registry.select( 'core/block-editor' ).isBlockSelected( clientId )
			) {
				row.focus( { preventScroll: true } );
			}
		};
	}, [ registry, clientId, rowRef, onPreview ] );

	/**
	 * Finish a drag: clear the preview and write the attribute once.
	 *
	 * @param {number} clientX Pointer x at release.
	 */
	const finish = ( clientX ) => {
		const state = drag.current;
		state?.release?.();
		drag.current = null;
		setActive( null );
		setFine( false );
		onPreview( null );
		if ( state ) {
			// One attribute write for the whole gesture, so one undo step undoes it.
			onCommit(
				widthsAfterDrag( state.widths, state.index, clientX - state.startX, state.trackPx, step ),
			);
		}
	};

	if ( gutters.length === 0 ) {
		return null;
	}

	/**
	 * Nudge a gutter from the keyboard.
	 *
	 * A drag that only works with a pointer is a control some people cannot use at all, and column
	 * widths are not a decorative setting.
	 *
	 * @param {Object} event  Keyboard event.
	 * @param {Object} gutter Gutter descriptor.
	 */
	const onKeyDown = ( event, gutter ) => {
		const direction = { ArrowLeft: -1, ArrowRight: 1 }[ event.key ];
		if ( ! direction ) {
			return;
		}
		event.preventDefault();

		// The current step, with shift reaching for the other one — the same pairing as the drag,
		// so the keyboard is not a third set of rules to learn.
		const amount = direction * ( event.shiftKey ? SNAP_FINE : SNAP_COARSE );

		const next = [ ...widths ];
		const total = next[ gutter.index ] + next[ gutter.index + 1 ];
		const left = Math.min(
			Math.max( next[ gutter.index ] + amount, MIN_WIDTH ),
			total - MIN_WIDTH,
		);
		next[ gutter.index ] = left;
		next[ gutter.index + 1 ] = total - left;
		onCommit( next );
	};

	return (
		<>
			{ gutters.map( ( gutter ) => (
				<button
					key={ gutter.index }
					type="button"
					className={
						active === gutter.index ? 'jb-row__resizer is-active' : 'jb-row__resizer'
					}
					style={ { left: `${ gutter.center }px` } }
					data-gutter={ gutter.index }
					aria-label={ sprintf(
						/* translators: %1$d and %2$d: the two column numbers this gutter divides. */
						__( 'Resize columns %1$d and %2$d', 'jumpblocks' ),
						gutter.index + 1,
						gutter.index + 2,
					) }
					/*
					 * Pointer **capture**, not document listeners.
					 *
					 * Capture routes every later move and release to this element, which solves two
					 * problems at once: a pointer that leaves the row mid-drag keeps being tracked,
					 * and there is no window between `pointerdown` and an effect attaching handlers
					 * where events go missing. An earlier version attached them in a `useEffect`
					 * keyed on the active handle, and the first moves of every drag were lost.
					 */
					onPointerDown={ ( event ) => {
						event.preventDefault();
						event.stopPropagation();
						event.currentTarget.setPointerCapture( event.pointerId );
						drag.current = {
							// The block's own drag must not take over the gesture (see holdNativeDrag).
							release: holdNativeDrag( event.currentTarget ),
							index: gutter.index,
							startX: event.clientX,
							trackPx: gutter.trackPx,
							widths: [ ...widths ],
						};
						setActive( gutter.index );
					} }
					onPointerMove={ ( event ) => {
						const state = drag.current;
						if ( state ) {
							// The modifier is read off the live event, so holding or releasing ⌥
							// changes the step mid-drag without needing a separate key listener.
							setFine( event.altKey );
							onPreview(
								widthsAfterDrag(
									state.widths,
									state.index,
									event.clientX - state.startX,
									state.trackPx,
									event.altKey ? SNAP_FINE : SNAP_COARSE,
								),
							);
						}
					} }
					onPointerUp={ ( event ) => finish( event.clientX ) }
					onPointerCancel={ ( event ) => finish( event.clientX ) }
					onKeyDown={ ( event ) => onKeyDown( event, gutter ) }
				>
					<span className="jb-row__resizer-grip" aria-hidden="true" />
					{ active === gutter.index && (
						/*
						 * Every column, with the pair being dragged filled and the rest dimmed.
						 *
						 * It used to read `20% / 29%` — two of four numbers, with no indication
						 * which two and no sum that means anything. The question a designer is
						 * asking is "what is the split now", and that answer needs all of them.
						 * Same pixels, and it proves the pair-total invariant on sight.
						 *
						 * No `%` signs: four repeated units in a 130px pill is noise, and these are
						 * always percentages.
						 */
						<span className="jb-row__resizer-readout" aria-hidden="true">
							{ widths.map( ( width, index ) => (
								<span
									// eslint-disable-next-line react/no-array-index-key
									key={ index }
									className={
										index === gutter.index || index === gutter.index + 1
											? 'jb-row__resizer-part is-active'
											: 'jb-row__resizer-part'
									}
								>
									{ width }
								</span>
							) ) }
							<span className="jb-row__resizer-step">{ `${ step }%` }</span>
						</span>
					) }
				</button>
			) ) }
		</>
	);
}

export default ColumnResizer;
