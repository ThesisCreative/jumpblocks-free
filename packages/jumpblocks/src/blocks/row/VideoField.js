/**
 * The Row's video background picker.
 *
 * Three sources behind one control, because a designer is choosing *a video*, not choosing a
 * hosting arrangement. What changes between them is only where the video lives.
 *
 * ## Why a pasted URL is turned into an id
 *
 * `Blocks\Media` renders from a validated identifier and never from a stored string — a YouTube id
 * has to match `[A-Za-z0-9_-]{11}` and a Vimeo id has to be digits, or nothing renders at all. That
 * is the right rule for the renderer and a hostile one for a person, who has a browser tab open and
 * a URL on the clipboard.
 *
 * So the field accepts what they actually have — any of the URL forms either service uses — and
 * stores what the renderer needs. The extraction happens once, here, on the way in. A URL that
 * yields no id is left in the box and reported, rather than being silently stored as something that
 * will render nothing (Principle 5: the editor must not lie about what will ship).
 */

import { Button, Notice, SelectControl, TextControl, ToggleControl } from '@wordpress/components';
import { MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';

import { NEXT_CONTROL_PROPS, NEXT_SIZE_PROPS } from '@jumpblocks/controls';

/**
 * The id patterns the renderer will accept. Kept identical to `Blocks\Media` on purpose: a value
 * the editor stores and the renderer then refuses is the exact mismatch Principle 5 forbids.
 */
const VALID = {
	youtube: /^[A-Za-z0-9_-]{11}$/,
	vimeo: /^[0-9]{1,20}$/,
};

/**
 * The URL shapes each service hands out, in the order they are tried.
 */
const PATTERNS = {
	youtube: [
		/[?&]v=([A-Za-z0-9_-]{11})/,
		/youtu\.be\/([A-Za-z0-9_-]{11})/,
		/\/embed\/([A-Za-z0-9_-]{11})/,
		/\/shorts\/([A-Za-z0-9_-]{11})/,
	],
	vimeo: [
		/vimeo\.com\/(?:video\/)?([0-9]{1,20})/,
		/player\.vimeo\.com\/video\/([0-9]{1,20})/,
	],
};

/**
 * Pull a video id out of whatever the designer pasted.
 *
 * Handles the bare id, so re-editing a stored value is idempotent, and the URL shapes each service
 * hands out — `watch?v=`, `youtu.be/`, `/embed/`, `/shorts/`, and Vimeo's numeric path with or
 * without its unlisted hash.
 *
 * @param {string} provider `youtube` or `vimeo`.
 * @param {string} input    Pasted text.
 * @return {string} The id, or '' when there isn't one.
 */
export function extractId( provider, input ) {
	const text = ( input || '' ).trim();
	if ( ! text ) {
		return '';
	}

	if ( VALID[ provider ].test( text ) ) {
		return text;
	}

	for ( const pattern of PATTERNS[ provider ] ) {
		const found = text.match( pattern );
		if ( found ) {
			return found[ 1 ];
		}
	}

	return '';
}

/**
 * Render the video background controls.
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Writes several attributes at once.
 * @return {Element} The control.
 */
export function VideoField( { attributes, setAttributes } ) {
	const source = attributes.backgroundVideoSource ?? 'local';
	const stored =
		'youtube' === source
			? attributes.backgroundVideoYouTubeId
			: attributes.backgroundVideoVimeoId;

	// What is in the box, which is only the stored id until someone pastes something that isn't one.
	const [ draft, setDraft ] = useState( stored ?? '' );
	const [ rejected, setRejected ] = useState( false );

	const commit = ( text ) => {
		setDraft( text );

		if ( '' === text.trim() ) {
			setRejected( false );
			setAttributes( {
				[ 'youtube' === source ? 'backgroundVideoYouTubeId' : 'backgroundVideoVimeoId' ]:
					undefined,
			} );
			return;
		}

		const id = extractId( source, text );
		setRejected( '' === id );

		if ( '' !== id ) {
			setAttributes( {
				[ 'youtube' === source ? 'backgroundVideoYouTubeId' : 'backgroundVideoVimeoId' ]: id,
			} );
		}
	};

	const muted = false !== ( attributes.backgroundVideoMuted ?? true );
	let muteHelp;
	if ( ! muted ) {
		muteHelp = __(
			'Browsers block sound from starting on its own, so an unmuted background video will not play until someone presses play.',
			'jumpblocks',
		);
	}

	return (
		<>
			{ /*
			  * Labels stay visible in here, unlike most controls in this panel.
			  *
			  * The rule elsewhere is that a control does not repeat the name its row already carries
			  * — one row, one setting, one label. This row is five settings under a single "Video"
			  * heading, so that rule does not apply and applying it anyway produced a group where
			  * Loop, Mute and Show playback controls were named and the two that decide *which video*
			  * were not. The identifier field was the worst of it: a bare `Pbzn79TSRO0` with nothing
			  * saying what it was or that a pasted link would do.
			  */ }
			<SelectControl
				label={ __( 'Video source', 'jumpblocks' ) }
				value={ source }
				options={ [
					{ value: 'local', label: __( 'Uploaded to this site', 'jumpblocks' ) },
					{ value: 'youtube', label: __( 'YouTube', 'jumpblocks' ) },
					{ value: 'vimeo', label: __( 'Vimeo', 'jumpblocks' ) },
				] }
				onChange={ ( next ) => {
					setAttributes( { backgroundVideoSource: next } );
					setRejected( false );
					setDraft(
						( 'youtube' === next
							? attributes.backgroundVideoYouTubeId
							: attributes.backgroundVideoVimeoId ) ?? '',
					);
				} }
				{ ...NEXT_CONTROL_PROPS }
				{ ...NEXT_SIZE_PROPS }
			/>

			{ 'local' === source && (
				<div className="jb-media jb-media--filled">
					{ attributes.backgroundVideoUrl && (
						/* eslint-disable-next-line jsx-a11y/media-has-caption --
						   A background video is decoration and is rendered `aria-hidden` on the
						   front end; this is the same asset, previewed. */
						<video
							className="jb-row__video-preview"
							src={ attributes.backgroundVideoUrl }
							muted
							loop
							autoPlay
							playsInline
						/>
					) }

					<div className="jb-media__actions">
						<MediaUploadCheck>
							<MediaUpload
								allowedTypes={ [ 'video' ] }
								value={ attributes.backgroundVideoId }
								onSelect={ ( media ) =>
									setAttributes( {
										backgroundVideoId: media.id,
										backgroundVideoUrl: media.url,
									} )
								}
								render={ ( { open } ) => (
									<Button variant="tertiary" onClick={ open }>
										{ attributes.backgroundVideoId
											? __( 'Replace', 'jumpblocks' )
											: __( 'Select video', 'jumpblocks' ) }
									</Button>
								) }
							/>
						</MediaUploadCheck>

						{ !! attributes.backgroundVideoId && (
							<Button
								variant="tertiary"
								isDestructive
								onClick={ () =>
									setAttributes( {
										backgroundVideoId: undefined,
										backgroundVideoUrl: undefined,
									} )
								}
							>
								{ __( 'Remove', 'jumpblocks' ) }
							</Button>
						) }
					</div>
				</div>
			) }

			{ 'local' !== source && (
				<>
					<TextControl
						label={ __( 'Video link or ID', 'jumpblocks' ) }
						value={ draft }
						placeholder={
							'youtube' === source
								? __( 'Paste a YouTube link', 'jumpblocks' )
								: __( 'Paste a Vimeo link', 'jumpblocks' )
						}
						onChange={ commit }
						{ ...NEXT_CONTROL_PROPS }
						{ ...NEXT_SIZE_PROPS }
					/>

					{ rejected && (
						<Notice status="warning" isDismissible={ false }>
							{ __(
								'No video ID found in that link, so nothing will show yet. Paste the address from the video’s page.',
								'jumpblocks',
							) }
						</Notice>
					) }
				</>
			) }

			<ToggleControl
				label={ __( 'Loop', 'jumpblocks' ) }
				checked={ false !== ( attributes.backgroundVideoLoop ?? true ) }
				onChange={ ( next ) => setAttributes( { backgroundVideoLoop: next } ) }
				{ ...NEXT_CONTROL_PROPS }
			/>

			<ToggleControl
				label={ __( 'Mute', 'jumpblocks' ) }
				checked={ muted }
				onChange={ ( next ) => setAttributes( { backgroundVideoMuted: next } ) }
				{ ...NEXT_CONTROL_PROPS }
				help={ muteHelp }
			/>

			<ToggleControl
				label={ __( 'Show playback controls', 'jumpblocks' ) }
				checked={ true === ( attributes.backgroundVideoControls ?? false ) }
				onChange={ ( next ) => setAttributes( { backgroundVideoControls: next } ) }
				{ ...NEXT_CONTROL_PROPS }
			/>
		</>
	);
}

export default VideoField;
