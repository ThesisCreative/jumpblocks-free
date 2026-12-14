/**
 * The four approved Field variants (Phase 2 exceptions, approved 2026-11-19): code, tag, icon and
 * date. Each is the Field's ground and states (§4, §5) with one difference, and nothing else; see
 * docs/settings-ui-handoff/PHASE2-EXCEPTIONS.md. Do not add a fifth without asking.
 */

import { __, sprintf } from '@wordpress/i18n';
import { DateTimePicker, Popover } from '@wordpress/components';
import { useMemo, useRef, useState } from '@wordpress/element';

import { KitIcon } from '../components/kitIcons.js';
import { Icon, IconPicker } from '../components/IconPicker.js';
import { stateClass } from './structure.js';

const locked = ( state ) => 'locked' === state;

/* ---------------------------------------------------------------- Code field */

/**
 * Code field: the Field, multi-line and monospaced, always stacked. For custom CSS; the scoping
 * rules go in the placeholder, never in a note.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.value       Code.
 * @param {Function} props.onChange    `( next ) => void`.
 * @param {string}   props.placeholder Shown when empty.
 * @param {string}   props.state       Source state.
 * @param {boolean}  props.focus       Forced focus.
 * @param {string}   props.error       Error (red ring; the message is the Row's).
 * @param {string}   props.label       Accessible name.
 * @param {string}   props.id          Textarea id.
 * @param {number}   props.rows        Visible lines.
 * @return {Element} The field.
 */
export function CodeField( { value, onChange, placeholder, state = 'default', focus, error, label, id, rows = 6 } ) {
	return (
		<div className={ `jb-ui-field jb-ui-code ${ stateClass( state, focus, error ) }` }>
			<textarea
				id={ id }
				rows={ rows }
				value={ value ?? '' }
				placeholder={ placeholder }
				aria-label={ label }
				aria-invalid={ error ? true : undefined }
				readOnly={ locked( state ) }
				spellCheck={ false }
				autoCapitalize="off"
				autoCorrect="off"
				onChange={ ( event ) => onChange?.( event.target.value ) }
			/>
		</div>
	);
}

/* ---------------------------------------------------------------- Tag field */

/**
 * Tag field: several values at once. Chips inside the grey field; typing filters a menu of the
 * options not yet chosen. Enter takes the first match, Backspace in an empty field removes the
 * last chip. Values are only ever chosen from `options`; nothing free-typed is stored.
 *
 * @param {Object}   props             Props.
 * @param {Array}    props.options     `{ value, label }`.
 * @param {Array}    props.value       Chosen values, in the order chosen.
 * @param {Function} props.onChange    `( values ) => void`.
 * @param {string}   props.placeholder Shown when nothing is chosen.
 * @param {string}   props.state       Source state.
 * @param {boolean}  props.focus       Forced focus.
 * @param {string}   props.label       Accessible name.
 * @param {string}   props.id          Input id.
 * @param {boolean}  props.forceOpen   Draw the menu open (specimen page).
 * @return {Element} The field.
 */
