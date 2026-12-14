/**
 * Border: radius on the radius scale, plus width, style, and color.
 *
 * Radius is the responsive axis — large radii routinely need reducing on small screens. Width
 * and style are not, on the same reasoning as font family in TypographyControl.
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Dropdown, SelectControl } from '@wordpress/components';

import { UnitControl, NEXT_CONTROL_PROPS, NEXT_SIZE_PROPS } from './wp.js';

import { ResponsiveControl } from './ResponsiveControl.js';
import { TokenControl } from './TokenControl.js';
import { ColorControl, paletteFrom } from './ColorControl.js';
import { ColorPickerPanel } from './ColorPickerPanel.js';

import { DEFAULT_UNIT, parseCustom, setCustom, tokenOrigin } from '../schema/values.js';

const STYLES = [ 'none', 'solid', 'dashed', 'dotted', 'double' ];

/**
 * Border width — one value for all four sides.
 *
 * **Named without a side on purpose.** It maps to the `border-width` shorthand, so it genuinely
 * does apply to all four, and the name says exactly that. Per-side widths would be additive later
 * (`borderBlockStartWidth` and friends, fanned out by a migration the way the radius corners were
 * on 2026-07-31) — not a rename, because this name is already true. That is the lesson from the
 * two attributes that described one side while setting four.
 *
 * @param {Object}   props             Component props.
 * @param {*}        props.value       Length with unit, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function BorderWidthField( { value, onChange, hideLabel } ) {
	return (
		<UnitControl
			label={ __( 'Width', 'jumpblocks' ) }
			hideLabelFromVision={ hideLabel }
			value={ value ?? '' }
			units={ [
				{ value: 'px', label: 'px' },
				{ value: 'rem', label: 'rem' },
			] }
			onChange={ ( next ) => onChange( next === '' || next === null ? undefined : next ) }
			{ ...NEXT_SIZE_PROPS }
		/>
	);
}

/**
 * @param {Object}   props             Component props.
 * @param {*}        props.value       `border-style` keyword, or undefined.
 * @param {Function} props.onChange    Receives the next value.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @return {Element} The field.
 */
export function BorderStyleField( { value, onChange, hideLabel } ) {
	return (
		<SelectControl
			label={ __( 'Style', 'jumpblocks' ) }
			hideLabelFromVision={ hideLabel }
			value={ value ?? '' }
			options={ [
				{ label: __( '— Inherit —', 'jumpblocks' ), value: '' },
				...STYLES.map( ( style ) => ( { label: style, value: style } ) ),
			] }
			onChange={ ( next ) => onChange( next === '' ? undefined : next ) }
			{ ...NEXT_CONTROL_PROPS }
		/>
	);
}

export function BorderControl( { value = {}, onChange, themeColors } ) {
	const set = ( key ) => ( next ) => onChange( { ...value, [ key ]: next } );

	return (
		<>
			<ResponsiveControl
				label={ __( 'Corner radius', 'jumpblocks' ) }
				value={ value.radius }
				onChange={ set( 'radius' ) }
			>
				{ ( { value: current, onChange: setValue } ) => (
					<TokenControl
						group="radius"
						unitGroup="radius"
						value={ current }
						onChange={ setValue }
					/>
				) }
			</ResponsiveControl>

			<BorderWidthField value={ value.width } onChange={ set( 'width' ) } />

			<BorderStyleField value={ value.style } onChange={ set( 'style' ) } />

			<ColorControl
				label={ __( 'Border color', 'jumpblocks' ) }
				value={ value.color }
				onChange={ set( 'color' ) }
				themeColors={ themeColors }
			/>
		</>
	);
}

