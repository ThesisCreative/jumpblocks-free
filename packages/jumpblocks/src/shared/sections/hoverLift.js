/**
 * "Lift on hover": a translate, a scale and a shadow that appear on hover and on keyboard focus
 * inside the block. Column and Row share it (ADR-101, item 2).
 *
 * The values are the Button's (`translateY`, `scale`, a five-part shadow, `transition`, `easing`),
 * named with the `Hover` suffix the Column already uses for `backgroundColorHover`: these blocks
 * have no state switcher, and a value that exists only on hover says so in its name. The rule lives
 * in each block's stylesheet, so hovering the block in the canvas previews it exactly.
 *
 * Reduced motion: the transform is removed and the shadow still changes (ADR-016: suppressed, not
 * shortened). A shadow is not motion.
 */

import { __ } from '@wordpress/i18n';

import { SHADOW_PRESETS } from '@jumpblocks/controls';

import { durationSetting, easingSetting, lengthSetting, shadowSetting, textSetting, upward } from '../ui.js';

/** Attributes that turn the lift on (`data-jb-lift`). Mirrored in both blocks' `render.php`. */
export const LIFT_ATTRIBUTES = [ 'translateYHover', 'scaleHover', 'shadowColorHover', 'shadowXHover', 'shadowYHover', 'shadowBlurHover', 'shadowSpreadHover' ];

/** Any hover-shadow part: a preset tile writes the numbers only, and its color defaults (2026-11-19). */
export const LIFT_SHADOW_ATTRIBUTES = [ 'shadowColorHover', 'shadowXHover', 'shadowYHover', 'shadowBlurHover', 'shadowSpreadHover' ];

/**
 * The two gates, as the canvas writes them.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} `data-jb-lift` and `data-jb-lift-shadow`, each present only when it applies.
 */
export function liftGates( attributes ) {
	return {
		'data-jb-lift': LIFT_ATTRIBUTES.some( ( name ) => attributes[ name ] ) ? '' : undefined,
		'data-jb-lift-shadow': LIFT_SHADOW_ATTRIBUTES.some( ( name ) => attributes[ name ] ) ? '' : undefined,
	};
}

/**
 * The custom properties, as the canvas writes them.
 *
 * @param {Object}   attributes Block attributes.
 * @param {Function} toCss      Value → CSS.
 * @param {string}   prefix     `column` or `row`.
 * @return {Object} Inline style.
 */
export function liftStyle( attributes, toCss, prefix ) {
	return {
		[ `--jb-${ prefix }-lift-y` ]: toCss( attributes.translateYHover ),
		[ `--jb-${ prefix }-lift-scale` ]: toCss( attributes.scaleHover ),
		[ `--jb-${ prefix }-lift-shadow-x` ]: toCss( attributes.shadowXHover ),
		[ `--jb-${ prefix }-lift-shadow-y` ]: toCss( attributes.shadowYHover ),
		[ `--jb-${ prefix }-lift-shadow-blur` ]: toCss( attributes.shadowBlurHover ),
		[ `--jb-${ prefix }-lift-shadow-spread` ]: toCss( attributes.shadowSpreadHover ),
		[ `--jb-${ prefix }-lift-shadow-color` ]: toCss( attributes.shadowColorHover ),
		[ `--jb-${ prefix }-transition` ]: toCss( attributes.transition ),
		[ `--jb-${ prefix }-easing` ]: toCss( attributes.easing ),
	};
}

/**
 * Lift on hover (ADR-101), on the settings UI library: lift and scale, the hover shadow as the
 * Shadow compound (its color defaults to the panel grey), and the transition as Duration + Easing.
 * Stored attributes are unchanged (the transition is still "200ms" text until the BRIEF §2
 * migration); the old note moved to the docs.
 *
 * @param {Object} options             Options.
 * @param {Object} options.themeColors Our palette.
 * @return {Object} Section descriptor.
 */
export function hoverLiftSection( { themeColors } ) {
	return {
		id: 'hoverLift',
		tab: 'styles',
		title: __( 'Lift on hover', 'jumpblocks' ),
		controls: [
			// Up reads positive; stored as before (negative = up).
			lengthSetting( { id: 'translateYHover', label: __( 'Lift', 'jumpblocks' ), keywords: 'hover lift move translate raise', units: [ 'px', 'em', 'rem' ], placeholder: '0', ...upward() } ),
			textSetting( { id: 'scaleHover', label: __( 'Scale', 'jumpblocks' ), keywords: 'hover scale grow zoom', placeholder: '1' } ),
			shadowSetting( {
				id: 'shadowHover',
				label: __( 'Shadow on hover', 'jumpblocks' ),
				names: { color: 'shadowColorHover', x: 'shadowXHover', y: 'shadowYHover', blur: 'shadowBlurHover', spread: 'shadowSpreadHover' },
				presets: SHADOW_PRESETS,
				themeColors,
			} ),
			durationSetting( { id: 'transition', label: __( 'Transition', 'jumpblocks' ), keywords: 'hover motion transition duration speed', defaultValue: 150, text: true } ),
			easingSetting( {
				id: 'easing',
				keywords: 'hover motion transition ease',
				items: [
					{ value: 'linear', label: __( 'Linear', 'jumpblocks' ) },
					{ value: 'ease', label: __( 'Smooth', 'jumpblocks' ) },
					{ value: 'ease-in', label: __( 'Ease in', 'jumpblocks' ) },
					{ value: 'ease-out', label: __( 'Ease out', 'jumpblocks' ) },
					{ value: 'ease-in-out', label: __( 'Ease in out', 'jumpblocks' ) },
				],
			} ),
		],
	};
}
