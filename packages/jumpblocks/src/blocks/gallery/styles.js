/**
 * Attribute => custom property, for the Gallery block. ADR-051.
 *
 * Mirrored in `render.php` and compared by `tools/verify-blocks.php` — names, properties and order.
 * Two copies of one list is the standing hazard on every dynamic block here, and the source of the
 * most-repeated bug in this codebase: a setting that stores correctly, emits correctly, and reaches
 * only one of the two surfaces.
 */

export const GALLERY_STYLE_MAP = {
	columns: '--jb-gallery-columns',
	gap: '--jb-gallery-gap',
	radiusStartStart: '--jb-gallery-radius-ss',
	radiusStartEnd: '--jb-gallery-radius-se',
	radiusEndStart: '--jb-gallery-radius-es',
	radiusEndEnd: '--jb-gallery-radius-ee',
	captionColor: '--jb-gallery-caption-color',
	captionFontSize: '--jb-gallery-caption-font-size',
	captionAlign: '--jb-gallery-caption-align',
	marginBlockStart: '--jb-gallery-margin-block-start',
	marginBlockEnd: '--jb-gallery-margin-block-end',
	marginInlineStart: '--jb-gallery-margin-inline-start',
	marginInlineEnd: '--jb-gallery-margin-inline-end',
	maxWidth: '--jb-gallery-max-width',
	arrowSize: '--jb-gallery-arrow-size',
	arrowColor: '--jb-gallery-arrow-color',
	arrowBackground: '--jb-gallery-arrow-bg',
	arrowColorHover: '--jb-gallery-arrow-color-hover',
	arrowBackgroundHover: '--jb-gallery-arrow-bg-hover',
	dotSize: '--jb-gallery-dot-size',
	dotColor: '--jb-gallery-dot-color',
	dotActiveColor: '--jb-gallery-dot-active-color',
	thumbSize: '--jb-gallery-thumb-size',
	thumbGap: '--jb-gallery-thumb-gap',
	thumbActiveColor: '--jb-gallery-thumb-active-color',
	thumbOpacity: '--jb-gallery-thumb-opacity',
};

export default GALLERY_STYLE_MAP;
