/**
 * The column count and the column width preset. ADR-019.
 *
 * These two controls sit together and are read together: the stepper says how many, the preset says
 * in what proportion. The preset picker is the most-used control in the Row block, so it is never
 * behind a click — no popover, no "advanced" disclosure.
 *
 * ## Why the tiles draw the real ratio
 *
 * Each tile renders its columns as bars with `flex-grow` set to the width, so a 70/30 tile is
 * visibly 70/30 rather than a label saying so. A designer picking a layout is making a visual
 * decision and should be able to make it visually — this is the one place in the panel where the
 * control can *be* a picture of the result.
 */

import { __, sprintf } from '@wordpress/i18n';
import { Button } from '@wordpress/components';

/**
 * The width presets offered at each column count.
 *
 * Sourced from the design bundle, which took them from the validated Kadence corpus. The sets get
 * shorter as the count rises because the useful asymmetries do: at two columns a designer wants
 * sidebar splits in both directions, at six they want six equal columns.
 *
 * The **first entry of each set is that count's default**, written whenever the count changes.
 *
 * ## They do not need to sum to 100, and the equal ones must not
 *
 * `Styles\Layout` emits each number as an **`fr` unit**, so the grid normalizes them to whatever
 * they total. That freedom was missed when this table was authored as integer percentages summing to
 * 100 — and 100 is not divisible by 3 or 6, so the spare point was parked on a track: the default
 * three-column set was `[ 33, 34, 33 ]` and the six-column set `[ 17, 17, 16, 16, 17, 17 ]`.
 *
 * The tile that looked like equal thirds made the middle column **6.7px wider at a 672px row**, and
 * an image inside it correspondingly taller — measured, and the reason this comment exists. There
 * was no equal-thirds preset in the product at all.
 *
 * Existing content keeps whatever it stored. An explicit width array is a legitimate value a
 * designer may have chosen, and rewriting it silently is the substitution Principle 5 forbids.
 */
export const COLUMN_PRESETS = {
	1: [ [ 100 ] ],
	2: [
		[ 50, 50 ],
		[ 60, 40 ],
		[ 40, 60 ],
		[ 70, 30 ],
		[ 30, 70 ],
		[ 67, 33 ],
	],
	3: [
		[ 33, 33, 33 ],
		[ 50, 25, 25 ],
		[ 25, 25, 50 ],
		[ 25, 50, 25 ],
		[ 40, 30, 30 ],
		[ 30, 30, 40 ],
	],
	4: [
		[ 25, 25, 25, 25 ],
		[ 40, 20, 20, 20 ],
		[ 20, 20, 20, 40 ],
	],
	5: [ [ 20, 20, 20, 20, 20 ] ],
	6: [ [ 17, 17, 17, 17, 17, 17 ] ],
	// ADR-099. Equal only: at seven and eight the useful asymmetries are gone.
	7: [ [ 14, 14, 14, 14, 14, 14, 14 ] ],
	8: [ [ 12, 12, 12, 12, 12, 12, 12, 12 ] ],
};

export const MIN_COLUMNS = 1;
export const MAX_COLUMNS = 8;

/**
 * Under this a desktop track is too narrow to hold a heading and a line of text. Advice, not a limit.
 */
export const NARROW_TRACK = 120;

/**
 * The presets available at a column count.
 *
 * @param {number} columns Column count.
 * @return {number[][]} Width arrays.
 */
export function presetsFor( columns ) {
	return COLUMN_PRESETS[ columns ] ?? COLUMN_PRESETS[ 1 ];
}

/**
 * The default widths for a column count — the first preset of its set.
 *
 * @param {number} columns Column count.
 * @return {number[]} Widths.
 */
export function defaultWidths( columns ) {
	return presetsFor( columns )[ 0 ];
}

/**
 * Do two width arrays describe the same layout?
 *
 * @param {number[]} a First.
 * @param {number[]} b Second.
 * @return {boolean} True when equal.
 */
export function sameWidths( a, b ) {
	return (
		Array.isArray( a ) &&
		Array.isArray( b ) &&
		a.length === b.length &&
		a.every( ( value, index ) => value === b[ index ] )
	);
}

/**
 * `[ ‹ ][ 3 ][ › ]` — the column count.
 *
 * The arrows **disable** at 1 and 8 rather than disappearing. A control that changes shape at its
 * limits makes the limit feel like a malfunction; a grayed arrow says "this is as far as it goes".
 *
 * @param {Object}   props          Component props.
 * @param {number}   props.value    Current count.
 * @param {Function} props.onChange Receives the next count.
 * @return {Element} The stepper.
 */
