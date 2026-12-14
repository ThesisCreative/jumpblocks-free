/**
 * The box-shadow preset grid, and the four numbers behind it. ADR-019 phase 2.
 *
 * ## A preset is a starting point, not a mode
 *
 * Clicking a tile writes its four numbers into the fields, which stay editable. **Editing any number
 * deselects every tile** — because the shadow is no longer that preset, and a tile left highlighted
 * would claim otherwise.
 *
 * That is tracked with an explicit `shadowPreset` attribute cleared on edit, not by comparing the
 * numbers back against the preset table. Comparison looks equivalent and is not: it would re-select
 * a tile the moment a designer happened to type its values back, silently converting their own
 * numbers into a preset they did not choose.
 */

import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * The nine presets, as CSS the tile draws with and numbers the fields receive.
 *
 * Ordered by weight rather than alphabetically, so the grid reads as a scale — which is how a
 * designer picks one. `none` is first because clearing is the most common choice after a mistake.
 */
export const SHADOW_PRESETS = [
	{ name: 'none', label: __( 'None', 'jumpblocks' ), x: '0', y: '0', blur: '0', spread: '0' },
	{ name: 'subtle', label: __( 'Subtle', 'jumpblocks' ), x: '0', y: '1px', blur: '2px', spread: '0' },
	{ name: 'soft', label: __( 'Soft', 'jumpblocks' ), x: '0', y: '2px', blur: '6px', spread: '0' },
	{ name: 'card', label: __( 'Card', 'jumpblocks' ), x: '0', y: '4px', blur: '12px', spread: '0' },
	{ name: 'raised', label: __( 'Raised', 'jumpblocks' ), x: '0', y: '8px', blur: '20px', spread: '0' },
	{ name: 'float', label: __( 'Float', 'jumpblocks' ), x: '0', y: '14px', blur: '32px', spread: '0' },
	{ name: 'deep', label: __( 'Deep', 'jumpblocks' ), x: '0', y: '20px', blur: '44px', spread: '0' },
	{ name: 'ring', label: __( 'Ring', 'jumpblocks' ), x: '0', y: '0', blur: '0', spread: '3px' },
	{ name: 'glow', label: __( 'Glow', 'jumpblocks' ), x: '0', y: '0', blur: '18px', spread: '2px' },
];

/**
 * The preset tiles.
 *
 * @param {Object}   props          Component props.
 * @param {string}   [props.value]  Selected preset name, or '' once a number was edited.
 * @param {Function} props.onChange Receives the chosen preset.
 * @return {Element} The grid.
 */
export function ShadowPresets( { value, onChange } ) {
	return (
		<div
			className="jb-shadows"
			role="radiogroup"
			aria-label={ __( 'Shadow preset', 'jumpblocks' ) }
		>
			{ SHADOW_PRESETS.map( ( preset ) => {
				const selected = preset.name === value;
				const shadow =
					'none' === preset.name
						? 'none'
						: `${ preset.x } ${ preset.y } ${ preset.blur } ${ preset.spread } rgba(20,22,26,.22)`;

				return (
					<button
						key={ preset.name }
						type="button"
						role="radio"
						aria-checked={ selected }
						data-preset={ preset.name }
						className={ selected ? 'jb-shadow is-on' : 'jb-shadow' }
						title={ preset.label }
						onClick={ () => onChange( preset ) }
					>
						{ /*
						 * Each tile draws a chip under its own real shadow, so the grid is a set of
						 * samples rather than nine labels. "Card" and "Raised" differ by an amount
						 * no name conveys.
						 */ }
						<span className="jb-shadow__chip" style={ { boxShadow: shadow } }>
							{ 'none' === preset.name ? (
								<span className="jb-shadow__none" aria-hidden="true" />
							) : null }
						</span>
					</button>
				);
			} ) }
		</div>
	);
}

