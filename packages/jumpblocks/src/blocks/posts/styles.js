/**
 * Attribute => custom property, for the Posts block. ADR-047.
 *
 * ## One list, read twice
 *
 * `render.php` has the same map in PHP, because the page and the editor canvas are drawn by
 * different languages and neither can import the other's. That is the standing hazard on every
 * dynamic block here, and this project has found the same bug four separate times: a setting that
 * stores correctly, emits correctly, and reaches only one of the two surfaces.
 *
 * So the two copies are held together by `tools/verify-blocks.php`, which parses both and fails on
 * any difference — including *order*, since iteration order is emission order and a stable order is
 * what makes the generated CSS diffable.
 *
 * ## Why everything is a custom property
 *
 * Not one of these is a real declaration. The instance class lands on the grid wrapper, and every
 * value here is needed further in — on a card, a title, a meta line. `Renderer::prepare()`'s `$parts`
 * could write descendant rules to reach them, and deliberately does not: a descendant rule is a
 * specificity bet against an unknown theme, and ADR-030 is the record of losing that bet. A custom
 * property is not a bet. `style.css` reads them from a rule the theme has no way to out-specify.
 */

/**
 * One column on a phone unless the block asks for more.
 *
 * Mirrored in `render.php`, and the reason it is a value rather than a media query is written out in
 * full there: instance CSS prints later in the document than the block's stylesheet and ties it on
 * specificity, so a stylesheet rule trying to override an instance property loses every time. It
 * looked like it worked and never did.
 *
 * Only a default — an explicit mobile value is left alone, including one that asks for three.
 *
 * @param {number|Object} columns Stored value: a number, or a breakpoint map.
 * @return {number|Object} The value with a mobile entry guaranteed.
 */
export function withMobileColumns( columns ) {
	if ( columns && 'object' === typeof columns ) {
		return 'mobile' in columns ? columns : { ...columns, mobile: 1 };
	}

	if ( undefined === columns || null === columns || '' === columns ) {
		return columns;
	}

	return { desktop: columns, mobile: 1 };
}

export const POSTS_STYLE_MAP = {
	// The block's own outer spacing, so a list can sit off its neighbors without a spacer block.
	marginBlockStart: '--jb-posts-margin-block-start',
	marginBlockEnd: '--jb-posts-margin-block-end',
	marginInlineStart: '--jb-posts-margin-inline-start',
	marginInlineEnd: '--jb-posts-margin-inline-end',

	columns: '--jb-posts-columns',
	gap: '--jb-posts-gap',
	rowGap: '--jb-posts-row-gap',

	cardBackground: '--jb-posts-card-bg',
	cardTranslateY: '--jb-posts-card-translate-y',
	cardBorderBlockStartWidth: '--jb-posts-card-border-bs',
	cardBorderInlineEndWidth: '--jb-posts-card-border-ie',
	cardBorderBlockEndWidth: '--jb-posts-card-border-be',
	cardBorderInlineStartWidth: '--jb-posts-card-border-is',
	cardBorderColor: '--jb-posts-card-border-color',
	cardBorderBlockStartColor: '--jb-posts-card-border-bs-color',
	cardBorderInlineEndColor: '--jb-posts-card-border-ie-color',
	cardBorderBlockEndColor: '--jb-posts-card-border-be-color',
	cardBorderInlineStartColor: '--jb-posts-card-border-is-color',
	cardBorderStyle: '--jb-posts-card-border-style',
	cardBorderBlockStartStyle: '--jb-posts-card-border-bs-style',
	cardBorderInlineEndStyle: '--jb-posts-card-border-ie-style',
	cardBorderBlockEndStyle: '--jb-posts-card-border-be-style',
	cardBorderInlineStartStyle: '--jb-posts-card-border-is-style',
	cardRadiusStartStart: '--jb-posts-card-radius-ss',
	cardRadiusStartEnd: '--jb-posts-card-radius-se',
	cardRadiusEndStart: '--jb-posts-card-radius-es',
	cardRadiusEndEnd: '--jb-posts-card-radius-ee',
	cardPaddingBlockStart: '--jb-posts-card-pad-bs',
	cardPaddingBlockEnd: '--jb-posts-card-pad-be',
	cardPaddingInlineStart: '--jb-posts-card-pad-is',
	cardPaddingInlineEnd: '--jb-posts-card-pad-ie',

	imageRadiusStartStart: '--jb-posts-image-radius-ss',
	imageRadiusStartEnd: '--jb-posts-image-radius-se',
	imageRadiusEndEnd: '--jb-posts-image-radius-ee',
	imageRadiusEndStart: '--jb-posts-image-radius-es',

	titleColor: '--jb-posts-title-color',
	titleFontSize: '--jb-posts-title-font-size',
	titleFontWeight: '--jb-posts-title-font-weight',
	titleLineHeight: '--jb-posts-title-line-height',
	titleTextTransform: '--jb-posts-title-text-transform',

	categoryColor: '--jb-posts-category-color',
	categoryFontSize: '--jb-posts-category-font-size',

	metaColor: '--jb-posts-meta-color',
	metaFontSize: '--jb-posts-meta-font-size',

	excerptColor: '--jb-posts-excerpt-color',
	excerptFontSize: '--jb-posts-excerpt-font-size',

	moreColor: '--jb-posts-more-color',
	moreFontSize: '--jb-posts-more-font-size',

	arrowSize: '--jb-posts-arrow-size',
	arrowColor: '--jb-posts-arrow-color',
	arrowBackground: '--jb-posts-arrow-bg',
	arrowColorHover: '--jb-posts-arrow-color-hover',
	arrowBackgroundHover: '--jb-posts-arrow-bg-hover',
	dotSize: '--jb-posts-dot-size',
	dotColor: '--jb-posts-dot-color',
	dotActiveColor: '--jb-posts-dot-active-color',
};

export default POSTS_STYLE_MAP;
