/**
 * Compound inputs (Settings UI grammar §4): settings that combine several values in one control,
 * built only from the input styles. Box, Corners, Border, Shadow, Text shadow, Gradient, Angle,
 * Duration (+ Easing), Media, Background type, and the state track.
 *
 * Values here are plain objects, independent of how a block stores them; the shared settings
 * (settings.js) translate a block's attributes to and from these shapes, so no stored attribute
 * name or value changes (Phase 3).
 */

import { __, sprintf } from '@wordpress/i18n';
import { useRef, useState } from '@wordpress/element';

import { KitIcon } from '../components/kitIcons.js';
import { Row, stateClass } from './structure.js';
import { Cells, ColorChip, Dropdown, Field, ModeTracks, Tiles, Track, linkTrack, valueTypeTrack } from './inputs.js';
import { ColorPicker, Floating, Slider, StepSlider, stopTitle } from './popovers.js';
import { colorName } from './readings.js';

/* ---------------------------------------------------------------- Box and Corners */

const SIDES = [
	{ key: 'top', label: __( 'Top', 'jumpblocks' ) },
	{ key: 'right', label: __( 'Right', 'jumpblocks' ) },
	{ key: 'bottom', label: __( 'Bottom', 'jumpblocks' ) },
	{ key: 'left', label: __( 'Left', 'jumpblocks' ) },
];

const CORNERS = [
	{ key: 'topLeft', label: __( 'Top L', 'jumpblocks' ), name: __( 'Top left', 'jumpblocks' ) },
	{ key: 'topRight', label: __( 'Top R', 'jumpblocks' ), name: __( 'Top right', 'jumpblocks' ) },
	{ key: 'bottomRight', label: __( 'Bot R', 'jumpblocks' ), name: __( 'Bottom right', 'jumpblocks' ) },
	{ key: 'bottomLeft', label: __( 'Bot L', 'jumpblocks' ), name: __( 'Bottom left', 'jumpblocks' ) },
];

/**
 * Nearest step to a px value (Custom → Steps).
 *
 * @param {Array}  steps `{ value, px }`.
 * @param {number} px    Length in px.
 * @return {*} Step value.
 */
const nearest = ( steps, px ) => steps.reduce( ( best, s ) => ( Math.abs( s.px - px ) < Math.abs( best.px - px ) ? s : best ), steps[ 0 ] ).value;

/**
 * Box (padding, margin) and Corners: Linked · Separate and Steps · Custom on the label row, then
 * cells: one "All sides" cell when linked, T · R · B · L when separate, + the unit. In Steps a
 * cell opens the step slider; in Custom it types. Unset sides are grey.
 *
 * Value: `{ linked, mode, all, top, right, bottom, left }` (corners: topLeft …), where a value is a
 * step's value in Steps and a number in Custom. Switching converts: Steps → Custom takes each
 * step's px; Custom → Steps snaps to the nearest (a negative stays); Linked → Separate copies "all" to each side.
 *
 * @param {Object}   props            Props.
 * @param {string}   props.label      "Padding", "Margin", "Corners".
 * @param {string}   props.kind       `sides` or `corners`.
 * @param {Object}   props.value      The value.
 * @param {Function} props.onChange   `( value ) => void`.
 * @param {Function} props.onReset    Reset.
 * @param {Array}    props.steps      The scale: `{ value, label, px }` (ADR-103 for spacing); `heading`
 *                                    replaces what a step reads as in the slider's heading.
 * @param {Object}   props.valueTexts Key → its value in full, for a value that is not a step ("131px").
 * @param {string}   props.unit       Custom unit.
 * @param {string}   props.state      Source state.
 * @param {string}   props.emptyLabel What an unset linked cell says ("Shape" for corners).
 * @param {string}   props.openCell   Draw this cell's slider open (specimen page).
 * @param {string[]} props.only       The sides the block stores (a top/bottom margin); all by default.
 * @return {Element} The control.
 */
export function Box( { label, kind = 'sides', value = {}, onChange, onReset, steps = [], valueTexts = {}, unit = 'px', state = 'default', emptyLabel, openCell, only } ) {
	const [ open, setOpen ] = useState( null );
	const anchors = useRef( {} );
	const linked = false !== value.linked;
	const mode = value.mode ?? 'steps';
	const parts = ( 'corners' === kind ? CORNERS : SIDES ).filter( ( p ) => ! only || only.includes( p.key ) );
	const set = ( patch ) => onChange?.( { ...value, linked, mode, ...patch } );
	const show = ( v ) => {
		if ( undefined === v || null === v || '' === v ) {
			return null;
		}
		return 'steps' === mode ? steps.find( ( s ) => s.value === v )?.label ?? String( v ) : String( v );
	};
	const switchMode = ( next ) => {
		const convert = ( v ) => {
			if ( undefined === v || v < 0 ) {
				return v;
			}
			return 'custom' === next ? steps.find( ( s ) => s.value === v )?.px ?? v : nearest( steps, Number( v ) );
		};
		const out = { mode: next, all: convert( value.all ) };
		parts.forEach( ( p ) => ( out[ p.key ] = convert( value[ p.key ] ) ) );
		set( out );
	};
	const switchLink = ( next ) => {
		if ( 'separate' === next ) {
			const out = { linked: false };
			parts.forEach( ( p ) => ( out[ p.key ] = value[ p.key ] ?? value.all ) );
			set( out );
		} else {
			set( { linked: true } );
		}
	};
	const cell = ( key, cellLabel, title ) => {
		const v = value[ key ];
		const shown = show( v );
		const isOpen = open === key || openCell === key;
		if ( 'custom' === mode ) {
			return {
				key,
				label: cellLabel,
				empty: null === shown,
				input: (
					<input
						type="number"
						aria-label={ title }
						// A value the number field can't hold (`auto`, `calc()`) still shows, as its placeholder.
						value={ 'number' === typeof v ? v : '' }
						placeholder={ 'string' === typeof v && v ? v : '0' }
						readOnly={ 'locked' === state }
						onChange={ ( e ) => set( { [ key ]: '' === e.target.value ? undefined : Number( e.target.value ) } ) }
					/>
				),
			};
		}
		return {
			key,
			label: cellLabel,
			value: shown ?? emptyLabel ?? steps[ 0 ]?.label,
			empty: null === shown,
			open: isOpen,
			onClick: ( e ) => {
				// Anchored to the whole cell group, so the slider is the control's width and never
				// runs past the panel's edge, whichever cell opened it.
				anchors.current[ key ] = e.currentTarget.closest( '.jb-ui-cells' ) ?? e.currentTarget;
				setOpen( isOpen ? null : key );
			},
		};
	};
	const cells = linked
		? [ cell( 'all', 'corners' === kind ? __( 'All corners', 'jumpblocks' ) : __( 'All sides', 'jumpblocks' ), label ) ]
		: parts.map( ( p ) => cell( p.key, p.label, `${ p.name ?? p.label } ${ label.toLowerCase() }` ) );
	cells.push( { key: 'unit', unit: true, value: unit, label: __( 'Unit', 'jumpblocks' ) } );
	const openPart = openCell ?? open;
	const sliderTitle = 'all' === openPart ? label : `${ ( parts.find( ( p ) => p.key === openPart )?.name ?? parts.find( ( p ) => p.key === openPart )?.label ) } ${ label.toLowerCase() }`;
	return (
		<Row
			label={ label }
			state={ state }
			onReset={ onReset }
			trailing={ <ModeTracks state={ state } tracks={ [ linkTrack( linked ? 'linked' : 'separate', switchLink, kind ), valueTypeTrack( mode, switchMode ) ] } /> }
		>
			<Cells cells={ cells } state={ state } label={ label } />
			{ openPart && 'steps' === mode && (
				<Floating inline={ Boolean( openCell ) } anchor={ anchors.current[ openPart ] } placement="bottom" offset={ 6 } onClose={ () => setOpen( null ) }>
					<StepSlider
						width={ anchors.current[ openPart ]?.offsetWidth ?? 248 }
						title={ sliderTitle }
						steps={ steps.map( ( s ) => ( { value: s.value, label: s.label, heading: s.heading, note: undefined === s.px || String( s.px ) === s.label ? undefined : `${ s.px } px` } ) ) }
						value={ value[ openPart ] }
						valueText={ valueTexts[ openPart ] }
						onChange={ ( v ) => set( { [ openPart ]: v } ) }
					/>
				</Floating>
			) }
		</Row>
	);
}

