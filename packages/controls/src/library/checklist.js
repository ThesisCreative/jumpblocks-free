/**
 * The page checklist: pick pages, put them in order, and name each in the menu. ADR-129 §7.
 *
 * The one composite the settings grammar did not have (Header Setup, Layout › "Pick from my pages";
 * flagged as new on the prototype). Built from the library's own parts: a real checkbox, the Field
 * for the name, and plain buttons in the Track's look for the moves.
 *
 * ## Reordering, three ways
 *
 * - **Drag** a row by its handle (native drag and drop).
 * - **Up and Down** buttons on every row, disabled at the ends.
 * - **Arrow keys** on the handle: the keyboard twin of dragging.
 *
 * Every move is announced in a live region ("Services moved to 2 of 6"), so a screen reader hears
 * what a sighted user sees happen.
 *
 * ## The name field
 *
 * A page's title is its menu label by default, and titles run long (Corporate's Contact page is
 * "Talk to a partner this week"). The field shows the title as its placeholder; typing gives the
 * row a `label`, and clearing it goes back to the title; a renamed row shows its page's title in
 * small type under the field. Only checked rows can be renamed: a name for a page that is not in the
 * menu would be a setting with nothing to set.
 *
 * One field per row rather than a title column beside it: the field shows the title (placeholder)
 * or the new name, which keeps a row readable at the inspector's 280px as well as in a wider form.
 */

import { __, sprintf } from '@wordpress/i18n';
import { useId, useRef, useState } from '@wordpress/element';
import { Icon, chevronDown, chevronUp, dragHandle } from '@wordpress/icons';

/**
 * Move one item of a list.
 *
 * @param {Array}  list Items.
 * @param {number} from Index to take.
 * @param {number} to   Index to put it at.
 * @return {Array} A new list.
 */
const moved = ( list, from, to ) => {
	const next = list.slice();
	const [ item ] = next.splice( from, 1 );
	next.splice( to, 0, item );
	return next;
};

/**
 * @param {Object}   props          Props.
 * @param {Array}    props.items    `{ key, title, checked, label }` in order; `label` is the
 *                                  name in the menu, empty for the title.
 * @param {Function} props.onChange `( items ) => void`, the whole list each time.
 * @param {string}   props.label    The list's name, for assistive tech.
 *                                  * @return {Element} The checklist.
 */
export function PageChecklist( { items, onChange, label } ) {
	const id = useId();
	const [ said, setSaid ] = useState( '' );
	const [ over, setOver ] = useState( null );
	const dragging = useRef( null );
	const list = useRef();

	const move = ( from, to, focusSelector ) => {
		if ( to < 0 || to >= items.length || from === to ) {
			return;
		}
		onChange( moved( items, from, to ) );
		setSaid(
			sprintf(
				/* translators: 1: a page title, 2: its new position, 3: how many pages there are. */
				__( '%1$s moved to %2$d of %3$d.', 'jumpblocks' ),
				items[ from ].title,
				to + 1,
				items.length,
			),
		);
		// Focus follows the row, so pressing Up again keeps moving the same page.
		if ( focusSelector ) {
			requestAnimationFrame( () => list.current?.querySelectorAll( '.jb-ui-checklist__row' )[ to ]?.querySelector( focusSelector )?.focus() );
		}
	};

	const update = ( index, patch ) => onChange( items.map( ( item, i ) => ( i === index ? { ...item, ...patch } : item ) ) );

	return (
		<div className="jb-ui-checklist">
			<ul className="jb-ui-checklist__list" aria-label={ label } ref={ list }>
				{ items.map( ( item, index ) => {
					const box = `${ id }-${ item.key }`;
					return (
						<li
							key={ item.key }
							className={ [ 'jb-ui-checklist__row', item.checked ? 'is-checked' : '', over === index ? 'is-drop' : '' ].filter( Boolean ).join( ' ' ) }
							draggable
							onDragStart={ ( event ) => {
								dragging.current = index;
								event.dataTransfer.effectAllowed = 'move';
								event.dataTransfer.setData( 'text/plain', item.title );
							} }
							onDragOver={ ( event ) => {
								event.preventDefault();
								setOver( index );
							} }
							onDragLeave={ () => setOver( null ) }
							onDrop={ ( event ) => {
								event.preventDefault();
								setOver( null );
								if ( null !== dragging.current ) {
									move( dragging.current, index );
								}
								dragging.current = null;
							} }
							onDragEnd={ () => {
								dragging.current = null;
								setOver( null );
							} }
						>
							<button
								type="button"
								className="jb-ui-checklist__handle"
								aria-label={ sprintf(
									/* translators: %s: a page title. */
									__( 'Reorder %s: use the up and down arrow keys', 'jumpblocks' ),
									item.title,
								) }
								onKeyDown={ ( event ) => {
									const step = { ArrowUp: -1, ArrowDown: 1 }[ event.key ];
									if ( undefined !== step ) {
										event.preventDefault();
										move( index, index + step, '.jb-ui-checklist__handle' );
									}
								} }
							>
								<Icon icon={ dragHandle } size={ 20 } />
							</button>
							<input
								id={ box }
								type="checkbox"
								className="jb-ui-checklist__check"
								checked={ !! item.checked }
								onChange={ ( event ) => update( index, { checked: event.target.checked } ) }
							/>
							{ /* The title names the checkbox for assistive tech; on screen the name field shows it. */ }
							<label htmlFor={ box } className="jb-ui-sr">
								{ item.title }
							</label>
							<span className="jb-ui-checklist__name">
								<span className="jb-ui-field">
									<input
										type="text"
										value={ item.label ?? '' }
										placeholder={ item.title }
										disabled={ ! item.checked }
										maxLength={ 40 }
										aria-label={ sprintf(
										/* translators: %s: a page title. */
											__( 'Name of %s in the menu', 'jumpblocks' ),
											item.title,
										) }
										onChange={ ( event ) => update( index, { label: event.target.value } ) }
									/>
								</span>
								{ item.label && item.label !== item.title && (
									<span className="jb-ui-checklist__was">{ item.title }</span>
								) }
							</span>
							<span className="jb-ui-checklist__moves">
								<button
									type="button"
									disabled={ 0 === index }
									aria-label={ sprintf(
										/* translators: %s: a page title. */
										__( 'Move %s up', 'jumpblocks' ),
										item.title,
									) }
									onClick={ () => move( index, index - 1, '.jb-ui-checklist__moves button:first-child' ) }
								>
									<Icon icon={ chevronUp } size={ 18 } />
								</button>
								<button
									type="button"
									disabled={ items.length - 1 === index }
									aria-label={ sprintf(
										/* translators: %s: a page title. */
										__( 'Move %s down', 'jumpblocks' ),
										item.title,
									) }
									onClick={ () => move( index, index + 1, '.jb-ui-checklist__moves button:last-child' ) }
								>
									<Icon icon={ chevronDown } size={ 18 } />
								</button>
							</span>
						</li>
					);
				} ) }
			</ul>
			<p className="jb-ui-sr" aria-live="polite">
				{ said }
			</p>
		</div>
	);
}
