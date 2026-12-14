/**
 * Rail icons — **chrome, not identity.**
 *
 * `shared/icons.js` fills our block icons with a fixed blue-to-green gradient, deliberately, so a
 * JumpBlock is recognizable in an inserter full of core blocks. These are the opposite case and take
 * the opposite rule (ADR-032): a rail is furniture, so it follows the user's admin color scheme and
 * disappears. Nothing here sets a color; every glyph paints in `currentColor`.
 *
 * ## Why core's set rather than our own
 *
 * `@wordpress/icons` is already in this bundle — `Row.js` has been importing from it since the reset
 * button existed — so these cost nothing to add. They are also the glyphs the rest of wp-admin uses
 * for the same ideas, and a settings rail is the wrong place to teach someone a private vocabulary.
 * Our own drawing is worth the bytes when a concept has no core glyph; none of these is that case.
 *
 * ## Why keyed rather than a property on the section
 *
 * The registry is a public extension point, and a section registered by somebody else has no icon.
 * `iconFor()` therefore always answers — the fallback is a real glyph rather than a gap, so a
 * third-party section sits in the list looking deliberate instead of broken. If sections ever want
 * to nominate their own, this is the one place that has to learn about it.
 */

import {
	brush,
	button,
	color,
	cornerAll,
	keyboard,
	link,
	listView,
	moveTo,
	postContent,
	settings,
	sidesAll,
	stretchWide,
	symbol,
	typography,
} from '@wordpress/icons';

/**
 * Section id => glyph. Ids come from `Registry::register()`.
 */
export const SECTION_ICONS = {
	palette: color,
	gradients: brush,
	typography,
	spacing: sidesAll,
	widths: stretchWide,
	shape: cornerAll,
	links: link,
	buttons: button,
	// Registered by JumpBlocks Pro (ADR-097).
	icons: symbol,
	content: postContent,
	focus: keyboard,
	motion: moveTo,
	// Every built-in section has its own glyph (Michael, 2026-11-23: six shared the fallback, so the
	// rail read as a list of identical rows). `settings` stays for third-party sections only.
};

/**
 * The In-use destination, which is a view of the registry rather than a section of it.
 */
export const IN_USE_ICON = listView;

/**
 * @param {string} id Section id.
 * @return {Object} A glyph — the section's own, or the fallback.
 */
export function iconFor( id ) {
	return SECTION_ICONS[ id ] ?? settings;
}

export default iconFor;
