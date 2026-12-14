/**
 * One size of the preview: the site's render of the header, in a frame that never goes blank.
 * ADR-129 §3.
 *
 * ## Two frames taking turns
 *
 * Each new preview loads into the hidden frame while the shown one stays up (dimmed by the parent),
 * and they swap the moment the new one reports. The brief: keep the last preview visible while the
 * site re-renders, never a spinner on an empty box.
 *
 * ## Sized like the device, scaled to fit
 *
 * The frame is the device's real width (1280, 820 or 390), so the site's media and container
 * queries and Auto Detect see the width they will on a device. It is drawn scaled. A size that is not
 * on screen still renders, off to the side at full width, so its report arrives too: the wizard
 * needs every size's answer to say which one an answer changed.
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { SIZES } from './rules.js';

/** Device heights the frame draws (the prototype's). */
export const HEIGHTS = { desktop: 720, tablet: 980, phone: 800 };

/**
 * @param {Object}   props             Props.
 * @param {string}   props.size        `desktop`, `tablet` or `phone`.
 * @param {string}   props.url         The preview URL to show.
 * @param {Function} props.onReport    `( size, report, url ) => void`, when a URL has rendered.
 * @param {boolean}  props.shown       On screen, or rendering off to the side.
 * @param {number}   props.scale       Drawn scale.
 * @param {number}   [props.crop]      Draw only this many CSS pixels of height (the gallery).
 * @param {boolean}  props.open        The menu panel open.
 * @param {string}   [props.submenu]   A main-menu link whose dropdown or mega menu to open.
 * @param {Object}   [props.command]   `{ action, names, id }` to pass in once per `id`.
 * @param {boolean}  props.dim         Dim it (a new render is on its way).
 * @param {string}   props.describedBy Id of the text that describes it.
 * @param {string}   props.title       The frame's accessible name.
 * @return {Element} The frame.
 */
export function Frame( { size, url, onReport, shown, scale, crop, open, submenu = '', command, dim, describedBy, title } ) {
	const width = SIZES[ size ].width;
	const height = HEIGHTS[ size ];
	const frames = [ useRef(), useRef() ];
	const [ slots, setSlots ] = useState( [ '', '' ] );
	// A load number per slot, so going back to an earlier URL still loads it again (A, B, then A).
	const [ loads, setLoads ] = useState( [ 0, 0 ] );
	const [ active, setActive ] = useState( 0 );
	const live = useRef( { active: 0, slots: [ '', '' ], latest: '' } );
	const wrap = useRef();

	// A new URL goes into the slot that is not showing.
	useEffect( () => {
		live.current.latest = url;
		if ( ! url || url === live.current.slots[ live.current.active ] ) {
			return;
		}
		const back = 1 - live.current.active;
		const next = live.current.slots.slice();
		next[ back ] = url;
		live.current.slots = next;
		setSlots( next );
		setLoads( ( was ) => was.map( ( n, i ) => ( i === back ? n + 1 : n ) ) );
	}, [ url ] );

	// Reports: a report from the hidden slot means it has rendered, so it takes over.
	useEffect( () => {
		const listen = ( event ) => {
			if ( event.origin !== window.location.origin || 'jb-header-preview' !== event.data?.type || ! event.data.report ) {
				return;
			}
			const index = frames.findIndex( ( ref ) => ref.current && ref.current.contentWindow === event.source );
			/*
			 * Only the render it means to show. The frame swapped out stays alive behind the new one,
			 * and its script still reports (on resize, on a mutation); counted, an old render's report
			 * read as the new one not having arrived, and the pane waited forever.
			 */
			if ( index < 0 || ! live.current.slots[ index ] || live.current.slots[ index ] !== live.current.latest ) {
				return;
			}
			if ( index !== live.current.active ) {
				live.current.active = index;
				setActive( index );
			}
			onReport( size, event.data.report, live.current.slots[ index ] );
		};
		window.addEventListener( 'message', listen );
		return () => window.removeEventListener( 'message', listen );
	}, [ size, onReport ] ); // eslint-disable-line react-hooks/exhaustive-deps -- `frames` are refs.

	/*
	 * The last thing focused outside the previews. Not what had focus when a command was sent: a step
	 * change sends one before the wizard moves focus to the step's heading, and putting focus back on
	 * the step button then undid that (Review keeps this pane since 2026-11-24).
	 */
	const lastFocus = useRef( null );
	useEffect( () => {
		const doc = wrap.current?.ownerDocument;
		if ( ! doc ) {
			return;
		}
		const inPreview = ( el ) => 'IFRAME' === el?.tagName && el.closest( '.jb-hs-frame' );
		const note = ( event ) => {
			if ( ! inPreview( event.target ) ) {
				lastFocus.current = event.target;
			}
		};
		if ( ! inPreview( doc.activeElement ) ) {
			lastFocus.current = doc.activeElement;
		}
		doc.addEventListener( 'focusin', note, true );
		return () => doc.removeEventListener( 'focusin', note, true );
	}, [] );

	/*
	 * Commands press the real menu button in the frame, and the header runtime then moves focus into
	 * its panel, as it should for a visitor. Here it would pull keyboard focus out of the wizard, so
	 * focus goes back to where it was.
	 */
	const send = ( message ) => {
		const doc = wrap.current?.ownerDocument;
		frames[ live.current.active ].current?.contentWindow?.postMessage( { type: 'jb-header-preview', ...message }, window.location.origin );
		setTimeout( () => {
			const now = doc?.activeElement;
			const back = lastFocus.current;
			if ( back?.isConnected && now !== back && 'IFRAME' === now?.tagName && now.closest( '.jb-hs-frame' ) ) {
				back.focus( { preventScroll: true } );
			}
		}, 400 );
	};

	// The menu panel follows the toggle, and a fresh render starts closed, so it is told again.
	useEffect( () => {
		send( { action: open ? 'open' : 'close' } );
	}, [ open, active ] ); // eslint-disable-line react-hooks/exhaustive-deps

	// The same for a link's dropdown (the Mega menus step).
	useEffect( () => {
		send( { action: 'submenu', label: submenu } );
	}, [ submenu, active ] ); // eslint-disable-line react-hooks/exhaustive-deps

	useEffect( () => {
		if ( command ) {
			send( command );
		}
	}, [ command?.id ] ); // eslint-disable-line react-hooks/exhaustive-deps

	const drawn = crop ? Math.min( height, crop ) : height;

	return (
		<div
			ref={ wrap }
			className={ [ 'jb-hs-frame', `is-${ size }`, shown ? 'is-shown' : 'is-offstage', dim ? 'is-dim' : '' ].filter( Boolean ).join( ' ' ) }
			style={ shown ? { width: Math.round( width * scale ), height: Math.round( drawn * scale ) } : undefined }
			aria-hidden={ shown ? undefined : true }
		>
			{ slots.map( ( src, index ) =>
				src ? (
					<iframe
						key={ `${ index }-${ loads[ index ] }` }
						ref={ frames[ index ] }
						src={ src }
						title={ title ?? sprintf( /* translators: %s: Desktop, Tablet or Phone. */ __( 'Header preview, %s', 'jumpblocks' ), SIZES[ size ].label ) }
						aria-describedby={ shown && index === active ? describedBy : undefined }
						tabIndex={ shown && index === active ? 0 : -1 }
						className={ index === active ? 'is-active' : 'is-back' }
						width={ width }
						height={ height }
						style={ { transform: `scale(${ scale })` } }
					/>
				) : null,
			) }
		</div>
	);
}