/**
 * The border bar — color · style · width · unit in one 32px row.
 *
 * A border is **one** CSS shorthand, so it gets **one** row: one label, one cascade dot, one reset.
 * It was three stacked controls — "Border width", "Border style", "Border color" — which cost about
 * 150px of panel, said the word "border" three times, and gave one shorthand three cascade dots
 * that could disagree with each other. Nothing about that layout said the three belonged together.
 *
 * Structure is the same principle as the box control: the container owns the border, background,
 * radius and `overflow`; each segment owns only a right divider; the select and input own nothing.
 * The grid is fixed rather than flexible — `32px 1fr 38px 34px` — so the width and unit cells stay
 * put whatever the style name is, and only the style segment takes the slack.
 *
 * **No part labels.** A color dot, a style name, a number and a unit explain themselves; a caption
 * row under the bar would put the panel back where it started. **No unit button in the header**
 * either: the bar ends in a unit cell, and two controls for one value a hundred pixels apart is
 * worse than one.
 *
 * ## What this deliberately does not have
 *
 * The bundle includes a link/unlink toggle for per-side borders. There is none here, and there still
 * should not be: per-side landed on 2026-09-24 (`borderBlockStartWidth` and friends, fanned out by a
 * migration the way the radius corners were), and the toggle arrived with it — in `BoxTools`, where
 * padding and radius already keep theirs, rather than as a second one inside this row.
 *
 * So this bar is the **linked** half of `shared/sections/perSideBorder.js`: one width, one style, one
 * color. Unlinked, that section draws a `BoxSpacingControl` instead and this component is not
 * rendered at all. Two blocks still use it directly — the Header's bottom rule and the Button — where
 * the border genuinely has one side and a link toggle would change nothing.
 */

/**
 * Border styles, in the order a designer reaches for them.
 *
 * `none` is last because it is the destructive one, and an unset border already renders nothing —
 * `none` is for *overriding* an inherited border, which is a rarer intent than picking a line.
 */
const BAR_STYLES = [ 'solid', 'dashed', 'dotted', 'double', 'none' ];

const BORDER_UNITS = [ 'px', 'em', 'rem', '%' ];

/**
 * One bar. Color, style, width and unit as four segments of a single control.
 *
 * @param {Object}   props               Component props.
 * @param {string}   props.label         Control label, for accessible names only — the row draws it.
 * @param {Object}   props.values        `{ width, style, color }` resolved at the active breakpoint.
 * @param {Function} props.onChange      Receives `( part, nextValue )` where part is width|style|color.
 * @param {Object}   [props.themeColors] Slug -> hex, for the palette.
 * @param {boolean}  [props.pxOnly]      Width is always px (ADR-108): the unit is shown, not offered.
 * @return {Element} The bar.
 */
