/**
 * The plain HTML a JumpBlocks block saves so its content survives the plugin being switched off (ADR-139).
 *
 * WordPress prints an unregistered block's saved HTML and nothing else. Every JumpBlocks block is dynamic
 * (ADR-003) and used to save none, so a page went blank without the plugin (`docs/validation/lock-in-check-2026-11.md`).
 * The blocks that carry content now save a fallback: text, list and list item, button and image.
 *
 * - **Never rendered while JumpBlocks is active.** `render.php` draws every block from its attributes; the
 *   fallback is read only by WordPress without us.
 * - **Derived, never authoritative.** Attributes stay the stored content. The fallback is written from them,
 *   and a stale or missing one is regenerated, not trusted (`fallbackDeprecation.js`).
 * - **Dumb on purpose.** Semantic elements, no classes (one exception, below), no styles, no tokens, so it
 *   does not change when the style system does.
 *
 * `includes/Schema/Fallback.php` is the PHP twin, used by the abilities. `tests/fixtures/fallback.json` holds
 * both to the same bytes.
 *
 * Each block's fallback is `{ lead, tail }`: the HTML before and after its inner blocks. A block without
 * inner blocks has everything in `lead`. `null` means the block saves nothing.
 */

/** Blocks that save a fallback. */
export const FALLBACK_BLOCKS = [
	'jumpblocks/text',
	'jumpblocks/list',
	'jumpblocks/list-item',
	'jumpblocks/button',
	'jumpblocks/image',
	'jumpblocks/column',
];

const TEXT_TAGS = [ 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div' ];
const SAFE_SCHEMES = [ 'http', 'https', 'mailto', 'tel' ];

/*
 * Both languages must agree byte for byte, so: a value that is not a string counts as empty, and
 * whitespace means ASCII whitespace only (JS `trim()` also strips Unicode spaces; PHP's does not).
 */
const str = ( value ) => ( 'string' === typeof value ? value : '' );
const trim = ( value ) => str( value ).replace( /^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, '' );
const blank = ( value ) => '' === trim( value );

/**
 * Escape a value for a double-quoted HTML attribute.
 *
 * @param {*} value Value.
 * @return {string} Escaped.
 */
export function attr( value ) {
	return str( value )
		.replace( /&/g, '&amp;' )
		.replace( /"/g, '&quot;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' );
}

/**
 * A link target the fallback may carry: empty when unset or when its scheme is not plainly safe.
 *
 * @param {*} value URL.
 * @return {string} URL, trimmed, or ''.
 */
export function safeUrl( value ) {
	const url = trim( value );
	const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec( url );
	return scheme && ! SAFE_SCHEMES.includes( scheme[ 1 ].toLowerCase() ) ? '' : url;
}

/**
 * Rich text as stored, made safe to sit between block delimiters: an HTML comment inside it could be
 * read as one.
 *
 * @param {*} value Rich text.
 * @return {string} HTML.
 */
export function richText( value ) {
	return str( value ).replace( /<!--/g, '&lt;!--' );
}

function link( url, newTab, rel, inner ) {
	const target = newTab ? ' target="_blank"' : '';
	const rels = trim( rel ) || ( newTab ? 'noopener' : '' );
	return `<a href="${ attr( url ) }"${ target }${ rels ? ` rel="${ attr( rels ) }"` : '' }>${ inner }</a>`;
}

const BUILDERS = {
	'jumpblocks/text': ( a ) => {
		const content = richText( a.content );
		if ( blank( content ) ) {
			return null;
		}
		const tag = TEXT_TAGS.includes( a.tagName ) ? a.tagName : 'p';
		const html = `<${ tag }>${ content }</${ tag }>`;
		const url = safeUrl( a.wrapLinkUrl );
		return { lead: url ? link( url, true === a.wrapLinkNewTab, '', html ) : html, tail: '' };
	},
	'jumpblocks/list': ( a ) => {
		if ( 'ordered' !== a.listType ) {
			return { lead: '<ul>', tail: '</ul>' };
		}
		const start = Number.isInteger( a.start ) ? ` start="${ a.start }"` : '';
		return { lead: `<ol${ start }${ true === a.reversed ? ' reversed' : '' }>`, tail: '</ol>' };
	},
	'jumpblocks/list-item': ( a ) => ( { lead: `<li>${ richText( a.content ) }`, tail: '</li>' } ),
	'jumpblocks/button': ( a ) => {
		const text = richText( a.text );
		if ( blank( text ) ) {
			return null;
		}
		const url = safeUrl( a.url );
		return { lead: url ? link( url, '_blank' === a.linkTarget, a.rel, text ) : `<span>${ text }</span>`, tail: '' };
	},
	// A linked column's overlay link, after its content. Only with a label: render.php draws no link without
	// one, because the overlay has no text of its own.
	'jumpblocks/column': ( a ) => {
		const url = safeUrl( a.linkUrl );
		const label = trim( a.linkLabel );
		if ( '' === url || '' === label ) {
			return null;
		}
		return { lead: '', tail: link( url, true === a.linkTarget, '', attr( label ) ) };
	},
	'jumpblocks/image': ( a ) => {
		const src = safeUrl( a.imageUrl );
		if ( '' === src ) {
			return null;
		}
		// The one class: core's `wp_filter_content_tags()` reads `wp-image-{id}` to add srcset, sizes and
		// lazy loading, so the fallback image is responsive with no plugin at all.
		const id = Number.isInteger( a.imageId ) && a.imageId > 0 ? ` class="wp-image-${ a.imageId }"` : '';
		let html = `<img src="${ attr( src ) }" alt="${ attr( a.alt ) }"${ id }/>`;
		const url = safeUrl( a.linkUrl );
		if ( url ) {
			html = link( url, '_blank' === a.linkTarget, a.rel, html );
		}
		const caption = richText( a.caption );
		return { lead: blank( caption ) ? html : `<figure>${ html }<figcaption>${ caption }</figcaption></figure>`, tail: '' };
	},
};

/**
 * A block's fallback HTML.
 *
 * @param {string} name       Block name.
 * @param {Object} attributes Attributes.
 * @return {{lead: string, tail: string}|null} The HTML around its inner blocks, or null when it saves none.
 */
export function fallbackHtml( name, attributes ) {
	const build = BUILDERS[ name ];
	return build ? build( attributes ?? {} ) : null;
}