/* ---------------------------------------------------------------- Border */

/** Border style options, in order (UI-RULES-toggles-border-reset.md §3). */
export const BORDER_STYLES = [
	{ value: 'inherit', label: __( 'Inherit', 'jumpblocks' ) },
	{ value: 'solid', label: __( 'Solid', 'jumpblocks' ) },
	{ value: 'dashed', label: __( 'Dashed', 'jumpblocks' ) },
	{ value: 'dotted', label: __( 'Dotted', 'jumpblocks' ) },
	{ value: 'double', label: __( 'Double', 'jumpblocks' ) },
	{ value: 'none', label: __( 'None', 'jumpblocks' ) },
];

/**
 * One border compound row: chip · style · width · PX.
 *
 * @param {Object}   props              Props.
 * @param {Object}   props.value        `{ color, style, width }`.
 * @param {Function} props.onChange     `( value ) => void`.
 * @param {string}   props.name         Accessible prefix ("Top border").
 * @param {string}   props.colorInForce The stored color that applies (a side without one draws the linked one).
 * @param {Function} props.resolveColor Stored color → CSS.
 * @param {Function} props.onPickColor  Opens the picker for this row.
 * @param {string}   props.state        Source state.
 * @param {boolean}  props.styles       Offer the style dropdown.
 * @return {Element} The row.
 */
function BorderBar( { value = {}, onChange, name, colorInForce = value.color, resolveColor = ( c ) => c, onPickColor, state, styles = true } ) {
	return (
		<div className={ `jb-ui-compound ${ stateClass( state ) }` } role="group" aria-label={ name }>
			<span className="jb-ui-compound__part is-chip">
				<ColorChip small color={ value.color ? resolveColor( value.color ) : '' } label={ `${ name } ${ __( 'color', 'jumpblocks' ) }` } title={ colorName( colorInForce ) } onClick={ onPickColor } state={ state } />
			</span>
			{ styles && <span className="jb-ui-compound__part is-grow">
				<Dropdown
					label={ `${ name } ${ __( 'style', 'jumpblocks' ) }` }
					items={ BORDER_STYLES }
					value={ value.style }
					placeholder={ __( 'Inherit', 'jumpblocks' ) }
					state={ state }
					// Inherit means no setting. A saved `inherit` (older content) still shows as Inherit.
					onChange={ ( style ) => onChange?.( { ...value, style: 'inherit' === style ? undefined : style } ) }
				/>
			</span> }
			<span className="jb-ui-compound__part is-width">
				<input
					type="number"
					min={ 0 }
					aria-label={ `${ name } ${ __( 'width', 'jumpblocks' ) }` }
					value={ value.width ?? '' }
					placeholder="0"
					onChange={ ( e ) => onChange?.( { ...value, width: '' === e.target.value ? undefined : Number( e.target.value ) } ) }
				/>
			</span>
			<span className="jb-ui-compound__part is-unit">PX</span>
		</div>
	);
}

/**
 * Border: Linked · Separate on the label row; linked is one compound row, separate is one row per
 * side (Top, Right, Bottom, Left) with its own color, style and width. The side icon is accent when
 * that side draws. Separate → Linked keeps the per-side values for a later switch back.
 *
 * Value: `{ linked, color, style, width, top: {…}, right: {…}, bottom: {…}, left: {…} }`.
 *
 * @param {Object}   props              Props.
 * @param {string}   props.label        "Border".
 * @param {Object}   props.value        The value.
 * @param {Function} props.onChange     `( value ) => void`.
 * @param {Function} props.onReset      Reset (clears linked, link state and every side).
 * @param {Array}    props.siteColors   For the picker.
 * @param {Array}    props.themeColors  For the picker.
 * @param {Function} props.resolveColor Stored color → CSS.
 * @param {boolean}  props.sides        The block has sides (the Linked · Separate track shows).
 * @param {boolean}  props.styles       The block stores a line style (false: color and width only).
 * @param {string}   props.state        Source state.
 * @return {Element} The control.
 */