export function BorderBar( { label, values, onChange, themeColors, pxOnly = false } ) {
	const [ unitOpen, setUnitOpen ] = useState( false );
	const rootRef = useRef( null );

	const palette = paletteFrom( themeColors );

	const style = values.style ?? '';
	const isNone = 'none' === style;

	const parsed = parseCustom(
		values.width && 'object' === typeof values.width ? values.width.custom : values.width,
	);
	const unit = pxOnly ? 'px' : parsed?.unit ?? DEFAULT_UNIT;

	const colorOrigin = tokenOrigin( values.color );
	const colorCustom =
		values.color && 'object' === typeof values.color ? values.color.custom : undefined;
	const shownColor =
		colorCustom ?? palette.find( ( c ) => `color.${ c.slug }` === colorOrigin )?.color;

	// Close the unit menu on outside click or Escape.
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

	/**
	 * Write a width, keeping the number and the unit as one string.
	 *
	 * Changing the unit never converts the number: `2px` becomes `2em`, not `0.125em`. A converted
	 * figure would be a computed stored value (attributes.md §6) and would silently change the
	 * design.
	 *
	 * @param {string} number Numeric part, or '' to clear.
	 * @param {string} next   Unit.
	 */
	const writeWidth = ( number, next ) => {
		const trimmed = String( number ).trim();
		onChange(
			'width',
			'' === trimmed ? undefined : setCustom( values.width, `${ trimmed }${ next }` ),
		);
	};

	return (
		<div
			className={ [
				'jb-border',
				isNone ? 'is-none' : '',
				unitOpen ? 'is-menu-open' : '',
				pxOnly ? 'is-px' : '',
			]
				.filter( Boolean )
				.join( ' ' ) }
			ref={ rootRef }
		>
			{ /*
			 * `Dropdown` renders its toggle inside a wrapper div, so *that* div is the grid child,
			 * not the button. Without a class on it the first segment was an unstyled wrapper with
			 * the real swatch floating inside — no divider, no full height.
			 */ }
			<Dropdown
				className="jb-border__color"
				popoverProps={ { placement: 'left-start' } }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<button
						type="button"
						className="jb-border__swatch"
						aria-expanded={ isOpen }
						aria-label={ sprintf(
							/* translators: %s: control label, e.g. Border. */
							__( '%s color', 'jumpblocks' ),
							label,
						) }
						onClick={ onToggle }
					>
						{ /*
						 * A 14px dot, never a full-bleed fill: the cell has to read as *empty* when
						 * no color is set, and a white fill and an unset cell are the same pixels.
						 * The inset ring keeps pale colors visible against the track.
						 */ }
						<span
							className={ shownColor ? 'jb-border__dot' : 'jb-border__dot is-unset' }
							style={ shownColor ? { background: shownColor } : undefined }
						/>
					</button>
				) }
				renderContent={ () => (
					/*
					 * One panel, not two. This used to be a bare `ColorPalette`, whose own "Custom
					 * color" disclosure opened a *second* popover for the spectrum — so a one-off
					 * border color took two modals, the second of them somewhere the first was not.
					 * Reported from the editor, and the same defect `ColorControl` had already
					 * fixed for itself, which is why the shape now lives in one component.
					 */
					<ColorPickerPanel
						value={ shownColor }
						palette={ palette }
						onPick={ ( next ) => {
							if ( ! next ) {
								onChange( 'color', undefined );
								return;
							}
							const match = palette.find( ( c ) => c.color === next );
							// A palette hit stores the slot name; anything else is a custom
							// value that keeps whichever slot it started from.
							onChange(
								'color',
								match ? `color.${ match.slug }` : setCustom( values.color, next ),
							);
						} }
					/>
				) }
			/>

			{ /* eslint-disable-next-line jsx-a11y/no-onchange */ }
			<select
				className={ style ? 'jb-border__style' : 'jb-border__style is-inherited' }
				value={ style }
				aria-label={ sprintf(
					/* translators: %s: control label, e.g. Border. */
					__( '%s style', 'jumpblocks' ),
					label,
				) }
				onChange={ ( event ) =>
					onChange( 'style', '' === event.target.value ? undefined : event.target.value )
				}
			>
				<option value="">{ __( 'Inherit', 'jumpblocks' ) }</option>
				{ BAR_STYLES.map( ( name ) => (
					<option key={ name } value={ name }>
						{ name }
					</option>
				) ) }
			</select>

			<input
				type="text"
				inputMode="numeric"
				className="jb-border__width"
				value={ parsed ? parsed.number : '' }
				placeholder="—"
				aria-label={ sprintf(
					/* translators: %s: control label, e.g. Border. */
					__( '%s width', 'jumpblocks' ),
					label,
				) }
				onChange={ ( event ) => writeWidth( event.target.value, unit ) }
			/>

			{ /* The only unit control. There is deliberately no second one in the row header. */ }
			{ pxOnly ? (
				<span className="jb-border__unit is-static">PX</span>
			) : (
				<button
					type="button"
					className="jb-border__unit"
					aria-haspopup="listbox"
					aria-expanded={ unitOpen }
					aria-label={ __( 'Change unit', 'jumpblocks' ) }
					onClick={ () => setUnitOpen( ! unitOpen ) }
				>
					{ unit.toUpperCase() }
				</button>
			) }

			{ unitOpen && (
				<div className="jb-border__menu" role="listbox" aria-label={ __( 'Unit', 'jumpblocks' ) }>
					{ BORDER_UNITS.map( ( name ) => (
						<button
							key={ name }
							type="button"
							role="option"
							data-value={ name }
							aria-selected={ name === unit }
							className="jb-box__option"
							onClick={ () => {
								setUnitOpen( false );
								if ( parsed ) {
									writeWidth( parsed.number, name );
								}
							} }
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
}

export default BorderControl;
