/**
 * The icon as the editor draws it — the same element `Icons::render()` emits on the page.
 *
 * Shared by every block that can carry an icon, for the reason `sections/icon.js` gives at length:
 * the arrangement and the markup are the two things that drift when copied, and the markup is the
 * one with an accessibility contract attached.
 *
 * That contract is duplicated across PHP and JavaScript deliberately, because there is no shared
 * language to state it in once: an empty title means decorative (`aria-hidden`, no `<title>`), a
 * populated one means meaningful (`role="img"` plus a `<title>`). Never both, never neither. A spec
 * asserts the two agree, since this is exactly the kind of mirrored rule that drifts.
 */

import { ICON_SET, ICONS } from './icon-index.js';

/**
 * The namespace custom icons live under. ADR-097.
 */
export const CUSTOM_SET = 'custom';

/**
 * Uploaded icons, as index entries.
 *
 * Published by `JumpBlocks\Editor\Settings` from `Icons\Library::custom()`, which is empty unless
 * something supplies icons through `jumpblocks_custom_icons` (JumpBlocks Pro does). The body has
 * been through `Icons\Sanitizer` on the server; nothing here trusts it any further than that.
 *
 * @return {Array} Entries shaped like `ICONS`, plus `set`, `viewBox` and `color`.
 */
export function customIcons() {
	const stored = window.jumpBlocksDesign?.icons ?? {};
	return Object.entries( stored ).map( ( [ name, record ] ) => ( {
		name,
		set: CUSTOM_SET,
		category: CUSTOM_SET,
		keywords: record.label ?? '',
		label: record.label ?? name,
		body: record.body,
		viewBox: record.viewBox,
		color: false !== record.color,
	} ) );
}

/**
 * Everything a picker offers: the site's own icons first, then the built-in set.
 *
 * @return {Array} Index entries.
 */
export function pickerIcons() {
	const custom = customIcons();
	return custom.length ? [ ...custom, ...ICONS ] : ICONS;
}

/**
 * The picker's category chips, with "custom" first when the site has any.
 *
 * @param {Array} categories Built-in categories.
 * @return {Array} Chips, in display order.
 */
export function pickerCategories( categories ) {
	return customIcons().length ? [ CUSTOM_SET, ...categories ] : categories;
}

/**
 * Resolve a stored icon name against the editor's index.
 *
 * `render.php` resolves the same name from a per-icon file instead — the editor needs all of them to
 * draw a picker, the page needs one. An unknown name resolves to nothing here exactly as it does on
 * the server, so a name from a set that is no longer registered degrades the same way in both. A
 * deleted custom icon is an unknown name.
 *
 * @param {string} [name] Stored icon name, e.g. `lucide/arrow-right` or `custom/slanted-bar`.
 * @return {Object|undefined} The index entry.
 */
export function findIcon( name ) {
	if ( 'string' !== typeof name ) {
		return undefined;
	}
	if ( name.startsWith( `${ CUSTOM_SET }/` ) ) {
		return customIcons().find( ( entry ) => `${ CUSTOM_SET }/${ entry.name }` === name );
	}
	return ICONS.find( ( entry ) => `${ ICON_SET }/${ entry.name }` === name );
}

/**
 * The `<svg>` attributes that draw an icon: Lucide's 24×24 stroke defaults, or a custom icon's own
 * viewBox and fill. Mirrors `Icons\Library::render()`.
 *
 * A custom icon takes its width from its viewBox (`data-jb-icon-fit`), so a 10×20 mark is not
 * centered in a square of empty space.
 *
 * @param {Object} [icon] Index entry.
 * @return {Object} SVG props.
 */
export function iconSvgProps( icon ) {
	if ( icon?.viewBox ) {
		return {
			viewBox: icon.viewBox,
			fill: icon.color ? 'currentColor' : undefined,
			'data-jb-icon-fit': '',
		};
	}
	return {
		viewBox: '0 0 24 24',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: '2',
		strokeLinecap: 'round',
		strokeLinejoin: 'round',
	};
}

/**
 * @param {Object}  props           Component props.
 * @param {string}  props.body      Inner SVG markup from the editor index.
 * @param {string}  [props.title]   Accessible name. Empty means decorative.
 * @param {string}  [props.viewBox] A custom icon's own viewBox (ADR-097).
 * @param {boolean} [props.color]   A custom icon follows the text color.
 * @return {Element} The icon.
 */
export function IconMark( { body, title, viewBox, color } ) {
	const label = ( title ?? '' ).trim();

	return (
		<svg
			className="jb-icon"
			xmlns="http://www.w3.org/2000/svg"
			{ ...iconSvgProps( viewBox ? { viewBox, color } : undefined ) }
			focusable="false"
			aria-hidden={ label ? undefined : 'true' }
			role={ label ? 'img' : undefined }
			dangerouslySetInnerHTML={ {
				__html: label ? `<title>${ label }</title>${ body }` : body,
			} }
		/>
	);
}

export default IconMark;
