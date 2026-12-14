/**
 * A continuous slider — the step slider's visual language, without the steps.
 *
 * ## Why the track is solid here and dashed there
 *
 * `.jb-steps` draws a **dashed** track because the gaps *are* the stops: discreteness is visible at
 * rest, before anyone drags anything. A continuous value has no stops, so a dashed track would be
 * the control lying about what it does — the same reasoning that rejected ruler ticks for the
 * steps/custom toggle icon, applied to the track itself.
 *
 * Everything else is shared: the readout above, the accent fill, the 14px knob, and a real
 * `input[type=range]` at `opacity: 0` doing the work so dragging, arrow keys, Home/End and the
 * screen-reader announcement come from the platform.
 *
 * ## No tray, no notch
 *
 * The step slider sits in a notched tray because it edits *one of four cells* and has to say which.
 * This edits one value, so there is nothing to point at and a tray would be chrome around a single
 * field.
 *
 * ## No steps
 *
 * There are no token rungs here. A gap, a badge radius and an icon size are measures, not steps on
 * a rhythm — the same argument `SizeField` makes for max-width, and the reason there is no sizing
 * token scale.
 *
 * ## Slider or manual, and the unit in both
 *
 * A slider is faster for "a bit bigger"; a number is the only way to hit the value a comp specifies.
 * `RangeTools` puts the toggle in the row header, beside where the box control puts its own, and
 * the unit selector stays visible in **both** modes — a unit that appears only in one is a setting
 * that seems to vanish.
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { NumberControl, NEXT_SIZE_PROPS } from './wp.js';
import { ResponsiveControl } from './ResponsiveControl.js';
import { UNITS } from '../schema/values.js';
import { ModeTrack } from './ModeTrack.js';

/**
 * A sensible slider maximum per unit.
 *
 * A 0–64 slider is right for pixels and useless for `em`, where everything interesting happens
 * below 5. Without this, switching unit leaves a control whose whole range is one notch wide.
 */
const MAX_BY_UNIT = { px: 64, rem: 5, em: 5, '%': 100, vw: 20, vh: 20 };

/**
 * Read a stored value into what the slider can show.
 *
 * Three outcomes, and the third is the one that matters:
 *
 *   `{ state: 'unset' }`         nothing stored — readout says "Inherited", knob parked and gray.
 *   `{ state: 'number', … }`     a length this slider can represent.
 *   `{ state: 'opaque', text }`  **something is stored that this slider cannot represent.**
 *
 * The opaque case exists because a control that cannot read a value must not therefore claim the
 * value is absent. A token (`radius.full`), or a length in another unit, would otherwise render as
 * "Inherited" with the knob at zero while the page draws a full circle — the panel stating one
 * thing and the page doing another, which is exactly what Principle 5 forbids. Showing the stored
 * value verbatim is honest about both facts: it is set, and this slider is not the control for it.
 *
 * @param {*}      value Stored value.
 * @param {string} unit  Unit this slider writes.
 * @return {{state: string, number?: number, text?: string}} What to show.
 */
function readValue( value, unit ) {
	if ( 'number' === typeof value ) {
		return { state: 'number', number: value };
	}
	const raw = value && 'object' === typeof value ? value.custom ?? value.token : value;
	if ( 'string' !== typeof raw || '' === raw.trim() ) {
		return { state: 'unset' };
	}
	const match = raw.trim().match( /^(-?\d+(?:\.\d+)?)\s*([a-z%]*)$/i );
	if ( match && ( ! match[ 2 ] || match[ 2 ] === unit ) ) {
		return { state: 'number', number: parseFloat( match[ 1 ] ) };
	}
	return { state: 'opaque', text: raw.trim() };
}

/**
 * The field itself, inside the responsive envelope.
 *
 * @param {Object}   props              Component props.
 * @param {*}        props.current      Value at the active breakpoint.
 * @param {Function} props.setValue     Writes the next value at that breakpoint.
 * @param {string}   props.label        Control label, for accessible names.
 * @param {string}   props.unit         Unit this field writes.
 * @param {string[]} props.units        Units offered.
 * @param {Function} props.onUnitChange Receives the next unit.
 * @param {boolean}  props.manual       Number entry instead of the slider.
 * @param {number}   props.min          Slider minimum.
 * @param {number}   props.max          Slider maximum.
 * @param {number}   props.step         Slider step.
 * @param {string}   props.placeholder  Readout text when unset.
 * @return {Element} The field.
 */
