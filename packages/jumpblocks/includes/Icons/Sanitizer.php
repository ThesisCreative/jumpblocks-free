<?php
/**
 * Turns an uploaded SVG into an icon record, or refuses it and says why. ADR-097.
 *
 * ## An allow-list, not a repair
 *
 * `Library::allowed_html()` already decides what an icon may contain: nine shape elements and the
 * presentation attributes our renderer emits. An uploaded icon is held to that same list. Anything
 * outside it either draws nothing — editor metadata, ids, classes — and is dropped, or could do
 * something — scripts, links, embedded documents, references to other elements — and **refuses the
 * whole file**, naming what it found. Stripping a `<use>` would leave a broken icon that looks like a
 * rendering bug; refusing it tells the designer what to change in their export.
 *
 * ## Run on upload and again on read
 *
 * The record lives in the design document, which can also be written over REST, imported from a
 * `jumpblocks.json` or edited in the database. `record()` re-runs the same pass on every read, so
 * a stored body is never trusted because of where it came from.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Icons;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- PHP's DOM extension names its properties in camelCase (`childNodes`, `localName`); they are not ours to rename.

/**
 * SVG upload → `{ viewBox, body }`.
 */
final class Sanitizer {

	/**
	 * Largest file accepted, in bytes. A brand mark is a few hundred bytes; a 100KB "icon" is an
	 * illustration, and it would be inlined into every page that uses it.
	 */
	public const MAX_BYTES = 102400;

