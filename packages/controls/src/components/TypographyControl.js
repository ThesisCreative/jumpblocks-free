/**
 * Typography: size on the type scale, plus family, weight, line height, letter spacing and case.
 *
 * Font size is the responsive axis. The rest are not wrapped in a responsive envelope — a
 * heading does not change typeface on a phone, and offering it would be a control nobody wants
 * standing in the way of the one they do.
 *
 * **Each field is exported on its own as well as composed.** The inspector shell draws one cascade
 * dot per control (spec §B.6.4), and a dot is only meaningful if it maps to a single attribute —
 * one dot covering all six typography properties could not answer "is the line height set?". So a
 * block using the shell lists the fields individually as descriptors, while `TypographyControl`
 * keeps composing them for the simpler blocks that want the whole group in one go. Same
 * components either way, so the option lists cannot drift apart.
 *
 * Fields take `hideLabel` because the shell's `ControlRow` already draws one; rendering a second
 * would be duplication in a 280px sidebar.
 */

import { __, sprintf } from '@wordpress/i18n';
import { useMemo, useState } from '@wordpress/element';
import { SelectControl, ToggleControl } from '@wordpress/components';
import {
	formatCapitalize,
	formatItalic,
	formatLowercase,
	formatStrikethrough,
	formatUnderline,
	formatUppercase,
} from '@wordpress/icons';

import {
	UnitControl,
	ToggleGroupControl,
	ToggleGroupControlOption,
	ToggleGroupControlOptionIcon,
	NEXT_CONTROL_PROPS,
	NEXT_SIZE_PROPS,
} from './wp.js';
import { SlideNumber, splitNumber } from './SlideNumber.js';

import { ResponsiveControl } from './ResponsiveControl.js';
import { TokenControl } from './TokenControl.js';
import { FontPicker } from './FontPicker.js';
import { tokenIdsFor } from '../schema/tokens.js';
import { fluidClamp, isFluid } from '../schema/fluid.js';

const WEIGHTS = [ '300', '400', '500', '600', '650', '700', '800' ];

/**
 * Shared label handling: the shell draws its own, standalone use draws one here.
 *
 * @param {string}  label     Field label.
 * @param {boolean} hideLabel Suppress the visible label.
 * @return {Object} Props for a `@wordpress/components` control.
 */
const labelProps = ( label, hideLabel ) =>
	hideLabel ? { label, hideLabelFromVision: true } : { label };

/**
 * Font size — the one responsive typography axis.
 *
 * @param {Object}   props                   Component props.
 * @param {*}        props.value             Responsive token value.
 * @param {Function} props.onChange          Receives the next value.
 * @param {boolean}  [props.hideBreakpoints] Hide the per-control breakpoint row.
 * @param {boolean}  [props.hideLabel]       Suppress the visible label.
 * @return {Element} The field.
 */
export function FontSizeField( { value, onChange, hideBreakpoints, hideLabel } ) {
	return (
		<ResponsiveControl
			label={ __( 'Size', 'jumpblocks' ) }
			value={ value }
			onChange={ onChange }
			hideBreakpoints={ hideBreakpoints }
			hideLabel={ hideLabel }
		>
			{ ( { value: current, onChange: setValue } ) => (
				<FluidOrStep value={ current } onChange={ setValue } />
			) }
		</ResponsiveControl>
	);
}

/** Units a fluid size accepts — the two `fluidClamp()` can convert. */
const FLUID_UNITS = [
	{ value: 'px', label: 'px', default: 16 },
	{ value: 'rem', label: 'rem', default: 1 },
];

/**
 * The fluid half of a value, wherever it sits: bare `{ min, max }` (the design document's plain
 * shape) or the `custom` of a `{ token, custom }` envelope (a block attribute).
 *
 * @param {*} value Stored value.
 * @return {Object|undefined} `{ min, max }`.
 */
function fluidOf( value ) {
	if ( isFluid( value ) ) {
		return value;
	}
	return isFluid( value?.custom ) ? value.custom : undefined;
}

/**
 * A scale step or a custom size, or — behind a toggle — a fluid size. ADR-098.
 *
 * Fluid is `{ min, max }`, stored in the envelope's `custom` so the token it was moved from is kept
 * (Locked Decision 5). JumpBlocks turns it into `clamp()` over the type scale's 320–1400px range, the
 * same way the steps beside it scale. Turning fluid off restores the token.
 *
 * @param {Object}   props          Component props.
 * @param {*}        props.value    Value at this breakpoint.
 * @param {Function} props.onChange Receives the next value.
 * @return {Element} The control.
 */
