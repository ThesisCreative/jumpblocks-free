/**
 * The JS half of the custom-CSS escape hatch — sanitizing and scoping, for the canvas.
 *
 * The mirror of `Styles\CustomCss`. PHP scopes to the instance class at render; the editor has no
 * instance class in the canvas at all (`useUniqueId` stores the id, nothing writes it as a class),
 * so the editor scopes to `[data-block="<clientId>"]`, which is Gutenberg's own handle on the same
 * element. Different root, identical rules — and `custom-css.test.mjs` runs the same fixture
 * through both halves, because "two implementations of one grammar" is how the editor starts lying.
 *
 * @see packages/jumpblocks/includes/Styles/CustomCss.php for why each rule is here.
 */

import { useEffect } from '@wordpress/element';

/** The token an author writes to mean "this block". */
const TOKEN = 'selector';

/** Longest input processed, matching PHP. */
const MAX_LENGTH = 8192;

/** A character that continues a CSS name, as a negative lookahead. The same in PHP. */
const NAME_ENDS = '(?![A-Za-z0-9_\\\\-]|[^\\x00-\\x7f])';

/**
 * PHP's `trim()`: JavaScript's own also takes a no-break space, which is part of a CSS name.
 *
 * @param {string} text Text.
 * @return {string} Trimmed text.
 */
const trim = ( text ) => text.replace( /^[ \t\n\r\v]+/, '' ).replace( /[ \t\n\r\v]+$/, '' );

const escapeRegExp = ( text ) => text.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );

/*
 * The tokens, as `CustomCss::tokenize()` builds them. See the PHP for what each part is for.
 */
const SPACE_AFTER_HEX = '(?:\\r\\n|[ \\t\\n\\r\\f])?';
const URL =
	`(?:[uU]|\\\\0{0,4}[57]5${ SPACE_AFTER_HEX }|\\\\[uU])` +
	`(?:[rR]|\\\\0{0,4}[57]2${ SPACE_AFTER_HEX }|\\\\[rR])` +
	`(?:[lL]|\\\\0{0,4}[46][cC]${ SPACE_AFTER_HEX }|\\\\[lL])`;
const UNQUOTED = `${ URL }\\((?![ \\t\\n\\r\\f]*["'])`;
const ESCAPE = `\\\\(?:[0-9a-fA-F]{1,6}${ SPACE_AFTER_HEX }|[^0-9a-fA-F\\n\\r\\f])`;
const QUOTED = '\\\\(?:[0-9a-fA-F]{1,6}(?:\\r\\n|[\\n\\r\\f])|\\r\\n|[\\s\\S])';
const TOKENS = new RegExp(
	'/\\*[\\s\\S]*?\\*/' +
		`|"(?:[^"\\\\\\n\\r\\f]|${ QUOTED })*"` +
		`|'(?:[^'\\\\\\n\\r\\f]|${ QUOTED })*'` +
		`|${ UNQUOTED }(?:[^)\\\\]|\\\\[\\s\\S])*\\)` +
		`|(?!/\\*|${ UNQUOTED })(?:[#@]?(?:[A-Za-z0-9_-]|[^\\x00-\\x7f]|${ ESCAPE })+|[^"'\\\\\\x00])`,
	'gy',
);
const AMBIGUOUS_URL = new RegExp( `[^\\x00-\\x7f]${ URL }$` );
const CLOSERS = { '{': '}', '(': ')', '[': ']' };

/**
 * Split CSS into tokens with their depth.
 *
 * @param {string} css CSS.
 * @return {Array<[string, number]>|null} Tokens, or null when something is unfinished or a `}`
 *                                        closes what it did not open.
 */
function tokenize( css ) {
	const found = css.match( TOKENS ) ?? [];
	if ( found.join( '' ) !== css ) {
		return null;
	}

	const tokens = [];
	const closers = [];
	let trimmed = false;
	let name = '';
	for ( const token of found ) {
		// An escaped space or comma that `scopeCustomCss()` would trim down to its backslash.
		if ( trimmed && ( '{' === token || '}' === token ) ) {
			return null;
		}
		trimmed = /\\[ \t\v,]$/.test( token ) || ( trimmed && /^[ \t\n\r\v,]$/.test( token ) );

		// Browsers disagree on whether this is a `url(`.
		if ( '(' === token && AMBIGUOUS_URL.test( name ) ) {
			return null;
		}
		name = token;

		if ( closers.length && closers.at( -1 ) === token ) {
			closers.pop();
		} else if ( '}' === token ) {
			return null;
		}

		tokens.push( [ token, closers.length ] );

		if ( CLOSERS[ token ] ) {
			closers.push( CLOSERS[ token ] );
		}
	}

	return trimmed || closers.length ? null : tokens;
}

/**
 * What a rule's nested rules are within, from its selector. See `CustomCss::reach()`.
 *
 * @param {string} head   The selector or at-rule, with NUL for each `&` in its brackets.
 * @param {string} within What the rule itself is within: 'page', 'block' or 'inside'.
 * @param {RegExp} block  Matches a selector that starts with the block.
 * @return {string|null} The same for its nested rules, or null when the selector leaves the block.
 */
