/**
 * A device frame around the canvas at Tablet and Mobile.
 *
 * ## Why this is worth doing at all
 *
 * Core's device preview sizes the canvas to a fixed **479px at Mobile**, and to whatever the editor
 * window leaves at Tablet — **772px in an 1100px window, 781px in a 1500px one**. Measured, not read
 * from documentation.
 *
 * Both land inside the breakpoint ranges this plugin's rules are written against, so nothing was
 * showing the *wrong* rules. What was wrong is the width they were being judged at: 479 is about a
 * quarter wider than the 390 a phone gives, which is the difference between a drawer that reads
 * roomy and one that does not, and a Tablet that moves with the window means two people looking at
 * "Tablet" are looking at two different things.
 *
 * So the frame pins both to a device width, and draws an edge around it — a canvas that blends into
 * the editor chrome is one you keep mistaking for the page.
 *
 * ## And a height, which it has to draw scaled
 *
 * A phone is 844px tall and the editor's canvas area on a laptop is about 700. So a frame at its
 * true size runs off the bottom of the screen — reported as "stretching past full height", and the
 * bezel that makes it read as a device is the first thing to go.
 *
 * The frame is therefore **scaled**, not shrunk. Those are different things and the difference is
 * the whole point of this file: shrinking the box would shrink the iframe, and the iframe's width is
 * what the media queries measure, so a frame that fits by being 340px wide is judging a phone's
 * layout at a width no phone has. A transform leaves the iframe 390 × 844 in its own coordinates and
 * draws it smaller.
 *
 * The scale is measured rather than assumed, because it depends on the window, the sidebar and
 * whatever else the editor is showing. CSS cannot compare an element against its container's free
 * space, so it is computed here and handed to the stylesheet as one custom property.
 *
 * ## A stamp rather than a listener per rule
 *
 * Core marks a device preview on `.editor-visual-editor` with `has-vertical-padding` and
 * `has-horizontal-padding`, which says *that* one is active and never *which*. So the device is
 * stamped on `<body>` from the editor store, and the stylesheet keys off that. One attribute, and
 * it is the same value `useBreakpoint()` reads, so the frame cannot disagree with the inspector
 * about what "Mobile" means.
 */

import { select, subscribe } from '@wordpress/data';

/** Core names its devices in title case; ours are the breakpoint ids used everywhere else. */
const STAMP = {
	Tablet: 'tablet',
	Mobile: 'mobile',
};

let last = null;

/**
 * Put the current device on `<body>`, or take it off at Desktop.
 */
function stamp() {
	const device = select( 'core/editor' )?.getDeviceType?.();
	const next = STAMP[ device ] ?? null;

	if ( next === last ) {
		return;
	}
	last = next;

	if ( next ) {
		document.body.dataset.jbDevice = next;
	} else {
		delete document.body.dataset.jbDevice;
	}
}

/*
 * `subscribe` fires on every store change, so the comparison above is what keeps this from touching
 * the DOM on each keystroke. Reading a selector is cheap; writing to `dataset` invalidates style.
 */

/*
 * Never smaller than this. Past it the frame stops being a preview and starts being a thumbnail, and
 * a designer is better served by a scrollbar than by a phone they cannot read.
 */
const FLOOR = 0.4;

/*
 * A scale is only worth writing when it has moved. Every write invalidates style on the whole
 * editor, and the observer below fires on any resize — including the ones this rule causes, since
 * reclaiming the scaled-away space changes what the ground has to scroll.
 *
 * Small, though: this was 0.005, and 0.005 of an 844px phone is four pixels of frame allowed to sit
 * outside the space it was fitted to. The settled scale was two pixels too large and the
 * fits-on-screen assertion caught it. The threshold has to be finer than the thing being asserted,
 * or it *is* the thing being asserted.
 */
const EPSILON = 0.0005;

let scale = null;

/**
 * Fit the frame to the space the editor actually has, and hand the factor to the stylesheet.
 *
 * `offsetWidth` and `offsetHeight` rather than `getBoundingClientRect()`, deliberately: the rect is
 * the **drawn** size and already carries the transform, so measuring with it would feed the scale
 * back into itself and settle on something arbitrary. The offsets are the layout size — what the
 * frame would be at 1 — which is the number this has to divide.
 */
function fit() {
	const ground = document.querySelector( '.editor-visual-editor' );
	const frame = ground?.querySelector( '.editor-resizable-editor' );

	if ( ! ground || ! frame || ! document.body.dataset.jbDevice ) {
		if ( null !== scale ) {
			scale = null;
			document.body.style.removeProperty( '--jb-device-scale' );
		}
		return;
	}

	const css = getComputedStyle( ground );
	const room = ( client, start, end ) =>
		client - parseFloat( css[ start ] || 0 ) - parseFloat( css[ end ] || 0 );

	const next = Math.max(
		FLOOR,
		Math.min(
			1,
			room( ground.clientHeight, 'paddingTop', 'paddingBottom' ) / frame.offsetHeight,
			room( ground.clientWidth, 'paddingLeft', 'paddingRight' ) / frame.offsetWidth,
		),
	);

	if ( null !== scale && Math.abs( next - scale ) < EPSILON ) {
		return;
	}

	scale = next;
	document.body.style.setProperty( '--jb-device-scale', String( next ) );
}

/*
 * Watched rather than listened for on `window.resize`: the canvas area changes size when the
 * inspector opens, when List View opens, and when the device changes — none of which is a window
 * resize, and all of which change whether the frame fits.
 */
const watcher = new ResizeObserver( fit );
let watched = null;

/**
 * Point the observer at the current canvas area, which the editor replaces as it mounts.
 */
function watch() {
	const ground = document.querySelector( '.editor-visual-editor' );

	if ( ground === watched ) {
		return;
	}

	if ( watched ) {
		watcher.unobserve( watched );
	}

	watched = ground;

	if ( ground ) {
		watcher.observe( ground );
	}
}

/*
 * Last, not where it reads best.
 *
 * `subscribe` fires on every store change, so the comparisons inside `stamp` and `fit` are what keep
 * this from touching the DOM on each keystroke. Reading a selector is cheap; writing to `dataset` or
 * a custom property invalidates style across the editor.
 *
 * Bootstrapping **below** everything it calls, because `const` is not hoisted: run from the middle of
 * the file, the first `fit()` reached `FLOOR` before its initializer and the whole editor came up
 * with a "Cannot access before initialization" and no canvas.
 */
subscribe( () => {
	stamp();
	watch();
	fit();
} );

stamp();
watch();
fit();
