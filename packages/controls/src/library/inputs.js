/**
 * The input styles (Settings UI grammar §4): Field, Field + unit, Dropdown, Track, Toggle buttons,
 * Cells, Tiles, Color chip, Switch, plus the Stepper and the two mode tracks. There are no others.
 *
 * Every input shares one ground (`--track`, radius 6, no border) and the same seven states (§5),
 * passed as `state` (default · set · inherited · site · locked), `focus` (forced, for the specimen
 * page; real keyboard focus draws the same ring) and `error`. All are controlled: `value` in,
 * `onChange` out. None knows about attributes, breakpoints or blocks; the shared settings and the
 * renderer do that.
 */

import { __, sprintf } from '@wordpress/i18n';
import { Popover } from '@wordpress/components';
import { useId, useRef, useState } from '@wordpress/element';

import { KitIcon } from '../components/kitIcons.js';
import { colorName } from './readings.js';
import { stateClass } from './structure.js';

const locked = ( state ) => 'locked' === state;

/* ---------------------------------------------------------------- Field, Field + unit */

/**
 * A text or number field: 32px, grey, white with an accent ring on focus. The default shows as
 * the placeholder in grey; an error draws a red ring (the message is the Row's).
 *
 * @param {Object}   props             Props.
 * @param {string}   props.value       Value.
 * @param {Function} props.onChange    `( next ) => void`.
 * @param {string}   props.placeholder The default value, shown grey.
 * @param {string}   props.state       Source state.
 * @param {boolean}  props.focus       Forced focus.
 * @param {string}   props.error       Error (draws the red ring).
 * @param {string}   props.type        `text` or `number`.
 * @param {string}   props.label       Accessible name.
 * @param {string}   props.id          Input id (for the Row's label).
 * @param {Element}  props.after       Something inside the field after the text (the unit).
 * @param {Element}  props.before      Something before the text (`#` on the hex field).
 * @return {Element} The field.
 */
export function Field( { value, onChange, placeholder, state = 'default', focus, error, type = 'text', label, id, after, before, ...rest } ) {
	return (
		<div className={ `jb-ui-field ${ stateClass( state, focus, error ) }` }>
			{ before }
			<input
				id={ id }
				type={ type }
				value={ value ?? '' }
				placeholder={ placeholder }
				aria-label={ label }
				aria-invalid={ error ? true : undefined }
				readOnly={ locked( state ) }
				onChange={ ( event ) => onChange?.( event.target.value ) }
				{ ...rest }
			/>
			{ after }
		</div>
	);
}

/**
 * A number with its unit inside the field: 12px accent text at the right edge that opens a small
 * menu. Never a separate bordered box.
 *
 * @param {Object}   props              Props.
 * @param {string}   props.unit         Current unit.
 * @param {string[]} props.units        Units on offer; one unit draws as plain text.
 * @param {Function} props.onUnitChange `( unit ) => void`.
 * @param {string}   props.unitLabel    The unit button's accessible name ("Unit: px").
 * @return {Element} The field.
 */
export function UnitField( {
	unit = 'px',
	units = [],
	onUnitChange,
	unitLabel = sprintf( /* translators: %s: CSS unit. */ __( 'Unit: %s', 'jumpblocks' ), unit ),
	...props
} ) {
	const [ open, setOpen ] = useState( false );
	const anchor = useRef();
	const many = units.length > 1 && ! locked( props.state );
	return (
		<Field
			type="number"
			inputMode="decimal"
			{ ...props }
			after={
				<>
					<button
						ref={ anchor }
						type="button"
						className="jb-ui-unit"
						disabled={ ! many }
						aria-haspopup={ many ? 'menu' : undefined }
						aria-expanded={ many ? open : undefined }
						aria-label={ unitLabel }
						onClick={ () => setOpen( ! open ) }
					>
						{ unit }
					</button>
					{ open && (
						<Popover anchor={ anchor.current } className="jb-ui jb-ui-popover" placement="bottom-end" shift onClose={ () => setOpen( false ) }>
							<div className="jb-ui-menu" role="menu" style={ { width: 96 } }>
								{ units.map( ( u ) => (
									<button
										key={ u }
										type="button"
										role="menuitemradio"
										aria-checked={ u === unit }
										className={ `jb-ui-menu__item${ u === unit ? ' is-on' : '' }` }
										onClick={ () => {
											onUnitChange?.( u );
											setOpen( false );
										} }
									>
										{ u }
									</button>
								) ) }
							</div>
						</Popover>
					) }
				</>
			}
		/>
	);
}