export function ColumnStepper( { value, onChange } ) {
	const count = Math.max( MIN_COLUMNS, Math.min( MAX_COLUMNS, value || 1 ) );

	return (
		<div className="jb-stepper">
			<Button
				className="jb-stepper__arrow"
				disabled={ count <= MIN_COLUMNS }
				aria-label={ __( 'Fewer columns', 'jumpblocks' ) }
				onClick={ () => onChange( count - 1 ) }
			>
				<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
					<path
						d="M4 8h8"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.4"
						strokeLinecap="round"
					/>
				</svg>
			</Button>

			<span className="jb-stepper__value">{ count }</span>

			<Button
				className="jb-stepper__arrow"
				disabled={ count >= MAX_COLUMNS }
				aria-label={ __( 'More columns', 'jumpblocks' ) }
				onClick={ () => onChange( count + 1 ) }
			>
				<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
					<path
						d="M8 4v8M4 8h8"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.4"
						strokeLinecap="round"
					/>
				</svg>
			</Button>
		</div>
	);
}

/**
 * The width preset tiles.
 *
 * @param {Object}   props          Component props.
 * @param {number}   props.columns  Column count, which selects the preset set.
 * @param {*}        props.value    Current widths.
 * @param {Function} props.onChange Receives the chosen widths.
 * @return {Element} The picker.
 */
/**
 * The six shapes offered on an empty Row, as `[ tracks, widths ]`.
 *
 * Six, not Kadence's twenty: two dense rows of near-identical gray shapes is genuinely hard to read,
 * and the sidebar's picker still holds the full set for anyone who wants 1-4-1.
 *
 * **The single-bar tile is the escape hatch.** There is no separate "start with one column" button —
 * it was the same action twice, forty pixels apart.
 */
export const LAYOUT_CHOICES = [
	[ 100 ],
	[ 50, 50 ],
	[ 67, 33 ],
	[ 33, 33, 33 ],
	[ 25, 50, 25 ],
	[ 25, 25, 25, 25 ],
];

/**
 * One tile: a picture of a column split.
 *
 * @param {Object}   props             Component props.
 * @param {number[]} props.widths      The split.
 * @param {boolean}  props.selected    Draw as chosen.
 * @param {boolean}  [props.showRatio] Print the ratio beneath.
 * @param {Function} props.onClick     Click handler.
 * @return {Element} The tile.
 */
function PresetTile( { widths, selected, showRatio, onClick } ) {
	return (
		<button
			type="button"
			role="radio"
			aria-checked={ selected }
			data-widths={ widths.join( '-' ) }
			className={ selected ? 'jb-preset is-on' : 'jb-preset' }
			title={ sprintf(
				/* translators: %s: a column split such as "50 / 25 / 25". */
				__( '%s columns', 'jumpblocks' ),
				widths.join( ' / ' ),
			) }
			onClick={ onClick }
		>
			<span className="jb-preset__bars">
				{ widths.map( ( width, index ) => (
					<span
						// eslint-disable-next-line react/no-array-index-key
						key={ index }
						className="jb-preset__bar"
						// `flexGrow` rather than a percentage width: the bars divide the tile the
						// way the columns divide the row, so the tile is a picture of the result
						// rather than an approximation of it.
						style={ { flexGrow: width } }
					/>
				) ) }
			</span>
			{ showRatio && (
				// The ratio in mono is what a designer actually wants to know, and it matches the
				// drag readout so both places widths appear speak one language.
				<span className="jb-preset__ratio">{ widths.join( '·' ) }</span>
			) }
		</button>
	);
}

/**
 * The width preset tiles.
 *
 * **One component at two sizes** — this and the empty-Row chooser are the same shapes in two places,
 * and two lists that can drift apart is the failure mode here.
 *
 * @param {Object}   props           Component props.
 * @param {number}   [props.columns] Track count, which selects the preset set.
 * @param {*}        props.value     Current widths.
 * @param {Function} props.onChange  Receives the chosen widths.
 * @param {string}   [props.variant] `panel` (two-up, ratios) or `chooser` (three-up, no ratios).
 * @return {Element} The picker.
 */
export function ColumnPresets( { columns, value, onChange, variant = 'panel' } ) {
	const chooser = 'chooser' === variant;
	const presets = chooser ? LAYOUT_CHOICES : presetsFor( columns );
	const known = presets.some( ( widths ) => sameWidths( widths, value ) );

	return (
		<div
			className={ chooser ? 'jb-presets is-chooser' : 'jb-presets' }
			role="radiogroup"
			aria-label={ __( 'Column layout', 'jumpblocks' ) }
		>
			{ presets.map( ( widths ) => (
				<PresetTile
					key={ widths.join( '-' ) }
					widths={ widths }
					selected={ sameWidths( widths, value ) }
					showRatio={ ! chooser }
					onClick={ () => onChange( widths ) }
				/>
			) ) }

			{ /*
			 * Dragging on the canvas produces widths no preset matches, and without this every tile
			 * simply went unselected with no explanation. The tile names the state and says where it
			 * came from.
			 */ }
			{ ! chooser && ! known && Array.isArray( value ) && (
				<span className="jb-preset is-custom" aria-current="true">
					<span className="jb-preset__custom-name">{ __( 'Custom', 'jumpblocks' ) }</span>
					<span className="jb-preset__ratio">{ value.join( '·' ) }</span>
				</span>
			) }
		</div>
	);
}

export default ColumnPresets;