export function TagField( { options = [], value = [], onChange, placeholder, state = 'default', focus, label, id, forceOpen = false } ) {
	const [ query, setQuery ] = useState( '' );
	const [ open, setOpen ] = useState( false );
	const anchor = useRef();
	const input = useRef();
	const isLocked = locked( state );
	const chosen = value.map( ( v ) => options.find( ( o ) => o.value === v ) ?? { value: v, label: String( v ) } );
	const q = query.trim().toLowerCase();
	const left = useMemo(
		() => options.filter( ( o ) => ! value.includes( o.value ) && ( ! q || String( o.label ).toLowerCase().includes( q ) ) ),
		[ options, value, q ],
	);
	const isOpen = ( open || forceOpen ) && ! isLocked;
	const add = ( v ) => {
		onChange?.( [ ...value, v ] );
		setQuery( '' );
		input.current?.focus();
	};
	const remove = ( v ) => onChange?.( value.filter( ( x ) => x !== v ) );

	return (
		<>
			{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the input inside takes the keys; the ground only forwards a click to it */ }
			<div
				ref={ anchor }
				className={ `jb-ui-field jb-ui-tags ${ stateClass( value.length ? state : 'default', focus || isOpen ) }` }
				onClick={ () => ! isLocked && input.current?.focus() }
			>
				{ chosen.map( ( item ) => (
					<span key={ String( item.value ) } className="jb-ui-tag">
						{ item.label }
						{ ! isLocked && (
							<button
								type="button"
								className="jb-ui-tag__remove"
								aria-label={ sprintf( /* translators: %s: a chosen value. */ __( 'Remove %s', 'jumpblocks' ), item.label ) }
								onClick={ ( e ) => {
									e.stopPropagation();
									remove( item.value );
								} }
							>
								<KitIcon name="close" size={ 12 } />
							</button>
						) }
					</span>
				) ) }
				{ ! isLocked && (
					<input
						ref={ input }
						id={ id }
						value={ query }
						placeholder={ value.length ? '' : placeholder }
						aria-label={ label }
						aria-expanded={ isOpen }
						aria-haspopup="listbox"
						role="combobox"
						onFocus={ () => setOpen( true ) }
						onChange={ ( e ) => {
							setQuery( e.target.value );
							setOpen( true );
						} }
						onKeyDown={ ( e ) => {
							if ( 'Enter' === e.key && left[ 0 ] ) {
								e.preventDefault();
								add( left[ 0 ].value );
							} else if ( 'Backspace' === e.key && ! query && value.length ) {
								remove( value[ value.length - 1 ] );
							} else if ( 'Escape' === e.key ) {
								setOpen( false );
							}
						} }
					/>
				) }
			</div>
			{ isOpen && (
				<Popover anchor={ anchor.current } className="jb-ui jb-ui-popover" placement="bottom-start" shift offset={ 4 } focusOnMount={ false } onClose={ () => setOpen( false ) }>
					<div className="jb-ui-menu" role="listbox" aria-label={ label } aria-multiselectable="true">
						<div className="jb-ui-menu__list">
							{ left.length ? (
								left.map( ( o ) => (
									<button key={ String( o.value ) } type="button" role="option" aria-selected={ false } className="jb-ui-menu__item" onMouseDown={ ( e ) => e.preventDefault() } onClick={ () => add( o.value ) }>
										<span>{ o.label }</span>
									</button>
								) )
							) : (
								<div className="jb-ui-menu__empty">{ q ? sprintf( /* translators: %s: what was typed. */ __( 'Nothing matches “%s”', 'jumpblocks' ), query ) : __( 'All chosen', 'jumpblocks' ) }</div>
							) }
						</div>
					</div>
				</Popover>
			) }
		</>
	);
}

/* ---------------------------------------------------------------- Icon field */

/**
 * An icon's display name: its label, or its slug as words ("circle-alert" → "Circle alert").
 *
 * @param {Object} icon Index entry.
 * @return {string} Name.
 */
const iconName = ( icon ) => icon.label ?? ( String( icon.name ).charAt( 0 ).toUpperCase() + String( icon.name ).slice( 1 ) ).replace( /-/g, ' ' );

/**
 * Icon field, as screen 05 draws it: the current icon and its name in the field, "Change" at the
 * right edge. Either opens the existing icon picker; the picker itself is unchanged (ADR-015).
 *
 * @param {Object}   props            Props.
 * @param {string}   props.value      Stored `set/name`.
 * @param {Function} props.onChange   `( value ) => void`; undefined when removed.
 * @param {Array}    props.icons      Icon index.
 * @param {Array}    props.categories Category names.
 * @param {string}   props.set        Index namespace.
 * @param {string}   props.state      Source state.
 * @param {boolean}  props.focus      Forced focus.
 * @param {string}   props.label      Accessible name.
 * @param {string}   props.id         Button id.
 * @return {Element} The field.
 */
