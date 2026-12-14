/**
 * Color math for the color picker (no JSX, so the unit tests can import it): reading a saved or typed
 * color, showing it as HEX, RGB or HSL, and writing hex. Colors are HSV, unrounded, with an optional
 * `a` (0–1). HSV is what the picker drags, and unlike hex it keeps a gray's hue.
 */

/** The formats the picker shows, in menu order. */
export const COLOR_FORMATS = [ 'hex', 'rgb', 'hsl' ];

/**
 * `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa` to channels; null for anything else (a token, a var()).
 *
 * @param {string} hex Color.
 * @return {{r:number,g:number,b:number,a:number}|null} Channels, 0–255 and alpha 0–1.
 */
export function parseHex( hex ) {
	const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec( String( hex ?? '' ).trim() );
	if ( ! m ) {
		return null;
	}
	let h = m[ 1 ];
	if ( h.length < 6 ) {
		h = h.split( '' ).map( ( c ) => c + c ).join( '' );
	}
	return {
		r: parseInt( h.slice( 0, 2 ), 16 ),
		g: parseInt( h.slice( 2, 4 ), 16 ),
		b: parseInt( h.slice( 4, 6 ), 16 ),
		a: 8 === h.length ? parseInt( h.slice( 6, 8 ), 16 ) / 255 : 1,
	};
}

const hex2 = ( n ) => Math.round( n ).toString( 16 ).padStart( 2, '0' );

/**
 * Channels to hex: six digits when opaque, eight when not (how JumpBlocks stores alpha).
 *
 * @param {Object} c   Channels.
 * @param {*}      c.r
 * @param {*}      c.g
 * @param {*}      c.b
 * @param {*}      c.a
 * @return {string} Hex.
 */
export const toHex = ( { r, g, b, a = 1 } ) => `#${ hex2( r ) }${ hex2( g ) }${ hex2( b ) }${ a < 1 ? hex2( a * 255 ) : '' }`;

export function toHsv( { r, g, b } ) {
	const [ rr, gg, bb ] = [ r / 255, g / 255, b / 255 ];
	const max = Math.max( rr, gg, bb );
	const d = max - Math.min( rr, gg, bb );
	let h = 0;
	if ( d ) {
		if ( max === rr ) {
			h = ( ( gg - bb ) / d ) % 6;
		} else if ( max === gg ) {
			h = ( ( bb - rr ) / d ) + 2;
		} else {
			h = ( ( rr - gg ) / d ) + 4;
		}
	}
	return { h: ( ( h * 60 ) + 360 ) % 360, s: max ? d / max : 0, v: max };
}

export function fromHsv( { h, s, v } ) {
	const c = v * s;
	const x = c * ( 1 - Math.abs( ( ( h / 60 ) % 2 ) - 1 ) );
	const m = v - c;
	const [ r, g, b ] = [ [ c, x, 0 ], [ x, c, 0 ], [ 0, c, x ], [ 0, x, c ], [ x, 0, c ], [ c, 0, x ] ][ Math.floor( h / 60 ) % 6 ];
	return { r: ( r + m ) * 255, g: ( g + m ) * 255, b: ( b + m ) * 255 };
}

/**
 * A color as the hex that is saved.
 *
 * @param {Object} hsv HSV.
 * @param {number} a   Opacity, 0–1.
 * @return {string} `#rrggbb` or `#rrggbbaa`.
 */
export const hsvToHex = ( hsv, a = 1 ) => toHex( { ...fromHsv( hsv ), a } );

const NUMBER = '((?:\\d*\\.)?\\d+%?)';
const COMMAS = new RegExp( `^${ [ NUMBER, NUMBER, NUMBER ].join( '\\s*,\\s*' ) }(?:\\s*,\\s*${ NUMBER })?$` );
const SPACES = new RegExp( `^${ [ NUMBER, NUMBER, NUMBER ].join( '\\s+' ) }(?:\\s*/\\s*${ NUMBER })?$` );

// A number or percentage as 0–1, where `max` is 1; NaN out of range.
const fraction = ( text, max ) => {
	const n = parseFloat( text ) / ( text.endsWith( '%' ) ? 100 : max );
	return n <= 1 ? n : NaN;
};

/**
 * A hex, `rgb()` or `hsl()` color. Null for anything else (named colors, `var()`, `color-mix()`) and
 * for numbers out of range, so a color this cannot read exactly is never replaced by a guess.
 *
 * @param {string} css Color.
 * @return {{h:number,s:number,v:number,a:(number|undefined)}|null} HSV; `a` only when the color says it.
 */
