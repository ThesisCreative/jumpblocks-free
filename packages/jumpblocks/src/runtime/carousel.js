/**
 * The carousel, for any block that renders one. ADR-053.
 *
 * A block marks its scroller `data-jb-carousel-track`; the track's children are the slides. The Gallery's
 * own track class works too, so its markup, and any page cached with it, needs no change.
 *
 * A carousel can hold another (a Gallery in a Loop card), so each one uses only its own parts: those whose
 * nearest `[data-jb-carousel]` is this root.
 *
 * ## The scrolling is not in here
 *
 * The track is an ordinary horizontally scrollable element with `scroll-snap-type: x mandatory`.
 * Swipe, trackpad, shift-wheel and the browser's own keyboard scrolling all work before this file
 * loads, and every image is in the DOM and reachable by scrolling to it. That is the whole reason
 * this is small: a transform-based carousel has to reimplement scrolling, inertia and snapping, and
 * then hide the slides it is not showing — which is where the accessibility bugs live.
 *
 * Nothing here is ever hidden, so there is no `aria-hidden` bookkeeping, no roving `tabindex`, and
 * no focus escaping into an off-screen slide. The controls below are a convenience over a scroller,
 * not a replacement for one.
 *
 * Chrome 151 can draw these controls in CSS alone — `::scroll-button()` and `::scroll-marker` — but
 * Safari 26.5 has neither, checked in both engines. So the controls are built here, for everyone,
 * rather than shipping a carousel whose arrows work in one browser.
 *
 * ## Everything navigates by index
 *
 * `goTo( i )` is the only movement primitive: arrows are index ± 1, dots and thumbnails are an
 * index, autoplay is index + 1. It scrolls the track, and only the track: `scrollIntoView` also
 * scrolls every ancestor, the page included, so autoplay pulled a visitor reading further down back
 * to the carousel on every slide (QA 2026-11-20). The offset is measured between rendered boxes, so
 * it holds in a right-to-left document too, where `scrollLeft` runs negative.
 *
 * ## Autoplay follows the rules the slideshow runtime already set
 *
 * Stops for good on interaction rather than resuming (WCAG 2.2.2 asks for a mechanism to pause, not
 * to postpone); `prefers-reduced-motion` disables the motion and not the carousel; a hidden tab
 * stops the timer. Identical reasoning to `runtime/slider.js`, which has the long version.
 */

const LABELS = window.jumpBlocksCarousel ?? {};

/**
 * A carousel's own parts, never those of a carousel inside one of its slides.
 *
 * @param {HTMLElement} root     The `[data-jb-carousel]` wrapper.
 * @param {string}      selector What to find.
 * @return {HTMLElement[]} The matches that belong to this carousel.
 */
const own = ( root, selector ) =>
	[ ...root.querySelectorAll( selector ) ].filter( ( el ) => el.closest( '[data-jb-carousel]' ) === root );

/**
 * Wire one carousel.
 *
 * @param {HTMLElement} root The `[data-jb-carousel]` wrapper.
 */