	/**
	 * Elements that draw, and are kept.
	 */
	private const SHAPES = array( 'g', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse' );

	/**
	 * Elements that draw nothing and that editors routinely add. Dropped, with their contents.
	 */
	private const INERT = array( 'title', 'desc', 'metadata' );

	/**
	 * Attributes that draw nothing. Dropped.
	 */
	private const INERT_ATTRIBUTES = array( 'id', 'class', 'version', 'xmlns', 'baseprofile', 'enable-background', 'xml:space', 'data-name', 'style' );

	/**
	 * Presentation attributes whose value is a color.
	 */
	private const PAINT = array( 'fill', 'stroke' );

	/**
	 * Clean an uploaded SVG.
	 *
	 * @param string  $svg            The file's contents.
	 * @param boolean $use_text_color Rewrite every fill and stroke that is not `none` to
	 *                                `currentColor`, so the icon follows the text color.
	 * @return array{ok: true, viewBox: string, body: string}|array{ok: false, refused: string[]}
	 */
	public static function clean( string $svg, bool $use_text_color = true ): array {
		$refused = array();

		if ( strlen( $svg ) > self::MAX_BYTES ) {
			return self::refuse( array( sprintf( 'larger than %d KB', self::MAX_BYTES / 1024 ) ) );
		}

		// A DTD is how entity expansion and external entities get in. No icon needs one.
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
		if ( ! $root instanceof \DOMElement || 'svg' !== strtolower( $root->localName ) ) {
			return self::refuse( array( 'not an SVG file' ) );
		}

		$view_box = self::view_box( $root );
		if ( null === $view_box ) {
			return self::refuse( array( 'no viewBox, width or height to size it by' ) );
		}

		foreach ( $root->attributes as $attribute ) {
			$name = strtolower( $attribute->nodeName );
			if ( str_starts_with( $name, 'on' ) ) {
				$refused[] = sprintf( 'an event handler (%s)', $name );
			}
		}

		$body = self::children( $root, $use_text_color, $refused );

		if ( array() !== $refused ) {
			return self::refuse( $refused );
		}

		if ( '' === trim( $body ) ) {
			return self::refuse( array( 'no shapes to draw' ) );
		}

		return array(
			'ok'      => true,
			'viewBox' => $view_box,
			'body'    => $body,
		);
	}

	/**
	 * Validate a stored record, re-running the whole pass over its body.
	 *
	 * @param mixed $value Candidate record.
	 * @return array{label: string, viewBox: string, body: string, color: bool}|null Clean record.
	 */
	public static function record( mixed $value ): ?array {
		if ( ! is_array( $value ) || ! is_string( $value['body'] ?? null ) || ! is_string( $value['viewBox'] ?? null ) ) {
			return null;
		}

		$view_box = self::numbers( $value['viewBox'], 4 );
		if ( null === $view_box || $view_box[2] <= 0 || $view_box[3] <= 0 ) {
			return null;
		}

		$view_box = implode( ' ', array_map( array( self::class, 'number' ), $view_box ) );

		// The body was already rewritten (or not) when it was uploaded, so the color choice is not
		// re-applied here — only checked.
		$clean = self::clean(
			sprintf( '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s">%s</svg>', $view_box, $value['body'] ),
			false
		);
		if ( ! $clean['ok'] ) {
			return null;
		}

		$label = is_string( $value['label'] ?? null ) ? sanitize_text_field( $value['label'] ) : '';

		return array(
			'label'   => $label,
			'viewBox' => $clean['viewBox'],
			'body'    => $clean['body'],
			'color'   => true === ( $value['color'] ?? true ),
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
	 * The viewBox, from the attribute or else from a numeric width and height.
	 *
	 * @param \DOMElement $root The `<svg>`.
	 * @return string|null Four numbers, or null.
	 */
	private static function view_box( \DOMElement $root ): ?string {
		$numbers = self::numbers( $root->getAttribute( 'viewBox' ), 4 );

		if ( null === $numbers ) {
			$width  = self::numbers( preg_replace( '/px$/', '', trim( $root->getAttribute( 'width' ) ) ) ?? '', 1 );
			$height = self::numbers( preg_replace( '/px$/', '', trim( $root->getAttribute( 'height' ) ) ) ?? '', 1 );
			if ( null === $width || null === $height ) {
				return null;
			}
			$numbers = array( 0.0, 0.0, $width[0], $height[0] );
		}

		if ( $numbers[2] <= 0 || $numbers[3] <= 0 ) {
			return null;
		}

		return implode( ' ', array_map( array( self::class, 'number' ), $numbers ) );
	}

	/**
	 * Exactly `$count` numbers separated by spaces or commas.
	 *
	 * @param string  $value Candidate.
	 * @param integer $count How many.
	 * @return list<float>|null Numbers.
	 */
	private static function numbers( string $value, int $count ): ?array {
		$parts = preg_split( '/[\s,]+/', trim( $value ), -1, PREG_SPLIT_NO_EMPTY );
		if ( ! is_array( $parts ) || count( $parts ) !== $count ) {
			return null;
		}
		foreach ( $parts as $part ) {
			if ( ! is_numeric( $part ) ) {
				return null;
			}
		}
		return array_map( 'floatval', $parts );
	}

	/**
	 * A number without a trailing `.0`.
	 *
	 * @param float $value Number.
	 * @return string Text.
	 */
	private static function number( float $value ): string {
		return rtrim( rtrim( sprintf( '%.4F', $value ), '0' ), '.' );
	}

	/**
	 * Serialize an element's kept children.
	 *
	 * @param \DOMNode $element        Element.
	 * @param boolean  $use_text_color See `clean()`.
	 * @param string[] $refused        Collects what was found.
	 * @return string Markup.
	 */
	private static function children( \DOMNode $element, bool $use_text_color, array &$refused ): string {
		$out = '';

		foreach ( $element->childNodes as $node ) {
			if ( $node instanceof \DOMText || $node instanceof \DOMComment ) {
				// Whitespace and comments draw nothing. Text inside a shape element is not rendered
				// by SVG either; a `<text>` element is refused below.
				continue;
			}

			if ( ! $node instanceof \DOMElement ) {
				$refused[] = 'a processing instruction or CDATA section';
				continue;
			}

			$name = strtolower( $node->localName );

			if ( in_array( $name, self::INERT, true ) ) {
				continue;
			}

			// An empty `<defs/>` is what some exporters write by default. One with content is
			// gradients, clip paths or symbols, which are references, and refused.
			if ( 'defs' === $name && ! $node->hasChildNodes() ) {
				continue;
			}

			if ( ! in_array( $name, self::SHAPES, true ) ) {
				$refused[] = sprintf( 'the element <%s>', $name );
				continue;
			}

			$attributes = self::attributes( $node, $use_text_color, $refused );
			$inner      = self::children( $node, $use_text_color, $refused );

			$out .= '<' . $name . $attributes . ( '' === $inner ? ' />' : '>' . $inner . '</' . $name . '>' );
		}

		return $out;
	}

	/**
	 * Serialize an element's kept attributes.
	 *
	 * @param \DOMElement $element        Element.
	 * @param boolean     $use_text_color See `clean()`.
	 * @param string[]    $refused        Collects what was found.
	 * @return string ` name="value"` pairs.
	 */
	private static function attributes( \DOMElement $element, bool $use_text_color, array &$refused ): string {
		$allowed = self::allowed_attributes();
		$values  = array();

		// Simple `style` declarations become attributes, which is all most exporters put there. A
		// declaration that is not a presentation attribute we allow refuses, like the attribute would.
		$style = $element->getAttribute( 'style' );
		foreach ( array_filter( array_map( 'trim', explode( ';', $style ) ) ) as $declaration ) {
			$pair = array_map( 'trim', explode( ':', $declaration, 2 ) );
			if ( 2 !== count( $pair ) || ! isset( $allowed[ strtolower( $pair[0] ) ] ) ) {
				$refused[] = sprintf( 'a style declaration "%s"', $declaration );
				continue;
			}
			$values[ strtolower( $pair[0] ) ] = $pair[1];
		}

		foreach ( $element->attributes as $attribute ) {
			$name = strtolower( $attribute->nodeName );

			if ( str_starts_with( $name, 'on' ) ) {
				$refused[] = sprintf( 'an event handler (%s)', $name );
				continue;
			}
			if ( str_contains( $name, 'href' ) ) {
				$refused[] = 'a link (href)';
				continue;
			}
			// Editor-namespaced attributes (`sodipodi:*`, `inkscape:*`, `xmlns:*`) and the inert list.
			if ( str_contains( $name, ':' ) || str_starts_with( $name, 'data-' ) || in_array( $name, self::INERT_ATTRIBUTES, true ) ) {
				continue;
			}
			if ( ! isset( $allowed[ $name ] ) ) {
				$refused[] = sprintf( 'the attribute %s', $name );
				continue;
			}
			// An attribute wins over a style declaration only where the style did not set it, as in
			// the cascade (a style declaration outranks a presentation attribute).
			$values[ $name ] = $values[ $name ] ?? $attribute->nodeValue;
		}

		$out = '';
		foreach ( $values as $name => $value ) {
			$clean = self::value( $name, trim( (string) $value ), $use_text_color );
			if ( null === $clean ) {
				$refused[] = sprintf( 'a %s value that is not safe to draw ("%s")', $name, substr( (string) $value, 0, 40 ) );
				continue;
			}
			$out .= sprintf( ' %s="%s"', $name, htmlspecialchars( $clean, ENT_QUOTES | ENT_XML1, 'UTF-8' ) );
		}

		return $out;
	}

	/**
	 * Every attribute `Library::allowed_html()` permits on a shape.
	 *
	 * @return array<string, true> Names.
	 */
	private static function allowed_attributes(): array {
		$html = Library::allowed_html();
		return $html['path'];
	}

	/**
	 * Validate one attribute value by what kind of value it must be.
	 *
	 * @param string  $name           Attribute.
	 * @param string  $value          Value.
	 * @param boolean $use_text_color See `clean()`.
	 * @return string|null Clean value.
	 */
	private static function value( string $name, string $value, bool $use_text_color ): ?string {
		// Nothing anywhere may reference something else: `url(#gradient)`, `javascript:`.
		if ( preg_match( '/url\s*\(|javascript:|expression\s*\(|[<>"]/i', $value ) ) {
			return null;
		}

		if ( in_array( $name, self::PAINT, true ) ) {
			if ( 'none' === strtolower( $value ) ) {
				return 'none';
			}
			if ( $use_text_color ) {
				return 'currentColor';
			}
			return preg_match( '/^(#[0-9a-f]{3,8}|currentcolor|[a-z]+|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i', $value )
				? $value
				: null;
		}

		switch ( $name ) {
			case 'd':
				return preg_match( '/^[MmZzLlHhVvCcSsQqTtAa0-9eE.,+\-\s]*$/', $value ) ? $value : null;

			case 'points':
				return preg_match( '/^[0-9eE.,+\-\s]*$/', $value ) ? $value : null;

			case 'transform':
				return preg_match( '/^(\s*(matrix|translate|scale|rotate|skewX|skewY)\(\s*[0-9eE.,+\-\s]*\)\s*,?)*\s*$/', $value ) ? $value : null;

			case 'fill-rule':
			case 'clip-rule':
				return in_array( $value, array( 'nonzero', 'evenodd', 'inherit' ), true ) ? $value : null;

			case 'stroke-linecap':
				return in_array( $value, array( 'butt', 'round', 'square' ), true ) ? $value : null;

			case 'stroke-linejoin':
				return in_array( $value, array( 'miter', 'round', 'bevel', 'arcs', 'miter-clip' ), true ) ? $value : null;

			case 'stroke-dasharray':
				return preg_match( '/^(none|[0-9.,\s%px]+)$/', $value ) ? $value : null;
		}

		// Everything else is a length or a number: coordinates, radii, widths, opacities.
		return preg_match( '/^-?[0-9]*\.?[0-9]+(e-?[0-9]+)?(px|%)?$/i', $value ) ? $value : null;
	}
}
