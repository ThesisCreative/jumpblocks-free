/**
 * The Motion canvas: the one preview in the hub that has to *move*. ADR-057.
 *
 * ## Why this is not a picture
 *
 * Every other canvas is a still. Colors are swatches, typography is a specimen, a width is a
 * constraint on something, buttons are a table of pinned states. Motion is the only section here
 * whose subject cannot survive being photographed — a screenshot of a transition is a screenshot of
 * nothing — so this canvas demonstrates rather than depicts.
 *
 * ## Why it is not a `BlockPreview`
 *
 * The same reason the buttons canvas stopped using one, and more acutely: `BlockPreview` renders
 * inside core's `<Disabled>`, which sets `pointer-events: none` on its subtree. **An iframe cannot
 * be hovered.** A canvas for a hover transition that cannot be hovered would be a control with no
 * preview wearing a preview's clothes.
 *
 * ## The four things it shows, and why each needs its own affordance
 *
 * 1. **Transitions** — a tile that really responds to hover, because that is literally the setting.
 * 2. **Replay on change** — the tile re-runs itself whenever a value moves, so dragging a duration
 *    shows the result without having to go and find a hover target after every adjustment. This is
 *    the difference between a preview you consult and one you can work against.
 * 3. **Scroll animation** — an explicit Play, since nothing can scroll into view inside a canvas
 *    this size. `animationDelay` is the field that needs it most: a pause is invisible unless you
 *    can watch it happen, and there was previously no way to see it short of publishing a page.
 * 4. **Replay once vs every time** — a short scroller. Scroll the tile out and back: with Once it
 *    stays put the second time, with Every time it moves again. That exercises the real
 *    `IntersectionObserver` rather than miming it, which is the difference between a preview and a
 *    cartoon.
 *
 * ## Reduced motion is a state, not an edge case
 *
 * Both halves of this section are removed outright for `prefers-reduced-motion`. If the designer's
 * own system asks for that, every sample here sits perfectly still and the honest conclusion from
 * the outside is "the setting is broken". So the canvas detects it and says what it is showing.
 * Principle 5 turned on the preview itself: it may not lie about *why* nothing is moving.
 *
 * ## What it deliberately does not show
 *
 * A gallery of the eleven named animations. There is still no setting that makes blocks animate:
 * JumpBlocks Pro's **Effect** (2026-11-16) only says what a block set to "Site default" plays, and a
 * block still opts in. So the sample plays that one effect — the feel and the choice — not a menu.
 */

import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

/**
 * Does this browser currently ask for reduced motion?
 *
 * Subscribed rather than read once. Someone toggling the system setting to check what those
 * visitors get should see this canvas answer, and a value captured at mount would go stale exactly
 * when it was being tested.
 *
 * @return {boolean} True when the OS asks for less motion.
 */
function useReducedMotion() {
	const [ reduced, setReduced ] = useState( false );

	useEffect( () => {
		const query = window.matchMedia?.( '( prefers-reduced-motion: reduce )' );
		if ( ! query ) {
			return undefined;
		}

		setReduced( query.matches );
		const onChange = ( event ) => setReduced( event.matches );
		query.addEventListener( 'change', onChange );
		return () => query.removeEventListener( 'change', onChange );
	}, [] );

	return reduced;
}

/**
 * A number that changes whenever any of `values` does.
 *
 * What drives "replay when a setting moves". A key rather than an effect that starts an animation:
 * re-keying an element makes React replace it, and a fresh element with an `animation` on it plays
 * from the beginning — which is the one reliable way to restart a CSS animation without reading
 * `offsetWidth` to force a reflow.
 *
 * @param {Array} values Values to watch.
 * @return {number} A generation counter.
 */
function useGeneration( values ) {
	const [ generation, setGeneration ] = useState( 0 );
	const previous = useRef( values );

	useEffect( () => {
		const changed = values.some( ( value, i ) => value !== previous.current[ i ] );
		if ( changed ) {
			previous.current = values;
			setGeneration( ( n ) => n + 1 );
		}
	}, [ values ] );

	return generation;
}

/**
 * The Transitions half: a tile that moves when you point at it.
 *
 * @param {Object}  props          Props.
 * @param {string}  props.duration Effective duration, e.g. `400ms`.
 * @param {string}  props.easing   Effective easing keyword.
 * @param {boolean} props.reduced  Whether the system asks for reduced motion.
 * @return {Element} The sample.
 */
