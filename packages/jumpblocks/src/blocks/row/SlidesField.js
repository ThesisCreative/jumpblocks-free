/**
 * The Row's background slideshow builder.
 *
 * A list of slides, each an image or a flat color, with the order the visitor will see them in.
 *
 * ## Why the list is stored as one array attribute
 *
 * Every other value on this block is a flat attribute, which is what lets `Styles\Value` allow-list
 * by shape and what makes the schema readable to a machine writer. A slideshow cannot be flat: the
 * count is the designer's choice, and `slide1Image`, `slide2Image`… would put a cap in the schema
 * and make reordering a rename.
 *
 * The cost is paid where it belongs. The array never reaches generated CSS — `Blocks\Media` renders
 * images through `wp_get_attachment_image()` and colors through `sanitize_hex_color()`, so a stored
 * slide is markup input, not style input, and nothing in it is ever interpolated into a stylesheet.
 * That is also why a color slide holds a literal hex rather than a token reference: the token
 * pipeline reads flat attributes by name and cannot see inside an array member.
 */

import { Button, ColorIndicator, Dropdown, SelectControl } from '@wordpress/components';
import { MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { __, sprintf } from '@wordpress/i18n';

import { ColorPickerPanel, NEXT_CONTROL_PROPS, NEXT_SIZE_PROPS } from '@jumpblocks/controls';

/**
 * Render the slide list.
 *
 * @param {Object}   props          Component props.
 * @param {Array}    props.slides   Stored slides.
 * @param {Array}    props.palette  Palette colors offered for a color slide.
 * @param {Function} props.onChange Receives the new slide array.
 * @return {Element} The control.
 */
export function SlidesField( { slides = [], palette = [], onChange } ) {
	const list = Array.isArray( slides ) ? slides : [];

	const write = ( index, patch ) =>
		onChange( list.map( ( slide, i ) => ( i === index ? { ...slide, ...patch } : slide ) ) );

	const remove = ( index ) => onChange( list.filter( ( _, i ) => i !== index ) );

	/**
	 * Move a slide one place.
	 *
	 * Buttons rather than drag: the list lives in a 280px sidebar panel, and a drag handle there is
	 * both hard to hit and unreachable from the keyboard without building a whole reorder
	 * interaction. Two buttons are operable by every input.
	 *
	 * @param {number} index From.
	 * @param {number} delta -1 or 1.
	 */
	const move = ( index, delta ) => {
		const target = index + delta;
		if ( target < 0 || target >= list.length ) {
			return;
		}

		const next = [ ...list ];
		[ next[ index ], next[ target ] ] = [ next[ target ], next[ index ] ];
		onChange( next );
	};

	return (
		<div className="jb-slides">
			{ list.map( ( slide, index ) => (
				// eslint-disable-next-line react/no-array-index-key -- Position *is* the identity here: slides carry no id, and reordering is meant to re-render.
				<div className="jb-slides__item" key={ index }>
					<div className="jb-slides__header">
						<span className="jb-slides__count">
							{ sprintf(
								/* translators: %d: slide number. */
								__( 'Slide %d', 'jumpblocks' ),
								index + 1,
							) }
						</span>

						<div className="jb-slides__order">
							<Button
								size="small"
								icon="arrow-up-alt2"
								disabled={ 0 === index }
								onClick={ () => move( index, -1 ) }
								label={ __( 'Move slide up', 'jumpblocks' ) }
							/>
							<Button
								size="small"
								icon="arrow-down-alt2"
								disabled={ index === list.length - 1 }
								onClick={ () => move( index, 1 ) }
								label={ __( 'Move slide down', 'jumpblocks' ) }
							/>
							<Button
								size="small"
								icon="trash"
								isDestructive
								onClick={ () => remove( index ) }
								label={ __( 'Remove slide', 'jumpblocks' ) }
							/>
						</div>
					</div>

					<SelectControl
						label={ __( 'Slide type', 'jumpblocks' ) }
						hideLabelFromVision
						value={ slide.type ?? 'image' }
						options={ [
							{ value: 'image', label: __( 'Image', 'jumpblocks' ) },
							{ value: 'color', label: __( 'Color', 'jumpblocks' ) },
						] }
						onChange={ ( type ) => write( index, { type } ) }
						{ ...NEXT_CONTROL_PROPS }
						{ ...NEXT_SIZE_PROPS }
					/>

					{ 'color' === ( slide.type ?? 'image' ) ? (
						/*
						 * A swatch that opens one panel, like every other color surface.
						 *
						 * It used to be a bare `ColorPalette` rendered *inline*, which reached its
						 * spectrum through a "Custom color" disclosure that opened a popover — two
						 * steps to a one-off color. Putting the spectrum inline instead would have
						 * fixed the step count and cost about 400px **per slide** in a list that
						 * repeats, so the swatch became the control here too.
						 */
						<Dropdown
							className="jb-slides__color"
							popoverProps={ { placement: 'left-start' } }
							renderToggle={ ( { isOpen, onToggle } ) => (
								<Button
									onClick={ onToggle }
									aria-expanded={ isOpen }
									label={ sprintf(
										/* translators: %d: slide number. */
										__( 'Color for slide %d', 'jumpblocks' ),
										index + 1,
									) }
									showTooltip
									className="jb-color-control__swatch"
								>
									<ColorIndicator
										colorValue={ slide.color ?? 'transparent' }
									/>
								</Button>
							) }
							renderContent={ () => (
								<ColorPickerPanel
									palette={ palette }
									value={ slide.color }
									onPick={ ( color ) => write( index, { color } ) }
									clearable={ false }
								/>
							) }
						/>
					) : (
						<div className="jb-slides__media">
							{ !! slide.imageUrl && (
								<img
									className="jb-slides__thumb"
									src={ slide.imageUrl }
									alt=""
									aria-hidden="true"
								/>
							) }
							<MediaUploadCheck>
								<MediaUpload
									allowedTypes={ [ 'image' ] }
									value={ slide.imageId }
									onSelect={ ( media ) =>
										write( index, { imageId: media.id, imageUrl: media.url } )
									}
									render={ ( { open } ) => (
										<Button variant="tertiary" onClick={ open }>
											{ slide.imageId
												? __( 'Replace', 'jumpblocks' )
												: __( 'Select image', 'jumpblocks' ) }
										</Button>
									) }
								/>
							</MediaUploadCheck>
						</div>
					) }
				</div>
			) ) }

			<Button
				variant="secondary"
				className="jb-slides__add"
				onClick={ () => onChange( [ ...list, { type: 'image' } ] ) }
			>
				{ __( 'Add slide', 'jumpblocks' ) }
			</Button>

			{ 1 === list.length && (
				<p className="jb-slides__note">
					{ __(
						'One slide shows as a still image. Add a second to start the slideshow.',
						'jumpblocks',
					) }
				</p>
			) }
		</div>
	);
}

export default SlidesField;