function FluidOrStep( { value, onChange } ) {
	const stored = fluidOf( value );
	const [ fluid, setFluid ] = useState( !! stored );
	const [ draft, setDraft ] = useState( stored ?? { min: '', max: '' } );
	const token = typeof value === 'string' ? value : value?.token;

	// A bare number is px: the unit control reports `36` until a unit is picked, and px is what
	// designers type (attributes.md §3.2's default).
	const withUnit = ( length ) =>
		/^(\d+(\.\d+)?|\.\d+)$/.test( String( length ).trim() ) ? `${ String( length ).trim() }px` : length;

	const write = ( raw ) => {
		const next = { min: withUnit( raw.min ), max: withUnit( raw.max ) };
		setDraft( raw );
		// Stored only once both ends make a valid pair; until then the draft lives in the control,
		// so a half-typed size never reaches the page as nothing.
		if ( fluidClamp( next ) ) {
			onChange( token ? { token, custom: next } : { custom: next } );
		}
	};

	return (
		<div className="jb-font-size">
			{ fluid ? (
				<div className="jb-font-size__fluid">
					<UnitControl
						label={ __( 'Min', 'jumpblocks' ) }
						value={ draft.min }
						units={ FLUID_UNITS }
						onChange={ ( min ) => write( { ...draft, min: min ?? '' } ) }
						{ ...NEXT_SIZE_PROPS }
					/>
					<UnitControl
						label={ __( 'Max', 'jumpblocks' ) }
						value={ draft.max }
						units={ FLUID_UNITS }
						onChange={ ( max ) => write( { ...draft, max: max ?? '' } ) }
						{ ...NEXT_SIZE_PROPS }
					/>
				</div>
			) : (
				<TokenControl
					group="font-size"
					unitGroup="font-size"
					value={ value }
					onChange={ onChange }
					segmented
				/>
			) }
			<ToggleControl
				label={ __( 'Fluid size', 'jumpblocks' ) }
				help={
					fluid
						? __( 'Scales from Min on a 320px screen to Max at 1400px, like the size steps.', 'jumpblocks' )
						: undefined
				}
				checked={ fluid }
				onChange={ ( next ) => {
					setFluid( next );
					if ( ! next ) {
						onChange( token );
					}
				} }
				{ ...NEXT_CONTROL_PROPS }
			/>
		</div>
	);
}

/**
 * @param {Object}   props             Component props.
 * @param {*}        props.value       Token id, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function FontFamilyField( { value, onChange, hideLabel } ) {
	/*
	 * The site's tokens first, then every font.
	 *
	 * Picking a token means *follow the site* — change the body font in the Styles hub and this
	 * block changes with it. Picking a font by name means *this block, this font*, and it stores the
	 * finished CSS stack rather than a slug: a block attribute has to render with no database
	 * lookup, because `render.php` and `edit()` both turn attributes into CSS with zero I/O
	 * (ADR-045).
	 *
	 * Exactly the shape a color takes — `color.primary` to follow the site, `#ff0000` to not.
	 */
	const tokens = useMemo(
		() => [
			{ value: '', label: __( '— Inherit —', 'jumpblocks' ) },
			...tokenIdsFor( 'font-family' ).map( ( id ) => ( {
				value: id,
				label: sprintf(
					/* translators: %s: token name, e.g. "body". */
					__( 'Site %s font', 'jumpblocks' ),
					id.slice( 'font-family.'.length ),
				),
			} ) ),
		],
		[],
	);

	return (
		<FontPicker
			value={ value ?? '' }
			label={ __( 'Family', 'jumpblocks' ) }
			hideLabel={ hideLabel }
			extra={ tokens }
			onChange={ ( next ) => {
				if ( ! next || '' === next.slug ) {
					onChange( undefined );
					return;
				}
				// A token entry carries no stack; a font carries one and the stack is what is stored.
				onChange( next.stack ?? next.slug );
			} }
		/>
	);
}

/**
 * @param {Object}   props             Component props.
 * @param {*}        props.value       Weight, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function FontWeightField( { value, onChange, hideLabel } ) {
	return (
		<SelectControl
			{ ...labelProps( __( 'Weight', 'jumpblocks' ), hideLabel ) }
			value={ value ?? '' }
			options={ [
				{ label: __( '— Inherit —', 'jumpblocks' ), value: '' },
				...WEIGHTS.map( ( w ) => ( { label: w, value: w } ) ),
			] }
			onChange={ ( next ) => onChange( next === '' ? undefined : next ) }
			{ ...NEXT_CONTROL_PROPS }
		/>
	);
}

/**
 * @param {Object}   props             Component props.
 * @param {*}        props.value       Unitless ratio, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function LineHeightField( { value, onChange, hideLabel } ) {
	// A ratio, never a length: unitless line height scales with the font size, which is why it is
	// stored that way (2026-11-16 kept it so). The slider covers 0.8–3; typing goes past either end.
	return (
		<SlideNumber
			label={ __( 'Line height', 'jumpblocks' ) }
			hideLabel={ hideLabel }
			value={ value }
			ranges={ LINE_HEIGHT_RANGES }
			onChange={ ( next ) => onChange( null === next?.number || ! next ? undefined : next.number ) }
		/>
	);
}

/** Slider ranges for line height: unitless only. */
const LINE_HEIGHT_RANGES = { '': { min: 0.8, max: 3, step: 0.05 } };