export function Border( { label = __( 'Border', 'jumpblocks' ), value = {}, onChange, onReset, siteColors, themeColors, resolveColor, sides = true, styles = true, state = 'default' } ) {
	const [ picking, setPicking ] = useState( null );
	const anchors = useRef( {} );
	const linked = false !== value.linked;
	const set = ( patch ) => onChange?.( { ...value, linked, ...patch } );
	const linkedValue = { color: value.color, style: value.style, width: value.width };
	const switchLink = ( next ) => {
		if ( 'separate' === next ) {
			const out = { linked: false };
			SIDES.forEach( ( s ) => ( out[ s.key ] = value[ s.key ] ?? { ...linkedValue } ) );
			set( out );
		} else {
			set( { linked: true } );
		}
	};
	const pick = ( key ) => ( e ) => {
		anchors.current[ key ] = e.currentTarget;
		setPicking( picking === key ? null : key );
	};
	const pickedValue = 'all' === picking ? value.color : value[ picking ]?.color;
	return (
		<Row
			label={ label }
			state={ state }
			onReset={ onReset }
			trailing={ sides ? <ModeTracks state={ state } tracks={ [ linkTrack( linked ? 'linked' : 'separate', switchLink ) ] } /> : undefined }
		>
			{ linked ? (
				<BorderBar value={ linkedValue } name={ label } resolveColor={ resolveColor } state={ state } styles={ styles } onPickColor={ pick( 'all' ) } onChange={ ( v ) => set( v ) } />
			) : (
				<div className="jb-ui-sides" role="group" aria-label={ __( 'Border sides', 'jumpblocks' ) }>
					{ SIDES.map( ( s ) => {
						const side = value[ s.key ] ?? {};
						const draws = side.style && 'none' !== side.style && side.width !== 0;
						return (
							<div key={ s.key } className="jb-ui-side-row">
								<span className={ `jb-ui-side-icon${ draws ? ' is-on' : '' }` }>
									<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
										<rect x="2" y="2" width="18" height="18" fill="none" stroke="#C3C4C7" strokeDasharray="2 2" />
										<path
											d={ { top: 'M2 2h18', right: 'M20 2v18', bottom: 'M2 20h18', left: 'M2 2v18' }[ s.key ] }
											stroke="currentColor"
											strokeWidth="2.6"
										/>
									</svg>
									<small>{ s.label.toUpperCase() }</small>
								</span>
								<BorderBar
									value={ side }
									name={ sprintf( /* translators: %s: side. */ __( '%s border', 'jumpblocks' ), s.label ) }
									colorInForce={ side.color ?? value.color }
									resolveColor={ resolveColor }
									state={ state }
									onPickColor={ pick( s.key ) }
									onChange={ ( v ) => set( { [ s.key ]: v } ) }
								/>
							</div>
						);
					} ) }
				</div>
			) }
			{ picking && (
				<Floating anchor={ anchors.current[ picking ] } onClose={ () => setPicking( null ) }>
					<ColorPicker
						title={ 'all' === picking ? __( 'Border color', 'jumpblocks' ) : sprintf( /* translators: %s: side. */ __( '%s border color', 'jumpblocks' ), SIDES.find( ( s ) => s.key === picking )?.label ) }
						value={ pickedValue }
						siteColors={ siteColors }
						themeColors={ themeColors }
						onClose={ () => setPicking( null ) }
						onChange={ ( color ) => ( 'all' === picking ? set( { color } ) : set( { [ picking ]: { ...( value[ picking ] ?? {} ), color } } ) ) }
					/>
				</Floating>
			) }
		</Row>
	);
}

/* ---------------------------------------------------------------- Shadow and Text shadow */

/**
 * Shadow (box or text): preset tiles (None first), then one cells row: X · Y · Blur · Spread and
 * the color chip as the last cell. Text shadow drops Spread. The None tile is the off switch.
 *
 * Value: `{ preset, x, y, blur, spread, color }`; editing a number makes it Custom (preset unset).
 *
 * @param {Object}   props              Props.
 * @param {string}   props.label        "Shadow", "Text shadow".
 * @param {Array}    props.presets      `{ name, label, x, y, blur, spread }` (ours, ShadowControl).
 * @param {boolean}  props.text         Text shadow (no Spread, "Aa" pictures).
 * @param {Object}   props.value        The value.
 * @param {Function} props.onChange     `( value ) => void`.
 * @param {Function} props.onReset      Reset.
 * @param {Function} props.resolveColor Stored color → CSS.
 * @param {Array}    props.siteColors   For the picker.
 * @param {Array}    props.themeColors  For the picker.
 * @param {string}   props.state        Source state.
 * @param {*}        props.focusValue   Forced focus on a tile.
 * @return {Element} The control.
 */
export function Shadow( { label, presets = [], text = false, value = {}, onChange, onReset, resolveColor = ( c ) => c, siteColors, themeColors, state = 'default', focusValue } ) {
	const [ picking, setPicking ] = useState( false );
	const chip = useRef();
	const preset = presets.find( ( p ) => p.name === value.preset );
	const numbers = preset ?? value;
	const num = ( v ) => String( parseFloat( v ?? 0 ) || 0 );
	// The stylesheets' default shadow color, so an unset color shows what the page draws.
	const color = value.color ? resolveColor( value.color ) : 'rgb(20 22 26 / 22%)';
	const picture = ( p ) => {
		const css = `${ p.x || 0 } ${ p.y || 0 } ${ p.blur || 0 }${ text ? '' : ` ${ p.spread || 0 }` } ${ color }`;
		return text ? (
			<span className="jb-ui-shadow-aa" style={ { textShadow: 'none' === p.name ? 'none' : css } }>
				Aa
			</span>
		) : (
			<span className="jb-ui-tile__pic" style={ { boxShadow: 'none' === p.name ? 'inset 0 0 0 1px #dcdcde' : `${ css }, inset 0 0 0 1px #eee` } } />
		);
	};
	const fields = [ 'x', 'y', 'blur', ...( text ? [] : [ 'spread' ] ) ];
	const LABELS = { x: 'X', y: 'Y', blur: __( 'Blur', 'jumpblocks' ), spread: __( 'Spread', 'jumpblocks' ) };
	// Typed numbers that match no preset are a custom shadow: no tile is chosen, None included.
	const custom = ! preset && fields.some( ( f ) => parseFloat( value[ f ] ?? 0 ) );
	return (
		<Row label={ label } state={ state } onReset={ onReset }>
			<Tiles
				label={ label }
				columns={ 4 }
				collapse={ presets.length > 4 }
				state={ state }
				focusValue={ focusValue }
				value={ custom ? '' : value.preset }
				defaultValue="none"
				options={ presets.map( ( p ) => ( { value: p.name, label: p.label, picture: picture( p ) } ) ) }
				onChange={ ( name ) => onChange?.( { ...value, preset: name } ) }
			/>
			{ /* A text shadow keeps its numbers in view at None, so typing one turns it on (QA 2026-12-04). */ }
			{ text || 'none' !== ( value.preset ?? 'none' ) || ( ! preset && value.blur ) ? (
				<Cells
					label={ label }
					state={ state }
					cells={ [
						...fields.map( ( f ) => ( {
							key: f,
							label: LABELS[ f ],
							input: (
								<input
									type="number"
									aria-label={ `${ label } ${ LABELS[ f ] }` }
									value={ num( numbers[ f ] ) }
									onChange={ ( e ) => {
										const next = { ...value, preset: undefined };
										fields.forEach( ( k ) => ( next[ k ] = next[ k ] ?? num( numbers[ k ] ) ) );
										next[ f ] = e.target.value;
										onChange?.( next );
									} }
								/>
							),
						} ) ),
						{ key: 'color', label: __( 'Color', 'jumpblocks' ), title: colorName( value.color ), chip: color, onClick: ( e ) => {
							chip.current = e.currentTarget;
							setPicking( ! picking );
						} },
					] }
				/>
			) : null }
			{ picking && (
				<Floating anchor={ chip.current } onClose={ () => setPicking( false ) }>
					<ColorPicker title={ `${ label } ${ __( 'color', 'jumpblocks' ) }` } value={ value.color } siteColors={ siteColors } themeColors={ themeColors } onClose={ () => setPicking( false ) } onChange={ ( c ) => onChange?.( { ...value, color: c } ) } />
				</Floating>
			) }
		</Row>
	);
}