/* ---------------------------------------------------------------- Dropdown and menus */

/**
 * A plain menu: items with an optional note on the right, dividers, an optional search.
 *
 * @param {Object}   props             Props.
 * @param {Array}    props.items       `{ value, label, note, style }` or `{ divider: true }`.
 * @param {*}        props.value       Selected value.
 * @param {Function} props.onSelect    `( value ) => void`.
 * @param {boolean}  props.search      Show a search field (font menus).
 * @param {string}   props.searchLabel Placeholder for search.
 * @return {Element} The menu.
 */
export function Menu( { items, value, onSelect, search = false, searchLabel } ) {
	const [ query, setQuery ] = useState( '' );
	const q = query.trim().toLowerCase();
	const shown = q ? items.filter( ( item ) => ! item.divider && String( item.label ).toLowerCase().includes( q ) ) : items;
	return (
		<div className="jb-ui-menu" role="menu">
			{ search && (
				<div className="jb-ui-menu__search">
					<KitIcon name="search" size={ 14 } />
					{ /* eslint-disable-next-line jsx-a11y/no-autofocus -- the menu opened to be searched */ }
					<input autoFocus value={ query } placeholder={ searchLabel } aria-label={ searchLabel } onChange={ ( e ) => setQuery( e.target.value ) } />
				</div>
			) }
			<div className="jb-ui-menu__list">
				{ shown.map( ( item, i ) =>
					item.divider ? (
						<div key={ `d${ i }` } className="jb-ui-menu__divider" role="separator" />
					) : (
						<button
							key={ String( item.value ) }
							type="button"
							role="menuitemradio"
							aria-checked={ item.value === value }
							className={ `jb-ui-menu__item${ item.value === value ? ' is-on' : '' }` }
							onClick={ () => onSelect( item.value ) }
						>
							<span style={ item.style }>{ item.label }</span>
							{ item.note && <small>{ item.note }</small> }
						</button>
					),
				) }
			</div>
		</div>
	);
}

/**
 * A dropdown: field style with a 16px chevron; opens a menu. Default shows the default's name in
 * grey; locked is read-only with no chevron.
 *
 * @param {Object}   props             Props.
 * @param {Array}    props.items       Menu items (see Menu).
 * @param {*}        props.value       Selected value.
 * @param {Function} props.onChange    `( value ) => void`.
 * @param {string}   props.placeholder What shows when nothing is set (the default's name).
 * @param {string}   props.state       Source state.
 * @param {boolean}  props.focus       Forced focus.
 * @param {string}   props.label       Accessible name.
 * @param {boolean}  props.search      Searchable menu.
 * @param {string}   props.searchLabel Search placeholder.
 * @param {string}   props.id          Button id.
 * @param {Object}   props.valueStyle  Style for the shown value (a font in its own face).
 * @param {boolean}  props.forceOpen   Draw it open (specimen page).
 * @return {Element} The dropdown.
 */