/** Slider ranges for letter spacing, per unit. Negative on purpose: tight display type is common. */
const LETTER_SPACING_RANGES = {
	em: { min: -0.1, max: 0.5, step: 0.01 },
	px: { min: -5, max: 20, step: 0.5 },
	rem: { min: -0.1, max: 0.5, step: 0.01 },
};

/**
 * @param {Object}   props             Component props.
 * @param {*}        props.value       Length with unit, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function LetterSpacingField( { value, onChange, hideLabel } ) {
	const stored = splitNumber( value, 'em' );
	// The unit picked before any number is set has nowhere to be stored, so it is held here.
	const [ pending, setPending ] = useState( null );
	const unit = null === stored.number && pending ? pending : stored.unit;
	return (
		<SlideNumber
			label={ __( 'Letter spacing', 'jumpblocks' ) }
			hideLabel={ hideLabel }
			value={ value }
			unit={ LETTER_SPACING_RANGES[ unit ] ? unit : 'em' }
			ranges={ LETTER_SPACING_RANGES }
			onChange={ ( next ) => {
				if ( ! next ) {
					onChange( undefined );
					return;
				}
				setPending( next.unit );
				// Stored with its unit because it is a length, unlike line height.
				onChange( null === next.number ? undefined : `${ next.number }${ next.unit }` );
			} }
		/>
	);
}

/**
 * One pick-one track for the three type toggles below (UI spec R1), the same icons and order Text+
 * has always shown (release audit 2026-11-16: Tabs, Table, Posts and Accordion drew dropdowns here).
 * Clicking the selected option clears it — the "Default" the dropdowns used to offer.
 *
 * @param {Object}   props           Component props.
 * @param {string}   props.label     Accessible name.
 * @param {boolean}  props.hideLabel Suppress the visible label.
 * @param {*}        props.value     Current value, or undefined.
 * @param {Function} props.onChange  Receives the next value, or undefined.
 * @param {Object[]} props.options   `{ value, label, icon?, text? }`.
 * @return {Element} The track.
 */
function IconTrack( { label, hideLabel, value, onChange, options } ) {
	return (
		<ToggleGroupControl
			{ ...labelProps( label, hideLabel ) }
			isBlock
			isDeselectable
			value={ value ?? undefined }
			onChange={ ( next ) => onChange( next || undefined ) }
			{ ...NEXT_CONTROL_PROPS }
		>
			{ options.map( ( option ) =>
				option.icon ? (
					<ToggleGroupControlOptionIcon key={ option.value } value={ option.value } icon={ option.icon } label={ option.label } />
				) : (
					<ToggleGroupControlOption key={ option.value } value={ option.value } label={ option.text ?? option.label } aria-label={ option.label } />
				),
			) }
		</ToggleGroupControl>
	);
}

/**
 * @param {Object}   props             Component props.
 * @param {*}        props.value       `text-transform` keyword, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function LetterCaseField( { value, onChange, hideLabel } ) {
	return (
		<IconTrack
			label={ __( 'Letter case', 'jumpblocks' ) }
			hideLabel={ hideLabel }
			value={ value }
			onChange={ onChange }
			options={ [
				{ value: 'uppercase', label: __( 'Uppercase', 'jumpblocks' ), icon: formatUppercase },
				{ value: 'lowercase', label: __( 'Lowercase', 'jumpblocks' ), icon: formatLowercase },
				{ value: 'capitalize', label: __( 'Capitalize', 'jumpblocks' ), icon: formatCapitalize },
			] }
		/>
	);
}

/**
 * Italic. Kadence exposes no font-style control at all; it is one line and routinely needed.
 *
 * @param {Object}   props             Component props.
 * @param {*}        props.value       `font-style` keyword, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function FontStyleField( { value, onChange, hideLabel } ) {
	return (
		<IconTrack
			label={ __( 'Style', 'jumpblocks' ) }
			hideLabel={ hideLabel }
			value={ value }
			onChange={ onChange }
			options={ [
				{ value: 'normal', label: __( 'Normal', 'jumpblocks' ), text: 'A' },
				{ value: 'italic', label: __( 'Italic', 'jumpblocks' ), icon: formatItalic },
			] }
		/>
	);
}

/**
 * @param {Object}   props             Component props.
 * @param {*}        props.value       `text-decoration` keyword, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function TextDecorationField( { value, onChange, hideLabel } ) {
	return (
		<IconTrack
			label={ __( 'Decoration', 'jumpblocks' ) }
			hideLabel={ hideLabel }
			value={ value }
			onChange={ onChange }
			options={ [
				{ value: 'none', label: __( 'None', 'jumpblocks' ), text: '⊘' },
				{ value: 'underline', label: __( 'Underline', 'jumpblocks' ), icon: formatUnderline },
				{ value: 'line-through', label: __( 'Line through', 'jumpblocks' ), icon: formatStrikethrough },
			] }
		/>
	);
}
