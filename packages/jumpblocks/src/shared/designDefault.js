/**
 * Site defaults for the handful of settings that are **not** CSS.
 *
 * Almost every global reaches a block through the custom-property cascade, and nothing has to look
 * it up — `var( --jb-x, var( --jb--x, fallback ) )` resolves in the browser, so there is no code to
 * keep in step. Three settings cannot work that way (`BaseLayer::BUTTON_NON_CSS`):
 *
 * - `backgroundType` is a **gate**. It decides which layer paints the button, and CSS cannot rewrite
 *   an attribute.
 * - `iconName` and `iconPosition` decide what a newly inserted button *starts with*. There is no
 *   declaration to emit; they are seeds, not styles.
 *
 * So these three are resolved in code — which means twice, here and in `render.php`, and two
 * resolutions that can disagree are exactly what the cascade exists to avoid. They are kept honest by
 * a spec that renders the same button in both contexts and compares.
 *
 * @see docs/decisions/026-completing-the-button-surface.md
 */

/**
 * The design document the editor was handed, or an empty stand-in.
 *
 * `Editor\Settings` prints this before the blocks bundle runs, so it is present in the editor and
 * absent everywhere else — a story, a bundle loaded on a page. Absent has to behave like "no site
 * defaults" rather than throwing, which is what the optional chaining is for.
 *
 * @return {Object} Button defaults.
 */
function buttonDefaults() {
	return window.jumpBlocksDesign?.buttons ?? {};
}

/**
 * A site default for one non-CSS button setting.
 *
 * Preset first, then the shared value, then the shipped fallback — the same order the CSS cascade
 * resolves in, so the two models stay describable by one sentence.
 *
 * @param {string} key      Field key.
 * @param {string} [preset] The button's preset, if it has one.
 * @param {*}      fallback Shipped default.
 * @return {*} The resolved value.
 */
export function designDefault( key, preset, fallback ) {
	const values = buttonDefaults();
	const scoped = preset ? values.presets?.[ preset ]?.[ key ] : undefined;

	return scoped ?? values[ key ] ?? fallback;
}

/**
 * The gradient shape a button renders as.
 *
 * @param {Object} attributes Block attributes.
 * @return {string} `linear` or `radial`.
 */
export function gradientTypeOf( attributes ) {
	return (
		attributes.backgroundGradientType ??
		designDefault( 'gradientType', attributes.preset, 'linear' )
	);
}

/**
 * The background type a button renders as.
 *
 * Its own attribute wins; a button that has never been touched follows the site. Pulled out because
 * both the style function and the gate function need it and reading it twice invites them to drift.
 *
 * @param {Object} attributes Block attributes.
 * @return {string} `solid`, `gradient` or `none`.
 */
export function backgroundTypeOf( attributes ) {
	return (
		attributes.backgroundType ??
		designDefault( 'backgroundType', attributes.preset, 'solid' )
	);
}
