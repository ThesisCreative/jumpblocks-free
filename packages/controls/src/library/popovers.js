/**
 * Popovers (Settings UI grammar §4): one color picker for every color (gradient stops included),
 * the step slider, the continuous slider, and the font family and font weight menus.
 *
 * Popovers float beside what opened them, over the canvas (R10); the panel never moves.
 */

import { __, sprintf } from '@wordpress/i18n';
import { Popover } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useId, useRef, useState } from '@wordpress/element';

import { KitIcon } from '../components/kitIcons.js';
import { COLOR_FORMATS, formatColor, hsvToHex, parseColor, readEntry } from './colorFormat.js';
import { Field, Menu, UnitField } from './inputs.js';
import { colorName, stepReading } from './readings.js';
import { stateClass } from './structure.js';

export { parseHex, toHex } from './colorFormat.js';

const clamp01 = ( n ) => Math.min( 1, Math.max( 0, n ) );

/**
 * Pointer drag on an element, reporting the pointer's position as 0–1 fractions.
 *
 * @param {Function} onMove `( x, y ) => void`.
 * @return {Object} Props for the element.
 */
function useDrag( onMove ) {
	const report = ( event ) => {
		const box = event.currentTarget.getBoundingClientRect();
		onMove( clamp01( ( event.clientX - box.left ) / box.width ), clamp01( ( event.clientY - box.top ) / box.height ) );
	};
	return {
		onPointerDown: ( event ) => {
			event.currentTarget.setPointerCapture?.( event.pointerId );
			report( event );
		},
		onPointerMove: ( event ) => {
			if ( event.buttons ) {
				report( event );
			}
		},
	};
}

/**
 * Keys for a slider: arrows move it by 1, or by 10 with Shift.
 *
 * @param {Function} onStep  `( x, y ) => void`, how far to move each way. Up is a positive y.
 * @param {Function} [onEnd] `( atEnd ) => void`, for Home (false) and End (true).
 * @return {Function} `onKeyDown` handler.
 */
const sliderKeys = ( onStep, onEnd ) => ( event ) => {
	if ( event.altKey || event.ctrlKey || event.metaKey ) {
		return;
	}
	const by = event.shiftKey ? 10 : 1;
	const step = { ArrowLeft: [ -by, 0 ], ArrowRight: [ by, 0 ], ArrowDown: [ 0, -by ], ArrowUp: [ 0, by ] }[ event.key ];
	if ( step ) {
		event.preventDefault();
		onStep( ...step );
	} else if ( onEnd && ( 'Home' === event.key || 'End' === event.key ) ) {
		event.preventDefault();
		onEnd( 'End' === event.key );
	}
};

/* ---------------------------------------------------------------- Color picker */

/** Each format's field: its accessible name, and what it says when the text is not a color. */
const FORMAT_TEXT = {
	hex: { label: __( 'Hex color', 'jumpblocks' ), error: __( 'Use 6 characters: 0–9 or A–F.', 'jumpblocks' ) },
	rgb: { label: __( 'RGB color', 'jumpblocks' ), error: __( 'Use three numbers from 0 to 255.', 'jumpblocks' ) },
	hsl: { label: __( 'HSL color', 'jumpblocks' ), error: __( 'Use a hue from 0 to 360, then two percentages from 0 to 100.', 'jumpblocks' ) },
};

/** Where the square and hue bar start when there is no color to show. */
const START = parseColor( '#3858e9' );

/**
 * The format colors are shown in, remembered for each person in core's preferences, so it is never
 * part of the page. Where that store is missing, it lasts while the picker is open.
 *
 * @return {[string, Function]} The format and its setter.
 */
function useColorFormat() {
	const [ local, setLocal ] = useState( 'hex' );
	const saved = useSelect( ( select ) => select( 'core/preferences' )?.get?.( 'jumpblocks', 'colorFormat' ), [] );
	const { set } = useDispatch( 'core/preferences' ) ?? {};
	const format = set ? saved : local;
	return [
		COLOR_FORMATS.includes( format ) ? format : 'hex',
		( next ) => ( set ? set( 'jumpblocks', 'colorFormat', next ) : setLocal( next ) ),
	];
}