export function Dropdown( { items, value, onChange, placeholder, state = 'default', focus, label, search, searchLabel, id, valueStyle, forceOpen = false } ) {
	const [ open, setOpen ] = useState( false );
	const anchor = useRef();
	const current = items.find( ( item ) => ! item.divider && item.value === value );
	const isLocked = locked( state );
	const isOpen = ( open || forceOpen ) && ! isLocked;
	const inlineAnchor = Boolean( anchor.current?.closest( '.jb-ui-trailing' ) );
	return (
		<>
			<button
				ref={ anchor }
				id={ id }
				type="button"
				className={ `jb-ui-field jb-ui-dropdown ${ stateClass( current ? state : 'default', focus || isOpen ) }` }
				aria-haspopup="menu"
				aria-expanded={ isOpen }
				aria-label={ label ? `${ label }: ${ current?.label ?? placeholder ?? '' }` : undefined }
				aria-disabled={ isLocked || undefined }
				onClick={ () => ! isLocked && setOpen( ! open ) }
			>
				<span className="jb-ui-value" style={ current ? valueStyle ?? current.style : undefined }>
					{ current?.label ?? placeholder }
				</span>
				{ ! isLocked && (
					<span className="jb-ui-chevron">
						<KitIcon name="chevronDown" />
					</span>
				) }
			</button>
			{ isOpen && (
				<Popover
					anchor={ anchor.current }
					className="jb-ui jb-ui-popover"
					/*
					 * An inline dropdown sits at the panel's right edge: its menu opens leftward from it,
					 * and `shift` keeps any menu inside the screen. A stacked one is as wide as its field.
					 */
					placement={ inlineAnchor ? 'bottom-end' : 'bottom-start' }
					shift
					offset={ 4 }
					onClose={ () => setOpen( false ) }
				>
					<Menu
						items={ items }
						value={ value }
						search={ search }
						searchLabel={ searchLabel }
						onSelect={ ( next ) => {
							onChange?.( next );
							setOpen( false );
						} }
					/>
				</Popover>
			) }
		</>
	);
}

/* ---------------------------------------------------------------- Track and toggle buttons */

/**
 * A pick-one track. Items are text (30px), icon + label (48px) or icon only (30px, the name as
 * tooltip and aria-label), or a step with its value under it. A track never wraps unless it is an
 * approved two-row track (`twoRow`).
 *
 * Default (nothing set): the default item outlined, grey, not raised. Inherited and site-wide: the
 * shown value outlined, grey. Locked: 55%, not clickable. A locked option (`locked: true`) shows a
 * padlock after its label, says "(locked)" to screen readers, and cannot be picked; the arrow keys
 * pass over it. Every labeled option carries its label as a tooltip, for when it ellipsizes.
 *
 * @param {Object}   props               Props.
 * @param {Array}    props.options       `{ value, label, icon, sub, wide, locked }`.
 * @param {*}        props.value         Selected value (undefined = nothing set).
 * @param {*}        props.defaultValue  The value that applies when nothing is set.
 * @param {Function} props.onChange      `( value ) => void`.
 * @param {string}   props.state         Source state.
 * @param {*}        props.focusValue    Draw focus on this item (specimen page).
 * @param {string}   props.label         Group name for assistive tech.
 * @param {boolean}  props.iconOnly      Icons without words.
 * @param {boolean}  props.twoRow        An approved two-row track.
 * @param {string}   [props.describedBy] Help or a tip that explains the question.
 * @return {Element} The track.
 */