/* ---------------------------------------------------------------- Angle */

const QUICK = [
	{ value: 0, icon: 'arrowUp', label: __( 'Up, 0°', 'jumpblocks' ) },
	{ value: 90, icon: 'arrowRight', label: __( 'Right, 90°', 'jumpblocks' ) },
	{ value: 180, icon: 'arrowDown', label: __( 'Down, 180°', 'jumpblocks' ) },
	{ value: 270, icon: 'arrowLeft', label: __( 'Left, 270°', 'jumpblocks' ) },
];

/**
 * Angle: a 32px dial you drag, a degree field (0–360), and four quick angles in a mini track.
 *
 * @param {Object}   props              Props.
 * @param {string}   props.label        "Angle".
 * @param {number}   props.value        Degrees.
 * @param {Function} props.onChange     `( deg ) => void`.
 * @param {Function} props.onReset      Reset.
 * @param {string}   props.state        Source state.
 * @param {number}   props.defaultValue Shown grey when unset.
 * @return {Element} The control.
 */
export function Angle( { label = __( 'Angle', 'jumpblocks' ), value, onChange, onReset, state = 'default', defaultValue = 180 } ) {
	const deg = value ?? defaultValue;
	const rad = ( ( deg - 90 ) * Math.PI ) / 180;
	const drag = ( event ) => {
		const box = event.currentTarget.getBoundingClientRect();
		const a = Math.atan2( event.clientY - ( box.top + ( box.height / 2 ) ), event.clientX - ( box.left + ( box.width / 2 ) ) );
		onChange?.( Math.round( ( ( ( a * 180 ) / Math.PI ) + 90 + 360 ) % 360 ) );
	};
	return (
		<Row label={ label } state={ state } onReset={ onReset }>
			<div className="jb-ui-angle">
				<span
					className="jb-ui-dial"
					role="slider"
					tabIndex={ 0 }
					aria-label={ label }
					aria-valuemin={ 0 }
					aria-valuemax={ 360 }
					aria-valuenow={ deg }
					onPointerDown={ ( e ) => {
						e.currentTarget.setPointerCapture?.( e.pointerId );
						drag( e );
					} }
					onPointerMove={ ( e ) => e.buttons && drag( e ) }
					onKeyDown={ ( e ) => {
						const d = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15 }[ e.key ];
						if ( d ) {
							e.preventDefault();
							onChange?.( ( deg + d + 360 ) % 360 );
						}
					} }
				>
					<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
						<circle cx="16" cy="16" r="15" fill="#F0F2F5" stroke="#DCDCDE" />
						<line x1="16" y1="16" x2={ 16 + ( 10 * Math.cos( rad ) ) } y2={ 16 + ( 10 * Math.sin( rad ) ) } stroke={ undefined === value ? '#A7AAAD' : 'var(--jb-ui-acc)' } strokeWidth="2" strokeLinecap="round" />
						<circle cx={ 16 + ( 10 * Math.cos( rad ) ) } cy={ 16 + ( 10 * Math.sin( rad ) ) } r="2.5" fill={ undefined === value ? '#A7AAAD' : 'var(--jb-ui-acc)' } />
					</svg>
				</span>
				<Field
					type="number"
					label={ `${ label }, ${ __( 'degrees', 'jumpblocks' ) }` }
					value={ value ?? '' }
					placeholder={ String( defaultValue ) }
					min={ 0 }
					max={ 360 }
					state={ state }
					after={ <span className="jb-ui-unit">°</span> }
					onChange={ ( t ) => onChange?.( '' === t ? undefined : ( ( Number( t ) % 360 ) + 360 ) % 360 ) }
				/>
				<span className="jb-ui-mini" role="group" aria-label={ __( 'Quick angles', 'jumpblocks' ) }>
					{ QUICK.map( ( q ) => (
						<button key={ q.value } type="button" aria-label={ q.label } title={ q.label } aria-pressed={ deg === q.value } className={ deg === q.value && undefined !== value ? 'is-on' : '' } onClick={ () => onChange?.( q.value ) }>
							<KitIcon name={ q.icon } />
						</button>
					) ) }
				</span>
			</div>
		</Row>
	);
}

/* ---------------------------------------------------------------- Gradient */

/**
 * The fill track: Color · Gradient · None (text, highlight, background, overlay).
 *
 * @param {Object}   props          Props.
 * @param {string}   props.value    `color`, `gradient` or `none`.
 * @param {Function} props.onChange `( value ) => void`.
 * @param {string}   props.state    Source state.
 * @param {string}   props.label    Group name.
 * @return {Element} The track.
 */
export const FillTrack = ( { value, onChange, state, label } ) => (
	<Track
		label={ label }
		state={ state }
		value={ value }
		defaultValue="color"
		onChange={ onChange }
		options={ [
			{ value: 'color', label: __( 'Color', 'jumpblocks' ), icon: 'bgColor' },
			{ value: 'gradient', label: __( 'Gradient', 'jumpblocks' ), icon: 'bgGradient' },
			{ value: 'none', label: __( 'None', 'jumpblocks' ), icon: 'dash' },
		] }
	/>
);

/**
 * CSS for a gradient value.
 *
 * @param {Object}   g       `{ type, angle, stops: [ { color, position } ] }`.
 * @param {Function} resolve Stored color → CSS.
 * @return {string} CSS gradient.
 */
export const gradientCss = ( g, resolve = ( c ) => c ) => {
	const stops = ( g.stops ?? [] ).map( ( s ) => `${ resolve( s.color ) } ${ s.position }%` ).join( ', ' );
	return 'radial' === g.type ? `radial-gradient(circle, ${ stops })` : `linear-gradient(${ g.angle ?? 90 }deg, ${ stops })`;
};

/**
 * Where the "+" sits: the middle of the widest gap between stops, where a new stop is most useful.
 *
 * @param {Array} stops `{ position }`, sorted.
 * @return {number} Percent.
 */
