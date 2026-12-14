<?php
/**
 * An uploaded SVG for the media library: kept, cleaned, or refused with the reasons. ADR-101.
 *
 * ## Why this is the security boundary
 *
 * An SVG in the media library is a file on the site's own origin, and anyone can open its URL as a
 * document. There it runs whatever it contains: a `<script>`, an `onload`, a link to `javascript:`.
 * Showing it through an `<img>` makes it inert *in that page*, but the file itself is still there to
 * be opened. So the stored file is the boundary, and this class is what decides what reaches it.
 *
 * ## Refuse, do not repair
 *
 * The same rule as the icon sanitizer (ADR-097). An allow-list of elements, attributes and CSS; what
 * draws nothing and editors routinely add (metadata, editor namespaces, comments) is dropped; anything
 * else **refuses the whole file** and names what it found. A file is never silently edited into
 * something that renders differently from what its designer exported.
 *
 * Wider than the icon list on purpose: a media SVG is an illustration, so it keeps gradients, clip
 * paths, masks, text and one `<style>` per file, whose CSS is held to its own grammar (`css()`).
 * Every reference must point inside the same file (`#id`).
 *
 * Parsed with `LIBXML_NONET` (nothing is ever fetched) and without entity substitution, and a DTD
 * refuses the file before it is parsed at all.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Media;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- PHP's DOM extension names its properties in camelCase (`childNodes`, `localName`); they are not ours to rename.

/**
 * SVG upload → clean SVG, or the reasons it was refused.
 */
final class Svg {

	/**
	 * Largest file accepted, in bytes. The largest client background is 83 KB; a megabyte of SVG is
	 * a traced photograph, which belongs in a JPEG.
	 */
	public const MAX_BYTES = 1048576;

	/**
	 * The SVG namespace.
	 */
	private const NS = 'http://www.w3.org/2000/svg';

	/**
	 * Elements kept, by their case-sensitive SVG names.
	 */
	private const ELEMENTS = array(
		'svg',
		'g',
		'defs',
		'path',
		'circle',
		'rect',
		'line',
		'polyline',
		'polygon',
		'ellipse',
		'text',
		'tspan',
		'linearGradient',
		'radialGradient',
		'stop',
		'clipPath',
		'mask',
		'title',
		'desc',
		'style',
	);

	/**
	 * Elements whose text content is kept.
	 */
	private const TEXT_ELEMENTS = array( 'text', 'tspan', 'title', 'desc', 'style' );

	/**
	 * Elements that draw nothing and editors add. Dropped with their contents.
	 */
	private const INERT = array( 'metadata' );

	/**
	 * Attributes kept. Presentation attributes, geometry, gradient and text attributes, and the
	 * accessibility pair. A name not on this list refuses the file; a name that draws nothing
	 * (`INERT_ATTRIBUTES`) is dropped.
	 */
	private const ATTRIBUTES = array(
		// Identity and structure.
		'id',
		'class',
		'viewbox',
		'preserveaspectratio',
		'width',
		'height',
		'x',
		'y',
		'transform',
		'role',
		'aria-label',
		'aria-hidden',
		'lang',
		'style',
		// Geometry.
		'd',
		'points',
		'cx',
		'cy',
		'r',
		'rx',
		'ry',
		'x1',
		'x2',
		'y1',
		'y2',
		'pathlength',
		// Paint.
		'fill',
		'fill-opacity',
		'fill-rule',
		'stroke',
		'stroke-width',
		'stroke-opacity',
		'stroke-linecap',
		'stroke-linejoin',
		'stroke-miterlimit',
		'stroke-dasharray',
		'stroke-dashoffset',
		'opacity',
		'color',
		'clip-path',
		'clip-rule',
		'mask',
		'display',
		'visibility',
		'vector-effect',
		'paint-order',
		'mix-blend-mode',
		'isolation',
		// Gradients, clips and masks.
		'offset',
		'stop-color',
		'stop-opacity',
		'gradientunits',
		'gradienttransform',
		'spreadmethod',
		'fx',
		'fy',
		'fr',
		'clippathunits',
		'maskunits',
		'maskcontentunits',
		// Text.
		'font-family',
		'font-size',
		'font-weight',
		'font-style',
		'font-variant',
		'letter-spacing',
		'word-spacing',
		'text-anchor',
		'dominant-baseline',
		'alignment-baseline',
		'baseline-shift',
		'text-decoration',
		'dx',
		'dy',
		'rotate',
		'textlength',
		'lengthadjust',
		'xml:space',
	);

