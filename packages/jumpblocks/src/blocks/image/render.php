<?php
/**
 * Image+ render callback. ADR-025.
 *
 * **Core renders the `<img>`.** `wp_get_attachment_image()` produces `srcset`, `sizes`, intrinsic
 * `width`/`height`, `loading` and `decoding` — years of work this block has no business repeating.
 * Principle 2 says build *on* core's infrastructure and avoid only its blocks; a hand-rolled
 * `srcset` is precisely the mistake it names.
 *
 * What this block adds is everything *around* the picture: the frame, the crop, the filter, the
 * caption — and one thing core cannot do, a `sizes` attribute computed from a layout the block knows
 * and core has to guess at.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Unused.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Media\Priority;
use JumpBlocks\Runtime\Lightbox;
use JumpBlocks\Styles\Value;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order, which is what keeps generated CSS
 * deterministic regardless of how the editor serialized the attributes.
 *
 * Composites are absent on purpose — the shadow, the filter and the mask are assembled by
 * `style.css` from the simple properties below, because `Styles\Value` allow-lists by shape and
 * refuses anything it cannot judge.
 */
$jumpblocks_style_map = array(
	'displayWidth'           => '--jb-image-width',
	'objectFit'              => '--jb-image-fit',
	'focalX'                 => '--jb-image-focal-x',
	'focalY'                 => '--jb-image-focal-y',

	'backgroundColor'        => '--jb-image-bg',
	'borderColor'            => '--jb-image-border-color',
	'borderStyle'            => '--jb-image-border-style',
	'borderBlockStartColor'  => '--jb-image-border-bs-color',
	'borderInlineEndColor'   => '--jb-image-border-ie-color',
	'borderBlockEndColor'    => '--jb-image-border-be-color',
	'borderInlineStartColor' => '--jb-image-border-is-color',
	'borderBlockStartStyle'  => '--jb-image-border-bs-style',
	'borderInlineEndStyle'   => '--jb-image-border-ie-style',
	'borderBlockEndStyle'    => '--jb-image-border-be-style',
	'borderInlineStartStyle' => '--jb-image-border-is-style',
	'borderBlockStartWidth'  => '--jb-image-border-bs',
	'borderInlineEndWidth'   => '--jb-image-border-ie',
	'borderBlockEndWidth'    => '--jb-image-border-be',
	'borderInlineStartWidth' => '--jb-image-border-is',
	'borderStartStartRadius' => '--jb-image-radius-ss',
	'borderStartEndRadius'   => '--jb-image-radius-se',
	'borderEndStartRadius'   => '--jb-image-radius-es',
	'borderEndEndRadius'     => '--jb-image-radius-ee',

	'shadowX'                => '--jb-image-shadow-x',
	'shadowY'                => '--jb-image-shadow-y',
	'shadowBlur'             => '--jb-image-shadow-blur',
	'shadowSpread'           => '--jb-image-shadow-spread',
	'shadowColor'            => '--jb-image-shadow-color',

	'filterStrength'         => '--jb-image-filter-strength',
	'maskSlant'              => '--jb-image-slant',
	'overlayColor'           => '--jb-image-overlay',
	// A blend mode travels as a value, not as a gate. It is a bare keyword, so the style layer's
	// allow-list judges it exactly as it judges every other stored value — the same route the Row
	// takes, rather than a second enum maintained here.
	'overlayBlend'           => '--jb-image-overlay-blend',

	'captionColor'           => '--jb-image-caption-color',
	'captionFontSize'        => '--jb-image-caption-size',
	'captionAlign'           => '--jb-image-caption-align',

	'paddingBlockStart'      => 'padding-block-start',
	'paddingBlockEnd'        => 'padding-block-end',
	'paddingInlineStart'     => 'padding-inline-start',
	'paddingInlineEnd'       => 'padding-inline-end',
	'marginBlockStart'       => 'margin-block-start',
	'marginBlockEnd'         => 'margin-block-end',
	'marginInlineStart'      => 'margin-inline-start',
	'marginInlineEnd'        => 'margin-inline-end',
);

