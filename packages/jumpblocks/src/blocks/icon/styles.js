/**
 * Attribute => custom property, for the Icon block. ADR-050.
 *
 * `render.php` holds the same map in PHP, because the page and the canvas are drawn by different
 * languages and neither can import the other's. `tools/verify-blocks.php` parses both and fails on
 * any difference, including order — iteration order is emission order, and a stable order is what
 * keeps the generated CSS diffable.
 *
 * Everything is a custom property rather than a real declaration, for the reason ADR-030 records:
 * a descendant rule is a specificity bet against an unknown theme, and the values here are needed
 * on the box *and* on the `<svg>` inside it.
 */

export const ICON_STYLE_MAP = {
	size: '--jb-icon-size',
	strokeWidth: '--jb-icon-stroke',

	color: '--jb-icon-color',
	hoverColor: '--jb-icon-color-hover',
	background: '--jb-icon-bg',
	hoverBackground: '--jb-icon-bg-hover',
	translateY: '--jb-icon-translate-y',

	paddingBlockStart: '--jb-icon-pad-bs',
	paddingBlockEnd: '--jb-icon-pad-be',
	paddingInlineStart: '--jb-icon-pad-is',
	paddingInlineEnd: '--jb-icon-pad-ie',

	marginBlockStart: '--jb-icon-margin-block-start',
	marginBlockEnd: '--jb-icon-margin-block-end',
	marginInlineStart: '--jb-icon-margin-inline-start',
	marginInlineEnd: '--jb-icon-margin-inline-end',

	borderBlockStartWidth: '--jb-icon-border-bs',
	borderInlineEndWidth: '--jb-icon-border-ie',
	borderBlockEndWidth: '--jb-icon-border-be',
	borderInlineStartWidth: '--jb-icon-border-is',
	borderStyle: '--jb-icon-border-style',
	borderColor: '--jb-icon-border-color',
	borderBlockStartColor: '--jb-icon-border-bs-color',
	borderInlineEndColor: '--jb-icon-border-ie-color',
	borderBlockEndColor: '--jb-icon-border-be-color',
	borderInlineStartColor: '--jb-icon-border-is-color',
	borderBlockStartStyle: '--jb-icon-border-bs-style',
	borderInlineEndStyle: '--jb-icon-border-ie-style',
	borderBlockEndStyle: '--jb-icon-border-be-style',
	borderInlineStartStyle: '--jb-icon-border-is-style',
	hoverBorderColor: '--jb-icon-border-color-hover',
	borderRadiusStartStart: '--jb-icon-radius-ss',
	borderRadiusStartEnd: '--jb-icon-radius-se',
	borderRadiusEndStart: '--jb-icon-radius-es',
	borderRadiusEndEnd: '--jb-icon-radius-ee',

	alignment: '--jb-icon-align',

	transition: '--jb-icon-transition',
	easing: '--jb-icon-easing',
};

/**
 * The margins that place the icon's box, from its Placement (F60, stress test 2026-11-18).
 *
 * The box is `fit-content`, so `justify-content` inside it had no room to move anything and every
 * Placement looked like Left. Auto margins move the box itself. Same shape as `alignment`, a value
 * or one per breakpoint, so a breakpoint that goes back to Left resets to 0. Mirrored in render.php.
 *
 * @param {string|Object|undefined} alignment The stored Placement.
 * @return {Object} `placeStart` and `placeEnd`, or nothing when Placement is unset.
 */
export function placement( alignment ) {
	if ( undefined === alignment || null === alignment ) {
		return {};
	}

	const side = ( start ) => ( value ) => {
		if ( 'string' !== typeof value ) {
			return undefined;
		}
		if ( 'center' === value ) {
			return 'auto';
		}
		if ( 'flex-end' === value ) {
			return start ? 'auto' : '0';
		}
		return '0';
	};
	const place = ( start ) => {
		if ( 'object' !== typeof alignment ) {
			return side( start )( alignment );
		}
		const out = {};
		for ( const [ key, value ] of Object.entries( alignment ) ) {
			out[ key ] = side( start )( value );
		}
		return out;
	};

	return { placeStart: place( true ), placeEnd: place( false ) };
}

/** The two values `placement()` derives, and the properties they write. Not attributes. */
export const PLACEMENT_MAP = {
	placeStart: '--jb-icon-place-start',
	placeEnd: '--jb-icon-place-end',
};

export default ICON_STYLE_MAP;
