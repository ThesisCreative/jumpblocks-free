/**
 * The icon picker — a searchable grid behind a swatch. ADR-015.
 *
 * ## Search is the primary path, categories are the browse path
 *
 * Nobody scrolls a grid to find `chevron-right`; they type "chev". But a designer who does not yet
 * know what they want needs somewhere to look, and an undifferentiated wall of 127 icons is not it.
 * So the field is focused on open and the category chips are there for the other case.
 *
 * The empty state **names the query** — "No icon matches 'sparkle'" — because a missing icon should
 * read as a gap in our set rather than as a broken search. Our set is curated and deliberately
 * incomplete (ADR-015, resolved on acceptance), so this state is expected rather than exceptional,
 * and it is the only signal we get about which icons to add next.
 *
 * ## The picker draws from the editor-only index
 *
 * `ICONS` carries every icon's markup so the grid can draw them. The front end never sees it — it
 * reads one file per rendered icon through `JumpBlocks\Icons\Library`. That split is what keeps a
 * 127-icon set (or a 1,600-icon one) off the page budget.
 */

import { useMemo, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, Dropdown, TextControl } from '@wordpress/components';

import { NEXT_CONTROL_PROPS, NEXT_SIZE_PROPS } from './wp.js';

/**
 * One icon, drawn from stored inner markup.
 *
 * `dangerouslySetInnerHTML` is the right tool and a poor name here: the markup is generated at build
 * time from `lucide-static` by our own script and committed — it is no more user input than the
 * stylesheet is.
 *
 * A custom icon's body is not ours, but it reaches this only after `JumpBlocks\Icons\Sanitizer`
 * reduced it to shape elements on the server.
 *
 * @param {Object}  props           Component props.
 * @param {string}  props.body      Inner SVG markup.
 * @param {number}  [props.size]    Pixel size.
 * @param {string}  [props.viewBox] A custom icon's own viewBox.
 * @param {boolean} [props.color]   A custom icon follows the text color.
 * @return {Element} The icon.
 */
export function Icon( { body, size = 20, viewBox, color } ) {
	// A custom icon (ADR-097) carries its own viewBox and draws with its own fills; everything else
	// is Lucide's 24×24 stroke grid.
	const paint = viewBox
		? { viewBox, fill: color ? 'currentColor' : undefined }
		: {
			viewBox: '0 0 24 24',
			fill: 'none',
			stroke: 'currentColor',
			strokeWidth: '2',
			strokeLinecap: 'round',
			strokeLinejoin: 'round',
		};

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={ size }
			height={ size }
			{ ...paint }
			aria-hidden="true"
			focusable="false"
			dangerouslySetInnerHTML={ { __html: body } }
		/>
	);
}

/**
 * Find an icon in the index by its namespaced name.
 *
 * @param {Array}  icons Index entries.
 * @param {string} set   Namespace, e.g. `lucide`.
 * @param {*}      value Stored `set/name` value.
 * @return {Object|undefined} The entry.
 */
export function findIcon( icons, set, value ) {
	if ( 'string' !== typeof value ) {
		return undefined;
	}
	// An entry may name its own set (custom icons do); the rest belong to `set`.
	return icons.find( ( icon ) => `${ icon.set ?? set }/${ icon.name }` === value );
}

/**
 * @param {Object}   props                Component props.
 * @param {*}        props.value          Stored `set/name`, or undefined.
 * @param {Function} props.onChange       Receives the next value, or undefined when cleared.
 * @param {Array}    props.icons          Index entries.
 * @param {Array}    props.categories     Category names, in display order.
 * @param {string}   props.set            Namespace the index belongs to.
 * @param {string}   [props.label]        Accessible name for the trigger.
 * @param {Function} [props.renderToggle] `( { isOpen, onToggle, selected } ) => Element`: a
 *                                        different trigger (the settings UI icon field).
 * @param {string}   [props.placement]    Popover placement.
 * @return {Element} The picker.
 */
