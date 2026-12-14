<?php
/**
 * Posts render callback. ADR-047.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Unused.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Posts\Query;
use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Runtime\Carousel;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => custom property. Iteration order is emission order, which keeps the generated CSS
 * deterministic however the editor serialized the attributes.
 *
 * **This map is mirrored in `styles.js`**, which the editor canvas reads, and the two are compared
 * by `tools/verify-blocks.php` — names, properties and order. The header comment there explains why
 * every value here is a custom property rather than a real declaration.
 */
$jumpblocks_style_map = array(
	// The block's own outer spacing, so a list can sit off its neighbors without a spacer block.
	'marginBlockStart'           => '--jb-posts-margin-block-start',
	'marginBlockEnd'             => '--jb-posts-margin-block-end',
	'marginInlineStart'          => '--jb-posts-margin-inline-start',
	'marginInlineEnd'            => '--jb-posts-margin-inline-end',

	'columns'                    => '--jb-posts-columns',
	'gap'                        => '--jb-posts-gap',
	'rowGap'                     => '--jb-posts-row-gap',

	'cardBackground'             => '--jb-posts-card-bg',
	'cardTranslateY'             => '--jb-posts-card-translate-y',
	'cardBorderBlockStartWidth'  => '--jb-posts-card-border-bs',
	'cardBorderInlineEndWidth'   => '--jb-posts-card-border-ie',
	'cardBorderBlockEndWidth'    => '--jb-posts-card-border-be',
	'cardBorderInlineStartWidth' => '--jb-posts-card-border-is',
	'cardBorderColor'            => '--jb-posts-card-border-color',
	'cardBorderBlockStartColor'  => '--jb-posts-card-border-bs-color',
	'cardBorderInlineEndColor'   => '--jb-posts-card-border-ie-color',
	'cardBorderBlockEndColor'    => '--jb-posts-card-border-be-color',
	'cardBorderInlineStartColor' => '--jb-posts-card-border-is-color',
	'cardBorderStyle'            => '--jb-posts-card-border-style',
	'cardBorderBlockStartStyle'  => '--jb-posts-card-border-bs-style',
	'cardBorderInlineEndStyle'   => '--jb-posts-card-border-ie-style',
	'cardBorderBlockEndStyle'    => '--jb-posts-card-border-be-style',
	'cardBorderInlineStartStyle' => '--jb-posts-card-border-is-style',
	'cardRadiusStartStart'       => '--jb-posts-card-radius-ss',
	'cardRadiusStartEnd'         => '--jb-posts-card-radius-se',
	'cardRadiusEndStart'         => '--jb-posts-card-radius-es',
	'cardRadiusEndEnd'           => '--jb-posts-card-radius-ee',
	'cardPaddingBlockStart'      => '--jb-posts-card-pad-bs',
	'cardPaddingBlockEnd'        => '--jb-posts-card-pad-be',
	'cardPaddingInlineStart'     => '--jb-posts-card-pad-is',
	'cardPaddingInlineEnd'       => '--jb-posts-card-pad-ie',

	'imageRadiusStartStart'      => '--jb-posts-image-radius-ss',
	'imageRadiusStartEnd'        => '--jb-posts-image-radius-se',
	'imageRadiusEndEnd'          => '--jb-posts-image-radius-ee',
	'imageRadiusEndStart'        => '--jb-posts-image-radius-es',

	'titleColor'                 => '--jb-posts-title-color',
	'titleFontSize'              => '--jb-posts-title-font-size',
	'titleFontWeight'            => '--jb-posts-title-font-weight',
	'titleLineHeight'            => '--jb-posts-title-line-height',
	'titleTextTransform'         => '--jb-posts-title-text-transform',

	'categoryColor'              => '--jb-posts-category-color',
	'categoryFontSize'           => '--jb-posts-category-font-size',

	'metaColor'                  => '--jb-posts-meta-color',
	'metaFontSize'               => '--jb-posts-meta-font-size',

	'excerptColor'               => '--jb-posts-excerpt-color',
	'excerptFontSize'            => '--jb-posts-excerpt-font-size',

	'moreColor'                  => '--jb-posts-more-color',
	'moreFontSize'               => '--jb-posts-more-font-size',

	'arrowSize'                  => '--jb-posts-arrow-size',
	'arrowColor'                 => '--jb-posts-arrow-color',
	'arrowBackground'            => '--jb-posts-arrow-bg',
	'arrowColorHover'            => '--jb-posts-arrow-color-hover',
	'arrowBackgroundHover'       => '--jb-posts-arrow-bg-hover',
	'dotSize'                    => '--jb-posts-dot-size',
	'dotColor'                   => '--jb-posts-dot-color',
	'dotActiveColor'             => '--jb-posts-dot-active-color',
);