/**
 * A typed number becomes a length. A bare one is not a shadow.
 *
 * `box-shadow` takes lengths, and a length other than zero **must** carry a unit. So a designer who
 * typed `4` into X stored `4`, the block emitted `--jb-row-shadow-x: 4`, and the composed
 * `box-shadow: 4 5px 10px 0 <color>` was invalid — which in CSS means the whole declaration is
 * dropped, not that one part of it is ignored. The shadow simply did not appear.
 *
 * That is why picking a preset first "fixed" it: every preset stores its numbers with units
 * already, so the composed value parsed. Reported exactly that way — "I have to select one of the
 * preset styles first".
 *
 * Anything already carrying a unit, a `calc()`, or a custom property is passed through untouched;
 * `0` is given `px` too, which is harmless and keeps the stored shape uniform.
 *
 * @param {string} text What the designer typed.
 * @return {string|undefined} The value to store, or undefined for an empty field.
 */
export const shadowLength = ( text ) => {
	const trimmed = String( text ?? '' ).trim();

	if ( '' === trimmed ) {
		return undefined;
	}

	return /^-?(?:\d+\.?\d*|\.\d+)$/.test( trimmed ) ? `${ trimmed }px` : trimmed;
};

/**
 * One cell of the bar.
 *
 * It keeps the text the designer is typing in local state and stores the normalized value
 * alongside, so `4` reaches the block as `4px` **without** the field rewriting itself under the
 * caret — which is what a plain controlled input would do the moment the first digit landed,
 * leaving `4px` in the box and the caret in the middle of it.
 *
 * @param {Object}   props          Component props.
 * @param {string}   props.part     Which of x/y/blur/spread this is.
 * @param {string}   props.label    Visible cap.
 * @param {string}   [props.value]  Stored value.
 * @param {Function} props.onChange Receives the part and its normalized value.
 * @return {Element} The cell.
 */
function ShadowCell( { part, label, value, onChange } ) {
	const [ typing, setTyping ] = useState( null );

	return (
		// eslint-disable-next-line jsx-a11y/label-has-associated-control
		<label className="jb-box__cell">
			<span className="jb-box__cap">{ label }</span>
			<input
				className="jb-box__input"
				type="text"
				inputMode="numeric"
				data-shadow-part={ part }
				value={ typing ?? value ?? '' }
				placeholder="—"
				aria-label={ label }
				onChange={ ( event ) => {
					setTyping( event.target.value );
					onChange( part, shadowLength( event.target.value ) );
				} }
				// Leaving the field hands display back to the stored value, so the unit that was
				// added becomes visible rather than staying a surprise on the next open.
				onBlur={ () => setTyping( null ) }
			/>
		</label>
	);
}

/**
 * The four offsets, as one bar.
 *
 * Built as the box control's grid rather than four stacked sliders: four rows would cost ~190px for
 * values a designer reads together, and the four numbers *are* the shadow.
 *
 * **Editing any cell clears the selected preset.** The shadow is no longer that preset, and a tile
 * left highlighted would say otherwise.
 *
 * @param {Object}   props          Component props.
 * @param {Object}   props.values   `{ x, y, blur, spread }` as strings.
 * @param {Function} props.onChange Receives the changed part and its value.
 * @return {Element} The bar.
 */
export function ShadowNumbers( { values, onChange } ) {
	const cells = [
		{ key: 'x', label: __( 'X', 'jumpblocks' ) },
		{ key: 'y', label: __( 'Y', 'jumpblocks' ) },
		{ key: 'blur', label: __( 'Blur', 'jumpblocks' ) },
		{ key: 'spread', label: __( 'Spread', 'jumpblocks' ) },
	];

	return (
		<div className="jb-box jb-box--shadow">
			{ cells.map( ( cell ) => (
				<ShadowCell
					key={ cell.key }
					part={ cell.key }
					label={ cell.label }
					value={ values[ cell.key ] }
					onChange={ onChange }
				/>
			) ) }
		</div>
	);
}

export default ShadowPresets;
