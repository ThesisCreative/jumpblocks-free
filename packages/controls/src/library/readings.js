/**
 * What a control says its value is, as plain data (no JSX, so the unit tests can import it). Unset is
 * always "Not set", never another value (ADR-103).
 */

import { __ } from '@wordpress/i18n';

const isUnset = ( value ) => undefined === value || null === value || '' === value;

/**
 * Where a step slider stands, and what its heading and `aria-valuetext` say. A value that is not a
 * step (unset, or custom) stands nowhere: `at` is -1.
 *
 * @param {Object} options                Options.
 * @param {Array}  options.steps          `{ value, label, note, heading }`.
 * @param {*}      options.value          Current value.
 * @param {*}      [options.defaultValue] The step an unset value stands at, if any.
 * @param {string} [options.valueText]    A value that is not a step, in full ("131px").
 * @return {{at:number, own:boolean, heading:string, text:string}} The reading; `own` is false when
 *                                                                `at` is only the default step.
 */
export function stepReading( { steps, value, defaultValue, valueText } ) {
	const index = steps.findIndex( ( s ) => s.value === value );
	const own = index >= 0;
	const at = own ? index : steps.findIndex( ( s ) => s.value === defaultValue );
	if ( at < 0 ) {
		const text = valueText ?? ( isUnset( value ) ? __( 'Not set', 'jumpblocks' ) : String( value ) );
		return { at, own, heading: text, text };
	}
	const { label, note, heading } = steps[ at ];
	if ( heading ) {
		return { at, own, heading, text: heading };
	}
	return { at, own, heading: note ? `${ label } · ${ note }` : `${ label }${ /^\d+$/.test( label ) ? ' px' : '' }`, text: label };
}

/**
 * Several parts' values as one: the value they share, or each in order when they differ, so a linked
 * cell over different sides never reads as unset.
 *
 * @param {Array<string|undefined>} texts Each part's value; undefined when unset.
 * @return {string|undefined} The text; undefined when no part is set.
 */
export const sharedText = ( texts ) =>
	texts.every( ( t ) => t === texts[ 0 ] ) ? texts[ 0 ] : texts.map( ( t ) => t ?? __( 'Not set', 'jumpblocks' ) ).join( ', ' );

/**
 * A color's name for its chip's tooltip: a site color's slot name, or the custom value. Read from the
 * stored value, not the picker's list, so a color missing from the list still has its name.
 *
 * @param {string|undefined} value `color.<slug>`, or a CSS color.
 * @return {string} The name.
 */
export const colorName = ( value ) => ( isUnset( value ) ? __( 'Not set', 'jumpblocks' ) : String( value ).replace( /^color\./, '' ) );
