/**
 * Contrast between a row's background and the text that inherits onto it.
 *
 * ## Why this exists at all
 *
 * It came out of using the block rather than out of a spec: building one demo page produced a real
 * WCAG failure inside an hour — a Row given a blue background, with the text left at the default
 * near-black, about 2.3:1 against a 4.5:1 threshold. Nothing was broken. The designer chose a
 * background and the text kept inheriting.
 *
 * **Setting a row background is precisely the moment contrast breaks**, and the Row is the one block
 * that owns both the background and the cascading text color for everything inside it. That is why
 * the warning lives here and never on the Column.
 *
 * ## What it deliberately does not do
 *
 * It does not block, it does not modal, and it does not refuse a value. A low-contrast pairing is
 * sometimes exactly what a designer wants — decorative text, a watermark, an image that carries the
 * legibility. The warning states the number and offers a fix; the choice stays the designer's
 * (Principle 3, and Principle 5's rule that overrides are legitimate when they are visible).
 */

/**
 * WCAG AA for body text.
 */
export const AA_NORMAL = 4.5;

/**
 * A hex color as `{ r, g, b }`, or null when it is not one.
 *
 * @param {*} hex Candidate.
 * @return {Object|null} Channels 0–255.
 */
export function parseColor( hex ) {
	if ( 'string' !== typeof hex ) {
		return null;
	}
	const match = hex.trim().match( /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i );
	if ( ! match ) {
		return null;
	}
	const digits =
		3 === match[ 1 ].length
			? match[ 1 ]
				.split( '' )
				.map( ( c ) => c + c )
				.join( '' )
			: match[ 1 ];
	return {
		r: parseInt( digits.slice( 0, 2 ), 16 ),
		g: parseInt( digits.slice( 2, 4 ), 16 ),
		b: parseInt( digits.slice( 4, 6 ), 16 ),
	};
}

/**
 * Relative luminance, per WCAG 2.
 *
 * @param {Object} rgb   Channels 0–255.
 * @param {number} rgb.r Red.
 * @param {number} rgb.g Green.
 * @param {number} rgb.b Blue.
 * @return {number} Luminance 0–1.
 */
function luminance( { r, g, b } ) {
	const channel = ( value ) => {
		const v = value / 255;
		return v <= 0.03928 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;
	};
	return ( 0.2126 * channel( r ) ) + ( 0.7152 * channel( g ) ) + ( 0.0722 * channel( b ) );
}

/**
 * The contrast ratio between two colors.
 *
 * @param {*} foreground Hex.
 * @param {*} background Hex.
 * @return {number|null} Ratio between 1 and 21, or null when either color is unreadable.
 */
export function contrastRatio( foreground, background ) {
	const fg = parseColor( foreground );
	const bg = parseColor( background );
	if ( ! fg || ! bg ) {
		return null;
	}
	const light = Math.max( luminance( fg ), luminance( bg ) );
	const dark = Math.min( luminance( fg ), luminance( bg ) );
	return ( light + 0.05 ) / ( dark + 0.05 );
}

/**
 * Should the row warn about the text it is about to make illegible?
 *
 * Returns null whenever the answer cannot be *known* rather than guessing. A gradient, an image or a
 * blended overlay has no single background color, and a warning derived from one of its stops would
 * be wrong about half the row — a false alarm teaches designers to ignore the real ones.
 *
 * @param {Object} options            Options.
 * @param {*}      options.background Resolved background color.
 * @param {*}      options.text       Resolved text color, or the inherited default.
 * @param {string} [options.type]     Background type; only `color` can be judged.
 * @return {Object|null} `{ ratio, threshold, background, text }`, or null when there is nothing to say.
 */
export function contrastWarning( { background, text, type = 'color' } ) {
	if ( 'color' !== type ) {
		return null;
	}

	const ratio = contrastRatio( text, background );
	if ( null === ratio || ratio >= AA_NORMAL ) {
		return null;
	}

	return {
		ratio: Math.round( ratio * 10 ) / 10,
		threshold: AA_NORMAL,
		background,
		text,
	};
}