export function Track( { options, value, defaultValue, onChange, state = 'default', focusValue, label, iconOnly = false, twoRow = false, describedBy } ) {
	const shown = value ?? defaultValue;
	const labels = ! iconOnly && options.some( ( o ) => o.icon );
	const subs = options.some( ( o ) => o.sub );
	const classes = [
		'jb-ui-track',
		stateClass( state ),
		labels ? 'has-labels' : '',
		subs ? 'has-subs' : '',
		options.length >= 5 && labels ? 'is-five' : '',
		twoRow ? 'is-two-row' : '',
	];
	/*
	 * A radio group is one tab stop (ARIA APG, radio group): Tab lands on the chosen item, or the
	 * first when none is, and the arrow keys move the choice (2026-11-22, Header Setup: "arrow keys
	 * move the selection"). Every item used to be its own tab stop with no arrows.
	 */
	const current = Math.max( 0, options.findIndex( ( option ) => option.value === shown ) );
	const onKeyDown = ( event ) => {
		if ( locked( state ) ) {
			return;
		}
		const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ event.key ];
		let next = null;
		if ( undefined !== step ) {
			// Right is forward in reading order, so in a right-to-left document it goes back.
			const rtl = 'rtl' === getComputedStyle( event.currentTarget ).direction;
			const horizontal = 'ArrowRight' === event.key || 'ArrowLeft' === event.key;
			const signed = rtl && horizontal ? -step : step;
			next = current;
			do {
				next = ( next + signed + options.length ) % options.length;
			} while ( options[ next ].locked && next !== current );
		} else if ( 'Home' === event.key ) {
			next = options.findIndex( ( option ) => ! option.locked );
		} else if ( 'End' === event.key ) {
			next = options.findLastIndex( ( option ) => ! option.locked );
		}
		if ( null === next || next < 0 ) {
			return;
		}
		event.preventDefault();
		onChange?.( options[ next ].value );
		event.currentTarget.querySelectorAll( '[role="radio"]' )[ next ]?.focus();
	};

	return (
		// eslint-disable-next-line jsx-a11y/interactive-supports-focus -- The radios inside take focus; the group handles their arrow keys (APG radio group).
		<div className={ classes.filter( Boolean ).join( ' ' ) } role="radiogroup" aria-label={ label } aria-describedby={ describedBy } aria-disabled={ locked( state ) || undefined } onKeyDown={ onKeyDown }>
			{ options.map( ( option, index ) => {
				const on = option.value === shown;
				const isDefault = on && undefined === value && 'default' === state;
				return (
					<button
						key={ String( option.value ) }
						type="button"
						role="radio"
						aria-checked={ on }
						aria-label={ iconOnly ? option.label : undefined }
						aria-disabled={ option.locked || undefined }
						title={ 'string' === typeof option.label ? option.label : undefined }
						tabIndex={ ! locked( state ) && index === current ? 0 : -1 }
						className={ [ on && ! isDefault ? 'is-on' : '', isDefault ? 'is-default' : '', focusValue === option.value ? 'is-focus' : '' ].filter( Boolean ).join( ' ' ) }
						// Grow: a short last row shares the width evenly (three over two reads as two halves below).
						style={ twoRow ? { flex: `1 0 ${ option.wide ? 33.33 : 16.66 }%` } : undefined }
						onClick={ () => ! option.locked && onChange?.( option.value ) }
					>
						{ option.icon && <KitIcon name={ option.icon } /> }
						{ option.glyph && <span className="jb-ui-glyph">{ option.glyph }</span> }
						{ ! iconOnly && <span>{ option.label }</span> }
						{ option.locked && (
							<>
								<span className="jb-ui-track__lock" aria-hidden="true">
									<KitIcon name="lock" size={ 12 } />
								</span>
								<span className="jb-ui-sr">{ __( '(locked)', 'jumpblocks' ) }</span>
							</>
						) }
						{ option.sub && <span className="jb-ui-sub">{ option.sub }</span> }
					</button>
				);
			} ) }
		</div>
	);
}

/**
 * Two-option mode tracks for the label row: Linked · Separate and Steps · Custom (R2 as revised).
 * Each is its own mini track, 6px apart; never one four-button group.
 *
 * @param {Object} props        Props.
 * @param {Array}  props.tracks `{ label, value, onChange, options: [ { value, icon, title } ] }`.
 * @param {string} props.state  Source state (inherited draws the selected option outlined).
 * @return {Element} The tracks.
 */
export function ModeTracks( { tracks, state = 'default' } ) {
	return (
		<span className="jb-ui-modes">
			{ tracks.map( ( track ) => (
				<span key={ track.label } className={ `jb-ui-mini ${ stateClass( state ) }` } role="group" aria-label={ track.label }>
					{ track.options.map( ( option ) => (
						<button
							key={ option.value }
							type="button"
							aria-pressed={ option.value === track.value }
							aria-label={ option.title }
							title={ option.title }
							className={ option.value === track.value ? 'is-on' : '' }
							onClick={ () => option.value !== track.value && track.onChange?.( option.value ) }
						>
							<KitIcon name={ option.icon } />
						</button>
					) ) }
				</span>
			) ) }
		</span>
	);
}

/**
 * The Steps · Custom track, with its decided icons and tooltips.
 * @param {*} value
 * @param {*} onChange
 */
export const valueTypeTrack = ( value, onChange ) => ( {
	label: __( 'Value type', 'jumpblocks' ),
	value,
	onChange,
	options: [
		{ value: 'steps', icon: 'presetSteps', title: __( 'Preset steps', 'jumpblocks' ) },
		{ value: 'custom', icon: 'customValue', title: __( 'Custom value', 'jumpblocks' ) },
	],
} );

/**
 * The Linked · Separate track, for sides or corners.
 * @param {*} value
 * @param {*} onChange
 * @param {*} kind
 */
