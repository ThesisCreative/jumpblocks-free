<?php
/**
 * The row's background image, resolved from its attachment. ADR-019 phase 2.
 *
 * ## Why the URL is derived rather than stored-and-used
 *
 * The block stores `backgroundImageId` — a number — and this resolves it through
 * `wp_get_attachment_image_url()` at render. It also stores `backgroundImageUrl`, which the editor
 * uses for its own preview and which **this file never reads**.
 *
 * That split is the whole point. A URL is a composite value that `Styles\Value` cannot allow-list by
 * shape, so putting a stored string inside `url()` would mean hand-escaping content-supplied text
 * into a `<style>` element. An attachment ID cannot carry a payload: it is cast to an integer, and
 * the URL that comes back is one WordPress produced.
 *
 * It also degrades the right way. Deleting the attachment makes the lookup return `false` and the
 * row renders with no image, rather than with a broken link to a file that is gone.
 *
 * ## Consequence to know about
 *
 * "Insert from URL" cannot work through this path, and is deliberately not offered. Supporting it
 * means either sideloading the image into the media library — which gives an ID and works — or
 * accepting an arbitrary string into generated CSS, which is the thing this avoids.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves background images.
 */
final class Background {

	/**
	 * The image layer for a row, as a custom property.
	 *
	 * Emitted as `--jb-row-image` rather than as `background-image` so the block's stylesheet owns
	 * the composition — layering, position and repeat all read properties, which is what lets the
	 * editor mirror the whole background by setting the same properties inline.
	 *
	 * @param string               $selector   Instance selector, including the leading dot.
	 * @param array<string, mixed> $attributes Stored attributes.
	 * @return string CSS.
	 */
	public static function css( string $selector, array $attributes ): string {
		if ( 'image' !== ( $attributes['backgroundType'] ?? 'color' ) ) {
			return '';
		}

		return self::image( $selector, $attributes['backgroundImageId'] ?? null, '--jb-row-image' );
	}

	/**
	 * One attachment, as a `url()` in a custom property.
	 *
	 * Split out of `css()` when the Column gained a background image (ADR-056). The Row's version
	 * carries a background *mode* — color, gradient, image, video, slideshow — and the mode check
	 * is what stays behind in `css()`; a column has no modes, so it wants the resolution without
	 * the gate. Everything the long docblock above says about ids versus URLs applies here, since
	 * this is where it happens.
	 *
	 * @param string $selector Instance selector, including the leading dot.
	 * @param mixed  $id       Stored attachment id.
	 * @param string $property Custom property to emit.
	 * @return string CSS, or '' when there is no usable attachment.
	 */
	public static function image( string $selector, mixed $id, string $property ): string {
		$declaration = self::declaration( $id, $property );
		return '' === $declaration ? '' : sprintf( '%s{%s}', $selector, $declaration );
	}

	/**
	 * One attachment as a declaration, `--prop:url("…")`, or ''.
	 *
	 * @param mixed  $id       Stored attachment id.
	 * @param string $property Custom property to emit.
	 * @return string Declaration.
	 */
	public static function declaration( mixed $id, string $property ): string {
		if ( ! is_numeric( $id ) || (int) $id <= 0 ) {
			return '';
		}

		$url = wp_get_attachment_image_url( (int) $id, 'full' );
		if ( ! is_string( $url ) || '' === $url ) {
			return '';
		}

		// `esc_url_raw` on a URL WordPress just produced is belt and braces, and cheap. The
		// parentheses and quotes that would let a value escape `url()` cannot survive it.
		return sprintf( '%s:url("%s")', $property, esc_url_raw( $url ) );
	}

	/**
	 * Whether the block's background image comes from a field (a binding).
	 *
	 * Then it differs per post, and a Loop's cards share one instance rule (`Registry` keeps the
	 * first), so the image goes on each element's own `style` instead (QA 2026-12-04).
	 *
	 * @param \WP_Block|null $block The block being rendered.
	 * @return boolean Bound.
	 */
	public static function bound( $block ): bool {
		return isset( $block->parsed_block['attrs']['metadata']['bindings']['backgroundImageId'] );
	}
}