const widestGap = ( stops ) => {
	const at = [ 0, ...stops.map( ( s ) => s.position ), 100 ].sort( ( a, b ) => a - b );
	let best = [ 0, 100 ];
	for ( let i = 1; i < at.length; i++ ) {
		if ( at[ i ] - at[ i - 1 ] > best[ 1 ] - best[ 0 ] || ( 0 === best[ 0 ] && 100 === best[ 1 ] ) ) {
			best = [ at[ i - 1 ], at[ i ] ];
		}
	}
	return ( best[ 0 ] + best[ 1 ] ) / 2;
};

/**
 * Gradient: site gradients (one click each), then the bar with Linear · Radial on its label row.
 * The stops are the dots on the bar: click one for the color picker titled "Stop 2 of 3" with Stop
 * position and Remove stop (only with 3 stops); drag to move, or off the bar up or down to remove
 * (only with 3 stops); click the bar to add (up to 3). No
 * stop list in the panel. Angle under it for Linear.
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.value         `{ type, angle, stops }`.
 * @param {Function} props.onChange      `( value ) => void`.
 * @param {Function} props.onReset       Reset.
 * @param {Array}    props.siteGradients `{ slug, name, value: {…} }` from Styles › Gradients.
 * @param {Array}    props.siteColors    For the stop picker.
 * @param {Array}    props.themeColors   For the stop picker.
 * @param {Function} props.resolveColor  Stored color → CSS.
 * @param {string}   props.state         Source state.
 * @param {number}   props.openStop      Draw this stop's picker open (specimen page).
 * @return {Element} The control.
 */
export function Gradient( { value, onChange, onReset, siteGradients = [], siteColors, themeColors, resolveColor = ( c ) => c, state = 'default', openStop } ) {
	const g = value ?? { type: 'linear', angle: 90, stops: [ { color: '#1d4d3a', position: 0 }, { color: '#e2b04a', position: 100 } ] };
	const [ selected, setSelected ] = useState( null );
	// A stop dragged off the bar, up or down, is removed on release (Michael, 2026-12-10). Only with 3.
	const [ removing, setRemoving ] = useState( null );
	const dragged = useRef( false );
	const bar = useRef();
	const dots = useRef( [] );
	const stops = g.stops ?? [];
	const set = ( patch ) => onChange?.( { ...g, ...patch } );
	const setStop = ( i, patch ) => set( { stops: stops.map( ( s, j ) => ( j === i ? { ...s, ...patch } : s ) ) } );
	const at = ( event ) => {
		const box = bar.current.getBoundingClientRect();
		return Math.round( Math.min( 100, Math.max( 0, ( ( event.clientX - box.left ) / box.width ) * 100 ) ) );
	};
	const shown = openStop ?? selected;
	const siteSlug = siteGradients.find( ( sg ) => JSON.stringify( sg.value ) === JSON.stringify( g ) )?.slug;
	return (
		<>
			{ siteGradients.length > 0 && (
				<Row label={ __( 'Site gradients', 'jumpblocks' ) } state={ siteSlug ? 'set' : 'default' }>
					<div className="jb-ui-gradient-presets">
						{ siteGradients.map( ( sg ) => (
							<button key={ sg.slug } type="button" aria-label={ sg.name } title={ sg.name } aria-pressed={ sg.slug === siteSlug } className={ sg.slug === siteSlug ? 'is-on' : '' } style={ { background: gradientCss( sg.value, resolveColor ) } } onClick={ () => onChange?.( sg.value ) } />
						) ) }
					</div>
				</Row>
			) }
			<Row
				label={ __( 'Gradient', 'jumpblocks' ) }
				state={ state }
				onReset={ onReset }
				trailing={
					<ModeTracks
						state={ state }
						tracks={ [
							{
								label: __( 'Gradient type', 'jumpblocks' ),
								value: g.type ?? 'linear',
								onChange: ( type ) => set( { type } ),
								options: [
									{ value: 'linear', icon: 'linear', title: __( 'Linear', 'jumpblocks' ) },
									{ value: 'radial', icon: 'radial', title: __( 'Radial', 'jumpblocks' ) },
								],
							},
						] }
					/>
				}
			>
				<div className="jb-ui-gradient-bar">
					<span
						ref={ bar }
						className="jb-ui-gradient-bar__fill"
						style={ { background: gradientCss( { ...g, type: 'linear', angle: 90 }, resolveColor ) } }
						role="button"
						tabIndex={ stops.length < 3 ? 0 : -1 }
						aria-label={ stops.length < 3 ? __( 'Add a stop', 'jumpblocks' ) : undefined }
						onKeyDown={ ( e ) => {
							if ( ( 'Enter' === e.key || ' ' === e.key ) && stops.length < 3 ) {
								e.preventDefault();
								const next = [ ...stops, { color: stops[ 0 ]?.color ?? '#000000', position: widestGap( stops ) } ].sort( ( a, b ) => a.position - b.position );
								set( { stops: next } );
							}
						} }
						onClick={ ( e ) => {
							if ( stops.length >= 3 || e.target !== bar.current ) {
								return;
							}
							const position = at( e );
							const next = [ ...stops, { color: stops[ 0 ]?.color ?? '#000000', position } ].sort( ( a, b ) => a.position - b.position );
							set( { stops: next } );
							setSelected( next.findIndex( ( s ) => s.position === position ) );
						} }
					/>
					{ stops.length < 3 && (
						<span className="jb-ui-gradient-bar__add" aria-hidden="true" style={ { left: `${ widestGap( stops ) }%` } }>
							+
						</span>
					) }
					{ stops.map( ( s, i ) => (
						<button
							key={ i }
							ref={ ( el ) => ( dots.current[ i ] = el ) }
							type="button"
							className={ `jb-ui-gradient-stop${ shown === i ? ' is-selected' : '' }${ removing === i ? ' is-removing' : '' }` }
							style={ { left: `${ s.position }%`, background: resolveColor( s.color ) } }
							aria-label={ stopTitle( i + 1, stops.length ) }
							onPointerDown={ ( e ) => {
								dragged.current = false;
								e.currentTarget.setPointerCapture?.( e.pointerId );
							} }
							onPointerMove={ ( e ) => {
								if ( ! e.buttons ) {
									return;
								}
								dragged.current = true;
								const box = bar.current.getBoundingClientRect();
								const off = stops.length > 2 && ( e.clientY < box.top - 32 || e.clientY > box.bottom + 32 );
								setRemoving( off ? i : null );
								if ( ! off ) {
									setStop( i, { position: at( e ) } );
								}
							} }
							onPointerUp={ () => {
								if ( removing === i ) {
									set( { stops: stops.filter( ( _, j ) => j !== i ) } );
									setSelected( null );
								}
								setRemoving( null );
							} }
							// A drag is not a click: releasing one does not open the stop's picker.
							onClick={ () => ! dragged.current && setSelected( selected === i ? null : i ) }
						/>
					) ) }
				</div>
			</Row>
			{ null !== shown && undefined !== shown && stops[ shown ] && (
				<Floating inline={ undefined !== openStop } anchor={ dots.current[ shown ] } onClose={ () => setSelected( null ) }>
					<ColorPicker
						title={ stopTitle( shown + 1, stops.length ) }
						value={ stops[ shown ].color }
						siteColors={ siteColors }
						themeColors={ themeColors }
						onClose={ () => setSelected( null ) }
						onChange={ ( color ) => setStop( shown, { color } ) }
						footStart={
							3 === stops.length ? (
								<button
									type="button"
									className="jb-ui-link is-destructive"
									onClick={ () => {
										set( { stops: stops.filter( ( _, j ) => j !== shown ) } );
										setSelected( null );
									} }
								>
									{ __( 'Remove stop', 'jumpblocks' ) }
								</button>
							) : (
								<span />
							)
						}
					>
						<div className="jb-ui-pop__section">{ __( 'Stop position', 'jumpblocks' ) }</div>
						<Slider label={ __( 'Stop position', 'jumpblocks' ) } value={ stops[ shown ].position } onChange={ ( position ) => setStop( shown, { position } ) } />
					</ColorPicker>
				</Floating>
			) }
			{ 'radial' !== g.type && <Angle value={ g.angle } state={ state } onChange={ ( angle ) => set( { angle } ) } defaultValue={ 90 } /> }
		</>
	);
}

