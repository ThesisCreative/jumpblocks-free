/**
 * Where does the value a designer is looking at actually come from?
 *
 * This is the data behind the cascade dot (spec §B.6.4) and the breakpoint override badges
 * (§B.6.5), and it is the load-bearing half of both: a dot is only worth drawing if it can name
 * a real source.
 *
 * **The rule that constrains this module.** A dot must never name a layer that does not exist.
 * The design spec's §B.14 proposes a four-layer cascade — block, block-type defaults, Global
 * Styles, plugin baseline — but block-type defaults are deferred (ADR-013), so a dot reading
 * "inherited from Text defaults" today would be the editor lying about a layer we never built.
 * That is Principle 5 violated by our own affordance, which would be a particularly stupid way to
 * break it. So this module reports only what is real:
 *
 * | Source       | Meaning                                                          |
 * | ------------ | ---------------------------------------------------------------- |
 * | `block`      | Set on this block, at this breakpoint. The designer chose it here. |
 * | `breakpoint` | Cascading down from a wider breakpoint, which is named.           |
 * | `site`       | A site-wide setting in the design document (ADR-012).             |
 * | `none`       | Nothing anywhere; the browser or the theme decides.               |
 *
 * `site` is **opt-in per control**, because only some controls have a site-wide layer — link
 * color, link hover and link style do (they read `--jb--link-*`); font size does not. A control
 * that claims one it does not have is the same lie in a smaller place.
 *
 * When §B.14 lands, it inserts one more source between `block` and `site` and nothing here needs
 * redesigning — which is the point of reporting structured data rather than a translated string.
 *
 * Zero dependencies, like the rest of `schema/`: this returns data, and the component translates
 * it. The editor, the server-side generator and any future machine writer have to agree on what a
 * value means, so the rules live somewhere all three can reach.
 */

import { BREAKPOINTS, inheritedFrom, isSetAt } from './breakpoints.js';

/**
 * The sources a value can come from. See the table above.
 */
export const SOURCES = Object.freeze( {
	BLOCK: 'block',
	BREAKPOINT: 'breakpoint',
	SITE: 'site',
	NONE: 'none',
} );

/**
 * Where the value shown at this breakpoint comes from.
 *
 * @param {*}       value          Responsive or bare value.
 * @param {string}  breakpoint     Breakpoint being edited.
 * @param {Object}  [options]      Options.
 * @param {boolean} [options.site] This control has a site-wide layer behind it.
 * @return {{source: string, from: string|null}} Source, and the breakpoint it came from when the
 *                                               source is `breakpoint`.
 */
export function sourceOf( value, breakpoint, { site = false } = {} ) {
	if ( isSetAt( value, breakpoint ) ) {
		return { source: SOURCES.BLOCK, from: breakpoint };
	}

	const from = inheritedFrom( value, breakpoint );
	if ( from ) {
		return { source: SOURCES.BREAKPOINT, from };
	}

	return { source: site ? SOURCES.SITE : SOURCES.NONE, from: null };
}

/**
 * Is this value set at any breakpoint at all?
 *
 * Drives the "in use" reading: the In Use tab, the per-section count, and the footer total. Note
 * that it asks about *any* breakpoint, not the active one — a value set only at mobile is still
 * in use on the block, and hiding it while the panel happens to be on desktop would make the In
 * Use tab an unreliable inventory, which is the one thing it must not be.
 *
 * @param {*} value Responsive or bare value.
 * @return {boolean} True when any breakpoint carries a value.
 */
export function isSetAnywhere( value ) {
	return BREAKPOINTS.some( ( breakpoint ) => isSetAt( value, breakpoint ) );
}

/**
 * Which non-desktop breakpoints carry a value of their own.
 *
 * The override badges. Desktop is deliberately excluded: nearly every set control has a desktop
 * value, so badging it would put a `D` on almost every row and the badge would stop meaning
 * anything. A badge earns its place by being unusual — it says "this control does something
 * different somewhere narrower", which is exactly the thing a designer cannot otherwise see.
 *
 * @param {*} value Responsive or bare value.
 * @return {string[]} Breakpoint names, in cascade order, excluding desktop.
 */
export function overriddenAt( value ) {
	return BREAKPOINTS.filter(
		( breakpoint ) => 'desktop' !== breakpoint && isSetAt( value, breakpoint ),
	);
}