function TransitionSample( { duration, easing, reduced } ) {
	/*
	 * `nudged` is the same change a hover makes, triggered by the generation counter — so adjusting
	 * a value shows the result immediately and hovering shows it on demand. One CSS rule serves
	 * both, because they *are* the same transition; a second code path would be a second answer to
	 * how long the change takes.
	 */
	const [ nudged, setNudged ] = useState( false );
	const generation = useGeneration( [ duration, easing ] );
	const first = useRef( true );

	useEffect( () => {
		if ( first.current ) {
			first.current = false;
			return undefined;
		}

		setNudged( true );
		const timer = setTimeout( () => setNudged( false ), 900 );
		return () => clearTimeout( timer );
	}, [ generation ] );

	return (
		<div
			className="jumpblocks-hub__motion-tile"
			data-nudged={ nudged ? 'true' : undefined }
			style={ {
				'--jb-hub-motion-duration': reduced ? '0s' : duration,
				'--jb-hub-motion-easing': easing,
			} }
			tabIndex={ 0 }
			role="img"
			aria-label={
				reduced
					? __(
						'Transition sample. Your system asks for reduced motion, so it does not move.',
						'jumpblocks',
					)
					: sprintf(
						/* translators: 1: duration, e.g. "400ms". 2: easing keyword. */
						__(
							'Transition sample, %1$s %2$s. Hover or focus it to see the change.',
							'jumpblocks',
						),
						duration,
						easing,
					)
			}
		>
			<span className="jumpblocks-hub__motion-tile-label">
				{ __( 'Hover me', 'jumpblocks' ) }
			</span>
		</div>
	);
}

/**
 * `fade-up` → "Fade up", for the sample's label.
 *
 * @param {string} effect Effect name.
 * @return {string} Readable name.
 */
const effectName = ( effect ) => {
	const words = String( effect ).replace( /-/g, ' ' );
	return words.charAt( 0 ).toUpperCase() + words.slice( 1 );
};

/**
 * The Scroll animation half: a Play button, and a scroller for the replay question.
 *
 * @param {Object}  props          Props.
 * @param {string}  props.duration Effective duration.
 * @param {string}  props.delay    Effective delay.
 * @param {string}  props.easing   Effective easing keyword.
 * @param {boolean} props.replay   Whether the site replays on re-entry.
 * @param {boolean} props.reduced  Whether the system asks for reduced motion.
 * @param {string}  [props.effect] Effect name, as `data-jb-anim` takes it.
 * @return {Element} The sample.
 */