/**
 * One column on a phone unless the block asks for more, applied to the *value* rather than to CSS.
 *
 * The obvious place for this was a media query in `style.css`, and that is where it was. It never
 * worked. Instance CSS prints in `wp_footer`, later in the document than the block's stylesheet, and
 * `.jb-posts-abc123` ties `.jb-posts` on specificity — so the instance's unconditional
 * `--jb-posts-columns: 3` beat the media query every time. Measured at 390px: a three-column block
 * stayed three columns, cards 103px wide, with the date overflowing its card by 51px.
 *
 * Filling the value in here instead means the collapse arrives as part of the same responsive
 * emission as everything else, and cannot be out-ordered by it. It is still only a default: an
 * explicit mobile value is left exactly as the designer set it, including one that asks for three.
 *
 * `block.json` carries the same default for a freshly inserted block; this covers every other way a
 * value arrives — a scalar from pasted markup, or content written before the default existed.
 *
 * @param mixed $columns The stored value: a number, or a breakpoint map.
 * @return mixed The value with a mobile entry guaranteed.
 */
$jumpblocks_columns = static function ( $columns ) {
	if ( is_array( $columns ) ) {
		return array_key_exists( 'mobile', $columns ) ? $columns : array_merge( $columns, array( 'mobile' => 1 ) );
	}

	if ( null === $columns || '' === $columns ) {
		return $columns;
	}

	return array(
		'desktop' => $columns,
		'mobile'  => 1,
	);
};