export function parseColor( css ) {
	const text = String( css ?? '' ).trim();
	const hex = parseHex( text );
	if ( hex ) {
		return { ...toHsv( hex ), a: 5 === text.length || 9 === text.length ? hex.a : undefined };
	}
	const m = /^(rgb|hsl)a?\(\s*(.*?)\s*\)$/i.exec( text );
	if ( ! m ) {
		return null;
	}
	const isRgb = 'rgb' === m[ 1 ].toLowerCase();
	const body = isRgb ? m[ 2 ] : m[ 2 ].replace( /^([\d.]+)deg/i, '$1' );
	const commas = COMMAS.exec( body );
	const parts = commas ?? SPACES.exec( body );
	if ( ! parts ) {
		return null;
	}
	const channels = parts.slice( 1, 4 );
	const percents = channels.map( ( part ) => part.endsWith( '%' ) );
	const a = undefined === parts[ 4 ] ? undefined : fraction( parts[ 4 ], 1 );
	let hsv;
	if ( isRgb ) {
		// CSS: with commas, all numbers or all percentages.
		if ( commas && new Set( percents ).size > 1 ) {
			return null;
		}
		const [ r, g, b ] = channels.map( ( part ) => fraction( part, 255 ) * 255 );
		hsv = toHsv( { r, g, b } );
	} else {
		// CSS: the hue is never a percentage; with commas, the other two always are.
		if ( percents[ 0 ] || ( commas && ! ( percents[ 1 ] && percents[ 2 ] ) ) ) {
			return null;
		}
		const hue = fraction( channels[ 0 ], 360 ) * 360;
		const [ s, l ] = channels.slice( 1 ).map( ( part ) => fraction( part, 100 ) );
		const v = l + ( s * Math.min( l, 1 - l ) );
		hsv = { h: hue % 360, s: v ? 2 * ( 1 - ( l / v ) ) : 0, v };
	}
	return [ hsv.h, hsv.s, hsv.v, a ?? 0 ].every( Number.isFinite ) ? { ...hsv, a } : null;
}

/**
 * A color as its field shows it, in whole numbers and without opacity: `2A6FD6`, `42, 111, 214` or
 * `216, 68%, 50%`. For display only: never save it.
 *
 * @param {Object} hsv    HSV.
 * @param {string} format `hex`, `rgb` or `hsl`.
 * @return {string} Text.
 */
export function formatColor( hsv, format ) {
	if ( 'rgb' === format ) {
		const { r, g, b } = fromHsv( hsv );
		return [ r, g, b ].map( Math.round ).join( ', ' );
	}
	if ( 'hsl' === format ) {
		const l = hsv.v * ( 1 - ( hsv.s / 2 ) );
		const lightness = Math.round( l * 100 );
		// Shown as black or white, a color has no saturation to show either.
		const s = lightness % 100 ? ( hsv.v - l ) / Math.min( l, 1 - l ) : 0;
		return `${ Math.round( hsv.h ) % 360 }, ${ Math.round( s * 100 ) }%, ${ lightness }%`;
	}
	return hsvToHex( hsv ).slice( 1 ).toUpperCase();
}

/**
 * What someone typed or pasted: numbers in the format shown, or a whole color in any format.
 *
 * @param {string} text   The field's text.
 * @param {string} format The format shown.
 * @return {Object|null} As `parseColor`.
 */
export function parseEntry( text, format ) {
	const entry = text.trim();
	if ( /^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test( entry ) ) {
		return parseColor( `#${ entry }` );
	}
	return parseColor( entry ) ?? ( 'hex' === format ? null : parseColor( `${ format }(${ entry })` ) );
}

/**
 * What an entry changes. Numbers that match the ones shown keep the exact color behind them, so
 * rounding is never saved; a color that comes out the same saves nothing.
 *
 * @param {string}      text    The field's text.
 * @param {string}      format  The format shown.
 * @param {Object|null} current The current color (HSV with `a`), or null if unset or unreadable.
 * @return {{hsv:Object, hex:(string|undefined)}|null} The color, and the hex to save if it changed;
 *                                                    null if the text is not a color.
 */
export function readEntry( text, format, current ) {
	const entry = parseEntry( text, format );
	if ( ! entry ) {
		return null;
	}
	const shown = current && parseEntry( formatColor( current, format ), format );
	const hsv = shown && [ 'h', 's', 'v' ].every( ( k ) => shown[ k ] === entry[ k ] ) ? current : entry;
	const hex = hsvToHex( hsv, entry.a ?? current?.a );
	return { hsv, hex: current && hex === hsvToHex( current, current.a ) ? undefined : hex };
}