export function IconField( { value, onChange, icons = [], categories = [], set, state = 'default', focus, label = __( 'Icon', 'jumpblocks' ), id } ) {
	const isLocked = locked( state );
	const toggle = ( { isOpen, onToggle, selected } ) => (
		<button
			id={ id }
			type="button"
			className={ `jb-ui-field jb-ui-icon-field ${ stateClass( selected ? state : 'default', focus || isOpen ) }` }
			aria-expanded={ isOpen }
			aria-haspopup="dialog"
			aria-label={ `${ label }: ${ selected ? iconName( selected ) : __( 'None', 'jumpblocks' ) }` }
			aria-disabled={ isLocked || undefined }
			onClick={ () => ! isLocked && onToggle() }
		>
			{ selected && (
				<span className="jb-ui-icon-field__glyph">
					<Icon body={ selected.body } viewBox={ selected.viewBox } color={ selected.color } size={ 16 } />
				</span>
			) }
			<span className="jb-ui-value">{ selected ? iconName( selected ) : __( 'None', 'jumpblocks' ) }</span>
			{ ! isLocked && <span className="jb-ui-field__action">{ selected ? __( 'Change', 'jumpblocks' ) : __( 'Choose', 'jumpblocks' ) }</span> }
		</button>
	);
	return <IconPicker value={ value } onChange={ onChange } icons={ icons } categories={ categories } set={ set } label={ label } renderToggle={ toggle } placement="left-start" />;
}

/* ---------------------------------------------------------------- Date field */

/**
 * Turn a stored `YYYY-MM-DDTHH:mm[:ss]` (any offset ignored) into words in the editor's locale.
 * The offset is the block's business; the field shows wall-clock time as entered.
 *
 * @param {string} value Stored date.
 * @return {string} "Dec 31, 2026, 9:00 AM", or '' when unset or unreadable.
 */
export function formatDate( value ) {
	const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec( value ?? '' );
	if ( ! m ) {
		return '';
	}
	const date = new Date( Number( m[ 1 ] ), Number( m[ 2 ] ) - 1, Number( m[ 3 ] ), Number( m[ 4 ] ), Number( m[ 5 ] ) );
	return new Intl.DateTimeFormat( undefined, { dateStyle: 'medium', timeStyle: 'short' } ).format( date );
}

/**
 * Today at 00:00, where an empty picker starts: clicking only a day then means that day, not that day at the
 * clock time of the click (disco pro-07).
 *
 * @return {string} `YYYY-MM-DDT00:00:00`.
 */
function startOfToday() {
	const now = new Date();
	return `${ now.getFullYear() }-${ String( now.getMonth() + 1 ).padStart( 2, '0' ) }-${ String( now.getDate() ).padStart( 2, '0' ) }T00:00:00`;
}

/**
 * Date field: a Field showing the date in words; clicking opens core's date and time picker in a
 * popover. Values are core's: `YYYY-MM-DDTHH:mm:ss`, no offset, seconds always 00.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.value       Stored date (local, no offset).
 * @param {Function} props.onChange    `( value ) => void`.
 * @param {string}   props.placeholder Shown when unset.
 * @param {string}   props.state       Source state.
 * @param {boolean}  props.focus       Forced focus.
 * @param {string}   props.error       Error.
 * @param {string}   props.label       Accessible name.
 * @param {string}   props.id          Button id.
 * @return {Element} The field.
 */
export function DateField( { value, onChange, placeholder = __( 'Pick a date', 'jumpblocks' ), state = 'default', focus, error, label, id } ) {
	const [ open, setOpen ] = useState( false );
	const anchor = useRef();
	const isLocked = locked( state );
	const shown = formatDate( value );
	return (
		<>
			<button
				ref={ anchor }
				id={ id }
				type="button"
				className={ `jb-ui-field jb-ui-dropdown ${ stateClass( shown ? state : 'default', focus || open, error ) }` }
				aria-haspopup="dialog"
				aria-expanded={ open }
				aria-label={ label ? `${ label }: ${ shown || placeholder }` : undefined }
				aria-disabled={ isLocked || undefined }
				onClick={ () => ! isLocked && setOpen( ! open ) }
			>
				<span className="jb-ui-value">{ shown || placeholder }</span>
				{ ! isLocked && (
					<span className="jb-ui-chevron">
						<KitIcon name="calendar" />
					</span>
				) }
			</button>
			{ open && (
				<Popover anchor={ anchor.current } className="jb-ui jb-ui-popover" placement="left-start" shift offset={ 12 } onClose={ () => setOpen( false ) }>
					<div className="jb-ui-pop jb-ui-date-pop">
						<DateTimePicker currentDate={ value ? value.slice( 0, 19 ) : startOfToday() } onChange={ ( next ) => onChange?.( next ? `${ next.slice( 0, 16 ) }:00` : '' ) } />
					</div>
				</Popover>
			) }
		</>
	);
}