export const linkTrack = ( value, onChange, kind = 'sides' ) => ( {
	label: 'corners' === kind ? __( 'Link values', 'jumpblocks' ) : __( 'Link sides', 'jumpblocks' ),
	value,
	onChange,
	options: [
		{
			value: 'linked',
			icon: 'corners' === kind ? 'cornersLinked' : 'sidesLinked',
			title: 'corners' === kind ? __( 'Linked: one value for all corners', 'jumpblocks' ) : __( 'Linked: one value for all sides', 'jumpblocks' ),
		},
		{
			value: 'separate',
			icon: 'corners' === kind ? 'cornersSeparate' : 'sidesSeparate',
			title: 'corners' === kind ? __( 'Separate: each of the corners on its own', 'jumpblocks' ) : __( 'Separate: each of the sides on its own', 'jumpblocks' ),
		},
	],
} );

/**
 * Toggle buttons: several on/off at once (italic, underline, strikethrough), in the trailing slot.
 *
 * @param {Object}   props            Props.
 * @param {Array}    props.options    `{ value, icon, label }`.
 * @param {string[]} props.value      The ones that are on.
 * @param {Function} props.onChange   `( values ) => void`.
 * @param {string}   props.state      Source state.
 * @param {*}        props.focusValue Forced focus on one button.
 * @param {string}   props.label      Group name.
 * @return {Element} The buttons.
 */
export function ToggleButtons( { options, value = [], onChange, state = 'default', focusValue, label } ) {
	return (
		<span className={ `jb-ui-mini jb-ui-toggles ${ stateClass( state ) }` } role="group" aria-label={ label }>
			{ options.map( ( option ) => {
				const on = value.includes( option.value );
				return (
					<button
						key={ option.value }
						type="button"
						aria-pressed={ on }
						aria-label={ option.label }
						title={ option.label }
						tabIndex={ locked( state ) ? -1 : undefined }
						className={ [ on ? 'is-on' : '', focusValue === option.value ? 'is-focus' : '' ].filter( Boolean ).join( ' ' ) }
						onClick={ () => onChange?.( on ? value.filter( ( v ) => v !== option.value ) : [ ...value, option.value ] ) }
					>
						<KitIcon name={ option.icon } />
					</button>
				);
			} ) }
		</span>
	);
}

/* ---------------------------------------------------------------- Cells */

/**
 * Cells: a grey group of values, each with a 9px uppercase label under it (R7). A cell opens
 * something (the step slider, a field) or holds a chip; the last may be the unit.
 *
 * @param {Object} props       Props.
 * @param {Array}  props.cells `{ key, value, label, title, empty, onClick, chip, unit, open, focus, input }`.
 * @param {string} props.state Source state.
 * @param {string} props.label Group name.
 * @return {Element} The cells.
 */
export function Cells( { cells, state = 'default', label } ) {
	return (
		<div className={ `jb-ui-cells ${ stateClass( state ) }` } role="group" aria-label={ label }>
			{ cells.map( ( cell ) => {
				const classes = [
					'jb-ui-cell',
					cell.unit ? 'is-unit' : '',
					undefined !== cell.chip ? 'is-chip' : '',
					cell.empty ? 'is-empty' : '',
					cell.open ? 'is-open' : '',
					cell.focus ? 'is-focus' : '',
				];
				const body = (
					<>
						{ undefined !== cell.chip ? (
							<span className={ `jb-ui-chip is-small${ cell.chip ? '' : ' is-empty' }` }>
								<span style={ cell.chip ? { background: cell.chip } : undefined } />
							</span>
						) : (
							cell.input ?? <b>{ cell.value }</b>
						) }
						<small>{ cell.label }</small>
					</>
				);
				return cell.onClick ? (
					<button
						key={ cell.key }
						type="button"
						className={ classes.filter( Boolean ).join( ' ' ) }
						aria-label={ `${ cell.label } ${ cell.value ?? '' }`.trim() }
						title={ cell.title }
						aria-expanded={ cell.open ?? undefined }
						tabIndex={ locked( state ) ? -1 : undefined }
						onClick={ cell.onClick }
					>
						{ body }
					</button>
				) : (
					<div key={ cell.key } className={ classes.filter( Boolean ).join( ' ' ) }>
						{ body }
					</div>
				);
			} ) }
		</div>
	);
}

