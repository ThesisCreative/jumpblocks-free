/**
 * Background slideshow runtime.
 *
 * Everything a background slideshow needs and nothing a carousel needs — see `Runtime\Slider` for
 * why this is ours rather than Splide. One layer is visible at a time; the rest of a carousel
 * library is solving problems a full-bleed background does not have.
 *
 * ## The three things that are not obvious
 *
 * **Autoplay stops for good on interaction.** Pressing pause, an arrow or a dot cancels the timer
 * and does not restart it. A slideshow that resumes on its own a few seconds after the visitor
 * stopped it has not honored the request — WCAG 2.2.2 asks for a mechanism to pause, not to
 * postpone. Hover pausing is deliberately *not* implemented for the same reason: it is invisible to
 * a keyboard user and it makes the pause button's state a lie.
 *
 * **`prefers-reduced-motion` disables autoplay, not the slideshow.** Someone who asked for less
 * motion still gets the first slide and can still step through them by hand. Removing the controls
 * would take the content away rather than the motion.
 *
 * **The tab has to be visible.** A hidden tab throttles timers to roughly once a minute, so a
 * slideshow left in a background tab returns having jumped several slides at once. It stops when
 * the page is hidden and resumes when it comes back, which also stops it burning a phone's battery
 * decoding images nobody is looking at.
 */

/**
 * Wire one slideshow.
 *
 * @param {HTMLElement} root The `.jb-row__media[data-media="slider"]` element.
 */
function start( root ) {
	const slides = [ ...root.querySelectorAll( '.jb-row__slide' ) ];
	if ( slides.length < 2 ) {
		return;
	}

	const dots = [ ...root.querySelectorAll( '[data-slider-dot]' ) ];
	const pause = root.querySelector( '[data-slider-pause]' );
	const interval = Number( root.dataset.interval ) || 7000;
	const reduced = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

	let index = 0;
	let timer = null;
	// Autoplay is a stored setting *and* a request the visitor can withdraw; both live here.
	let playing = '1' === root.dataset.autoplay && ! reduced;

	const show = ( next ) => {
		const target = ( next + slides.length ) % slides.length;
		if ( target === index ) {
			return;
		}

		slides[ index ].classList.remove( 'is-active' );
		slides[ target ].classList.add( 'is-active' );
		dots[ index ]?.classList.remove( 'is-active' );
		dots[ target ]?.classList.add( 'is-active' );
		index = target;
	};

	const tick = () => show( index + 1 );

	const stop = () => {
		window.clearInterval( timer );
		timer = null;
	};

	const play = () => {
		stop();
		if ( playing && ! document.hidden ) {
			timer = window.setInterval( tick, interval );
		}
	};

	/**
	 * Give up autoplay permanently.
	 *
	 * Called by every manual control, not only by the pause button: having just chosen a slide, the
	 * last thing a visitor wants is the timer moving them off it.
	 */
	const surrender = () => {
		playing = false;
		stop();
		pause?.setAttribute( 'aria-pressed', 'true' );
	};

	pause?.addEventListener( 'click', () => {
		if ( playing ) {
			surrender();
			return;
		}

		playing = true;
		pause.setAttribute( 'aria-pressed', 'false' );
		play();
	} );

	root.querySelectorAll( '[data-slider-arrow]' ).forEach( ( button ) => {
		button.addEventListener( 'click', () => {
			surrender();
			show( index + ( 'next' === button.dataset.sliderArrow ? 1 : -1 ) );
		} );
	} );

	dots.forEach( ( dot ) => {
		dot.addEventListener( 'click', () => {
			surrender();
			show( Number( dot.dataset.sliderDot ) );
		} );
	} );

	document.addEventListener( 'visibilitychange', play );
	play();
}

document
	.querySelectorAll( '.jb-row__media[data-media="slider"]' )
	.forEach( ( root ) => start( root ) );