	/**
	 * Attributes that draw nothing. Dropped.
	 */
	private const INERT_ATTRIBUTES = array( 'version', 'xmlns', 'baseprofile', 'enable-background', 'data-name', 'xmlns:xlink' );

	/**
	 * Functions a `<style>` block or a `style` attribute may call. Anything else refuses the file:
	 * `url()` is handled on its own (same-document `#id` only), and an unknown function is where
	 * `expression()`, `image()`, `element()` and their kind live.
	 */
	private const CSS_FUNCTIONS = array(
		'rgb',
		'rgba',
		'hsl',
		'hsla',
		'cubic-bezier',
		'steps',
		'translate',
		'translatex',
		'translatey',
		'translate3d',
		'scale',
		'scalex',
		'scaley',
		'scale3d',
		'rotate',
		'rotatex',
		'rotatey',
		'rotatez',
		'skew',
		'skewx',
		'skewy',
		'matrix',
		'calc',
		'min',
		'max',
		'clamp',
		'nth-child',
		'nth-of-type',
		'nth-last-child',
		'nth-last-of-type',
		'not',
		'is',
		'where',
	);

	/**
	 * At-rules a `<style>` block may use.
	 */
	private const CSS_AT_RULES = array( 'media', 'keyframes', '-webkit-keyframes' );

	/**
	 * Clean an uploaded SVG.
	 *
	 * @param string $svg The file's contents.
	 * @return array{ok: true, svg: string, width: float, height: float}|array{ok: false, refused: string[]}
	 */
	public static function clean( string $svg ): array {
		if ( strlen( $svg ) > self::MAX_BYTES ) {
			return self::refuse( array( sprintf( 'larger than %d KB', self::MAX_BYTES / 1024 ) ) );
		}

		// A DTD is how entity expansion and external entities get in. No illustration needs one.
		if ( preg_match( '/<!(DOCTYPE|ENTITY)/i', $svg ) ) {
			return self::refuse( array( 'a DOCTYPE or ENTITY declaration' ) );
		}

		$document = new \DOMDocument();
		$previous = libxml_use_internal_errors( true );
		// LIBXML_NONET: never fetch anything. No LIBXML_NOENT, so entities are not substituted.
		$loaded = $document->loadXML( $svg, LIBXML_NONET );
		libxml_clear_errors();
		libxml_use_internal_errors( $previous );

		$root = $loaded ? $document->documentElement : null;
		// The SVG namespace is required: without it a browser does not draw the file as an image at
		// all, and every check below assumes it.
		if ( ! $root instanceof \DOMElement || 'svg' !== $root->localName || self::NS !== $root->namespaceURI ) {
			return self::refuse( array( 'not an SVG file' ) );
		}

		$size = self::size( $root );
		if ( null === $size ) {
			return self::refuse( array( 'no viewBox, width or height to size it by' ) );
		}

		$refused = array();
		$styles  = 0;
		$out     = self::element( $root, $refused, $styles, true );

		if ( $styles > 1 ) {
			$refused[] = 'more than one <style> element';
		}

		if ( array() !== $refused ) {
			return self::refuse( $refused );
		}

		return array(
			'ok'     => true,
			'svg'    => $out,
			'width'  => $size[0],
			'height' => $size[1],
		);
	}

	/**
	 * The failure shape.
	 *
	 * @param string[] $reasons What was found.
	 * @return array{ok: false, refused: string[]}
	 */
	private static function refuse( array $reasons ): array {
		return array(
			'ok'      => false,
			'refused' => array_values( array_unique( $reasons ) ),
		);
	}

