/**
 * Color, semantic slots first.
 *
 * Slots are the entire default surface: `primary`, not `#1f4ed8`. A site recolors by
 * redefining slots, and content that stored a slot name follows automatically — content that
 * stored a hex does not. The custom picker exists, behind the same disclosure as every other
 * control, and retains the slot it started from.
 *
 * Colors are not responsive in practice, so this control is offered both wrapped and bare.
 */

import { __ } from '@wordpress/i18n';
import { useRef, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';

import { ColorPickerPanel } from './ColorPickerPanel.js';
import { ColorChip } from '../library/inputs.js';
import { colorName } from '../library/readings.js';
import { ColorPicker, Floating } from '../library/popovers.js';
import { ResponsiveControl } from './ResponsiveControl.js';
import { EXTRA_COLORS, SCALES } from '../schema/tokens.js';
import { resolveValue, setCustom, tokenOrigin } from '../schema/values.js';

const SEMANTIC = [ 'base', 'contrast', 'primary', 'secondary', 'accent' ];

/**
 * Slots first, then the neutral ramp — the order a designer reaches for them.
 *
 * @param {Object} themeColors Slug -> hex, from the editor's resolved palette.
 * @return {Array} ColorPalette-shaped options.
 */
export function paletteFrom( themeColors ) {
	// Pro's accents that exist go right after Brand (ADR-109).
	const extras = EXTRA_COLORS.filter( ( slug ) => themeColors?.[ slug ] );
	const slugs = [ ...SCALES.color, ...extras ];
	const order = [ ...SEMANTIC, ...extras ];
	return slugs.map( ( slug ) => ( {
		slug,
		name: slug,
		color: themeColors?.[ slug ] ?? undefined,
	} ) ).sort( ( a, b ) => {
		const ai = order.indexOf( a.slug );
		const bi = order.indexOf( b.slug );
		if ( ai === -1 && bi === -1 ) {
			return 0;
		}
		if ( ai === -1 ) {
			return 1;
		}
		if ( bi === -1 ) {
			return -1;
		}
		return ai - bi;
	} );
}

/**
 * What actually gets stored for a chosen color.
 *
 * The rule that must survive any change to this control: **a palette hit stores the slot name, not
 * its value.** Content holds `color.primary`, so a site that retunes its palette retunes every block
 * that used it (ADR-007). Anything else is a one-off, kept as a custom value that still remembers
 * which slot it started from, so clearing it returns there rather than to nothing.
 *
 * Both the spectrum and the swatch row write through here, which is the point — before, only the
 * swatch row knew the rule, and the spectrum lived inside it.
 *
 * @param {*}      current Current stored value.
 * @param {Array}  palette Palette options.
 * @param {string} next    The chosen color, as CSS.
 * @return {*} The value to store.
 */
function toStoredValue( current, palette, next ) {
	const match = palette.find( ( option ) => option.color === next );
	return match ? `color.${ match.slug }` : setCustom( current, next );
}

export function ColorControl( {
	label = __( 'Color', 'jumpblocks' ),
	value,
	onChange,
	themeColors,
	responsive = false,
	hideBreakpoints,
	// `compact` is accepted for callers; every color is the library chip now.
} ) {
	const palette = paletteFrom( themeColors );

	/**
	 * A compact row: swatch, name, and the palette behind a popover.
	 *
	 * `ColorPalette` rendered inline is roughly 250px tall — a preview area, a swatch grid and a
	 * clear link. Two colors in one panel filled the sidebar and buried everything under them.
	 * A panel usually wants several colors, so the swatch is the control and the grid is one
	 * click away. Same shape the design sidebar uses for the palette itself.
	 *
	 * @param {*}        current  Token-reference value for this color.
	 * @param {Function} setValue Receives the next value.
	 * @return {Element} The row.
	 */
	/*
	 * The settings UI color chip and its one picker (grammar §4, R10), for every block still on this
	 * control (Phase 3, 2026-11-19). The stored value is unchanged: a palette pick stores its slot
	 * name, anything else a custom value that keeps the token it came from.
	 */
	const field = ( current, setValue ) => (
		<LibraryChip label={ label } value={ current } palette={ palette } onChange={ ( next ) => setValue( next ) } />
	);

	// Bare form is already labeled by the row itself, so no BaseControl wrapper is needed —
	// the label prop used to be dropped entirely here, which left two identical unlabeled swatch
	// grids in any panel holding more than one color.
	if ( ! responsive ) {
		return field( value, onChange );
	}

	return (
		<ResponsiveControl
			label={ label }
			value={ value }
			onChange={ onChange }
			hideBreakpoints={ hideBreakpoints }
			// The row's label row names it (grammar §3); a second label above the chip was noise.
			hideLabel
		>
			{ ( { value: current, onChange: setValue } ) => field( current, setValue ) }
		</ResponsiveControl>
	);
}

export default ColorControl;

/**
 * A color chip that opens the settings UI color picker.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.label    Accessible name and picker title.
 * @param {*}        props.value    Stored value.
 * @param {Array}    props.palette  Our palette (`paletteFrom`).
 * @param {Function} props.onChange `( stored ) => void`.
 * @return {Element} The chip.
 */
function LibraryChip( { label, value, palette, onChange } ) {
	const [ open, setOpen ] = useState( false );
	const chip = useRef();
	const host = useSelect( ( select ) => {
		const settings = select( 'core/block-editor' )?.getSettings?.();
		return Array.isArray( settings?.colors ) ? settings.colors : [];
	}, [] );
	const site = palette.filter( ( c ) => c.color ).slice( 0, 10 ).map( ( c ) => ( { slug: c.slug, name: c.name, color: c.color } ) );
	const seen = new Set( site.map( ( c ) => String( c.color ).toLowerCase() ) );
	const theme = host.filter( ( c ) => c.color && ! seen.has( String( c.color ).toLowerCase() ) ).map( ( c ) => ( { slug: `theme-${ c.slug }`, name: c.name, color: c.color } ) );
	const resolved = resolveValue( value );
	const shown = resolved ? resolved.value : undefined;
	const swatch = String( shown ?? '' ).startsWith( 'color.' ) ? site.find( ( c ) => `color.${ c.slug }` === shown )?.color : shown;
	return (
		<>
			<ColorChip label={ label } title={ colorName( shown ) } color={ swatch } open={ open } chipRef={ chip } onClick={ () => setOpen( ! open ) } />
			{ open && (
				<Floating anchor={ chip.current } onClose={ () => setOpen( false ) }>
					<ColorPicker
						title={ label }
						value={ shown }
						siteColors={ site }
						themeColors={ theme }
						onClose={ () => setOpen( false ) }
						onChange={ ( next ) => {
							if ( undefined === next || '' === next ) {
								onChange( undefined );
							} else {
								onChange( String( next ).startsWith( 'color.' ) ? next : setCustom( value, next ) );
							}
						} }
					/>
				</Floating>
			) }
		</>
	);
}

/**
 * The color picker alone, for a trigger that is not a swatch — the gradient bar's stop handles
 * (ADR-106). Same panel and the same storage rule as `ColorControl`: a palette pick stores the slot,
 * anything else is a custom value that remembers where it started.
 *
 * @param {Object}   props             Component props.
 * @param {*}        props.value       Token-reference value.
 * @param {Function} props.onChange    Receives the next value, or undefined when cleared.
 * @param {Object}   props.themeColors Slug -> hex.
 * @param {Function} [props.onDone]    Closes the picker.
 * @return {Element} The panel.
 */
export function ColorPickerFor( { value, onChange, themeColors, onDone } ) {
	const palette = paletteFrom( themeColors );
	const resolved = resolveValue( value );
	const origin = tokenOrigin( value );
	const shown =
		( 'custom' === resolved?.type ? resolved.value : undefined ) ??
		( origin ? palette.find( ( c ) => `color.${ c.slug }` === origin )?.color : undefined );

	return (
		<ColorPickerPanel
			value={ shown }
			palette={ palette }
			onDone={ onDone }
			onPick={ ( next ) => onChange( next ? toStoredValue( value, palette, next ) : undefined ) }
		/>
	);
}