function reach( head, within, block ) {
	if ( head.startsWith( '@' ) ) {
		return ( head.includes( '&' ) || head.includes( '\0' ) ) && ! /^@supports/i.test( head ) ? null : within;
	}

	let inner = 'inside';
	for ( const part of head.split( ',' ) ) {
		const one = part.replace( /^[ \t\n\r\v\f]+/, '' ).replace( /[ \t\n\r\v\f]+$/, '' );
		let rest = ` ${ one }`;

		if ( 'page' === within ) {
			if ( block.test( one ) ) {
				rest = one.replace( block, '' );
			}
		} else if ( one.includes( '&' ) ) {
			rest = one.slice( one.lastIndexOf( '&' ) + 1 );
		} else if ( one.includes( '\0' ) ) {
			return null;
		}

		if ( 'inside' === within ) {
			continue;
		}
		if ( /^[^ \t\n\r\v\f>+~]*[ \t\n\r\v\f]*[+~]/.test( rest ) ) {
			return null;
		}
		if ( /^[^ \t\n\r\v\f>+~]*$/.test( rest ) ) {
			inner = 'block';
		}
	}

	return inner;
}

/**
 * Can every selector only match the block and what is in it? See `CustomCss::stays_inside()`.
 *
 * @param {Array<[string, number]>} tokens   From `tokenize()`.
 * @param {string}                  selector Root selector.
 * @return {boolean} True when none leaves the block.
 */
