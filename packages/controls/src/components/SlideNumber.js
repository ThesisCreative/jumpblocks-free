/**
 * A number with a slider under it — line height and letter spacing (2026-11-16).
 *
 * The slider carries the steps and the sensible range; the number box beside the readout takes
 * anything, past either end and below zero, because a comp sometimes asks for a value no preset
 * range should offer. A typed value outside the range parks the knob at that end rather than being
 * clamped: the control shows what is stored, never a corrected version of it.
 *
 * Drawn with the `.jb-range` markup and styles, so it reads as the same family as `RangeField`, with
 * the number box always shown rather than behind a slider/manual toggle — two short fields do not
 * earn a mode switch.
 *
 * A unit change keeps the number (`16px` → `16em`, never `1em`): a converted figure would be a
 * computed stored value (attributes.md §6), the rule the box control and `RangeField` follow too.
 */

import { __ } from '@wordpress/i18n';

import { NumberControl, NEXT_SIZE_PROPS } from './wp.js';

/**
 * Split a stored value into its number and unit.
 *
 * @param {*}      value    Stored value: a number, or a string like `0.05em`.
 * @param {string} fallback Unit when the value has none.
 * @return {{number: number|null, unit: string}} Parts; `number` is null when unset or unreadable.
 */
export function splitNumber( value, fallback ) {
	if ( 'number' === typeof value && Number.isFinite( value ) ) {
		return { number: value, unit: fallback };
	}
	const match = 'string' === typeof value ? value.trim().match( /^(-?\d*\.?\d+)\s*([a-z%]*)$/i ) : null;
	if ( ! match ) {
		return { number: null, unit: fallback };
	}
	return { number: parseFloat( match[ 1 ] ), unit: match[ 2 ] || fallback };
}

/**
 * @param {Object}   props               Component props.
 * @param {string}   props.label         Accessible name, and the visible label unless hidden.
 * @param {boolean}  [props.hideLabel]   Suppress the visible label (the shell draws one).
 * @param {*}        props.value         Stored value.
 * @param {Function} props.onChange      Receives `{ number, unit }`, or null to clear.
 * @param {string}   [props.unit]        Unit in use; empty for a unitless ratio.
 * @param {Object}   [props.ranges]      Unit → `{ min, max, step }`; the `''` key for unitless.
 * @param {string}   [props.placeholder] Readout when unset.
 * @return {Element} The field.
 */
export function SlideNumber( { label, hideLabel, value, onChange, unit = '', ranges, placeholder = __( 'Inherited', 'jumpblocks' ) } ) {
	const { number } = splitNumber( value, unit );
	const range = ranges?.[ unit ] ?? { min: 0, max: 10, step: 0.1 };
	const units = Object.keys( ranges ?? {} ).filter( Boolean );
	const unset = null === number;
	const shown = unset ? range.min : Math.min( Math.max( number, range.min ), range.max );
	const percent = range.max === range.min ? 0 : ( ( shown - range.min ) / ( range.max - range.min ) ) * 100;
	// Round slider output to the step's decimals: `0.1 + 0.2` is not a value anyone typed.
	const decimals = ( String( range.step ).split( '.' )[ 1 ] ?? '' ).length;
	const tidy = ( n ) => parseFloat( Number( n ).toFixed( decimals ) );

	return (
		<div className={ unset ? 'jb-range jb-slide-number is-unset' : 'jb-range jb-slide-number' }>
			{ ! hideLabel && <span className="jb-slide-number__label">{ label }</span> }
			<div className="jb-range__readout">
				<NumberControl
					label={ label }
					hideLabelFromVision
					className="jb-range__number"
					value={ unset ? '' : number }
					placeholder={ placeholder }
					// No min or max: typing is the way past the slider's range, negatives included.
					step={ range.step }
					onChange={ ( next ) =>
						onChange( '' === next || null === next || undefined === next ? null : { number: parseFloat( next ), unit } )
					}
					{ ...NEXT_SIZE_PROPS }
				/>
				{ units.length > 0 && (
					<select
						className="jb-slide-number__unit"
						aria-label={ __( 'Unit', 'jumpblocks' ) }
						value={ unit }
						onChange={ ( event ) =>
							onChange( { number: unset ? null : number, unit: event.target.value } )
						}
					>
						{ units.map( ( name ) => (
							<option key={ name } value={ name }>{ name }</option>
						) ) }
					</select>
				) }
			</div>
			<div className="jb-range__slider">
				<div className="jb-range__track" />
				<div className="jb-range__fill" style={ { width: `${ unset ? 0 : percent }%` } } />
				<input
					type="range"
					className="jb-range__input"
					min={ range.min }
					max={ range.max }
					step={ range.step }
					value={ shown }
					aria-label={ label }
					aria-valuetext={ unset ? placeholder : `${ number }${ unit }` }
					onChange={ ( event ) => onChange( { number: tidy( event.target.value ), unit } ) }
				/>
				<div className="jb-range__knob" style={ { left: `${ unset ? 0 : percent }%` } } />
			</div>
		</div>
	);
}

export default SlideNumber;