/**
 * The color picker: title and close · saturation square 140px · hue bar · opacity bar · color and
 * opacity fields · Site colors (Styles › Colors, up to 10) · Theme colors · Clear and Done. Picking
 * a site color stores its name, so it follows Styles; a typed or dragged color is a custom value.
 * A gradient stop uses the same picker with its position and Remove stop added (`children`,
 * `footStart`).
 *
 * The color field shows HEX, RGB or HSL (ADR-036, 2026-11-30). The format changes only what is shown:
 * every change is saved as hex, and a color that cannot be read is shown as saved until replaced.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.title       "Background color", "Stop 2 of 3".
 * @param {string}   props.value       Stored value: `color.<slug>` or a CSS color.
 * @param {Function} props.onChange    `( value ) => void`.
 * @param {Array}    props.siteColors  `{ slug, name, color }` from Styles › Colors.
 * @param {Array}    props.themeColors `{ slug, name, color }` from the theme.
 * @param {Function} props.onClose     Close (× and Done).
 * @param {Element}  props.children    Extra rows (Stop position).
 * @param {Element}  props.footStart   Replaces Clear (Remove stop).
 * @return {Element} The picker.
 */
export function ColorPicker( { title, value, onChange, siteColors = [], themeColors = [], onClose, children, footStart } ) {
	const named = String( value ?? '' ).startsWith( 'color.' ) ? siteColors.find( ( c ) => `color.${ c.slug }` === value ) : null;
	const saved = named?.color ?? value;
	const parsed = parseColor( saved );
	const alpha = parsed?.a ?? 1;
	// The color as last dragged or typed, used only while it is the saved color: hex drops a gray's hue.
	const [ held, setHeld ] = useState( null );
	const exact = parsed && held && hsvToHex( held ) === hsvToHex( parsed ) ? held : parsed;
	const current = exact && { ...exact, a: alpha };
	const hsv = exact ?? START;

	const [ format, setFormat ] = useColorFormat();
	const shown = exact ? formatColor( exact, format ) : String( saved ?? '' );
	// Text being typed. It survives its own change to the color; any other change replaces it.
	const [ draft, setDraft ] = useState( null );
	const [ seen, setSeen ] = useState( value );
	if ( seen !== value ) {
		setSeen( value );
		if ( ! draft?.hex || ! parsed || draft.hex !== hsvToHex( parsed ) ) {
			setDraft( null );
		}
	}
	// Esc, or a change made elsewhere in the picker, drops the text at once: losing focus, as the
	// closing picker makes it do, must not apply it.
	const dropped = useRef( false );
	const drop = () => {
		dropped.current = true;
		setDraft( null );
	};
	const errorId = useId();
	const error = draft?.invalid ? FORMAT_TEXT[ format ].error : undefined;

	const pick = ( next ) => {
		drop();
		onChange?.( next );
	};
	const enter = ( { hsv: next, hex } ) => {
		setHeld( next );
		if ( hex ) {
			onChange?.( hex );
		}
	};
	const typed = ( text ) => {
		dropped.current = false;
		// Hex applies at six characters; RGB and HSL wait, so a half-typed number is never saved.
		const entry = 'hex' === format && /^#?[0-9a-f]{6}$/i.test( text.trim() ) ? readEntry( text, format, current ) : null;
		setDraft( { text, hex: entry ? hsvToHex( entry.hsv ) : undefined } );
		if ( entry ) {
			enter( entry );
		}
	};
	// `later` puts off the message: added mid-click, it would push the clicked button from under the pointer.
	const apply = ( later = ( show ) => show() ) => {
		if ( dropped.current || ! draft ) {
			return;
		}
		const same = draft.text.trim() === shown.trim();
		const entry = same ? null : readEntry( draft.text, format, current );
		if ( ! same && ! entry ) {
			later( () => setDraft( ( now ) => ( now === draft ? { ...draft, invalid: true } : now ) ) );
			return;
		}
		setDraft( null );
		if ( entry ) {
			enter( entry );
		}
	};

	const emit = ( next ) => {
		setHeld( next );
		pick( hsvToHex( next, alpha ) );
	};
	const setAlpha = ( a ) => exact && pick( hsvToHex( exact, a ) );
	const satDrag = useDrag( ( x, y ) => emit( { ...hsv, s: x, v: 1 - y } ) );
	const hueDrag = useDrag( ( x ) => emit( { ...hsv, h: Math.min( 359.9, x * 360 ) } ) );
	const alphaDrag = useDrag( ( x ) => setAlpha( Math.round( x * 100 ) / 100 ) );
	// Keys move from the rounded value that is announced, and change the color as dragging does.
	const percent = ( n, by = 0 ) => clamp01( ( Math.round( n * 100 ) + by ) / 100 );
	const setHue = ( h ) => emit( { ...hsv, h: Math.min( 359.9, Math.max( 0, h ) ) } );
	const satKeys = sliderKeys( ( x, y ) => emit( { ...hsv, s: x ? percent( hsv.s, x ) : hsv.s, v: y ? percent( hsv.v, y ) : hsv.v } ) );
	const hueKeys = sliderKeys( ( x, y ) => setHue( Math.round( hsv.h ) + x + y ), ( atEnd ) => setHue( atEnd ? 360 : 0 ) );
	const alphaKeys = sliderKeys( ( x, y ) => setAlpha( percent( alpha, x + y ) ), ( atEnd ) => setAlpha( atEnd ? 1 : 0 ) );
	const pure = hsvToHex( { h: hsv.h, s: 1, v: 1 } );
	// A slider must have a number; without a color, its text says what is there instead.
	const noColor = exact ? undefined : colorName( saved );
	const swatches = ( list, store ) => (
		<div className="jb-ui-swatches">
			{ list.slice( 0, 10 ).map( ( c ) => {
				const stored = store( c );
				return (
					<button
						key={ c.slug }
						type="button"
						className={ `jb-ui-swatch${ stored === value ? ' is-on' : '' }` }
						style={ { background: c.color } }
						aria-label={ c.name }
						title={ c.name }
						aria-pressed={ stored === value }
						onClick={ () => pick( stored ) }
					/>
				);
			} ) }
		</div>
	);
	return (
		<div className="jb-ui-pop jb-ui-picker">
			<div className="jb-ui-pop__head">
				<b>{ title }</b>
				<button type="button" className="jb-ui-icon-button" aria-label={ __( 'Close', 'jumpblocks' ) } onClick={ onClose }>
					<KitIcon name="close" />
				</button>
			</div>
			<div
				className="jb-ui-sat"
				style={ { background: pure } }
				{ ...satDrag }
				onKeyDown={ satKeys }
				role="slider"
				aria-label={ __( 'Saturation and brightness', 'jumpblocks' ) }
				aria-valuemin={ 0 }
				aria-valuemax={ 100 }
				// A slider has one number, so its text says both.
				aria-valuenow={ Math.round( hsv.s * 100 ) }
				aria-valuetext={
					noColor ??
					sprintf(
						/* translators: 1: saturation, 2: brightness, both percentages. */
						__( 'Saturation %1$d%%, brightness %2$d%%', 'jumpblocks' ),
						Math.round( hsv.s * 100 ),
						Math.round( hsv.v * 100 ),
					)
				}
				tabIndex={ 0 }
			>
				<i className="jb-ui-sat__white" />
				<i className="jb-ui-sat__black" />
				{ exact && <span className="jb-ui-sat__knob" style={ { left: `${ hsv.s * 100 }%`, top: `${ ( 1 - hsv.v ) * 100 }%` } } /> }
			</div>
			<div className="jb-ui-hue" { ...hueDrag } onKeyDown={ hueKeys } role="slider" aria-label={ __( 'Hue', 'jumpblocks' ) } aria-valuemin={ 0 } aria-valuemax={ 360 } aria-valuenow={ Math.round( hsv.h ) } aria-valuetext={ noColor } tabIndex={ 0 }>
				{ exact && <span className="jb-ui-bar-knob" style={ { left: `${ ( hsv.h / 360 ) * 100 }%` } } /> }
			</div>
			<div className="jb-ui-alpha" { ...alphaDrag } onKeyDown={ alphaKeys } role="slider" aria-label={ __( 'Opacity', 'jumpblocks' ) } aria-valuemin={ 0 } aria-valuemax={ 100 } aria-valuenow={ Math.round( alpha * 100 ) } aria-valuetext={ noColor } aria-readonly={ ! exact } tabIndex={ 0 }>
				{ exact && (
					<>
						<i style={ { background: `linear-gradient(to right, transparent, ${ hsvToHex( exact ) })` } } />
						<span className="jb-ui-bar-knob" style={ { left: `${ alpha * 100 }%` } } />
					</>
				) }
			</div>
			<div className="jb-ui-hex-row">
				<UnitField
					type="text"
					inputMode="text"
					label={ FORMAT_TEXT[ format ].label }
					value={ draft?.text ?? shown }
					placeholder={ colorName( undefined ) }
					title={ exact ? undefined : shown || undefined }
					error={ error }
					aria-describedby={ error ? errorId : undefined }
					before={ 'hex' === format && exact && ! draft?.text.startsWith( '#' ) ? <span className="jb-ui-hash">#</span> : null }
					unit={ format.toUpperCase() }
					units={ COLOR_FORMATS.map( ( f ) => f.toUpperCase() ) }
					unitLabel={ sprintf( /* translators: %s: HEX, RGB or HSL. */ __( 'Color format: %s', 'jumpblocks' ), format.toUpperCase() ) }
					onUnitChange={ ( next ) => {
						drop();
						setFormat( next.toLowerCase() );
					} }
					onChange={ typed }
					onBlur={ ( event ) => {
						const doc = event.target.ownerDocument;
						// Switching to another window is not leaving the field.
						if ( event.target !== doc.activeElement ) {
							apply( doc.querySelector( ':active' ) ? ( show ) => doc.addEventListener( 'pointerup', () => setTimeout( show ), { once: true } ) : undefined );
						}
					} }
					onKeyDownCapture={ ( event ) => {
						if ( 'Enter' === event.key ) {
							apply();
						} else if ( 'Escape' === event.key ) {
							drop();
						}
					} }
				/>
				<Field
					type="number"
					label={ __( 'Opacity', 'jumpblocks' ) }
					value={ exact ? Math.round( alpha * 100 ) : '' }
					placeholder="100"
					readOnly={ ! exact }
					min={ 0 }
					max={ 100 }
					after={ <span className="jb-ui-unit">%</span> }
					onChange={ ( text ) => setAlpha( clamp01( Number( text ) / 100 ) ) }
				/>
			</div>
			{ error && (
				<div id={ errorId } className="jb-ui-error-text" role="alert">
					{ error }
				</div>
			) }
			{ children }
			{ siteColors.length > 0 && (
				<>
					<div className="jb-ui-pop__section">
						{ __( 'Site colors', 'jumpblocks' ) }
						<span>{ __( 'Styles › Colors', 'jumpblocks' ) }</span>
					</div>
					{ swatches( siteColors, ( c ) => `color.${ c.slug }` ) }
				</>
			) }
			{ themeColors.length > 0 && (
				<>
					<div className="jb-ui-pop__section">
						{ __( 'Theme colors', 'jumpblocks' ) }
						<span>{ __( 'from your theme', 'jumpblocks' ) }</span>
					</div>
					{ swatches( themeColors, ( c ) => c.color ) }
				</>
			) }
			<div className="jb-ui-pop__foot">
				{ footStart ?? (
					<button type="button" className="jb-ui-link is-destructive" onClick={ () => pick( undefined ) }>
						{ __( 'Clear', 'jumpblocks' ) }
					</button>
				) }
				<button type="button" className="jb-ui-link" onClick={ onClose }>
					{ __( 'Done', 'jumpblocks' ) }
				</button>
			</div>
		</div>
	);
}

/**
 * A popover beside its anchor, in the library's look. `inline` draws it in place (specimen page).
 *
 * @param {Object}   props           Props.
 * @param {Element}  props.anchor    What opened it.
 * @param {Function} props.onClose   Close.
 * @param {string}   props.placement Core placement.
 * @param {boolean}  props.inline    Draw in flow, not floating.
 * @param {Element}  props.children  Content.
 * @param {*}        props.offset
 * @return {Element} The popover.
 */
export function Floating( { anchor, onClose, placement = 'left-start', offset = 12, inline = false, children } ) {
	if ( inline ) {
		return <div className="jb-ui jb-ui-popover is-inline">{ children }</div>;
	}
	return (
		<Popover anchor={ anchor } className="jb-ui jb-ui-popover" placement={ placement } offset={ offset } shift onClose={ onClose } focusOnMount="firstElement">
			{ children }
		</Popover>
	);
}

/* ---------------------------------------------------------------- Sliders */

/**
 * The step slider: a ruler with a tick per step that snaps; opens from a cell, or sits inline in a
 * row for a single length on a long scale (more steps than a track holds: gaps, one spacing value).
 * The baseline runs from the first step to the last. A value that is not a step has no knob: unset
 * reads "Not set" (ADR-103), a custom value reads as itself. From there the arrow keys move as if
 * from the first step, and a click or drag picks the step under the pointer.
 *
 * @param {Object}   props                Props.
 * @param {string}   props.title          "Top padding".
 * @param {Array}    props.steps          `{ value, label, note, heading }` in order; `heading` replaces
 *                                        what the step reads as in the heading.
 * @param {*}        props.value          Current step value.
 * @param {string}   [props.valueText]    A value that is not a step, in full ("131px").
 * @param {Function} props.onChange       `( value ) => void`.
 * @param {number}   [props.width]        Width in px (popover).
 * @param {boolean}  [props.inline]       In a row, without the popover's frame and head.
 * @param {*}        [props.defaultValue] Inline: the step an unset value stands at, outlined.
 * @param {string}   [props.state]        Source state.
 * @return {Element} The slider.
 */
export function StepSlider( { title, steps, value, valueText, onChange, width, inline = false, defaultValue, state = 'default' } ) {
	const { at, own, heading, text } = stepReading( { steps, value, defaultValue, valueText } );
	const pct = ( i ) => ( steps.length > 1 ? ( i / ( steps.length - 1 ) ) * 100 : 0 );
	const drag = useDrag( ( x ) => onChange?.( steps[ Math.round( x * ( steps.length - 1 ) ) ].value ) );
	const classes = [ 'jb-ui-step-slider', inline ? 'is-inline' : 'jb-ui-pop', inline && ! own ? 'is-unset' : '', stateClass( state ) ];
	return (
		<div className={ classes.filter( Boolean ).join( ' ' ) } style={ width ? { width } : undefined }>
			{ ! inline && (
				<div className="jb-ui-pop__head">
					<b>{ title }</b>
					<span>{ heading }</span>
				</div>
			) }
			<div
				className="jb-ui-ruler"
				{ ...drag }
				role="slider"
				tabIndex={ 0 }
				aria-label={ title }
				aria-valuemin={ 0 }
				aria-valuemax={ steps.length - 1 }
				// A slider must always have a value in its range (axe aria-required-attr). With no step to
				// stand at it is the minimum, where the arrow keys start; aria-valuetext says what it is.
				aria-valuenow={ Math.max( at, 0 ) }
				aria-valuetext={ text }
				onKeyDown={ ( event ) => {
					const delta = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[ event.key ];
					if ( delta ) {
						event.preventDefault();
						onChange?.( steps[ Math.min( steps.length - 1, Math.max( 0, Math.max( at, 0 ) + delta ) ) ].value );
					}
				} }
			>
				<span className="jb-ui-ruler__base" />
				{ own && <span className="jb-ui-ruler__fill" style={ { width: `${ pct( at ) }%` } } /> }
				{ steps.map( ( s, i ) => (
					<span key={ String( s.value ) }>
						<span className="jb-ui-ruler__tick" style={ { left: `${ pct( i ) }%` } } />
						<span className={ `jb-ui-ruler__label${ i === at ? ' is-current' : '' }` } style={ { left: `${ pct( i ) }%` } }>
							{ s.label }
						</span>
					</span>
				) ) }
				{ at >= 0 && <span className="jb-ui-knob" style={ { left: `${ pct( at ) }%` } } /> }
			</div>
		</div>
	);
}

/**
 * A continuous slider: only for a bounded value where dragging helps (opacity, stop position),
 * always beside its exact field.
 *
 * @param {Object}   props          Props.
 * @param {number}   props.value    Value.
 * @param {Function} props.onChange `( value ) => void`.
 * @param {number}   props.min      Minimum.
 * @param {number}   props.max      Maximum.
 * @param {string}   props.unit     Unit shown in the field.
 * @param {string}   props.label    Accessible name.
 * @param {string}   props.state    Source state.
 * @return {Element} The slider and field.
 */
export function Slider( { value = 0, onChange, min = 0, max = 100, unit = '%', label, state = 'default' } ) {
	const pct = ( ( value - min ) / ( max - min ) ) * 100;
	const drag = useDrag( ( x ) => onChange?.( Math.round( min + ( x * ( max - min ) ) ) ) );
	return (
		<div className="jb-ui-slider-row">
			<div className="jb-ui-slider" { ...drag } role="slider" tabIndex={ 0 } aria-label={ label } aria-valuemin={ min } aria-valuemax={ max } aria-valuenow={ value }>
				<span className="jb-ui-ruler__base" />
				<span className="jb-ui-ruler__fill" style={ { width: `${ pct }%` } } />
				<span className="jb-ui-knob" style={ { left: `${ pct }%` } } />
			</div>
			<Field type="number" label={ label } value={ value } min={ min } max={ max } state={ state } after={ <span className="jb-ui-unit">{ unit }</span> } onChange={ ( text ) => onChange?.( Math.min( max, Math.max( min, Number( text ) ) ) ) } />
		</div>
	);
}

/* ---------------------------------------------------------------- Font menus */

/**
 * The font family menu's items: Inherit · Heading font · Body font · divider · every loaded font
 * A–Z in its own face. Notes name what each role resolves to.
 *
 * @param {Array}  fonts       `{ slug, name, stack }`.
 * @param {Object} roles       `{ heading: name, body: name }` for the notes.
 * @param {string} inheritNote What Inherit resolves to here.
 * @return {Array} Menu items.
 */
export function fontFamilyItems( fonts, roles = {}, inheritNote = '' ) {
	return [
		{ value: 'inherit', label: __( 'Inherit', 'jumpblocks' ), note: inheritNote },
		{ value: 'heading', label: __( 'Heading font', 'jumpblocks' ), note: roles.heading },
		{ value: 'body', label: __( 'Body font', 'jumpblocks' ), note: roles.body },
		{ divider: true },
		...[ ...fonts ]
			.sort( ( a, b ) => a.name.localeCompare( b.name ) )
			.map( ( f ) => ( { value: f.slug, label: f.name, style: { fontFamily: f.stack } } ) ),
	];
}

/** Weight names, as the font weight menu lists them. */
export const WEIGHT_NAMES = {
	100: __( 'Thin', 'jumpblocks' ),
	200: __( 'Extra light', 'jumpblocks' ),
	300: __( 'Light', 'jumpblocks' ),
	400: __( 'Regular', 'jumpblocks' ),
	500: __( 'Medium', 'jumpblocks' ),
	600: __( 'Semibold', 'jumpblocks' ),
	700: __( 'Bold', 'jumpblocks' ),
	800: __( 'Extra bold', 'jumpblocks' ),
	900: __( 'Black', 'jumpblocks' ),
};

/**
 * The font weight menu's items: Inherit, then the weights the chosen font has, by name.
 *
 * @param {Array}  weights     Weights the font has (`'400'`, `'700'`, or a variable range).
 * @param {string} inheritNote What Inherit resolves to ("Regular").
 * @return {Array} Menu items.
 */
export function fontWeightItems( weights, inheritNote = '' ) {
	return [
		{ value: 'inherit', label: __( 'Inherit', 'jumpblocks' ), note: inheritNote },
		{ divider: true },
		...weights.map( ( w ) => ( { value: String( w ), label: WEIGHT_NAMES[ w ] ?? String( w ), note: String( w ) } ) ),
	];
}

/**
 * A menu drawn in place, for the specimen page's open-menu boards.
 *
 * @param {Object} props Props (see Menu).
 * @return {Element} The menu.
 */
export const OpenMenu = ( props ) => (
	<div className="jb-ui jb-ui-popover is-inline">
		<Menu { ...props } />
	</div>
);

/**
 * Anchor helper: a chip or cell that opens a floating panel.
 *
 * @param {Function} render `( { ref, open, toggle, close } ) => Element`.
 * @return {Element} Whatever render returns.
 */
export function WithPopover( { render } ) {
	const ref = useRef();
	const [ open, setOpen ] = useState( false );
	return render( { ref, open, toggle: () => setOpen( ! open ), close: () => setOpen( false ) } );
}

/**
 * "Stop 2 of 3" for the gradient stop picker.
 *
 * @param {number} n     Stop number.
 * @param {number} count Stops.
 * @return {string} Title.
 */
export const stopTitle = ( n, count ) => sprintf( /* translators: 1: stop number, 2: stop count. */ __( 'Stop %1$d of %2$d', 'jumpblocks' ), n, count );
