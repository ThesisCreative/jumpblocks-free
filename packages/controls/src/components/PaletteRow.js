/**
 * One editable palette color: swatch, editable name, and a reset when it carries an override.
 *
 * Extracted from the design sidebar when the Styles hub needed the same row (ADR-022). It is shared
 * rather than reimplemented for the reason this codebase keeps relearning: three separate "the
 * control looks live and writes nothing" bugs in the Row all came from wiring a shared control by
 * hand instead of through the thing that knew its contract. A palette row appearing in two places
 * with two implementations would be the next one.
 *
 * ## Two ideas of "reset" that must not be confused
 *
 * Clearing an override **deletes the key** rather than writing a value. The absence of an override
 * *is* the reset — a seed goes back to its shipped default and a neutral goes back to being
 * generated from base and contrast. Writing the resolved color back would pin it, which looks
 * identical until someone changes their brand colors and the neutrals refuse to follow.
 */

import { Button, ColorIndicator, ColorPicker, Dropdown, Flex, FlexBlock, FlexItem, TextControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

import { NEXT_CONTROL_PROPS, NEXT_SIZE_PROPS } from './wp.js';

/**
 * @param {Object}   props              Component props.
 * @param {string}   props.slug         Color slug — the stable identity, never renamed.
 * @param {string}   props.label        Display name; the user's label when they have set one.
 * @param {string}   props.value        Resolved color.
 * @param {boolean}  props.isOverridden Whether this slug carries an explicit override.
 * @param {Function} props.onChange     Receives (slug, hex).
 * @param {Function} props.onClear      Receives (slug); drops the override.
 * @param {Function} [props.onRelabel]  Receives (slug, label). Omit to hide the name field.
 * @return {Element} Row.
 */
export function PaletteRow( { slug, label, value, isOverridden, onChange, onClear, onRelabel } ) {
	return (
		// `data-slug` is the stable handle for tests. Every accessible name here is the *user's*
		// label, which is the point (ADR-011) but means a rename would otherwise move the target out
		// from under anything that located it by name.
		<Flex className="jumpblocks-design__row" data-slug={ slug } align="center" gap={ 2 }>
			<FlexItem>
				<Dropdown
					popoverProps={ { placement: 'left-start' } }
					renderToggle={ ( { isOpen, onToggle } ) => (
						<Button
							onClick={ onToggle }
							aria-expanded={ isOpen }
							// The swatch is the control, so it needs a name of its own — an icon
							// button with no accessible label is invisible to a screen reader.
							label={ sprintf(
								/* translators: %s: color name. */
								__( 'Edit %s', 'jumpblocks' ),
								label,
							) }
							className="jumpblocks-design__swatch"
						>
							<ColorIndicator colorValue={ value } />
						</Button>
					) }
					renderContent={ () => (
						<div className="jumpblocks-design__picker">
							<ColorPicker
								color={ value }
								onChange={ ( next ) => onChange( slug, next ) }
								enableAlpha={ false }
							/>
						</div>
					) }
				/>
			</FlexItem>

			<FlexBlock>
				{ onRelabel ? (
					<TextControl
						{ ...NEXT_CONTROL_PROPS }
						{ ...NEXT_SIZE_PROPS }
						hideLabelFromVision
						label={ sprintf(
							/* translators: %s: color name. */
							__( 'Name for %s', 'jumpblocks' ),
							label,
						) }
						value={ label }
						onChange={ ( next ) => onRelabel( slug, next ) }
					/>
				) : (
					<span className="jumpblocks-design__name">{ label }</span>
				) }
			</FlexBlock>

			{ isOverridden && (
				<FlexItem>
					<Button
						size="small"
						variant="tertiary"
						onClick={ () => onClear( slug ) }
						label={ sprintf(
							/* translators: %s: color name. */
							__( 'Reset %s', 'jumpblocks' ),
							label,
						) }
					>
						{ __( 'Reset', 'jumpblocks' ) }
					</Button>
				</FlexItem>
			) }
		</Flex>
	);
}

export default PaletteRow;
