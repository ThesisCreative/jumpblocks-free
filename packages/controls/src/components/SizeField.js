/**
 * A responsive length with a unit — max width, min height, max height.
 *
 * Deliberately **not** token-backed, unlike spacing or type. There is no sizing scale in the token
 * system and there should not be: a max width is a measure decided by the content, not a step on a
 * rhythm. `640px` for a paragraph and `1200px` for a section have nothing in common to scale
 * together, so a `sizing.large` token would be a name pretending to be a system.
 *
 * `maxWidth` matters more than it looks. ADR-009 makes JumpBlocks run on classic themes, which may
 * never have declared `align-wide` and may have no content width at all — so a JumpBlocks block
 * has to own its own measure rather than inherit the theme's layout system. It was already the
 * most-used attribute in the validated corpus (58% of rows); classic-theme support makes it
 * structural rather than a nicety.
 */

import { __ } from '@wordpress/i18n';

import { useState } from '@wordpress/element';

import { UnitField } from '../library/inputs.js';
import { ResponsiveControl } from './ResponsiveControl.js';
import { UNITS } from '../schema/values.js';

/**
 * @param {Object}   props                   Component props.
 * @param {string}   props.label             Control label.
 * @param {*}        props.value             Responsive length.
 * @param {Function} props.onChange          Receives the next value.
 * @param {string}   [props.group]           Unit group from `UNITS`. Defaults to `sizing`.
 * @param {string}   [props.placeholder]     Shown when unset, e.g. "Auto".
 * @param {boolean}  [props.hideBreakpoints] Suppress this control's own switcher.
 * @param {boolean}  [props.hideLabel]       Suppress the visible label.
 * @return {Element} The field.
 */
export function SizeField( {
	label,
	value,
	onChange,
	group = 'sizing',
	placeholder = __( 'Auto', 'jumpblocks' ),
	hideBreakpoints,
	hideLabel,
} ) {
	const units = ( UNITS[ group ] ?? UNITS.sizing ).map( ( unit ) => ( {
		value: unit,
		label: unit,
	} ) );

	return (
		<ResponsiveControl
			label={ label }
			value={ value }
			onChange={ onChange }
			hideBreakpoints={ hideBreakpoints }
			hideLabel={ hideLabel }
		>
			{ ( { value: current, onChange: setValue } ) => (
				// The settings UI Field + unit (grammar §4), Phase 3 2026-11-19; stores the same
				// "640px" string, and empty clears the key rather than writing 0.
				<LengthField label={ label } value={ current } units={ units.map( ( u ) => u.value ) } placeholder={ placeholder } onChange={ setValue } />
			) }
		</ResponsiveControl>
	);
}

export default SizeField;

/**
 * A free length as the library Field + unit. Keeps the unit chosen before a number is typed.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.label       Accessible name.
 * @param {*}        props.value       Stored length.
 * @param {string[]} props.units       Units.
 * @param {string}   props.placeholder Shown when unset.
 * @param {Function} props.onChange    `( length ) => void`.
 * @return {Element} The field.
 */
function LengthField( { label, value, units, placeholder, onChange } ) {
	const m = /^(-?[\d.]+)([a-z%]*)$/i.exec( 'string' === typeof value ? value.trim() : '' );
	const [ pending, setPending ] = useState( units[ 0 ] );
	const n = m ? m[ 1 ] : '';
	const unit = m ? m[ 2 ] || units[ 0 ] : pending;
	return (
		<UnitField
			label={ label }
			value={ n }
			unit={ unit }
			units={ units }
			placeholder={ placeholder }
			onChange={ ( next ) => onChange( '' === next ? undefined : `${ next }${ unit }` ) }
			onUnitChange={ ( next ) => ( n ? onChange( `${ n }${ next }` ) : setPending( next ) ) }
		/>
	);
}