function AnimationSample( { duration, delay, easing, replay, reduced, effect = 'fade-up' } ) {
	const [ run, setRun ] = useState( 0 );
	const generation = useGeneration( [ duration, delay, easing, effect ] );
	const scroller = useRef( null );
	const target = useRef( null );
	const played = useRef( false );

	// Adjusting a value replays, for the same reason the transition tile does.
	useEffect( () => {
		if ( generation ) {
			setRun( ( n ) => n + 1 );
		}
	}, [ generation ] );

	/*
	 * The real mechanism, not an imitation.
	 *
	 * `animationReplay` is a fact about **re-entry**, so the only honest way to show it is to let
	 * the sample leave and come back — which is what the scroller is for. An observer here answers
	 * the question the same way `runtime/motion.js` answers it on a page, so the two cannot drift
	 * into disagreeing about what "once" means.
	 */
	useEffect( () => {
		const root = scroller.current;
		const el = target.current;
		if ( ! root || ! el || reduced ) {
			return undefined;
		}

		const observer = new window.IntersectionObserver(
			( entries ) => {
				for ( const entry of entries ) {
					if ( ! entry.isIntersecting ) {
						if ( replay ) {
							played.current = false;
						}
						continue;
					}
					if ( played.current ) {
						continue;
					}
					played.current = true;
					setRun( ( n ) => n + 1 );
				}
			},
			{ root, threshold: 0.6 },
		);

		observer.observe( el );
		return () => observer.disconnect();
	}, [ replay, reduced ] );

	const play = useCallback( () => {
		played.current = true;
		setRun( ( n ) => n + 1 );
	}, [] );

	return (
		<div className="jumpblocks-hub__motion-animation">
			<div
				className="jumpblocks-hub__motion-scroller"
				ref={ scroller }
				tabIndex={ 0 }
				aria-label={ __(
					'Animation sample. Scroll it out of view and back to see the replay setting.',
					'jumpblocks',
				) }
			>
				<div className="jumpblocks-hub__motion-spacer is-top" aria-hidden="true" />
				{ /*
				   * The observed box and the animated box are **different elements**, and that is
				   * load-bearing rather than tidy markup.
				   *
				   * The animated one is re-keyed on every run, so React replaces it — and an
				   * `IntersectionObserver` holds the element it was given, not the position. The
				   * first version observed the animated node directly: it played once, the node was
				   * replaced, and the observer spent the rest of its life watching a detached
				   * element that could never intersect again. Every setting looked like "once".
				   *
				   * A stable wrapper keeps the observation while the thing inside it is free to be
				   * rebuilt.
				   */ }
				<div className="jumpblocks-hub__motion-slot" ref={ target }>
					<div
						/*
					 * Re-keyed on every run, which is what restarts the animation. Setting a class
					 * and removing it needs a forced reflow between the two to have any effect;
					 * replacing the element needs nothing and cannot be optimized away.
					 */
						key={ run }
						/*
					 * Two states, mirroring what `runtime/motion.js` does to a real block: `ready`
					 * holds it invisible until it arrives, `playing` runs the animation.
					 *
					 * A single `playing` flag applied at mount was the first version, and it meant
					 * the element animated immediately — inside a scroller, out of view — so by the
					 * time anyone scrolled to it the animation had finished and the *first* arrival
					 * was the one thing the canvas never showed. Found by the re-entry test, which
					 * counted one run nobody could have seen.
					 */
						data-ready={ ! reduced && 0 === run ? 'true' : undefined }
						data-playing={ ! reduced && run > 0 ? 'true' : undefined }
						/*
						 * The page's own markup when Pro's runtime stylesheet is here: the effect's
						 * real keyframes, not an imitation. `jb-anim-ready` / `jb-anim-in` are the
						 * classes `runtime/motion.js` sets on a page.
						 */
						data-jb-anim={ effect }
						className={ [
							'jumpblocks-hub__motion-target',
							! reduced && 0 === run ? 'jb-anim-ready' : '',
							! reduced && run > 0 ? 'jb-anim-in' : '',
						].filter( Boolean ).join( ' ' ) }
						style={ {
							'--jb-hub-motion-duration': duration,
							'--jb-hub-motion-delay': delay,
							'--jb-hub-motion-easing': easing,
							'--jb-anim-duration': duration,
							'--jb-anim-delay': delay,
							'--jb-anim-easing': easing,
						} }
					>
						{ effectName( effect ) }
					</div>
				</div>
				<div className="jumpblocks-hub__motion-spacer is-bottom" aria-hidden="true" />
			</div>

			<div className="jumpblocks-hub__motion-actions">
				<Button variant="secondary" size="compact" onClick={ play } disabled={ reduced }>
					{ __( 'Play', 'jumpblocks' ) }
				</Button>
				<span className="jumpblocks-hub__motion-readout">
					{ sprintf(
						/* translators: 1: delay, e.g. "0ms". 2: duration. 3: easing keyword. */
						__( '%1$s delay, %2$s, %3$s', 'jumpblocks' ),
						delay,
						duration,
						easing,
					) }
				</span>
			</div>
		</div>
	);
}

/**
 * The Motion canvas.
 *
 * @param {Object} props            Props.
 * @param {Object} props.transition `{ duration, easing }`, already resolved to effective values.
 * @param {Object} props.animation  `{ duration, delay, easing, replay }`.
 * @return {Element} The canvas.
 */
export function MotionStage( { transition, animation } ) {
	const reduced = useReducedMotion();

	return (
		<div className="jumpblocks-hub__motion">
			{ reduced && (
				/*
				 * Not a warning, and not dismissible. It is a correct description of what this
				 * visitor's browser does with every setting on this screen, and the person reading
				 * it has almost certainly turned it on deliberately.
				 */
				<p className="jumpblocks-hub__motion-reduced">
					{ __(
						'Your system asks for reduced motion, so nothing here moves — this is what those visitors get. The settings still apply to everyone else.',
						'jumpblocks',
					) }
				</p>
			) }

			<section className="jumpblocks-hub__motion-half">
				<h3 className="jumpblocks-hub__motion-title">
					{ __( 'Transitions', 'jumpblocks' ) }
				</h3>
				<p className="jumpblocks-hub__motion-note">
					{ __( 'A hover or focus, on a button or a linked column.', 'jumpblocks' ) }
				</p>
				<TransitionSample
					duration={ transition.duration }
					easing={ transition.easing }
					reduced={ reduced }
				/>
			</section>

			{ animation && <section className="jumpblocks-hub__motion-half">
				<h3 className="jumpblocks-hub__motion-title">
					{ __( 'Scroll animation', 'jumpblocks' ) }
				</h3>
				<p className="jumpblocks-hub__motion-note">
					{ animation.replay
						? __(
							'A block arriving. Scroll it out and back — it animates again each time.',
							'jumpblocks',
						)
						: __(
							'A block arriving. Scroll it out and back — it animates once and stays put.',
							'jumpblocks',
						) }
				</p>
				<AnimationSample
					duration={ animation.duration }
					delay={ animation.delay }
					easing={ animation.easing }
					replay={ animation.replay }
					reduced={ reduced }
					effect={ animation.effect }
				/>
			</section> }
		</div>
	);
}

export default MotionStage;