/* ---------------------------------------------------------------- Duration and Easing */

/** The duration steps (BRIEF-ROUND-DECISIONS §2). None only where 0 is meaningful. */
export const DURATION_STEPS = [
	{ value: 0, label: __( 'None', 'jumpblocks' ) },
	{ value: 150, label: __( 'Fast', 'jumpblocks' ) },
	{ value: 300, label: __( 'Normal', 'jumpblocks' ) },
	{ value: 600, label: __( 'Slow', 'jumpblocks' ) },
	{ value: 1000, label: __( 'Slower', 'jumpblocks' ) },
];

/** The seconds variant (slides): 3 · 5 · 7 · 10 s, stored as ms. */
export const SECONDS_STEPS = [ 3000, 5000, 7000, 10000 ].map( ( ms ) => ( { value: ms, label: `${ ms / 1000 } s` } ) );

/**
 * A time for display: under 1 s in ms ("240 ms"), from 1 s up in s ("1.6 s"). Exact, because the
 * Duration field is edited from this text.
 *
 * @param {number} ms Milliseconds.
 * @return {string} Display text.
 */
export const formatMs = ( ms ) => ( ms < 1000 ? `${ ms } ms` : `${ ms / 1000 } s` );

/**
 * Typed text to ms: "1.6s" and "1600" both store 1600; "240ms" stores 240.
 *
 * @param {string} text Typed text.
 * @return {number|null} Milliseconds, or null when it is not a time.
 */
export function parseMs( text ) {
	const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|s)?\s*$/i.exec( String( text ?? '' ) );
	if ( ! m ) {
		return null;
	}
	const n = Number( m[ 1 ] );
	return Math.round( 's' === ( m[ 2 ] ?? '' ).toLowerCase() ? n * 1000 : n );
}

/**
 * Duration: steps whose value shows under the name, with Steps · Custom for any exact value. Zero
 * shows as "None · 0 ms" with the set dot, never empty. Every block stores ms. The Custom field's
 * text includes its unit, so a bare number is always ms.
 *
 * @param {Object}   props              Props.
 * @param {string}   props.label        "Duration", "Start after", "Time per slide".
 * @param {number}   props.value        Milliseconds (undefined = default).
 * @param {Function} props.onChange     `( ms ) => void`.
 * @param {Function} props.onReset      Reset.
 * @param {number}   props.defaultValue The default, outlined when unset.
 * @param {boolean}  props.none         Offer None (0).
 * @param {boolean}  props.seconds      The seconds variant.
 * @param {number}   props.max          Upper bound (error past it).
 * @param {string}   props.maxMessage   The error text.
 * @param {string}   props.state        Source state.
 * @param {string}   props.mode         Forced mode (specimen page).
 * @param {boolean}  props.focus        Forced focus on the custom field.
 * @return {Element} The control.
 */
export function Duration( { label = __( 'Duration', 'jumpblocks' ), value, onChange, onReset, defaultValue = 300, none = false, seconds = false, max, maxMessage, state = 'default', mode: forcedMode, focus } ) {
	const steps = seconds ? SECONDS_STEPS : DURATION_STEPS.filter( ( s ) => none || 0 !== s.value );
	const onStep = undefined === value || steps.some( ( s ) => s.value === value );
	const [ mode, setMode ] = useState( onStep ? 'steps' : 'custom' );
	const shownMode = forcedMode ?? mode;
	// What is being typed, and the value it goes with: any other value came from outside, so it shows.
	const [ draft, setDraft ] = useState( null );
	const tooLong = undefined !== max && undefined !== value && value > max;
	const formatted = undefined === value ? '' : formatMs( value );
	return (
		<Row
			label={ label }
			state={ state }
			onReset={ onReset }
			error={ tooLong ? maxMessage : undefined }
			trailing={
				<ModeTracks
					state={ state }
					tracks={ [
						valueTypeTrack( shownMode, ( next ) => {
							setMode( next );
							if ( 'steps' === next && undefined !== value ) {
								onChange?.( steps.reduce( ( best, s ) => ( Math.abs( s.value - value ) < Math.abs( best.value - value ) ? s : best ), steps[ 0 ] ).value );
							}
						} ),
					] }
				/>
			}
		>
			{ 'steps' === shownMode ? (
				<Track
					label={ label }
					state={ state }
					value={ value }
					defaultValue={ defaultValue }
					onChange={ onChange }
					options={ steps.map( ( s ) => ( { value: s.value, label: s.label, sub: seconds ? undefined : formatMs( s.value ) } ) ) }
				/>
			) : (
				<Field
					label={ label }
					state={ state }
					focus={ focus }
					error={ tooLong ? maxMessage : undefined }
					value={ draft && draft.value === value ? draft.text : formatted }
					placeholder={ formatMs( defaultValue ) }
					onChange={ ( text ) => {
						const ms = parseMs( text );
						setDraft( { text, value: ms ?? value } );
						if ( null !== ms ) {
							onChange?.( ms );
						}
					} }
					onBlur={ () => setDraft( null ) }
				/>
			) }
		</Row>
	);
}