/**
 * The crop, on the picture rather than on the frame.
 *
 * This is the one declaration that cannot be a custom property the child consumes, which is what
 * `Renderer::prepare()` otherwise asks for. `.jb-image__img` reading `var( --jb-image-ratio, auto )`
 * costs every *uncropped* image its placeholder: an author `aspect-ratio: auto` replaces the UA's
 * two-value `auto <width>/<height>`, so a lazy image reserves nothing and the page reflows as each
 * file arrives. Emitting the property only when a ratio is set is the only shape that has neither
 * defect, and a part is how instance CSS reaches a descendant.
 *
 * Moving it to the **root** was the previous attempt and was wrong in a quieter way: the `<figure>`
 * took the shape and the `<img>` inside it kept its own, so the crop rendered nowhere. Caught by
 * `image-pro.spec.js`, which reads the `<img>`'s computed ratio on the published page.
 *
 * `index.js` writes the same declaration as an inline style on its own `<img>`, because a part
 * exists on the page and nowhere in the editor (Principle 5).
 *
 * @var array<string, array<string, string>> $jumpblocks_parts
 */
$jumpblocks_parts = array(
	' .jb-image__img' => array( 'aspectRatio' => 'aspect-ratio' ),
);

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/image', \JumpBlocks\Styles\BorderSides::resolve( $attributes, array( '' ) ), $jumpblocks_style_map, $jumpblocks_parts );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

$jumpblocks_id = (int) ( $jumpblocks_attrs['imageId'] ?? 0 );

// A URL with no id (a binding to a featured image's URL, say): find the attachment it belongs to.
if ( $jumpblocks_id <= 0 && ! empty( $jumpblocks_attrs['imageUrl'] ) && is_string( $jumpblocks_attrs['imageUrl'] ) ) {
	$jumpblocks_id = attachment_url_to_postid( $jumpblocks_attrs['imageUrl'] );
}

/*
 * No attachment, no block.
 *
 * An empty `<figure>` carrying a frame is a visible box around nothing, which reads as a broken image
 * rather than an unfinished one. The editor shows a placeholder; the page shows nothing at all.
 */
if ( $jumpblocks_id <= 0 ) {
	return;
}

/*
 * `sizes`, computed from the layout.
 *
 * Core emits `(max-width: {file}px) 100vw, {file}px` because it does not know how wide the image will
 * draw — so a 1024px file in a 420px slot still tells the browser it may need 1024px. The block does
 * know: `displayWidth` is a setting on it.
 *
 * Only when the width is a plain pixel value. A percentage or a viewport unit means the slot is
 * elastic and the block knows no more than core does, so core's guess stands — which is the honest
 * answer rather than a worse one dressed up as an improvement (ADR-025, "what would falsify this").
 */
$jumpblocks_img_attr = array( 'class' => 'jb-image__img' );

$jumpblocks_width = Value::to_css( $jumpblocks_attrs['displayWidth'] ?? null );
if ( is_string( $jumpblocks_width ) && preg_match( '/^(\d+)px$/', $jumpblocks_width, $jumpblocks_px ) ) {
	$jumpblocks_img_attr['sizes'] = sprintf(
		'(max-width: %1$dpx) 100vw, %1$dpx',
		(int) $jumpblocks_px[1]
	);

	/*
	 * And the box that `sizes` implies, reserved at the right height.
	 *
	 * A `sizes` value beginning `auto` makes the browser apply `contain: size` to a **lazy** image
	 * until it loads, which discards the intrinsic ratio and uses `contain-intrinsic-size` instead.
	 * WordPress sets that globally to `3000px 1500px` — a sensible guess for a full-width hero and
	 * a wild one for anything else. Measured on a real site: a 250px logo reserved **1500px** of
	 * height until it loaded, pushing everything below it down the page.
	 *
	 * The block knows better on both axes, so it says so. Computed from the attachment's own
	 * dimensions scaled to the display width, which is exactly the box the image will occupy.
	 */
	$jumpblocks_meta = wp_get_attachment_metadata( $jumpblocks_id );
	$jumpblocks_iw   = (int) ( $jumpblocks_meta['width'] ?? 0 );
	$jumpblocks_ih   = (int) ( $jumpblocks_meta['height'] ?? 0 );

	if ( $jumpblocks_iw > 0 && $jumpblocks_ih > 0 ) {
		$jumpblocks_img_attr['style'] = sprintf(
			'contain-intrinsic-size:%1$dpx %2$dpx',
			(int) $jumpblocks_px[1],
			(int) round( (int) $jumpblocks_px[1] * $jumpblocks_ih / $jumpblocks_iw )
		);
	}
}