	/**
	 * Intrinsic width and height: the viewBox's, or else numeric `width` and `height`.
	 *
	 * @param \DOMElement $root The `<svg>`.
	 * @return array{0: float, 1: float}|null Size, or null.
	 */
	private static function size( \DOMElement $root ): ?array {
		$parts = preg_split( '/[\s,]+/', trim( $root->getAttribute( 'viewBox' ) ), -1, PREG_SPLIT_NO_EMPTY );

		if ( is_array( $parts ) && 4 === count( $parts ) && array_filter( $parts, 'is_numeric' ) === $parts ) {
			$width  = (float) $parts[2];
			$height = (float) $parts[3];
		} else {
			$width  = self::length( $root->getAttribute( 'width' ) );
			$height = self::length( $root->getAttribute( 'height' ) );
		}

		return null !== $width && null !== $height && $width > 0 && $height > 0 ? array( $width, $height ) : null;
	}

	/**
	 * A plain number, optionally in px.
	 *
	 * @param string $value Candidate.
	 * @return float|null Number.
	 */
	private static function length( string $value ): ?float {
		return 1 === preg_match( '/^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/', $value, $m ) ? (float) $m[1] : null;
	}

	/**
	 * Serialize one kept element and everything kept inside it.
	 *
	 * @param \DOMElement $element Element.
	 * @param string[]    $refused Collects what was found.
	 * @param integer     $styles  Counts `<style>` elements.
	 * @param boolean     $root    Whether this is the document element.
	 * @return string Markup.
	 */
	private static function element( \DOMElement $element, array &$refused, int &$styles, bool $root = false ): string {
		$name = $element->localName;

		if ( 'style' === $name ) {
			++$styles;
			$css = self::css( $element->textContent, $refused );
			// `<` and `&` cannot be in valid CSS here (`css()` refuses them), so the text needs no CDATA.
			return '' === $css ? '' : '<style>' . $css . '</style>';
		}

		$attributes = self::attributes( $element, $refused );
		$inner      = '';

		foreach ( $element->childNodes as $node ) {
			if ( $node instanceof \DOMComment ) {
				continue;
			}

			if ( $node instanceof \DOMText ) {
				// A CDATA section is a `DOMText` too. Text is drawn only inside text elements; elsewhere
				// it is whitespace between tags.
				if ( in_array( $name, self::TEXT_ELEMENTS, true ) ) {
					$inner .= htmlspecialchars( $node->nodeValue ?? '', ENT_QUOTES | ENT_XML1, 'UTF-8' );
				}
				continue;
			}

			if ( ! $node instanceof \DOMElement ) {
				$refused[] = 'a processing instruction or entity reference';
				continue;
			}

			/*
			 * Another namespace. Editors write their own (`sodipodi:namedview`, `inkscape:*`), which
			 * draw nothing and are dropped. Anything else a browser might act on (XHTML's `<script>`
			 * or `<iframe>` declared in their own namespace) refuses the file.
			 */
			if ( self::NS !== $node->namespaceURI ) {
				if ( ! self::editor_namespace( (string) $node->namespaceURI ) ) {
					$refused[] = sprintf( 'the element <%s>', $node->nodeName );
				}
				continue;
			}

			if ( in_array( $node->localName, self::INERT, true ) ) {
				continue;
			}

			if ( ! in_array( $node->localName, self::ELEMENTS, true ) || 'svg' === $node->localName ) {
				$refused[] = sprintf( 'the element <%s>', $node->localName );
				continue;
			}

			$inner .= self::element( $node, $refused, $styles );
		}

		if ( $root ) {
			$attributes = ' xmlns="' . self::NS . '"' . $attributes;
		}

		return '<' . $name . $attributes . ( '' === $inner ? ' />' : '>' . $inner . '</' . $name . '>' );
	}

	/**
	 * Is this a namespace a vector editor writes for its own bookkeeping?
	 *
	 * @param string $uri Namespace URI.
	 * @return boolean True for Inkscape, Sodipodi, Illustrator, Sketch, Figma and RDF/metadata namespaces.
	 */
	private static function editor_namespace( string $uri ): bool {
		return 1 === preg_match( '#inkscape|sodipodi|adobe\.com|bohemiancoding|figma|purl\.org/dc|w3\.org/1999/02/22-rdf|creativecommons#i', $uri );
	}