/**
 * Roll several attributes up into one reading, for a control that owns more than one.
 *
 * `BoxSpacingControl` owns four attributes and draws one dot, so the dot has to answer for all
 * four. The rule is **most-specific-wins**: if any side is set on the block the control reads as
 * set, because the designer did choose something here even if only one side of it.
 *
 * @param {Array}   values         Responsive values.
 * @param {string}  breakpoint     Breakpoint being edited.
 * @param {Object}  [options]      Options, as `sourceOf`.
 * @param {boolean} [options.site] These controls have a site-wide layer behind them.
 * @return {{source: string, from: string|null}} The combined source.
 */
export function combinedSourceOf( values, breakpoint, { site = false } = {} ) {
	const each = values.map( ( value ) => sourceOf( value, breakpoint, { site } ) );

	const block = each.find( ( entry ) => SOURCES.BLOCK === entry.source );
	if ( block ) {
		return block;
	}

	// Report the *narrowest* inherited source present, so the tooltip names the layer a change
	// would actually have to override.
	const inherited = each.filter( ( entry ) => SOURCES.BREAKPOINT === entry.source );
	if ( inherited.length ) {
		const order = [ ...BREAKPOINTS ].reverse();
		inherited.sort( ( a, b ) => order.indexOf( a.from ) - order.indexOf( b.from ) );
		return inherited[ 0 ];
	}

	return each.find( ( entry ) => SOURCES.SITE === entry.source ) ?? { source: SOURCES.NONE, from: null };
}

/**
 * Which of a row's non-responsive values its status and reset should use at this screen size.
 *
 * They are stored bare, so `sourceOf()` calls them inherited on a smaller screen, where there is
 * nothing bigger to go back to. Two kinds of value are left out, because the row doesn't show the
 * desktop one: any value, while something in the row is set at this very size (that comes first), and
 * a per-screen value (older content) that comes from tablet.
 *
 * @param {Object}   values     Attribute name => value, for every attribute the row owns.
 * @param {string[]} names      The non-responsive ones the row is showing.
 * @param {string}   breakpoint Breakpoint being edited.
 * @return {string[]} The names to read and reset at desktop.
 */
export function setForEveryScreen( values, names, breakpoint ) {
	if ( Object.values( values ).some( ( value ) => isSetAt( value, breakpoint ) ) ) {
		return [];
	}
	return names.filter( ( name ) => 'desktop' === inheritedFrom( values[ name ], breakpoint ) );
}

/**
 * Count how many of these attributes are in use anywhere.
 *
 * @param {Array} values Responsive values.
 * @return {number} How many carry a value at some breakpoint.
 */
export function countSet( values ) {
	return values.filter( isSetAnywhere ).length;
}

/**
 * The value of an attribute, treating "equal to its declared default" as unset.
 *
 * **Why this exists.** WordPress materialises `block.json` defaults into the attributes object, so
 * a control whose attribute declares one is *never* absent — `tagName` arrives as `'p'` on a block
 * nobody has touched. Without this, every such control reads as set from the moment the block is
 * inserted: the In Use tab lists it, the section count includes it, the footer total is wrong, and
 * the empty state never appears. The one thing the In Use tab must be is a trustworthy inventory,
 * and a default silently counted as a choice breaks exactly that.
 *
 * It is also the same rule the cascade already depends on (spec §B.2): *unset means absent*. A
 * default is the layer below the block, not a decision made on it. Choosing `p` when `p` was
 * already the default is not an override, and the dot should stay hollow until the designer picks
 * something else.
 *
 * Compared by value, not identity, so an object-valued default works too.
 *
 * @param {*} value        Stored attribute value.
 * @param {*} defaultValue The `block.json` default, or undefined when there is none.
 * @return {*} The value, or undefined when it merely restates the default.
 */
export function valueUnlessDefault( value, defaultValue ) {
	if ( undefined === defaultValue ) {
		return value;
	}
	return JSON.stringify( value ) === JSON.stringify( defaultValue ) ? undefined : value;
}

/**
 * Extract plain defaults from a `block.json` attribute schema.
 *
 * @param {Object} schema `block.json` `attributes`.
 * @return {Object} Attribute name => default value, for those that declare one.
 */
export function defaultsFrom( schema = {} ) {
	return Object.fromEntries(
		Object.entries( schema )
			.filter( ( [ , spec ] ) => spec && undefined !== spec.default )
			.map( ( [ name, spec ] ) => [ name, spec.default ] ),
	);
}