export function IconPicker( {
	value,
	onChange,
	icons,
	categories,
	set,
	label = __( 'Icon', 'jumpblocks' ),
	renderToggle,
	placement = 'left-start',
} ) {
	const [ query, setQuery ] = useState( '' );
	const [ category, setCategory ] = useState( '' );
	const searchRef = useRef( null );

	const selected = findIcon( icons, set, value );

	const matches = useMemo( () => {
		const words = query.toLowerCase().split( /\s+/ ).filter( Boolean );
		return icons.filter( ( icon ) => {
			if ( category && icon.category !== category ) {
				return false;
			}
			if ( ! words.length ) {
				return true;
			}
			// Name and keywords together, so "warning" finds `circle-alert` and "home" finds
			// `house` — the two cases where the icon's own name is not what anyone would type.
			const haystack = `${ icon.name } ${ icon.keywords }`;
			return words.every( ( word ) => haystack.includes( word ) );
		} );
	}, [ icons, query, category ] );

	return (
		<Dropdown
			className="jb-icon-picker"
			popoverProps={ { placement, shift: true } }
			// Focus the field on open: search is the primary path, and a picker that opens with the
			// cursor nowhere makes the designer click before they can type.
			onToggle={ ( open ) => open && setTimeout( () => searchRef.current?.focus(), 50 ) }
			renderToggle={ ( { isOpen, onToggle } ) => renderToggle ? renderToggle( { isOpen, onToggle, selected } ) : (
				<Button
					className="jb-icon-picker__trigger"
					aria-expanded={ isOpen }
					aria-label={ label }
					onClick={ onToggle }
				>
					{ selected ? (
						<Icon body={ selected.body } viewBox={ selected.viewBox } color={ selected.color } />
					) : (
						<span className="jb-icon-picker__empty" aria-hidden="true" />
					) }
					<span className="jb-icon-picker__name">
						{ selected ? selected.label ?? selected.name : __( 'None', 'jumpblocks' ) }
					</span>
				</Button>
			) }
			renderContent={ ( { onClose } ) => (
				<div className="jb-icon-panel">
					<TextControl
						ref={ searchRef }
						className="jb-icon-panel__search"
						label={ __( 'Search icons', 'jumpblocks' ) }
						hideLabelFromVision
						value={ query }
						placeholder={ __( 'Search icons…', 'jumpblocks' ) }
						onChange={ setQuery }
						{ ...NEXT_CONTROL_PROPS }
						{ ...NEXT_SIZE_PROPS }
					/>

					<div className="jb-icon-panel__chips">
						<button
							type="button"
							className={ category ? 'jb-icon-chip' : 'jb-icon-chip is-on' }
							onClick={ () => setCategory( '' ) }
						>
							{ __( 'All', 'jumpblocks' ) }
						</button>
						{ categories.map( ( name ) => (
							<button
								key={ name }
								type="button"
								className={ name === category ? 'jb-icon-chip is-on' : 'jb-icon-chip' }
								onClick={ () => setCategory( name === category ? '' : name ) }
							>
								{ name }
							</button>
						) ) }
					</div>

					{ matches.length ? (
						<div className="jb-icon-panel__grid" role="listbox" aria-label={ label }>
							{ matches.map( ( icon ) => {
								const id = `${ icon.set ?? set }/${ icon.name }`;
								return (
									<button
										key={ id }
										type="button"
										role="option"
										aria-selected={ id === value }
										data-icon={ id }
										className="jb-icon-cell"
										title={ icon.label ?? icon.name }
										onClick={ () => {
											onChange( id );
											onClose();
										} }
									>
										<Icon
											body={ icon.body }
											size={ 22 }
											viewBox={ icon.viewBox }
											color={ icon.color }
										/>
									</button>
								);
							} ) }
						</div>
					) : (
						/*
						 * Naming the query matters more here than in most empty states: the set is
						 * curated and deliberately incomplete, so this is the only signal we get
						 * about which icons to add — and for the designer it reads as "we don't
						 * have that" rather than "search is broken".
						 */
						<p className="jb-icon-panel__none">
							{ sprintf(
								/* translators: %s: the search query. */
								__( 'No icon matches “%s”.', 'jumpblocks' ),
								query,
							) }
						</p>
					) }

					{ selected && (
						<div className="jb-icon-panel__footer">
							<Button
								variant="tertiary"
								onClick={ () => {
									onChange( undefined );
									onClose();
								} }
							>
								{ __( 'Remove icon', 'jumpblocks' ) }
							</Button>
						</div>
					) }
				</div>
			) }
		/>
	);
}

export default IconPicker;
