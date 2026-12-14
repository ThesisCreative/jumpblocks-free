/**
 * The angle picker (ADR-106): a dial plus eight direction presets, in place of a number field.
 *
 * - **Dial:** the value reads in its center, and a knob on its rim points the way the gradient
 *   runs. Drag anywhere on it to turn it; Shift snaps to 15°. Focused, it is a slider: arrow keys
 *   move 1° (Shift 15°), and Home/End go to 0° and 359°.
 * - **Directions:** the eight compass directions as a pick-one track (R1), each an arrow pointing
 *   where the gradient runs.
 *
 * Angles are CSS angles: 0° runs bottom to top, 90° left to right, clockwise. Stored with the unit
 * (`135deg`), as every other length is.
 */

import { useRef } from '@wordpress/element';
import { Button, Tooltip } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

const DIRECTIONS = [
	{ angle: 0, label: __( 'Bottom to top', 'jumpblocks' ) },
	{ angle: 45, label: __( 'Bottom left to top right', 'jumpblocks' ) },
	{ angle: 90, label: __( 'Left to right', 'jumpblocks' ) },
	{ angle: 135, label: __( 'Top left to bottom right', 'jumpblocks' ) },
	{ angle: 180, label: __( 'Top to bottom', 'jumpblocks' ) },
	{ angle: 225, label: __( 'Top right to bottom left', 'jumpblocks' ) },
	{ angle: 270, label: __( 'Right to left', 'jumpblocks' ) },
	{ angle: 315, label: __( 'Bottom right to top left', 'jumpblocks' ) },
];

const normalize = ( n ) => ( ( Math.round( n ) % 360 ) + 360 ) % 360;

/**
 * @param {Object}   props            Component props.
 * @param {number}   [props.value]    Degrees, or undefined when unset.
 * @param {number}   [props.fallback] What renders when unset (CSS's default is 180°).
 * @param {Function} props.onChange   Receives degrees, 0–359.
 * @param {string}   [props.label]    Accessible name.
 * @return {Element} The picker.
 */
export function AnglePicker( { value, fallback = 180, onChange, label = __( 'Angle', 'jumpblocks' ) } ) {
	const dial = useRef();
	const set = undefined !== value && null !== value && Number.isFinite( value );
	const shown = set ? value : fallback;

	const fromPointer = ( event ) => {
		const box = dial.current.getBoundingClientRect();
		const dx = event.clientX - ( box.left + ( box.width / 2 ) );
		const dy = event.clientY - ( box.top + ( box.height / 2 ) );
		const degrees = ( Math.atan2( dx, -dy ) * 180 ) / Math.PI;
		onChange( normalize( event.shiftKey ? Math.round( degrees / 15 ) * 15 : degrees ) );
	};

	return (
		<div className="jb-angle">
			<div
				ref={ dial }
				role="slider"
				tabIndex={ 0 }
				className={ set ? 'jb-angle__dial' : 'jb-angle__dial is-unset' }
				style={ { '--jb-angle': `${ shown }deg` } }
				aria-label={ label }
				aria-valuemin={ 0 }
				aria-valuemax={ 359 }
				aria-valuenow={ shown }
				aria-valuetext={ sprintf(
					/* translators: %d: angle in degrees. */
					__( '%d degrees', 'jumpblocks' ),
					shown,
				) }
				onPointerDown={ ( event ) => {
					event.preventDefault();
					event.currentTarget.focus();
					event.currentTarget.setPointerCapture( event.pointerId );
					fromPointer( event );
				} }
				onPointerMove={ ( event ) => {
					if ( event.currentTarget.hasPointerCapture( event.pointerId ) ) {
						fromPointer( event );
					}
				} }
				onKeyDown={ ( event ) => {
					const step = event.shiftKey ? 15 : 1;
					const keys = {
						ArrowLeft: shown - step,
						ArrowDown: shown - step,
						ArrowRight: shown + step,
						ArrowUp: shown + step,
						Home: 0,
						End: 359,
					};
					if ( event.key in keys ) {
						event.preventDefault();
						onChange( normalize( keys[ event.key ] ) );
					}
				} }
			>
				<span className="jb-angle__knob" aria-hidden="true" />
				<span className="jb-angle__value" aria-hidden="true">
					{ shown }°
				</span>
			</div>

			<div className="jb-angle__directions" role="group" aria-label={ __( 'Direction', 'jumpblocks' ) }>
				{ DIRECTIONS.map( ( direction ) => (
					<Tooltip key={ direction.angle } text={ direction.label }>
						<Button
							className="jb-angle__direction"
							aria-label={ direction.label }
							aria-pressed={ set && value === direction.angle }
							onClick={ () => onChange( direction.angle ) }
						>
							<svg
								width="16"
								height="16"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.7"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
								focusable="false"
								style={ { transform: `rotate(${ direction.angle }deg)` } }
								className="jb-kit-icon"
							>
								<path d="M12 19V5M6.5 10.5L12 5l5.5 5.5" />
							</svg>
						</Button>
					</Tooltip>
				) ) }
			</div>
		</div>
	);
}

export default AnglePicker;