	/**
	 * Serialize an element's kept attributes.
	 *
	 * @param \DOMElement $element Element.
	 * @param string[]    $refused Collects what was found.
	 * @return string ` name="value"` pairs.
	 */
	private static function attributes( \DOMElement $element, array &$refused ): string {
		$out = '';

		foreach ( $element->attributes as $attribute ) {
			$name  = $attribute->nodeName;
			$lower = strtolower( $name );
			$value = (string) $attribute->nodeValue;

			if ( str_starts_with( $lower, 'on' ) ) {
				$refused[] = sprintf( 'an event handler (%s)', $lower );
				continue;
			}

			// `href` and `xlink:href`: only a gradient inheriting another gradient in this file.
			if ( 'href' === $lower || str_ends_with( $lower, ':href' ) ) {
				if ( in_array( $element->localName, array( 'linearGradient', 'radialGradient' ), true )
					&& 1 === preg_match( '/^#[A-Za-z_][\w.-]*$/', trim( $value ) ) ) {
					$out .= sprintf( ' href="%s"', htmlspecialchars( trim( $value ), ENT_QUOTES | ENT_XML1, 'UTF-8' ) );
				} else {
					$refused[] = sprintf( 'a link (%s="%s")', $lower, substr( $value, 0, 40 ) );
				}
				continue;
			}

			if ( in_array( $lower, self::INERT_ATTRIBUTES, true ) || str_starts_with( $lower, 'data-' )
				|| ( str_contains( $lower, ':' ) && 'xml:space' !== $lower ) ) {
				continue;
			}

			if ( ! in_array( $lower, self::ATTRIBUTES, true ) ) {
				$refused[] = sprintf( 'the attribute %s', $lower );
				continue;
			}

			$clean = 'style' === $lower ? self::declarations( $value, $refused ) : self::value( $value );
			if ( null === $clean ) {
				$refused[] = sprintf( 'a %s value that is not safe ("%s")', $lower, substr( $value, 0, 40 ) );
				continue;
			}

			$out .= sprintf( ' %s="%s"', $name, htmlspecialchars( $clean, ENT_QUOTES | ENT_XML1, 'UTF-8' ) );
		}

		return $out;
	}

	/**
	 * Check one attribute value.
	 *
	 * Values are escaped on output, so the questions are only what a value can *reach*: another
	 * document (`url(https:…)`), a script (`javascript:`), a resource (`data:`), or an old engine's
	 * script hook (`expression(`).
	 *
	 * @param string $value Value.
	 * @return string|null The value, or null.
	 */
	private static function value( string $value ): ?string {
		if ( preg_match( '/javascript:|vbscript:|data:|expression\s*\(|[<>\\\\]/i', $value ) ) {
			return null;
		}
		return self::same_document_urls( $value ) ? $value : null;
	}