$attributes['columns'] = $jumpblocks_columns( $attributes['columns'] ?? null ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- `$attributes` is the render callback's own parameter, provided by core.

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/posts', \JumpBlocks\Styles\BorderSides::resolve( $attributes, array( 'card' ) ), $jumpblocks_style_map );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

$jumpblocks_query = Query::run( $jumpblocks_attrs );

/*
 * An empty result renders nothing at all on the front end.
 *
 * Not a message: "No posts found" is a developer's placeholder shown to a visitor. A query that
 * matches nothing on a live page is a page that should not have had that section, and an empty
 * grid with a helpful sentence in it is worse than a section that quietly is not there. The editor
 * says so instead, where the person who can fix it is looking.
 */
if ( ! $jumpblocks_query->have_posts() ) {
	return;
}

$jumpblocks_extra = array(
	'class'         => 'jb-posts',
	'data-jb-style' => 'boxed' === ( $jumpblocks_attrs['cardStyle'] ?? 'boxed' ) ? 'boxed' : 'plain',
);

/*
 * Gates for the title's own type and color (F63): declared only when set, so an unset title is the
 * site's heading for its level. Mirrors `titleGates()` in index.js.
 */
foreach ( array(
	'titleColor'      => 'data-title-color',
	'titleFontSize'   => 'data-title-size',
	'titleFontWeight' => 'data-title-weight',
	'titleLineHeight' => 'data-title-leading',
) as $jumpblocks_name => $jumpblocks_gate ) {
	if ( isset( $jumpblocks_attrs[ $jumpblocks_name ] ) && '' !== $jumpblocks_attrs[ $jumpblocks_name ] ) {
		$jumpblocks_extra[ $jumpblocks_gate ] = '';
	}
}

/**
 * One card's category line.
 *
 * @param integer              $post_id Post id.
 * @param array<string, mixed> $attrs   Block attributes.
 * @return string HTML.
 */
$jumpblocks_categories = static function ( int $post_id, array $attrs ): string {
	$terms = get_the_terms( $post_id, 'category' );
	if ( ! is_array( $terms ) || array() === $terms ) {
		return '';
	}

	$divider = (string) ( $attrs['categoryDivider'] ?? '|' );
	$names   = array_map(
		static fn( WP_Term $term ): string => sprintf(
			'<a class="jb-posts__category" href="%s">%s</a>',
			esc_url( (string) get_term_link( $term ) ),
			esc_html( $term->name )
		),
		$terms
	);

	return sprintf(
		'<p class="jb-posts__categories">%s</p>',
		implode( '<span class="jb-posts__divider" aria-hidden="true">' . esc_html( $divider ) . '</span>', $names )
	);
};

$jumpblocks_carousel = 'carousel' === ( $jumpblocks_attrs['arrangement'] ?? 'grid' );
$jumpblocks_total    = (int) $jumpblocks_query->post_count;
$jumpblocks_position = 0;

ob_start();

while ( $jumpblocks_query->have_posts() ) {
	$jumpblocks_query->the_post();
	$jumpblocks_id = get_the_ID();
	++$jumpblocks_position;

	// `<article>` cannot take a slide's `group` role, so a slide is a `<div>`.
	printf(
		'<%1$s class="jb-posts__card"%2$s>',
		$jumpblocks_carousel ? 'div' : 'article',
		$jumpblocks_carousel ? Carousel::slide_attributes( $jumpblocks_position, $jumpblocks_total ) : '' // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper.
	);

	if ( ! empty( $jumpblocks_attrs['showImage'] ) && has_post_thumbnail( $jumpblocks_id ) ) {
		printf(
			'<a class="jb-posts__media" href="%1$s" tabindex="-1" aria-hidden="true" data-ratio="%2$s">%3$s</a>',
			esc_url( (string) get_permalink( $jumpblocks_id ) ),
			esc_attr( (string) ( $jumpblocks_attrs['imageRatio'] ?? '3-2' ) ),
			/*
			 * `aria-hidden` and `tabindex="-1"` together, and both are needed. The image links to
			 * the same place as the title directly below it, so a screen reader would announce the
			 * destination twice and a keyboard user would tab through it twice. Hiding it without
			 * removing it from the tab order leaves a focusable element with no accessible name,
			 * which is worse than either.
			 */
			get_the_post_thumbnail(
				$jumpblocks_id,
				(string) ( $jumpblocks_attrs['imageSize'] ?? 'medium_large' ),
				array(
					'class' => 'jb-posts__image',
					'alt'   => '',
				)
			) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes.
		);
	}

	echo '<div class="jb-posts__body">';

	if ( ! empty( $jumpblocks_attrs['showCategory'] ) ) {
		echo $jumpblocks_categories( (int) $jumpblocks_id, $jumpblocks_attrs ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped above.
	}

	printf(
		'<%1$s class="jb-posts__title"><a href="%2$s">%3$s</a></%1$s>',
		esc_attr( in_array( $jumpblocks_attrs['titleTag'] ?? 'h2', array( 'h2', 'h3', 'h4', 'h5', 'h6' ), true ) ? $jumpblocks_attrs['titleTag'] : 'h2' ),
		esc_url( (string) get_permalink( $jumpblocks_id ) ),
		esc_html( (string) get_the_title( $jumpblocks_id ) )
	);

	if ( ! empty( $jumpblocks_attrs['showMeta'] ) ) {
		$jumpblocks_meta = array();

		/*
		 * The author segment is dropped whole when there is no name to print.
		 *
		 * A post can have no resolvable author — imported content, a deleted user, anything created
		 * outside the admin. Printing the label anyway leaves "By •  September 11" on the card: a
		 * dangling preposition and a divider with nothing on one side of it. The label exists to
		 * introduce a name, so with no name there is nothing to introduce.
		 */
		$jumpblocks_author = trim( (string) get_the_author() );

		if ( ! empty( $jumpblocks_attrs['showAuthor'] ) && '' !== $jumpblocks_author ) {
			$jumpblocks_label  = trim( (string) ( $jumpblocks_attrs['authorLabel'] ?? '' ) );
			$jumpblocks_meta[] = sprintf(
				'<span class="jb-posts__author">%s%s</span>',
				'' === $jumpblocks_label ? '' : esc_html( $jumpblocks_label ) . ' ',
				esc_html( $jumpblocks_author )
			);
		}

		if ( ! empty( $jumpblocks_attrs['showDate'] ) ) {
			$jumpblocks_meta[] = sprintf(
				'<time class="jb-posts__date" datetime="%s">%s</time>',
				esc_attr( (string) get_the_date( 'c', $jumpblocks_id ) ),
				esc_html( (string) get_the_date( '', $jumpblocks_id ) )
			);
		}

		if ( array() !== $jumpblocks_meta ) {
			printf(
				'<p class="jb-posts__meta">%s</p>',
				implode( '<span class="jb-posts__divider" aria-hidden="true">•</span>', $jumpblocks_meta ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped above.
			);
		}
	}

	if ( ! empty( $jumpblocks_attrs['showExcerpt'] ) ) {
		/*
		 * Clamped, not just cast.
		 *
		 * `wp_trim_words()` passes `$num_words + 1` to `preg_split()`, whose `$limit` must be an
		 * `int`. At `PHP_INT_MAX` that addition overflows to a float and `preg_split()` throws a
		 * `TypeError` — **a fatal on every page showing this block**, from one stored number.
		 *
		 * A cast alone does not help, because the value is already a valid int by then; the overflow
		 * happens inside core. So the ceiling is the control's own maximum, which is the largest
		 * number this attribute can honestly mean. Found by `tools/verify-hostile.php`, which
		 * renders every block from values an import or a REST write can carry (M5 item 4).
		 */
		$jumpblocks_words = (int) min( 100, max( 0, (float) ( $jumpblocks_attrs['excerptWords'] ?? 0 ) ) );
		$jumpblocks_text  = (string) get_the_excerpt( $jumpblocks_id );

		if ( $jumpblocks_words > 0 ) {
			$jumpblocks_text = wp_trim_words( $jumpblocks_text, $jumpblocks_words );
		}

		if ( '' !== trim( $jumpblocks_text ) ) {
			printf( '<p class="jb-posts__excerpt">%s</p>', esc_html( $jumpblocks_text ) );
		}
	}

	if ( ! empty( $jumpblocks_attrs['showReadMore'] ) ) {
		$jumpblocks_more = trim( (string) ( $jumpblocks_attrs['readMoreText'] ?? '' ) );
		printf(
			'<a class="jb-posts__more" href="%s">%s<span class="screen-reader-text">: %s</span></a>',
			esc_url( (string) get_permalink( $jumpblocks_id ) ),
			esc_html( '' === $jumpblocks_more ? __( 'Read more', 'jumpblocks' ) : $jumpblocks_more ),
			/*
			 * The post's title, for assistive technology only. Twenty "Read more" links on one page
			 * are twenty identical link names, and a screen reader's link list becomes unusable —
			 * WCAG 2.4.4 is about exactly this. Visually it stays the two words a designer asked for.
			 */
			esc_html( (string) get_the_title( $jumpblocks_id ) )
		);
	}

	echo $jumpblocks_carousel ? '</div></div>' : '</div></article>';
}

wp_reset_postdata();

$jumpblocks_cards = (string) ob_get_clean();

if ( $jumpblocks_carousel ) {
	$jumpblocks_cards           = Carousel::wrap( $jumpblocks_cards, $jumpblocks_total, $jumpblocks_attrs, __( 'Posts, scrollable', 'jumpblocks' ) );
	$jumpblocks_extra           = array_merge( $jumpblocks_extra, Carousel::root_attributes( $jumpblocks_attrs, __( 'Posts', 'jumpblocks' ) ) );
	$jumpblocks_extra['class'] .= ' jb-carousel';
}

printf(
	'<div %s>%s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_cards // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Assembled and escaped above.
);