/* ---------------------------------------------------------------- Tiles */

/**
 * Picture tiles: 2, 3, 4 or 5 across by picture width, 6px apart. Long lists show the first row
 * (with the chosen tile in it) and a "+N More" tile that expands in place; "Show less" collapses.
 * A Pro tile stays visible with a lock and calls `onPro` instead of choosing.
 *
 * @param {Object}   props              Props.
 * @param {Array}    props.options      `{ value, label, picture, pro }`.
 * @param {*}        props.value        Chosen value.
 * @param {*}        props.defaultValue Applies when nothing is set.
 * @param {Function} props.onChange     `( value ) => void`.
 * @param {number}   props.columns      2–5.
 * @param {boolean}  props.collapse     Long list: first row + More.
 * @param {boolean}  props.iconOnly     Name as tooltip and aria-label only.
 * @param {string}   props.state        Source state.
 * @param {*}        props.focusValue   Forced focus.
 * @param {Function} props.onPro        Opens the Pro note.
 * @param {string}   props.label        Group name.
 * @param {boolean}  props.startOpen    Expanded at first (specimen page).
 * @return {Element} The tiles.
 */
export function Tiles( { options, value, defaultValue, onChange, columns = 3, collapse = false, iconOnly = false, state = 'default', focusValue, onPro, label, startOpen = false } ) {
	const [ expanded, setExpanded ] = useState( startOpen );
	const shown = value ?? defaultValue;
	let visible = options;
	let more = 0;
	if ( collapse && ! expanded && options.length > columns ) {
		const at = Math.max( 0, options.findIndex( ( o ) => o.value === shown ) );
		const row = options.slice( 0, columns - 1 );
		if ( at >= columns - 1 ) {
			row[ columns - 2 ] = options[ at ];
		}
		visible = row;
		more = options.length - row.length;
	}
	return (
		<div className={ `jb-ui-tiles is-${ columns } ${ stateClass( state ) }` } role="radiogroup" aria-label={ label }>
			{ visible.map( ( option ) => {
				const on = option.value === shown;
				const isDefault = on && undefined === value && 'default' === state;
				return (
					<button
						key={ String( option.value ) }
						type="button"
						role="radio"
						aria-checked={ on }
						aria-label={ option.label }
						title={ iconOnly ? option.label : undefined }
						tabIndex={ locked( state ) ? -1 : undefined }
						className={ [ 'jb-ui-tile', on && ! isDefault ? 'is-on' : '', isDefault ? 'is-default' : '', option.pro ? 'is-pro' : '', focusValue === option.value ? 'is-focus' : '' ].filter( Boolean ).join( ' ' ) }
						onClick={ () => ( option.pro ? onPro?.( option ) : onChange?.( option.value ) ) }
					>
						{ option.pro && (
							<span className="jb-ui-tile__lock">
								<KitIcon name="lock" size={ 12 } />
							</span>
						) }
						{ option.picture ?? <span className="jb-ui-tile__pic" /> }
						{ ! iconOnly && <span>{ option.label }</span> }
					</button>
				);
			} ) }
			{ more > 0 && (
				<button type="button" className="jb-ui-tile is-more" aria-expanded={ false } onClick={ () => setExpanded( true ) }>
					<span className="jb-ui-tile__more">+{ more }</span>
					<span>{ __( 'More', 'jumpblocks' ) }</span>
				</button>
			) }
			{ collapse && expanded && options.length > columns && (
				<button type="button" className="jb-ui-tile is-more" aria-expanded onClick={ () => setExpanded( false ) }>
					<KitIcon name="chevronDown" />
					<span>{ __( 'Show less', 'jumpblocks' ) }</span>
				</button>
			) }
		</div>
	);
}

/* ---------------------------------------------------------------- Chip, switch, stepper */

/**
 * A color chip: 30px, radius 8, at the right end of the label row; opens the floating picker. An
 * empty chip is a checkerboard.
 *
 * @param {Object}   props         Props.
 * @param {string}   props.color   CSS color (resolved) or empty.
 * @param {string}   props.state   Source state.
 * @param {boolean}  props.focus   Forced focus.
 * @param {boolean}  props.open    Its picker is open (2px ring, white gap).
 * @param {Function} props.onClick Opens the picker.
 * @param {string}   props.label   Accessible name ("Text color").
 * @param {string}   props.title   Tooltip: the chosen color's name (`colorName()`); else the color itself.
 * @param {*}        props.chipRef
 * @param {*}        props.small
 * @return {Element} The chip.
 */
