/**
 * Choose an image, and place its focal point. ADR-019 phase 2.
 *
 * ## The attachment ID is the value; the URL is a preview convenience
 *
 * Both are stored, and they are not equals. `backgroundImageId` is what the front end renders from —
 * `Styles\Background` resolves it through `wp_get_attachment_image_url()` — and the URL exists only
 * so this component can draw a thumbnail without an async lookup on every render.
 *
 * That is deliberate: a URL is a composite value that cannot be allow-listed by shape, so putting a
 * stored string inside `url()` would mean hand-escaping content into a stylesheet. An ID cannot
 * carry a payload. It also degrades correctly — delete the attachment and the row loses its image
 * rather than linking to a file that is gone.
 *
 * The consequence is that **"Insert from URL" is not offered**. Supporting it would mean either
 * sideloading into the media library, which produces an ID and works, or accepting an arbitrary
 * string into generated CSS, which is the thing this avoids.
 *
 * ## Focal point
 *
 * Core's `FocalPointPicker`, not a hand-rolled crosshair. It already does the drag, the keyboard
 * handling and the percentage readout, and the handoff is explicit that core components are adopted
 * and restyled rather than rebuilt.
 */

import { __ } from '@wordpress/i18n';
import { MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { Button, FocalPointPicker } from '@wordpress/components';

import { NEXT_CONTROL_PROPS } from '@jumpblocks/controls';

/**
 * A percentage attribute as the 0–1 fraction `FocalPointPicker` speaks.
 *
 * @param {*}      value    Stored value, e.g. `'62%'`.
 * @param {number} fallback Percentage to use when unset.
 * @return {number} Fraction between 0 and 1.
 */
function toFraction( value, fallback = 50 ) {
	const raw = 'string' === typeof value ? parseFloat( value ) : NaN;
	return ( Number.isFinite( raw ) ? raw : fallback ) / 100;
}

/**
 * @param {Object}   props          Component props.
 * @param {number}   [props.id]     Attachment id.
 * @param {string}   [props.url]    Attachment URL, for the preview only.
 * @param {*}        [props.x]      Horizontal focal point, e.g. `'50%'`.
 * @param {*}        [props.y]      Vertical focal point.
 * @param {Function} props.onSelect Receives `{ id, url }`.
 * @param {Function} props.onClear  Clears the image.
 * @param {Function} props.onFocal  Receives `{ x, y }` as percentage strings.
 * @param {string}   [props.note]   Optional line under the field, for when the image does a job the
 *                                  label alone does not explain.
 * @return {Element} The field.
 */
export function MediaField( { id, url, x, y, onSelect, onClear, onFocal, note } ) {
	if ( ! url ) {
		return (
			<MediaUploadCheck>
				<MediaUpload
					allowedTypes={ [ 'image' ] }
					value={ id }
					onSelect={ ( media ) => onSelect( { id: media.id, url: media.url } ) }
					render={ ( { open } ) => (
						<button type="button" className="jb-media jb-media--empty" onClick={ open }>
							<span className="jb-media__prompt">
								{ __( 'Select image', 'jumpblocks' ) }
							</span>
							<span className="jb-media__note">
								{ note ?? __( 'From your media library', 'jumpblocks' ) }
							</span>
						</button>
					) }
				/>
			</MediaUploadCheck>
		);
	}

	return (
		<div className="jb-media jb-media--filled">
			{ /*
			 * The focal point is set *on the image*, which is the only place the decision makes
			 * sense — a designer is choosing what stays visible when the row crops, and two number
			 * fields cannot show that.
			 */ }
			<FocalPointPicker
				url={ url }
				value={ { x: toFraction( x ), y: toFraction( y ) } }
				onChange={ ( next ) =>
					onFocal( {
						x: `${ Math.round( next.x * 100 ) }%`,
						y: `${ Math.round( next.y * 100 ) }%`,
					} )
				}
				label={ __( 'Focal point', 'jumpblocks' ) }
				hideLabelFromVision
				{ ...NEXT_CONTROL_PROPS }
			/>

			<div className="jb-media__actions">
				<MediaUploadCheck>
					<MediaUpload
						allowedTypes={ [ 'image' ] }
						value={ id }
						onSelect={ ( media ) => onSelect( { id: media.id, url: media.url } ) }
						render={ ( { open } ) => (
							<Button variant="tertiary" onClick={ open }>
								{ __( 'Replace', 'jumpblocks' ) }
							</Button>
						) }
					/>
				</MediaUploadCheck>
				<Button variant="tertiary" isDestructive onClick={ onClear }>
					{ __( 'Remove', 'jumpblocks' ) }
				</Button>
			</div>

			{ note && <p className="jb-media__note">{ note }</p> }
		</div>
	);
}

export default MediaField;
