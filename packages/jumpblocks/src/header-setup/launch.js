/**
 * Arriving from JumpBlocks › Header or › Footer (ADR-131): the first-time intro, and for the footer,
 * a choice of layouts.
 *
 * **The intro** opens the first time each launcher is used, and once read is not shown again (a
 * user preference per area). It says what is being edited: the theme's own header or footer
 * template part, a WordPress feature, which JumpBlocks builds inside rather than replacing. "We work
 * with WordPress, not against it" (Michael). The header's switch (`switch.js`) has already
 * happened behind it; the footer's layouts open after it closes.
 *
 * **The footer layouts:**
 * Michael asked for "a few preset layouts", not a setup builder. When the footer part holds no
 * JumpBlocks block yet, the JumpBlocks footer patterns (`Content\Patterns`, "Footer: …") open in a
 * modal; choosing one replaces the part's blocks, unsaved and Undo-able, keeping database edits as
 * a pattern first (`parts.js`). A footer already built from JumpBlocks blocks just opens. The same
 * patterns stay in core's own pattern lists for the footer area afterwards.
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { Button, Modal } from '@wordpress/components';
import { registerPlugin } from '@wordpress/plugins';
import { __ } from '@wordpress/i18n';

import { BlockPatternsList } from '@jumpblocks/controls';

import { dropLaunchParam, launched, loadedPart, replacePartBlocks } from './parts.js';

const SEEN = ( area ) => `introSeen-${ area }`;

/**
 * The words, per area.
 *
 * @param {string} area `header` or `footer`.
 * @return {Object} Title and paragraphs.
 */
const words = ( area ) =>
	'header' === area
		? {
			title: __( 'Your header, the WordPress way', 'jumpblocks' ),
			body: [
				__( 'Every block theme shows a header template part at the top of every page. It is a WordPress feature, and it is what you are editing now. JumpBlocks does not add a second header system: it builds inside this one, with a Header+ block.', 'jumpblocks' ),
				__( 'Click “Jumpstart your header” to answer a dozen questions, or build it by hand. Nothing changes on your site until you click Save, and Undo works as usual.', 'jumpblocks' ),
				__( 'Find it again under JumpBlocks › Header, or Appearance › Editor › Patterns › Header.', 'jumpblocks' ),
			],
		}
		: {
			title: __( 'Your footer, the WordPress way', 'jumpblocks' ),
			body: [
				__( 'Every block theme shows a footer template part at the foot of every page. It is a WordPress feature, and it is what you are editing now. JumpBlocks does not add a second footer system: it fills this one with a layout built from its blocks, so it matches the rest of your design.', 'jumpblocks' ),
				__( 'Choose a layout to start from, then change anything in it. Nothing changes on your site until you click Save, and Undo works as usual.', 'jumpblocks' ),
				__( 'Find it again under JumpBlocks › Footer, or Appearance › Editor › Patterns › Footer.', 'jumpblocks' ),
			],
		};

/**
 * The first-time intro.
 *
 * @param {Object}   props        Props.
 * @param {string}   props.area   `header` or `footer`.
 * @param {Function} props.onDone Closed, by Got it or otherwise; both count as read.
 * @return {Element} The modal.
 */
function Intro( { area, onDone } ) {
	const { set } = useDispatch( 'core/preferences' );
	const { title, body } = words( area );
	const done = () => {
		set( 'jumpblocks', SEEN( area ), true );
		onDone();
	};
	return (
		<Modal title={ title } onRequestClose={ done } size="medium" className="jb-launch-intro">
			<p className="jb-launch-intro__lead">{ __( 'We work with WordPress, not against it.', 'jumpblocks' ) }</p>
			{ body.map( ( text ) => (
				<p key={ text }>{ text }</p>
			) ) }
			<div className="jb-launch-intro__foot">
				<Button variant="primary" onClick={ done }>
					{ __( 'Got it', 'jumpblocks' ) }
				</Button>
			</div>
		</Modal>
	);
}

/**
 * Whether this user has read an area's intro.
 *
 * @param {string} area `header` or `footer`.
 * @return {boolean} True once read.
 */
const useSeen = ( area ) => useSelect( ( select ) => !! select( 'core/preferences' )?.get( 'jumpblocks', SEEN( area ) ), [ area ] );

/**
 * The header's intro, once its part has loaded (the switch has run behind it by then).
 *
 * @return {Element|null} The modal, or nothing.
 */
function HeaderIntro() {
	const ready = useSelect( ( select ) => !! loadedPart( select, 'header' ), [] );
	const seen = useSeen( 'header' );
	const [ pending, setPending ] = useState( launched( 'header' ) );
	return pending && ready && ! seen ? <Intro area="header" onDone={ () => setPending( false ) } /> : null;
}

registerPlugin( 'jumpblocks-header-intro', { render: HeaderIntro } );

/**
 * The footer layouts, as a modal.
 *
 * @param {Object}   props         Props.
 * @param {string}   props.id      The footer part.
 * @param {Function} props.onClose Close it.
 * @return {Element} The modal.
 */
function FooterLayouts( { id, onClose } ) {
	const patterns = useSelect(
		( select ) => ( select( blockEditorStore ).getPatternsByBlockTypes( 'core/template-part/footer' ) ?? [] ).filter( ( pattern ) => pattern.name.startsWith( 'jumpblocks/footer-' ) ),
		[],
	);
	return (
		<Modal title={ __( 'Choose a footer layout', 'jumpblocks' ) } onRequestClose={ onClose } size="large" className="jb-footer-layouts">
			<p className="jb-footer-layouts__intro">{ __( 'Pick a starting point. Everything in it can be changed afterwards, and nothing reaches your site until you save.', 'jumpblocks' ) }</p>
			<BlockPatternsList
				blockPatterns={ patterns }
				shownPatterns={ patterns }
				onClickPattern={ ( pattern, blocks ) => {
					onClose();
					replacePartBlocks( id, blocks, __( 'This footer now uses a JumpBlocks layout.', 'jumpblocks' ) );
				} }
				label={ __( 'Footer layouts', 'jumpblocks' ) }
			/>
			<div className="jb-footer-layouts__foot">
				<Button variant="tertiary" onClick={ onClose }>
					{ __( 'Keep the current footer', 'jumpblocks' ) }
				</Button>
			</div>
		</Modal>
	);
}

/**
 * The intro and the layouts, once, when the footer part has loaded.
 *
 * @return {Element|null} The modal, or nothing.
 */
function FooterLaunch() {
	const part = useSelect( ( select ) => loadedPart( select, 'footer' ), [] );
	const seen = useSeen( 'footer' );
	const pending = useRef( launched( 'footer' ) );
	// What shows, in order: the intro (first time), then the layouts (no JumpBlocks blocks yet).
	const [ stages, setStages ] = useState( [] );
	const id = part?.id;

	useEffect( () => {
		if ( ! pending.current || ! id ) {
			return;
		}
		pending.current = false;
		dropLaunchParam( 'footer' );
		setStages( [ ! seen && 'intro', ! part.jumpblocks && 'layouts' ].filter( Boolean ) );
		// eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the part has loaded.
	}, [ id ] );

	const next = () => setStages( ( was ) => was.slice( 1 ) );
	if ( 'intro' === stages[ 0 ] ) {
		return <Intro area="footer" onDone={ next } />;
	}
	return 'layouts' === stages[ 0 ] ? <FooterLayouts id={ id } onClose={ next } /> : null;
}

registerPlugin( 'jumpblocks-footer-launch', { render: FooterLaunch } );
