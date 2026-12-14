/**
 * Choosing the menu button by looking at it.
 *
 * ## Why not a `SelectControl`
 *
 * "Stepped, flush left" and "Arrow, up and right" are descriptions of pictures, and a designer
 * picking between ten of them reads the list, imagines each one, and picks wrong. The shapes are
 * already CSS — the whole point of ADR-072's construction is that a design is a data attribute — so
 * the chooser draws the real thing rather than naming it.
 *
 * ## The same shapes, not a drawing of them
 *
 * Each swatch is the button's own markup at the button's own class names, with the same
 * `data-jb-trigger` the page writes — so the header's own stylesheet paints it, and a design that
 * changes changes here too. A sidebar that redrew these in its own CSS, or as inline SVG, would be a
 * second surface for one idea, and the two would drift the first time a design changed.
 *
 * That works because a block's `style` stylesheet is enqueued on the **editor document**, not only
 * inside the canvas iframe — verified by reading the editor's `<link>` tags rather than assumed. An
 * earlier version of this extracted the shapes into a shared file and imported them twice to get
 * them here; deleting that import changed nothing, which is how the assumption was caught.
 *
 * It also carries the current thickness and caps, so what is in the chooser is what is on the page.
 * A preview at a weight nobody chose is the editor lying quietly (Principle 5).
 */

import { __ } from '@wordpress/i18n';
import { BaseControl } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';

import { NEXT_CONTROL_PROPS } from '@jumpblocks/controls';

import { burgerStyle } from './triggers.js';

/**
 * One swatch: the button's markup, gated the way the page gates it.
 *
 * The close shapes live behind `.jb-header.is-drawer-open`, so a close preview needs that ancestor —
 * which is why the wrapper is not decoration.
 *
 * @param {Object}  props        Props.
 * @param {string}  props.value  The design's value.
 * @param {boolean} props.isOpen Whether to draw it in the drawer-open state.
 * @param {Object}  props.style  Thickness and caps, as custom properties.
 * @return {JSX.Element} The preview.
 */
function Swatch( { value, isOpen, style } ) {
	return (
		<span className={ `jb-header${ isOpen ? ' is-drawer-open' : '' }` } aria-hidden="true">
			<span
				className="jb-header__toggle"
				style={ style }
				{ ...( isOpen ? { 'data-jb-close': value } : { 'data-jb-trigger': value } ) }
			>
				<span className="jb-header__toggle-bar" />
			</span>
		</span>
	);
}

/**
 * A grid of buttons, one per design.
 *
 * @param {Object}   props           Props.
 * @param {string}   props.label     The control's label.
 * @param {string}   props.help      Help text.
 * @param {boolean}  props.hideLabel The label is drawn by the surrounding row (settings UI library).
 * @param {Array}    props.options   `{ value, label }` pairs.
 * @param {string}   props.value     The chosen value.
 * @param {Function} props.onChange  Called with the new value.
 * @param {boolean}  props.isOpen    Whether these are close shapes.
 * @param {Object}   props.settings  The drawer's attributes, for thickness and caps.
 * @return {JSX.Element} The control.
 */
export function BurgerChooser( { label, help, options, value, onChange, isOpen, settings, hideLabel = false } ) {
	const id = useInstanceId( BurgerChooser, 'jb-burger-chooser' );
	const style = burgerStyle( settings );

	return (
		<BaseControl { ...NEXT_CONTROL_PROPS } id={ id } label={ label } hideLabelFromVision={ hideLabel } help={ help }>
			{ /*
			 * A radio group rather than a row of buttons: exactly one is chosen, arrow keys move
			 * between them, and a screen reader is told which of ten rather than being read ten
			 * unrelated buttons. The names are on the options, where a picture cannot carry them.
			 */ }
			<div className="jb-burger-chooser" role="radiogroup" aria-labelledby={ `${ id }__label` }>
				{ options.map( ( option ) => (
					<button
						key={ option.value }
						type="button"
						role="radio"
						aria-checked={ option.value === value }
						// The visible swatch is a picture, so the name has to come from here.
						aria-label={ option.label }
						title={ option.label }
						className={ `jb-burger-chooser__pick${
							option.value === value ? ' is-selected' : ''
						}` }
						onClick={ () => onChange( option.value ) }
					>
						{ 'none' === option.value ? (
							<span className="jb-burger-chooser__none">{ __( 'None', 'jumpblocks' ) }</span>
						) : (
							<Swatch value={ option.value } isOpen={ isOpen } style={ style } />
						) }
					</button>
				) ) }
			</div>
		</BaseControl>
	);
}