export const ColorChip = ( { color, state = 'default', focus, open, onClick, label, title, chipRef, small = false } ) => (
	<button
		ref={ chipRef }
		type="button"
		className={ `jb-ui-chip ${ stateClass( state, focus ) }${ open ? ' is-open' : '' }${ color ? '' : ' is-empty' }${ small ? ' is-small' : '' }` }
		aria-label={ label }
		aria-expanded={ open }
		title={ title ?? colorName( color ) }
		tabIndex={ locked( state ) ? -1 : undefined }
		onClick={ onClick }
	>
		<span style={ color ? { background: color } : undefined } />
	</button>
);

/**
 * A switch: 36×20, off grey, on accent, at the right end of the label row. A switch row has no
 * label row of its own: the switch is its label row's control.
 *
 * @param {Object}   props               Props.
 * @param {boolean}  props.checked       On.
 * @param {Function} props.onChange      `( next ) => void`.
 * @param {string}   props.state         Source state.
 * @param {boolean}  props.focus         Forced focus.
 * @param {string}   props.label         Accessible name.
 * @param {string}   [props.describedBy] Help or a tip that explains it.
 * @return {Element} The switch.
 */
export const Switch = ( { checked = false, onChange, state = 'default', focus, label, describedBy } ) => (
	<button
		type="button"
		role="switch"
		aria-checked={ checked }
		aria-label={ label }
		aria-describedby={ describedBy }
		aria-disabled={ locked( state ) || undefined }
		tabIndex={ locked( state ) ? -1 : undefined }
		className={ `jb-ui-switch ${ stateClass( state, focus ) }${ checked ? ' is-on' : '' }` }
		onClick={ () => onChange?.( ! checked ) }
	>
		<span />
	</button>
);

/**
 * A stepper for counts: − n +, inline. The number types; min, max and step come from the block.
 *
 * @param {Object}   props              Props.
 * @param {number}   props.value        Value (undefined = default).
 * @param {number}   props.defaultValue Shown grey when nothing is set.
 * @param {Function} props.onChange     `( next ) => void`.
 * @param {number}   props.min          Minimum.
 * @param {number}   props.max          Maximum.
 * @param {number}   props.step         Step.
 * @param {string}   props.state        Source state.
 * @param {boolean}  props.focus        Forced focus.
 * @param {string}   props.label        Accessible name.
 * @return {Element} The stepper.
 */
export function Stepper( { value, defaultValue, onChange, min = 1, max = 12, step = 1, state = 'default', focus, label } ) {
	const id = useId();
	const shown = value ?? defaultValue ?? min;
	const clamp = ( n ) => Math.min( max, Math.max( min, n ) );
	return (
		<span className={ `jb-ui-stepper ${ stateClass( undefined === value && 'default' === state ? 'default' : state, focus ) }` } role="group" aria-label={ label }>
			<button type="button" aria-label={ __( 'Fewer', 'jumpblocks' ) } disabled={ shown <= min } tabIndex={ locked( state ) ? -1 : undefined } onClick={ () => onChange?.( clamp( shown - step ) ) }>
				<KitIcon name="minus" size={ 14 } />
			</button>
			<input
				id={ id }
				type="number"
				inputMode="numeric"
				aria-label={ label }
				value={ shown }
				min={ min }
				max={ max }
				step={ step }
				readOnly={ locked( state ) }
				onChange={ ( event ) => {
					const n = Number( event.target.value );
					if ( Number.isFinite( n ) && '' !== event.target.value ) {
						onChange?.( clamp( n ) );
					}
				} }
			/>
			<button type="button" aria-label={ __( 'More', 'jumpblocks' ) } disabled={ shown >= max } tabIndex={ locked( state ) ? -1 : undefined } onClick={ () => onChange?.( clamp( shown + step ) ) }>
				<KitIcon name="plus" size={ 14 } />
			</button>
		</span>
	);
}
