/**
 * The size a new table starts at. ADR-039.
 *
 * Core's table block asks the same question, and asking it is right: a table has no sensible default
 * size the way a paragraph has a default of "empty". Guessing 3×3 and making everyone correct it is
 * worse than one form with two numbers in it.
 *
 * Kept deliberately small. The Tabs+ chooser earns a full-width panel because it is asking about
 * *appearance* and shows four pictures; this is asking for two numbers, and a picture of a grid
 * would tell nobody anything they did not already know.
 */

import { __ } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import { useState } from '@wordpress/element';

import { NumberControl, NEXT_CONTROL_PROPS, NEXT_SIZE_PROPS } from '@jumpblocks/controls';

import { blankGrid } from './grid.js';

/**
 * @param {Object}   props          Component props.
 * @param {Function} props.onCreate Receives the new `rows` grid.
 * @return {Element} The setup form.
 */
export function Setup( { onCreate } ) {
	const [ columns, setColumns ] = useState( 3 );
	const [ rows, setRows ] = useState( 3 );

	/**
	 * Clamped on the way in rather than on the way out.
	 *
	 * A `NumberControl` can be cleared to an empty string and typed into freely, so the value
	 * reaching `blankGrid` may be `''`, `0` or `400`. The upper bound is not a technical limit — it
	 * is the point past which someone has pasted data rather than built a table, and paste already
	 * grows the grid to fit.
	 *
	 * @param {*} value Raw control value.
	 * @return {number} A usable count.
	 */
	const count = ( value ) => Math.max( 1, Math.min( 50, parseInt( value, 10 ) || 1 ) );

	return (
		<div className="jb-table__setup">
			<span className="jb-table__setup-title">{ __( 'New table', 'jumpblocks' ) }</span>

			<div className="jb-table__setup-fields">
				<NumberControl
					label={ __( 'Columns', 'jumpblocks' ) }
					value={ columns }
					min={ 1 }
					max={ 50 }
					onChange={ setColumns }
					{ ...NEXT_CONTROL_PROPS }
					{ ...NEXT_SIZE_PROPS }
				/>
				<NumberControl
					label={ __( 'Rows', 'jumpblocks' ) }
					value={ rows }
					min={ 1 }
					max={ 50 }
					onChange={ setRows }
					{ ...NEXT_CONTROL_PROPS }
					{ ...NEXT_SIZE_PROPS }
				/>
				<Button
					variant="primary"
					onClick={ () => onCreate( blankGrid( count( rows ), count( columns ) ) ) }
				>
					{ __( 'Create', 'jumpblocks' ) }
				</Button>
			</div>

			{ /*
			   * Said out loud, because it is the feature people do not think to try and the one that
			   * decides whether the block gets used twice.
			   */ }
			<span className="jb-table__setup-note">
				{ __( 'Or paste a table from a spreadsheet once it exists.', 'jumpblocks' ) }
			</span>
		</div>
	);
}

export default Setup;