/** Easing names, in order (BRIEF-ROUND-DECISIONS §2). */
export const EASINGS = [
	{ value: 'linear', label: __( 'Linear', 'jumpblocks' ) },
	{ value: 'smooth', label: __( 'Smooth', 'jumpblocks' ) },
	{ value: 'ease-in', label: __( 'Ease in', 'jumpblocks' ) },
	{ value: 'ease-out', label: __( 'Ease out', 'jumpblocks' ) },
	{ value: 'bounce', label: __( 'Bounce', 'jumpblocks' ) },
];

/**
 * Easing: its own inline dropdown row under Duration.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.value    Easing.
 * @param {Function} props.onChange `( value ) => void`.
 * @param {Function} props.onReset  Reset.
 * @param {string}   props.state    Source state.
 * @param {Array}    props.items    Override the list (a block's own easings).
 * @return {Element} The row.
 */
export const Easing = ( { value, onChange, onReset, state = 'default', items = EASINGS } ) => (
	<Row label={ __( 'Easing', 'jumpblocks' ) } state={ state } onReset={ onReset } layout="inline">
		<Dropdown label={ __( 'Easing', 'jumpblocks' ) } items={ items } value={ value } placeholder={ __( 'Smooth', 'jumpblocks' ) } state={ state } onChange={ onChange } />
	</Row>
);

/**
 * A length of time that is not motion (Countdown timer): Hours · Min · Sec cells that read and
 * write stored minutes.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.label    "Timer length".
 * @param {number}   props.minutes  Stored minutes.
 * @param {Function} props.onChange `( minutes ) => void`.
 * @param {Function} props.onReset  Reset.
 * @param {string}   props.state    Source state.
 * @return {Element} The control.
 */
export function TimeLength( { label, minutes = 0, onChange, onReset, state = 'default' } ) {
	const total = Math.round( minutes * 60 );
	const parts = { h: Math.floor( total / 3600 ), m: Math.floor( ( total % 3600 ) / 60 ), s: total % 60 };
	const write = ( patch ) => {
		const p = { ...parts, ...patch };
		onChange?.( ( ( p.h * 3600 ) + ( p.m * 60 ) + p.s ) / 60 );
	};
	const LABELS = { h: __( 'Hours', 'jumpblocks' ), m: __( 'Min', 'jumpblocks' ), s: __( 'Sec', 'jumpblocks' ) };
	return (
		<Row label={ label } state={ state } onReset={ onReset }>
			<Cells
				label={ label }
				state={ state }
				cells={ [ 'h', 'm', 's' ].map( ( k ) => ( {
					key: k,
					label: LABELS[ k ],
					input: <input type="number" min={ 0 } aria-label={ `${ label }, ${ LABELS[ k ] }` } value={ parts[ k ] } onChange={ ( e ) => write( { [ k ]: Math.max( 0, Number( e.target.value ) || 0 ) } ) } />,
				} ) ) }
			/>
		</Row>
	);
}

/* ---------------------------------------------------------------- Media */

/**
 * Media: an image (with focal point) or a video (file, poster). Empty: a drop area with a Media
 * Library link; no focal point or cells until something is chosen.
 *
 * @param {Object}   props               Props.
 * @param {string}   props.label         "Image", "Video".
 * @param {string}   props.kind          `image` or `video`.
 * @param {Object}   props.value         `{ url, name, focal: { x, y }, poster }` (focal 0–100).
 * @param {Function} props.onChange      `( value ) => void`.
 * @param {Function} props.onOpenLibrary Opens the media library (core MediaUpload).
 * @param {Function} props.onReset       Reset.
 * @param {string}   props.state         Source state.
 * @return {Element} The rows.
 */
export function Media( { label, kind = 'image', value, onChange, onOpenLibrary, onReset, state = 'default' } ) {
	const empty = ! value?.url;
	const focal = value?.focal ?? { x: 50, y: 50 };
	const moveFocal = ( event ) => {
		const box = event.currentTarget.getBoundingClientRect();
		onChange?.( {
			...value,
			focal: {
				x: Math.round( Math.min( 100, Math.max( 0, ( ( event.clientX - box.left ) / box.width ) * 100 ) ) ),
				y: Math.round( Math.min( 100, Math.max( 0, ( ( event.clientY - box.top ) / box.height ) * 100 ) ) ),
			},
		} );
	};
	if ( empty ) {
		return (
			<Row label={ label } state={ state }>
				<button type="button" className="jb-ui-drop" onClick={ onOpenLibrary }>
					<KitIcon name="upload" />
					<span>{ 'video' === kind ? __( 'Drop a video', 'jumpblocks' ) : __( 'Drop an image', 'jumpblocks' ) }</span>
					<span className="jb-ui-link">{ __( 'Media Library', 'jumpblocks' ) }</span>
				</button>
			</Row>
		);
	}
	if ( 'video' === kind ) {
		return (
			<>
				<Row label={ label } state={ state } onReset={ onReset }>
					<Field label={ label } value={ value.name ?? value.url } state={ state } readOnly />
					<span>
						<button type="button" className="jb-ui-link" onClick={ onOpenLibrary }>
							{ __( 'Media Library', 'jumpblocks' ) }
						</button>
					</span>
				</Row>
				<Row label={ __( 'Poster', 'jumpblocks' ) } state={ value.poster ? state : 'default' }>
					<button type="button" className="jb-ui-media is-video" style={ value.poster ? { backgroundImage: `url(${ JSON.stringify( value.poster ) })` } : undefined } onClick={ onOpenLibrary } aria-label={ __( 'Choose a poster image', 'jumpblocks' ) }>
						<span className="jb-ui-media__play">
							<KitIcon name="play" />
						</span>
					</button>
				</Row>
			</>
		);
	}
	return (
		<>
			<Row label={ label } state={ state } onReset={ onReset }>
				<div
					className="jb-ui-media"
					style={ { backgroundImage: `url(${ JSON.stringify( value.url ) })`, backgroundPosition: `${ focal.x }% ${ focal.y }%` } }
					onPointerDown={ ( e ) => {
						e.currentTarget.setPointerCapture?.( e.pointerId );
						moveFocal( e );
					} }
					onPointerMove={ ( e ) => e.buttons && moveFocal( e ) }
					role="presentation"
				>
					<i className="jb-ui-media__focal" style={ { left: `${ focal.x }%`, top: `${ focal.y }%` } } />
				</div>
				<span className="jb-ui-links">
					<button type="button" className="jb-ui-link" onClick={ onOpenLibrary }>
						{ __( 'Replace', 'jumpblocks' ) }
					</button>
					<button type="button" className="jb-ui-link is-destructive" onClick={ () => onChange?.( undefined ) }>
						{ __( 'Remove', 'jumpblocks' ) }
					</button>
				</span>
			</Row>
			<Row label={ __( 'Focal point', 'jumpblocks' ) } state={ value.focal ? state : 'default' } onReset={ () => onChange?.( { ...value, focal: undefined } ) }>
				<Cells
					label={ __( 'Focal point', 'jumpblocks' ) }
					state={ state }
					cells={ [
						{ key: 'x', label: 'X', input: <input type="number" aria-label={ __( 'Focal point X', 'jumpblocks' ) } value={ focal.x } onChange={ ( e ) => onChange?.( { ...value, focal: { ...focal, x: Number( e.target.value ) } } ) } /> },
						{ key: 'y', label: 'Y', input: <input type="number" aria-label={ __( 'Focal point Y', 'jumpblocks' ) } value={ focal.y } onChange={ ( e ) => onChange?.( { ...value, focal: { ...focal, y: Number( e.target.value ) } } ) } /> },
						{ key: 'unit', unit: true, value: '%', label: __( 'Unit', 'jumpblocks' ) },
					] }
				/>
			</Row>
		</>
	);
}