	/**
	 * Is every `url()` in this text a same-document `#id`?
	 *
	 * @param string $text CSS or an attribute value.
	 * @return boolean True when there are none, or all point inside the file.
	 */
	private static function same_document_urls( string $text ): bool {
		$opened = preg_match_all( '/url\s*\(/i', $text );
		$closed = preg_match_all( '/url\s*\(([^)]*)\)/i', $text, $matches );

		// Every `url(` must be a complete one, so an unclosed call cannot hide what it points at.
		if ( $opened !== $closed ) {
			return false;
		}
		foreach ( $matches[1] as $target ) {
			if ( 1 !== preg_match( '/^\s*([\'"]?)#[A-Za-z_][\w.-]*\1\s*$/', $target ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Check a `style` attribute: declarations only.
	 *
	 * @param string   $style   Attribute value.
	 * @param string[] $refused Collects what was found.
	 * @return string|null Clean text, or null.
	 */
	private static function declarations( string $style, array &$refused ): ?string {
		if ( str_contains( $style, '{' ) || str_contains( $style, '}' ) || str_contains( $style, '@' ) ) {
			return null;
		}
		$before = count( $refused );
		$clean  = self::css( $style, $refused );
		return count( $refused ) === $before ? $clean : null;
	}

	/**
	 * Check the CSS of a `<style>` block, or a `style` attribute's declarations.
	 *
	 * A grammar check, not a rewrite: comments are dropped, and everything else either passes as
	 * written or refuses the file.
	 *
	 * - Characters that let CSS escape its own grammar, or the `<style>` element: `\` (escapes, the
	 *   classic way to spell `url` without the letters), `<`, `&`.
	 * - At-rules: `@media` and `@keyframes` only. `@import` and `@font-face` fetch; `@namespace`
	 *   and `@charset` have no use here.
	 * - Functions: the list in `CSS_FUNCTIONS`, plus `url(#id)`.
	 * - Properties that bind behavior in old engines: `behavior`, `-moz-binding`.
	 * - Braces must balance, so a declaration cannot close the block early.
	 *
	 * @param string   $css     CSS text.
	 * @param string[] $refused Collects what was found.
	 * @return string The CSS without comments, or an empty string when it was refused.
	 */
	private static function css( string $css, array &$refused ): string {
		$css = (string) preg_replace( '#/\*.*?\*/#s', '', $css );

		if ( str_contains( $css, '/*' ) ) {
			$refused[] = 'an unclosed CSS comment';
			return '';
		}

		$found = array();

		if ( preg_match( '/[\\\\<&]/', $css ) ) {
			$found[] = 'CSS escapes or markup in a <style>';
		}

		if ( preg_match_all( '/@([a-z-]+)/i', $css, $at ) ) {
			foreach ( array_unique( array_map( 'strtolower', $at[1] ) ) as $rule ) {
				if ( ! in_array( $rule, self::CSS_AT_RULES, true ) ) {
					$found[] = sprintf( 'the CSS rule @%s', $rule );
				}
			}
		}

		// Strings are allowed (attribute selectors use them: `[stroke^="url"]`), but checked first and
		// then masked, so text inside a string is not read as a function or a property.
		if ( preg_match( '/["\'][^"\']*[\r\n][^"\']*["\']/', $css ) ) {
			$found[] = 'a CSS string spanning lines';
		}
		$masked = (string) preg_replace( '/"[^"]*"|\'[^\']*\'/', '""', $css );

		if ( ! self::same_document_urls( $masked ) ) {
			$found[] = 'a CSS url() that points outside the file';
		}

		// At-rule names and media-query keywords sit before a `(` without being calls:
		// `@media (prefers-reduced-motion: …)`, `screen and (min-width: …)`.
		$calls = (string) preg_replace( '/@[a-z-]+|\b(?:and|or|only)\b/i', ' ', $masked );
		if ( preg_match_all( '/([a-z-]+)\s*\(/i', $calls, $functions ) ) {
			foreach ( array_unique( array_map( 'strtolower', $functions[1] ) ) as $function ) {
				if ( 'url' !== $function && ! in_array( $function, self::CSS_FUNCTIONS, true ) ) {
					$found[] = sprintf( 'the CSS function %s()', $function );
				}
			}
		}

		if ( preg_match( '/(^|[;{\s])(behavior|-moz-binding|-o-link|-o-link-source)\s*:/i', $masked ) ) {
			$found[] = 'a CSS property that binds behavior';
		}

		if ( preg_match( '/javascript:|vbscript:|data:|expression/i', $masked ) ) {
			$found[] = 'a CSS value that runs or fetches something';
		}

		$depth = 0;
		foreach ( str_split( $masked ) as $char ) {
			$depth += '{' === $char ? 1 : ( '}' === $char ? -1 : 0 );
			if ( $depth < 0 ) {
				break;
			}
		}
		if ( 0 !== $depth ) {
			$found[] = 'unbalanced braces in a <style>';
		}

		if ( array() !== $found ) {
			array_push( $refused, ...$found );
			return '';
		}

		return trim( $css );
	}
}