/*
 * Alt text is passed explicitly, and an empty string is a *value* rather than an omission.
 *
 * `wp_get_attachment_image()` falls back to the attachment's own alt when the attribute is absent,
 * which is what "follow the media library" asks for. Passing `''` suppresses that fallback, which is
 * what a deliberately decorative image needs. The two are indistinguishable in storage, so the
 * toggle is what tells them apart.
 */
if ( empty( $jumpblocks_attrs['altFollowsLibrary'] ) ) {
	$jumpblocks_img_attr['alt'] = (string) ( $jumpblocks_attrs['alt'] ?? '' );
}

/*
 * `fetchpriority="low"` when this image is inside content that starts hidden — a mega-menu panel,
 * a closed pane (ADR-062). Merged unconditionally so the block cannot forget to ask, and passed
 * *into* `wp_get_attachment_image()` rather than set on the result, because core's decision and its
 * content-media counter both run inside that call.
 */
$jumpblocks_img_attr = Priority::attributes( $jumpblocks_img_attr );

$jumpblocks_size  = $jumpblocks_attrs['sizeSlug'] ?? 'large';
$jumpblocks_image = wp_get_attachment_image(
	$jumpblocks_id,
	in_array( $jumpblocks_size, get_intermediate_image_sizes(), true ) || 'full' === $jumpblocks_size
		? $jumpblocks_size
		: 'large',
	false,
	$jumpblocks_img_attr
);

if ( '' === $jumpblocks_image ) {
	// The attachment was deleted. Losing the image is the right degradation — a broken link to a file
	// that is gone would be worse, and it is why the ID is the stored value (ADR-019 phase 2).
	return;
}

/*
 * `data-*` gates. Each both selects a rule in style.css and switches the feature on, so turning a
 * shadow or a filter off clears one attribute and leaves everything it was configured with.
 *
 * Allow-listed rather than interpolated: these reach HTML attributes, and `block.json` enums are
 * editor-side validation, which is not a security boundary.
 */
$jumpblocks_extra = array( 'class' => 'jb-image' );

$jumpblocks_shadow = $jumpblocks_attrs['shadowType'] ?? 'none';
if ( in_array( $jumpblocks_shadow, array( 'box', 'shape' ), true ) ) {
	$jumpblocks_extra['data-shadow'] = $jumpblocks_shadow;
}

$jumpblocks_filter = $jumpblocks_attrs['filterPreset'] ?? 'none';
if ( in_array( $jumpblocks_filter, array( 'mono', 'warm', 'vivid' ), true ) ) {
	$jumpblocks_extra['data-filter'] = $jumpblocks_filter;
}

// The overlay is a pseudo-element, so it needs a gate to exist at all rather than a transparent
// layer sitting in the stacking context of every image that never asked for one.
if ( ! empty( $jumpblocks_attrs['overlayColor'] ) ) {
	$jumpblocks_extra['data-overlay'] = 'on';
}

/*
 * Alignment is **not** responsive, and that is a limit rather than an oversight.
 *
 * It reaches the page as an attribute because it resolves to a `margin-inline` pair — `auto` on one
 * side, nothing on the other — and the style layer maps one attribute to one property by design. A
 * responsive version would mean deriving two values per breakpoint from one enum, which is exactly
 * the kind of logic that ends up implemented twice and disagreeing.
 *
 * Anyone wanting per-breakpoint placement has the margin controls, where `auto` says the same thing
 * in the language the style layer already speaks.
 */
// A set Display width is applied over the theme's content measure (style.css, QA 2026-11-20). Read
// at desktop, where a per-breakpoint map keeps it; tablet and phone inherit from there.
$jumpblocks_width_raw = $jumpblocks_attrs['displayWidth'] ?? null;
if ( is_array( $jumpblocks_width_raw ) && array_key_exists( 'desktop', $jumpblocks_width_raw ) ) {
	$jumpblocks_width_raw = $jumpblocks_width_raw['desktop'];
}
$jumpblocks_width_set = Value::to_css( $jumpblocks_width_raw );
if ( is_string( $jumpblocks_width_set ) && '' !== $jumpblocks_width_set ) {
	$jumpblocks_extra['data-width'] = '';
}

$jumpblocks_align = $jumpblocks_attrs['alignment'] ?? '';
if ( in_array( $jumpblocks_align, array( 'center', 'end' ), true ) ) {
	$jumpblocks_extra['data-align'] = $jumpblocks_align;
}

