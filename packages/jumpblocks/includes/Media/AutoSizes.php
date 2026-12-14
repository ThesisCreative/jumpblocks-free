<?php
/**
 * Keeps core's `auto,` prefix off an image whose `sizes` this plugin computed.
 *
 * ## The bug
 *
 * WordPress prepends `auto,` to a **lazy** image's `sizes`, in `wp_img_tag_add_auto_sizes()`. A
 * `sizes` value beginning `auto` makes the browser apply `contain: size` until the file loads, and
 * that discards the intrinsic ratio: the reserved box takes its width from the layout and its
 * height from `contain-intrinsic-size`. The two stop agreeing the moment the slot is narrower than
 * the display width, and `object-fit` crops the picture inside the mismatch.
 *
 * Measured on a real site rebuild, and the symptom is what makes it worth a filter: the **same
 * footer template part** rendered a correct logo on a short page and a clipped one on a long page.
 * Core lazy-loads an image far down the document and not one near the top, so identical markup
 * produced different pictures depending on where the image happened to sit.
 *
 * ## Why only ours, and only when we set `sizes`
 *
 * `auto` exists so the browser can work out a width the server did not know. When
 * `jumpblocks/image` carries a pixel `displayWidth` the server **does** know — that is the whole
 * point of narrowing `sizes` in the first place (ADR-025) — so the prefix replaces a correct
 * answer with a guess.
 *
 * Every other image on the site keeps core's behavior. The global
 * `wp_img_tag_add_auto_sizes` filter would have been one line and would have turned the feature
 * off for the whole page, including images this plugin knows nothing about.
 *
 * Done at `wp_content_img_tag` because that is where core adds the prefix — after the block has
 * rendered. The first attempt patched the block's own output and did nothing, which is how the
 * ordering was established.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Strips `auto,` from the `sizes` of JumpBlocks images that set their own.
 */
final class AutoSizes {

	/**
	 * The class the image block puts on its `<img>`.
	 *
	 * @var string
	 */
	private const MARKER = 'jb-image__img';

	/**
	 * Attach the filter.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_filter( 'wp_content_img_tag', array( self::class, 'strip' ), 20 );
	}

	/**
	 * Remove the prefix from one image tag.
	 *
	 * @param string $image The `<img>` tag.
	 * @return string The tag, with `sizes` left as the block wrote it.
	 */
	public static function strip( string $image ): string {
		if ( ! str_contains( $image, self::MARKER ) ) {
			return $image;
		}

		// Only the prefix, and only at the start: a `sizes` a person typed that happens to contain
		// the word elsewhere is none of this filter's business.
		return (string) preg_replace( '/(\ssizes=(["\']))auto,\s*/i', '$1', $image );
	}
}