function staysInside( tokens, selector ) {
	const block = new RegExp( `^(?:${ TOKEN }|${ escapeRegExp( selector ) })${ NAME_ENDS }` );
	const within = [ 'page' ];
	const heads = [ '' ];

	for ( const [ token, depth ] of tokens ) {
		if ( '{' === token ) {
			const head = heads[ depth ].replace( /^[ \t\n\r\v\f]+/, '' );
			const inner = reach( head, within[ depth ], block );
			if ( null === inner ) {
				return false;
			}
			within[ depth + 1 ] = inner;
			heads[ depth + 1 ] = '';
			heads[ depth ] = '';
			continue;
		}
		if ( '}' === token || ';' === token ) {
			heads[ depth ] = '';
			continue;
		}
		if ( '(' === token || '[' === token ) {
			within[ depth + 1 ] = within[ depth ];
			heads[ depth + 1 ] = '';
		}
		if ( '&' === token ) {
			for ( let i = 0; i < depth; i++ ) {
				heads[ i ] += '\0';
			}
		}

		const opaque = token.length > 1 && /[\\"'(]/.test( token );
		const shown = token.startsWith( '@' ) ? '@x' : 'x';
		heads[ depth ] += opaque ? shown : token;
	}

	return true;
}

/**
 * Strip everything that could leave the `<style>` element or the block.
 *
 * @param {string} css      Author-supplied CSS.
 * @param {string} selector Root selector, which an author may have written out instead of the token.
 * @return {string} Sanitized CSS, or '' when it cannot be made safe.
 */
export function sanitizeCustomCss( css, selector = TOKEN ) {
	const out = String( css ?? '' )
		// Tag-like openings, `</` first — that is the only sequence that can end a `<style>`
		// element. A `<` followed by anything else survives, because `@media (width < 600px)` is
		// real CSS. See the PHP for the full reasoning, and for why these are not `\s`, which
		// matches more in JavaScript.
		.replace( /<(?=[ \t\n\r\v\f]*[/!?a-zA-Z])/g, '' )
		// `@import` with its URL, up to the semicolon — the at-rule is the unit being rejected.
		.replace( /@import[^;{}]*;?/gi, '' )
		.replace( /expression[ \t\n\r\v\f]*\(/gi, '' )
		.replace( /javascript[ \t\n\r\v\f]*:/gi, '' );

	// Comments go, but not from inside a string or a `url()`, where they are text.
	const kept = tokenize( out )?.filter( ( [ token ] ) => ! token.startsWith( '/*' ) );
	if ( ! kept ) {
		return '';
	}
	const clean = trim( kept.map( ( [ token ] ) => token ).join( '' ) );

	// Now the text that will be emitted: removing something can make what was being removed.
	const tokens = tokenize( clean );
	if (
		! tokens ||
		tokens.some( ( [ token ] ) => token.startsWith( '/*' ) ) ||
		/<(?=[ \t\n\r\v\f]*[/!?a-zA-Z])/.test( clean ) ||
		! staysInside( tokens, selector )
	) {
		return '';
	}

	return clean;
}

/**
 * Put the root selector where the author wrote `selector`, as a whole name only.
 *
 * @param {string} css      CSS.
 * @param {string} selector Root selector.
 * @return {string} CSS.
 */
const replaceToken = ( css, selector ) =>
	css.replace(
		new RegExp( `(?<![A-Za-z0-9_\\\\-])(?<![^\\x00-\\x7f])${ TOKEN }${ NAME_ENDS }`, 'g' ),
		() => selector,
	);

/**
 * Split CSS into loose declarations and `[ selectors, body ]` pairs.
 *
 * See `Styles\CustomCss::split()` for why loose declarations are separated here rather than
 * assumed away — the short version is that `outline: 3px solid rgb(9, 8, 7); p { … }` used to tear
 * the color into three selectors, identically in both languages.
 *
 * @param {string} css Sanitized CSS.
 * @return {[string, Array<[string, string]>]} Loose declarations, then rules.
 */
function split( css ) {
	const rules = [];
	let loose = '';
	let current = '';
	let prelude = '';

	for ( const [ token, depth ] of tokenize( css ) ?? [] ) {
		if ( 0 === depth && '{' === token ) {
			prelude = trim( current );
			current = '';
		} else if ( 0 === depth && '}' === token ) {
			rules.push( [ prelude, current ] );
			current = '';
		} else {
			current += token;
			if ( 0 === depth && ';' === token ) {
				loose += current;
				current = '';
			}
		}
	}

	// Anything after the last rule is loose as well.
	loose += current;

	return [ trim( loose ), rules ];
}

/**
 * Scope sanitized CSS to one element.
 *
 * @param {string} selector Root selector — an instance class on the page, `[data-block]` in the canvas.
 * @param {string} css      Sanitized CSS.
 * @return {string} Scoped CSS.
 */
export function scopeCustomCss( selector, css ) {
	const [ loose, rules ] = split( css );
	const block = new RegExp( `^${ escapeRegExp( selector ) }${ NAME_ENDS }` );

	let out = '';

	if ( loose ) {
		out += `${ selector }{${ replaceToken( loose, selector ) }}`;
	}

	for ( const [ selectors, body ] of rules ) {
		if ( selectors.startsWith( '@' ) ) {
			out += `${ selectors }{${ scopeCustomCss( selector, body ) }}`;
			continue;
		}

		const scoped = selectors
			.split( ',' )
			.map( ( one ) => trim( replaceToken( one, selector ) ) )
			.filter( Boolean )
			.map( ( one ) => ( block.test( one ) ? one : `${ selector } ${ one }` ) );

		if ( ! scoped.length || ! trim( body ) ) {
			continue;
		}

		out += `${ scoped.join( ',' ) }{${ trim( body ) }}`;
	}

	return out;
}

/**
 * The canvas stylesheet for one block's custom CSS.
 *
 * @param {string} clientId  Block client id — the canvas has no instance class to scope to.
 * @param {string} customCss Stored attribute.
 * @return {string} CSS for a `<style>` element, or '' when there is nothing to emit.
 */
export function customCssForCanvas( clientId, customCss ) {
	if ( 'string' !== typeof customCss || '' === trim( customCss ) ) {
		return '';
	}
	if ( customCss.length > MAX_LENGTH ) {
		return '';
	}

	const selector = `[data-block="${ clientId }"]`;
	const sanitized = sanitizeCustomCss( customCss, selector );
	if ( '' === sanitized ) {
		return '';
	}

	return scopeCustomCss( selector, sanitized );
}

/**
 * The document a block is drawn in.
 *
 * The canvas is usually an iframe, so `document` here is the admin page and writing to it would
 * produce a rule that styles nothing and a designer who cannot see why. The block's own element is
 * found instead, in whichever document holds it.
 *
 * @param {string} clientId Block client id.
 * @return {Document|null} The block's document, or null before it is drawn.
 */
function blockDocument( clientId ) {
	const selector = `[data-block="${ clientId }"]`;
	const frames = [ ...document.querySelectorAll( 'iframe' ) ].map( ( frame ) => {
		try {
			return frame.contentDocument;
		} catch {
			// A cross-origin frame is not the canvas.
			return null;
		}
	} );

	return [ document, ...frames ].find( ( doc ) => doc?.querySelector( selector ) ) ?? null;
}

/**
 * Mirror a block's custom CSS into the canvas.
 *
 * A `<style>` element in the **block's own document**, rebuilt whenever the CSS changes and removed
 * when the block unmounts, so a deleted block does not leave its rules behind to style whatever
 * takes its place.
 *
 * @param {string} clientId  Block client id — the scope root in the canvas.
 * @param {string} customCss Stored attribute.
 */
export function useCustomCssPreview( clientId, customCss ) {
	useEffect( () => {
		const css = customCssForCanvas( clientId, customCss );
		if ( '' === css ) {
			return undefined;
		}

		const doc = blockDocument( clientId );
		if ( ! doc ) {
			return undefined;
		}

		const el = doc.createElement( 'style' );
		el.setAttribute( 'data-jb-custom-css', clientId );
		el.textContent = css;
		doc.head.appendChild( el );

		return () => el.remove();
	}, [ clientId, customCss ] );
}