function RangeBody( {
	current,
	setValue,
	label,
	unit,
	units,
	onUnitChange,
	manual,
	min,
	max,
	step,
	placeholder,
} ) {
	const [ unitOpen, setUnitOpen ] = useState( false );
	const rootRef = useRef( null );

	const read = readValue( current, unit );
	const unset = 'unset' === read.state;
	const opaque = 'opaque' === read.state;
	const number = read.number ?? min;
	const shown = Math.min( Math.max( number, min ), max );
	const percent =
		max === min || 'number' !== read.state ? 0 : ( ( shown - min ) / ( max - min ) ) * 100;

	// Computed once and used for both the visible readout and `aria-valuetext`: two expressions
	// would be two chances for the sighted and announced values to differ.
	let readout = `${ number }${ unit }`;
	if ( unset ) {
		readout = placeholder;
	} else if ( opaque ) {
		readout = read.text;
	}

	useEffect( () => {
		if ( ! unitOpen ) {
			return undefined;
		}
		const onDocClick = ( event ) => {
			if ( rootRef.current && ! rootRef.current.contains( event.target ) ) {
				setUnitOpen( false );
			}
		};
		const onKey = ( event ) => {
			if ( 'Escape' === event.key ) {
				setUnitOpen( false );
			}
		};
		document.addEventListener( 'mousedown', onDocClick );
		document.addEventListener( 'keydown', onKey );
		return () => {
			document.removeEventListener( 'mousedown', onDocClick );
			document.removeEventListener( 'keydown', onKey );
		};
	}, [ unitOpen ] );

	const className = [ 'jb-range', unset ? 'is-unset' : '', opaque ? 'is-opaque' : '' ]
		.filter( Boolean )
		.join( ' ' );

	/**
	 * Switch unit without converting the number: `16px` becomes `16em`, never `1em`.
	 *
	 * A converted figure would be a computed stored value (`attributes.md` §6) and would silently
	 * change the design — the same rule the box control and the border bar follow.
	 *
	 * @param {string} next The chosen unit.
	 */
	const chooseUnit = ( next ) => {
		setUnitOpen( false );
		onUnitChange( next );
		if ( 'number' === read.state ) {
			setValue( `${ read.number }${ next }` );
		}
	};

	/*
	 * The unit selector, shown in **both** modes. A unit that appears in one mode only is a setting
	 * that seems to vanish.
	 */
	const unitButton = (
		<div className="jb-range__unit-wrap">
			<button
				type="button"
				className="jb-range__unit"
				aria-haspopup="listbox"
				aria-expanded={ unitOpen }
				aria-label={ __( 'Change unit', 'jumpblocks' ) }
				onClick={ () => setUnitOpen( ! unitOpen ) }
			>
				{ unit }
			</button>
			{ unitOpen && (
				<div className="jb-box__menu" role="listbox" aria-label={ __( 'Unit', 'jumpblocks' ) }>
					{ units.map( ( name ) => (
						<button
							key={ name }
							type="button"
							role="option"
							data-value={ name }
							aria-selected={ name === unit }
							className="jb-box__option"
							onClick={ () => chooseUnit( name ) }
						>
							<span className="jb-box__check" aria-hidden="true">
								✓
							</span>
							<span>{ name.toUpperCase() }</span>
						</button>
					) ) }
				</div>
			) }
		</div>
	);

	return (
		<div className={ className } ref={ rootRef }>
			<div className="jb-range__readout">
				{ manual ? (
					<NumberControl
						label={ label }
						hideLabelFromVision
						className="jb-range__number"
						value={ 'number' === read.state ? read.number : '' }
						placeholder={ opaque ? read.text : placeholder }
						onChange={ ( next ) =>
							setValue(
								'' === next || null === next ? undefined : `${ next }${ unit }`,
							)
						}
						{ ...NEXT_SIZE_PROPS }
					/>
				) : (
					<span className="jb-range__value">{ readout }</span>
				) }

				{ unitButton }

				{ /*
				 * No "Clear" here. Reset sits in the row header two lines above and does exactly
				 * this, and a second affordance for one action is worse than none — especially the
				 * one that does not generalize, since no other control in the panel has it. Reset
				 * is the only way to clear a value.
				 */ }
			</div>

			{ ! manual && (
				<div className="jb-range__slider">
					<div className="jb-range__track" />
					<div className="jb-range__fill" style={ { width: `${ percent }%` } } />
					{ /*
					 * A real range input does the dragging, the arrow keys, Home/End and the
					 * screen-reader announcement. Hand-rolled pointer maths would reimplement every
					 * one of those, worse.
					 */ }
					<input
						type="range"
						className="jb-range__input"
						min={ min }
						max={ max }
						step={ step }
						value={ shown }
						aria-label={ label }
						aria-valuetext={ readout }
						onChange={ ( event ) => setValue( `${ event.target.value }${ unit }` ) }
					/>
					<div className="jb-range__knob" style={ { left: `${ percent }%` } } />
				</div>
			) }
		</div>
	);
}