/* ---------------------------------------------------------------- Slides */

/**
 * Slides: thumbnails 4 across with the chosen one ringed and a "+" tile that adds one from the
 * media library; the chosen slide's Replace and Remove sit under the grid (grammar §6, Specimen 4).
 *
 * @param {Object}   props           Props.
 * @param {Array}    props.slides    `{ id, url }` in order.
 * @param {number}   props.selected  Index of the chosen slide.
 * @param {Function} props.onSelect  `( index ) => void`.
 * @param {Function} props.onAdd     Opens the media library to add a slide.
 * @param {Function} props.onReplace Opens the media library for the chosen slide.
 * @param {Function} props.onRemove  `( index ) => void`.
 * @param {Function} props.onReset   Reset.
 * @param {string}   props.state     Source state.
 * @return {Element} The row.
 */
export function Slides( { slides = [], selected = 0, onSelect, onAdd, onReplace, onRemove, onReset, state = 'default' } ) {
	return (
		<Row label={ __( 'Slides', 'jumpblocks' ) } state={ slides.length ? state : 'default' } onReset={ onReset }>
			<div className="jb-ui-thumbs" role="listbox" aria-label={ __( 'Slides', 'jumpblocks' ) }>
				{ slides.map( ( slide, i ) => (
					<button
						key={ slide.id ?? i }
						type="button"
						role="option"
						aria-selected={ i === selected }
						aria-label={ sprintf( /* translators: %d: slide number. */ __( 'Slide %d', 'jumpblocks' ), i + 1 ) }
						className={ `jb-ui-thumb${ i === selected ? ' is-on' : '' }` }
						style={ { backgroundImage: `url(${ JSON.stringify( slide.url ) })` } }
						onClick={ () => onSelect?.( i ) }
					/>
				) ) }
				<button type="button" className="jb-ui-thumb is-add" aria-label={ __( 'Add a slide', 'jumpblocks' ) } onClick={ onAdd }>
					<KitIcon name="plus" />
				</button>
			</div>
			{ slides[ selected ] && (
				<span className="jb-ui-links">
					<button type="button" className="jb-ui-link" onClick={ onReplace }>
						{ __( 'Replace', 'jumpblocks' ) }
					</button>
					<button type="button" className="jb-ui-link is-destructive" onClick={ () => onRemove?.( selected ) }>
						{ __( 'Remove', 'jumpblocks' ) }
					</button>
				</span>
			) }
		</Row>
	);
}

/* ---------------------------------------------------------------- Background type and state track */

/** The five background types, icon over label (grammar §6). Values are Row's stored enum. */
export const BACKGROUND_TYPES = [
	{ value: 'color', label: __( 'Color', 'jumpblocks' ), icon: 'bgColor' },
	{ value: 'gradient', label: __( 'Gradient', 'jumpblocks' ), icon: 'bgGradient' },
	{ value: 'image', label: __( 'Image', 'jumpblocks' ), icon: 'bgImage' },
	{ value: 'slider', label: __( 'Slides', 'jumpblocks' ), icon: 'bgSlides' },
	{ value: 'video', label: __( 'Video', 'jumpblocks' ), icon: 'bgVideo' },
];

/**
 * Background type: one track of five, icon over label. No None: Color is the default and an unset
 * color means no background. The chosen type's settings follow (`children`).
 *
 * @param {Object}   props          Props.
 * @param {string}   props.value    Type.
 * @param {Function} props.onChange `( type ) => void`.
 * @param {Function} props.onReset  Reset.
 * @param {Array}    props.types    The block's own subset, in this order.
 * @param {string}   props.state    Source state.
 * @return {Element} The row.
 */
export const BackgroundType = ( { value, onChange, onReset, types = BACKGROUND_TYPES.map( ( t ) => t.value ), state = 'default' } ) => (
	<Row label={ __( 'Type', 'jumpblocks' ) } state={ state } onReset={ onReset }>
		<Track label={ __( 'Background type', 'jumpblocks' ) } state={ state } value={ value } defaultValue="color" onChange={ onChange } options={ BACKGROUND_TYPES.filter( ( t ) => types.includes( t.value ) ) } />
	</Row>
);

/**
 * The state track (Initial · Hover · Focus; Header's Initial · Stuck · Transparent): a normal soft
 * grey track at the top of a section with state values, icon + label, with a 5px accent dot on
 * states that hold values. Never dark.
 *
 * @param {Object}   props            Props.
 * @param {Array}    props.states     `{ value, label, icon }`.
 * @param {string}   props.value      Current state.
 * @param {Function} props.onChange   `( state ) => void`.
 * @param {string[]} props.withValues States that hold values.
 * @return {Element} The track.
 */
export const StateTrack = ( { states, value, onChange, withValues = [] } ) => (
	<div className="jb-ui-track jb-ui-state-track" role="radiogroup" aria-label={ __( 'State', 'jumpblocks' ) }>
		{ states.map( ( s ) => (
			<button key={ s.value } type="button" role="radio" aria-checked={ s.value === value } className={ s.value === value ? 'is-on' : '' } onClick={ () => onChange?.( s.value ) }>
				{ s.icon && <KitIcon name={ s.icon } /> }
				<span>{ s.label }</span>
				{ withValues.includes( s.value ) && <i className="jb-ui-state-dot" aria-label={ __( 'has values', 'jumpblocks' ) } /> }
			</button>
		) ) }
	</div>
);