function start( root ) {
	const [ track ] = own( root, '[data-jb-carousel-track], .jb-gallery__track' );
	const items = track ? [ ...track.children ] : [];
	if ( ! track || items.length < 2 ) {
		return;
	}

	const [ prev ] = own( root, '[data-jb-carousel-prev]' );
	const [ next ] = own( root, '[data-jb-carousel-next]' );
	const marks = own( root, '[data-jb-carousel-go]' );
	const [ pause ] = own( root, '[data-jb-carousel-pause]' );
	const [ strip ] = own( root, '.jb-gallery__thumbs' );

	const reduced = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
	// Milliseconds (Gallery schema v2), never under two seconds.
	const interval = Math.max( 2000, Number( root.dataset.interval ) || 5000 );

	let index = 0;
	let timer = null;
	let playing = '1' === root.dataset.autoplay && ! reduced;

	/**
	 * Scroll one scroller sideways to bring an element to its start edge (or into view), never any
	 * scroller around it.
	 *
	 * @param {Element} scroller The scrolling box.
	 * @param {Element} element  An element inside it.
	 * @param {boolean} nearest  Only as far as needed to show it, rather than to its start.
	 */
	const slide = ( scroller, element, nearest = false ) => {
		const box = scroller.getBoundingClientRect();
		const at = element.getBoundingClientRect();
		const rtl = 'rtl' === getComputedStyle( scroller ).direction;
		let delta = rtl ? at.right - box.right : at.left - box.left;
		if ( nearest ) {
			if ( at.left >= box.left && at.right <= box.right ) {
				return;
			}
			delta = at.left < box.left ? at.left - box.left : at.right - box.right;
		}
		scroller.scrollBy( { left: delta, behavior: reduced ? 'auto' : 'smooth' } );
	};

	const goTo = ( to ) => {
		const target = Math.max( 0, Math.min( items.length - 1, to ) );
		slide( track, items[ target ] );
	};

	/**
	 * Which image is currently at the start of the viewport.
	 *
	 * Measured from the rendered boxes rather than from `scrollLeft`, so it needs to know nothing
	 * about how many are in view, what the gap is, or which way the document runs.
	 *
	 * @return {number} Index of the nearest image.
	 */
	const nearest = () => {
		const edge = track.getBoundingClientRect().left;
		let best = 0;
		let closest = Infinity;

		items.forEach( ( item, at ) => {
			const distance = Math.abs( item.getBoundingClientRect().left - edge );
			if ( distance < closest ) {
				closest = distance;
				best = at;
			}
		} );

		return best;
	};

	const sync = () => {
		index = nearest();

		marks.forEach( ( mark, at ) => {
			mark.classList.toggle( 'is-active', at === index );
			// `aria-current`, not `aria-selected`: these are links to a position, not tabs.
			if ( at === index ) {
				mark.setAttribute( 'aria-current', 'true' );
			} else {
				mark.removeAttribute( 'aria-current' );
			}
		} );

		/*
		 * A thumbnail strip is itself a scroller, so the active thumbnail can sit outside it. Moved
		 * with `nearest` so it only scrolls when it has to.
		 */
		if ( strip && marks[ index ] ) {
			slide( strip, marks[ index ], true );
		}

		/*
		 * The ends. `aria-disabled` rather than `disabled`, so the button keeps its place in the tab
		 * order and a screen reader announces why it does nothing — a control that vanishes at the
		 * end of a list is a control the keyboard user has to go looking for again.
		 */
		const room = track.scrollWidth - track.clientWidth;
		const at = Math.abs( track.scrollLeft );
		prev?.setAttribute( 'aria-disabled', at <= 1 ? 'true' : 'false' );
		next?.setAttribute( 'aria-disabled', at >= room - 1 ? 'true' : 'false' );
	};

	const stop = () => {
		playing = false;
		window.clearInterval( timer );
		timer = null;
		pause?.setAttribute( 'hidden', '' );
	};

	const play = () => {
		window.clearInterval( timer );
		timer = null;
		if ( playing && ! document.hidden ) {
			timer = window.setInterval( () => {
				// Wrap at the end, so an unattended carousel does not simply stall against the edge.
				goTo( nearest() >= items.length - 1 ? 0 : nearest() + 1 );
			}, interval );
		}
	};

	let queued = false;
	track.addEventListener(
		'scroll',
		() => {
			if ( queued ) {
				return;
			}
			queued = true;
			window.requestAnimationFrame( () => {
				queued = false;
				sync();
			} );
		},
		{ passive: true },
	);

	prev?.addEventListener( 'click', () => {
		stop();
		goTo( nearest() - 1 );
	} );
	next?.addEventListener( 'click', () => {
		stop();
		goTo( nearest() + 1 );
	} );

	marks.forEach( ( mark, at ) => {
		mark.addEventListener( 'click', () => {
			stop();
			goTo( at );
		} );
	} );

	pause?.addEventListener( 'click', stop );

	/*
	 * Explicit arrow handling on the track.
	 *
	 * A snap container already moves under the arrow keys, but it moves by a scroll step and then
	 * settles — so the distance depends on the browser. Taking the keys makes the keyboard do
	 * exactly what the arrow buttons do, which is the point of having both.
	 */
	track.addEventListener( 'keydown', ( event ) => {
		const keys = {
			ArrowRight: () => nearest() + 1,
			ArrowLeft: () => nearest() - 1,
			Home: () => 0,
			End: () => items.length - 1,
		};

		if ( ! keys[ event.key ] ) {
			return;
		}

		// Keys meant for a carousel inside a slide, or for a field being typed in, are not ours.
		if (
			event.target.closest( '[data-jb-carousel]' ) !== root ||
			event.target.closest( 'input, textarea, select, [contenteditable]' )
		) {
			return;
		}

		event.preventDefault();
		stop();
		goTo( keys[ event.key ]() );
	} );

	// Any hand on the track is a request to take over.
	track.addEventListener( 'pointerdown', stop, { passive: true } );

	document.addEventListener( 'visibilitychange', play );

	if ( playing ) {
		pause?.removeAttribute( 'hidden' );
		play();
	} else {
		pause?.setAttribute( 'hidden', '' );
	}

	sync();
}

/**
 * Label the pause control, which is the one piece of chrome the runtime owns outright.
 *
 * @param {HTMLElement} root The carousel.
 */
function label( root ) {
	const [ pause ] = own( root, '[data-jb-carousel-pause]' );
	if ( pause && ! pause.getAttribute( 'aria-label' ) ) {
		pause.setAttribute( 'aria-label', LABELS.pause ?? 'Stop the slideshow' );
	}
}

document.querySelectorAll( '[data-jb-carousel]' ).forEach( ( root ) => {
	label( root );
	start( root );
} );