if ( ! empty( $jumpblocks_attrs['maskShape'] ) ) {
	$jumpblocks_extra['data-mask'] = (string) $jumpblocks_attrs['maskShape'];

	// The slant leans right by default; flipped, it leans left (ADR-099).
	if ( 'slant' === $jumpblocks_attrs['maskShape'] && ! empty( $jumpblocks_attrs['maskSlantFlip'] ) ) {
		$jumpblocks_extra['data-mask-flip'] = '';
	}
}

/*
 * The link wraps the image and **not** the caption.
 *
 * A caption describes the picture; it is not part of the thing being linked to, and swallowing it
 * makes the whole figure one enormous click target with an accessible name built from both.
 */
$jumpblocks_link = trim( (string) ( $jumpblocks_attrs['linkUrl'] ?? '' ) );

if ( '' !== $jumpblocks_link ) {
	$jumpblocks_target = '_blank' === ( $jumpblocks_attrs['linkTarget'] ?? '_self' ) ? '_blank' : '_self';

	// A new-tab link without `noopener` is a security footgun; core does the same for its own blocks.
	$jumpblocks_rel = (string) ( $jumpblocks_attrs['rel'] ?? '' );
	if ( '_blank' === $jumpblocks_target && ! str_contains( $jumpblocks_rel, 'noopener' ) ) {
		$jumpblocks_rel = trim( $jumpblocks_rel . ' noopener' );
	}

	$jumpblocks_image = sprintf(
		'<a class="jb-image__link" href="%s" target="%s"%s>%s</a>',
		esc_url( $jumpblocks_link ),
		esc_attr( $jumpblocks_target ),
		'' !== $jumpblocks_rel ? sprintf( ' rel="%s"', esc_attr( $jumpblocks_rel ) ) : '',
		$jumpblocks_image
	);
}

$jumpblocks_caption = trim( (string) ( $jumpblocks_attrs['caption'] ?? '' ) );

/*
 * The lightbox, which `lightbox` declared from the start (ADR-025) and nothing read until 2026-10-20.
 *
 * A link wins. A link and a lightbox are two answers to "what does clicking this do", and the
 * Gallery settles the same conflict the same way (`'none' === $link` gates its lightbox), so one
 * rule covers both blocks. The panel hides the toggle while a link is set, so the editor never
 * shows a setting that is not in force.
 *
 * The trigger is the Gallery's: a `<button>` carrying the full-size file, inside an element marked
 * `data-jb-gallery`, which the shared runtime reads as the group. Marking the figure makes each
 * image a group of one, so the arrows hide themselves (`lightbox.js`, `group.length < 2`).
 */
if ( '' === $jumpblocks_link && ! empty( $jumpblocks_attrs['lightbox'] ) && $jumpblocks_id > 0 ) {
	$jumpblocks_full = wp_get_attachment_image_url( $jumpblocks_id, 'full' );

	if ( is_string( $jumpblocks_full ) ) {
		$jumpblocks_alt = trim( (string) get_post_meta( $jumpblocks_id, '_wp_attachment_image_alt', true ) );
		if ( isset( $jumpblocks_attrs['alt'] ) && '' !== trim( (string) $jumpblocks_attrs['alt'] ) ) {
			$jumpblocks_alt = trim( (string) $jumpblocks_attrs['alt'] );
		}

		$jumpblocks_image = sprintf(
			'<button type="button" class="jb-image__trigger" data-jb-lightbox="0" data-jb-full="%1$s" data-jb-caption="%2$s" aria-label="%3$s">%4$s</button>',
			esc_url( $jumpblocks_full ),
			esc_attr( wp_strip_all_tags( $jumpblocks_caption ) ),
			esc_attr(
				'' === $jumpblocks_alt
					? __( 'Enlarge image', 'jumpblocks' )
					/* translators: %s: the image's alt text. */
					: sprintf( __( 'Enlarge: %s', 'jumpblocks' ), $jumpblocks_alt )
			),
			$jumpblocks_image
		);

		$jumpblocks_extra['data-jb-gallery'] = 'lightbox';
		Lightbox::need();
	}
}

$jumpblocks_figcaption = '' === $jumpblocks_caption
	? ''
	: sprintf( '<figcaption class="jb-image__caption">%s</figcaption>', wp_kses_post( $jumpblocks_caption ) );

printf(
	'<figure %1$s><span class="jb-image__frame">%2$s</span>%3$s</figure>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_image, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_get_attachment_image() and esc_url() above.
	$jumpblocks_figcaption // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses_post() above.
);
