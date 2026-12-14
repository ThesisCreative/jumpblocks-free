/**
 * One panel for picking a color: spectrum, then swatches. Never two.
 *
 * ## Why this is a component rather than a pattern to copy
 *
 * `ColorPalette` carries its own "Custom color" disclosure, and that disclosure opens a **second**
 * popover for the spectrum. So a control that drops `ColorPalette` into a dropdown gives a designer
 * two modals to reach a one-off color, with the second one landing somewhere the first was not.
 *
 * `ColorControl` fixed that for itself by putting `ColorPicker` above the palette and passing
 * `disableCustomColors` to stop the palette offering its own second way in. The fix was written as
 * JSX inside that one component, so `BorderControl` and the carousel's slide color — both written
 * later, both dropping in a bare `ColorPalette` — kept the two-step. `BorderControl` even wrapped
 * itself in `jb-color-control__palette`, the class `ColorControl` uses, which is a fair description
 * of the problem: it looked like the fixed shape without being it.
 *
 * A shape that has to be re-derived at each call site is one that will be got wrong at the next one.
 * So this is the shape, in one place, and `border-color-one-step.spec.js` asserts every color
 * surface in the product opens exactly one panel.
 *
 * ## What the caller still owns
 *
 * Storage. `onPick` receives a plain CSS color string, or `undefined` when the designer clears it,
 * and the caller decides what that means — a slot reference, an envelope keeping the slot it started
 * from, or a bare hex. That is the one thing that genuinely differs between these controls, and it
 * is the one thing left to them.
 */

import { Button, ColorPalette, ColorPicker } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';

import { SIDEBAR_COLOR_PROPS } from './wp.js';

/**
 * Spectrum and swatches in a single panel.
 *
 * @param {Object}   props               Props.
 * @param {string}   [props.value]       The color currently shown, as a CSS color string.
 * @param {Array}    props.palette       `ColorPalette`-shaped options.
 * @param {Function} props.onPick        Receives the next color string, or `undefined` when cleared.
 * @param {Function} [props.onDone]      Closes the popover; draws the Done button (ADR-104).
 * @param {boolean}  [props.enableAlpha] Offer the alpha slider. Default true.
 * @param {boolean}  [props.clearable]   Offer the Clear link. Default true.
 * @return {Element} The panel.
 */
export function ColorPickerPanel( {
	value,
	palette,
	onPick,
	onDone,
	enableAlpha = true,
	clearable = true,
} ) {
	/*
	 * The host theme's palette, offered beside ours and labeled as the theme's (ADR-010, ADR-104).
	 * Read from the block editor's settings, which exist in the editor and in the hub alike; absent
	 * anywhere else, so the section simply does not appear.
	 */
	const themeColors = useSelect( ( select ) => {
		const settings = select( 'core/block-editor' )?.getSettings?.();
		return Array.isArray( settings?.colors ) ? settings.colors : [];
	}, [] );

	const ours = Array.isArray( palette ) ? palette : [];
	const oursHex = new Set( ours.map( ( c ) => String( c.color ).toLowerCase() ) );
	const theirs = themeColors.filter( ( c ) => ! oursHex.has( String( c.color ).toLowerCase() ) );

	const colors = theirs.length
		? [
			{ name: __( 'JumpBlocks', 'jumpblocks' ), colors: ours },
			{ name: __( 'Theme colors · from your theme', 'jumpblocks' ), colors: theirs },
		]
		: ours;

	return (
		<div className="jb-color-control__palette jb-color-picker-panel">
			<ColorPicker
				color={ value ?? undefined }
				enableAlpha={ enableAlpha }
				onChange={ ( next ) => onPick( next ) }
			/>

			<ColorPalette
				value={ value }
				colors={ colors }
				onChange={ ( next ) => onPick( next || undefined ) }
				/*
				 * Swatches only. The spectrum above is the custom path, and a second one behind a
				 * disclosure is the whole defect this component exists to remove.
				 */
				disableCustomColors
				// Clear lives in the footer instead (ADR-104), beside Done.
				clearable={ false }
				{ ...SIDEBAR_COLOR_PROPS }
			/>

			{ ( clearable || onDone ) && (
				<div className="jb-color-picker-panel__footer">
					{ clearable && (
						<Button
							variant="tertiary"
							size="small"
							isDestructive
							disabled={ ! value }
							onClick={ () => onPick( undefined ) }
						>
							{ __( 'Clear', 'jumpblocks' ) }
						</Button>
					) }
					{ onDone && (
						<Button variant="secondary" size="small" onClick={ onDone }>
							{ __( 'Done', 'jumpblocks' ) }
						</Button>
					) }
				</div>
			) }
		</div>
	);
}

export default ColorPickerPanel;