/**
 * The slider / typed-value switch, for the row header: a two-option track like the box control's.
 *
 * @param {Object}   props       Component props.
 * @param {Object}   props.ui    Shared row state.
 * @param {Function} props.setUi Updates it.
 * @return {Element} The toggle.
 */
export function RangeTools( { ui, setUi } ) {
	// Both options shown (R2 as amended, UI rules §1): Slider | Type a value.
	return (
		<ModeTrack
			label={ __( 'Value type', 'jumpblocks' ) }
			value={ 'manual' === ui.mode ? 'manual' : 'slider' }
			onChange={ ( next ) => setUi( { mode: next } ) }
			options={ [
				{ value: 'slider', label: __( 'Slider', 'jumpblocks' ), icon: 'slider' },
				{ value: 'manual', label: __( 'Type a value', 'jumpblocks' ), icon: 'typeValue' },
			] }
		/>
	);
}

/**
 * @param {Object}   props                   Component props.
 * @param {string}   props.label             Control label.
 * @param {*}        props.value             Responsive length.
 * @param {Function} props.onChange          Receives the next value.
 * @param {number}   [props.min]             Slider minimum.
 * @param {number}   [props.max]             Slider maximum. Derived from the unit when omitted.
 * @param {number}   [props.step]            Slider step.
 * @param {string}   [props.group]           Unit group from `UNITS`. Omit for a fixed unit.
 * @param {string}   [props.unit]            Unit when there is no selector.
 * @param {Object}   [props.ui]              Shared row state, for the slider/manual toggle.
 * @param {Function} [props.setUi]           Updates it.
 * @param {string}   [props.placeholder]     Readout text when unset.
 * @param {boolean}  [props.hideBreakpoints] Suppress this control's own switcher.
 * @param {boolean}  [props.hideLabel]       Suppress the visible label.
 * @return {Element} The field.
 */
export function RangeField( {
	label,
	value,
	onChange,
	min = 0,
	max,
	step = 1,
	group,
	unit = 'px',
	ui,
	setUi,
	placeholder = __( 'Inherited', 'jumpblocks' ),
	hideBreakpoints,
	hideLabel,
} ) {
	// The unit lives in row state when there is a selector, so it survives a breakpoint switch and
	// is the same unit the toggle in the header is talking about.
	const units = group ? UNITS[ group ] ?? UNITS.sizing : [];
	const active = units.length ? ui?.unit ?? units[ 0 ] : unit;
	const ceiling = max ?? MAX_BY_UNIT[ active ] ?? 64;

	return (
		<ResponsiveControl
			label={ label }
			value={ value }
			onChange={ onChange }
			hideBreakpoints={ hideBreakpoints }
			hideLabel={ hideLabel }
		>
			{ ( { value: current, onChange: setValue } ) => (
				<RangeBody
					current={ current }
					setValue={ setValue }
					label={ label }
					unit={ active }
					units={ units }
					onUnitChange={ ( next ) => setUi?.( { unit: next } ) }
					manual={ 'manual' === ui?.mode }
					min={ min }
					max={ ceiling }
					step={ step }
					placeholder={ placeholder }
				/>
			) }
		</ResponsiveControl>
	);
}

export default RangeField;
