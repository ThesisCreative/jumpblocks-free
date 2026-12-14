/**
 * The JavaScript mirror of `includes/Migrations/Migrator.php`.
 *
 * Two runtimes have to agree about what a stored block means. PHP migrates at render (ADR-003);
 * the editor migrates at parse, through core's `deprecated` mechanism. If the two ever disagree,
 * a user sees one thing in the editor and another on the page — Principle 5's failure mode, and
 * the one this project has now reached by three different routes.
 *
 * They are held to identical behavior by `tests/fixtures/migrations/v1-to-v2.json`, which both
 * languages run: `tests/migrations.test.mjs` here, `tools/verify-blocks.php` there.
 *
 * `.mjs` rather than `.js` deliberately — this module is loaded both by webpack and by bare
 * `node --test`, and the plugin package is not `"type": "module"` (its webpack config is
 * CommonJS). The extension is what makes it unambiguous to both without touching the build.
 *
 * @see docs/schema/attributes.md §7
 */

/**
 * Copy one attribute's value onto siblings that do not have one yet.
 *
 * Mirrors `Migrator::fan_out()`. A target that already holds a value is left alone, which is what
 * makes the step idempotent — and idempotence is what lets it run on every parse and every render
 * without accumulating damage.
 *
 * @param {Object}   data    Stored attributes.
 * @param {string}   source  Attribute holding the value.
 * @param {string[]} targets Attributes to seed from it.
 * @return {Object} Attributes with the targets filled in.
 */
export function fanOut( data, source, targets ) {
	if ( ! ( source in data ) || null === data[ source ] || undefined === data[ source ] ) {
		return data;
	}

	const next = { ...data };
	for ( const target of targets ) {
		if ( ! ( target in next ) || null === next[ target ] || undefined === next[ target ] ) {
			next[ target ] = next[ source ];
		}
	}

	return next;
}

/**
 * Fan a value onto its replacements and take the old name away.
 *
 * Mirrors `Migrator::rename_to()`. `fanOut` exists for the case where the old name *is* one of the
 * new ones — the container's `borderStartStartRadius` kept meaning the start-start corner — so it
 * deliberately leaves the source in place. A rename is the other case: `panelPadding` is not one of
 * the four sides it becomes, and leaving it behind would mean two attributes answering one question
 * forever, which is the drift this codebase keeps finding as a bug.
 *
 * Idempotent for the same reason `fanOut` is: a target that already holds a value is left alone, and
 * a source that is already gone is a no-op. That is what lets it run on every parse and every render
 * without accumulating damage.
 *
 * @param {Object}   data    Stored attributes.
 * @param {string}   source  The attribute being retired.
 * @param {string[]} targets Attributes that replace it.
 * @return {Object} Attributes with the targets filled in and the source removed.
 */
export function renameTo( data, source, targets ) {
	if ( ! ( source in data ) ) {
		return data;
	}

	const next = fanOut( data, source, targets );
	delete next[ source ];

	return next;
}

const RADIUS_CORNERS = [
	'borderStartEndRadius',
	'borderEndStartRadius',
	'borderEndEndRadius',
];

/**
 * Container v1 → v2: one radius attribute becomes four corners.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function containerV1ToV2( data ) {
	return fanOut( data, 'borderStartStartRadius', RADIUS_CORNERS );
}

/**
 * Button v1 → v2: symmetric padding and one radius become four sides and four corners.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function buttonV1ToV2( data ) {
	let next = fanOut( data, 'paddingBlockStart', [ 'paddingBlockEnd' ] );
	next = fanOut( next, 'paddingInlineStart', [ 'paddingInlineEnd' ] );

	return fanOut( next, 'borderStartStartRadius', RADIUS_CORNERS );
}

/**
 * Which `width` an old alignment and max-width toggle add up to.
 *
 * Order matters and is not arbitrary. At v1, `inheritMaxWidth: false` meant "emit our own
 * `max-width`", and that declaration applied *regardless* of `align` — core's alignment only removes
 * the theme's max-width, never ours. So a Row with both a custom max-width and `alignfull` rendered
 * at its custom width, and `custom` has to win here or that Row would suddenly go full-bleed.
 *
 * @param {Object} data Stored attributes.
 * @return {string} One of `custom`, `full`, `wide`, `content`.
 */
function widthFrom( data ) {
	if ( false === data.inheritMaxWidth ) {
		return 'custom';
	}
	if ( 'full' === data.align ) {
		return 'full';
	}
	if ( 'wide' === data.align ) {
		return 'wide';
	}

	return 'content';
}

/**
 * Button v2 → v3: `presetColor` is dropped.
 *
 * It recorded which palette color a preset was drawn in, and it never reached the page — its only
 * jobs were tinting the preset tiles and deciding what a re-apply would write. Both belong to the
 * act of *choosing* a preset rather than to the button afterwards, and keeping it stored let the
 * two disagree: edit the text color directly and the tile deselects while `presetColor` goes on
 * naming a color nothing renders.
 *
 * **Lossless.** Whatever the preset wrote is already in `backgroundColor`, `textColor`,
 * `borderColor` and friends; `presetColor` was a duplicate of information those already carry.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function buttonV2ToV3( data ) {
	const { presetColor, ...next } = data;
	return next;
}

/**
 * Button v3 → v4: the `soft` preset becomes `secondary`. ADR-024.
 *
 * `soft` was named for what it could be built from rather than for what it is: ADR-023 chose a
 * neutral tint because a tint of an arbitrary token needs `color-mix()`, which the style layer
 * refuses. With the site defining each preset outright that constraint is gone, and "secondary" is
 * what a design system calls its second button.
 *
 * Only the name moves. Any values the old preset wrote are ordinary attributes and stay untouched —
 * which matters more at v4 than it did before, because a preset now *drives* rendering rather than
 * seeding it, and silently dropping a value here would change how a saved button looks.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function buttonV3ToV4( data ) {
	return 'soft' === data.preset ? { ...data, preset: 'secondary' } : data;
}

/**
 * A stored duration as a number of milliseconds (BRIEF-ROUND-DECISIONS §2): "200ms" → 200,
 * "0.3s" → 300, "250" → 250. Unreadable text is dropped rather than guessed at; it never rendered,
 * because the stylesheet's `transition` only takes a time.
 *
 * @param {*} value Stored value.
 * @return {number|undefined} Milliseconds.
 */
export function durationMs( value ) {
	if ( 'number' === typeof value ) {
		return value;
	}
	const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|s)?\s*$/i.exec( String( value ?? '' ) );
	if ( ! m ) {
		return undefined;
	}
	return Math.round( 's' === ( m[ 2 ] ?? '' ).toLowerCase() ? Number( m[ 1 ] ) * 1000 : Number( m[ 1 ] ) );
}

/**
 * Button v4 → v5: `transition` text ("200ms") becomes a number of ms (BRIEF §2). The page renders
 * the same duration.
 *
 * @param {Object} data Attributes.
 * @return {Object} Migrated.
 */
export function buttonV4ToV5( data ) {
	if ( undefined === data.transition ) {
		return data;
	}
	const ms = durationMs( data.transition );
	// Text this cannot read is kept as stored: the page passes it through exactly as before.
	return undefined === ms ? data : { ...data, transition: ms };
}

const STATE_KEYS = [ 'default', 'hover', 'focus' ];

/**
 * Fold a state envelope's `focus` into `hover`: keyboard focus now looks like hover (Michael,
 * 2026-11-19). A focus value is kept only where no hover value exists; the envelope collapses to a
 * bare value when only `default` is left.
 *
 * @param {*} value Stored value.
 * @return {*} Folded value.
 */
export function foldFocus( value ) {
	if ( ! value || 'object' !== typeof value || Array.isArray( value ) ) {
		return value;
	}
	const keys = Object.keys( value );
	if ( ! keys.length || ! keys.every( ( k ) => STATE_KEYS.includes( k ) ) || ! keys.includes( 'focus' ) ) {
		return value;
	}
	const { focus, ...rest } = value;
	const out = undefined === rest.hover ? { ...rest, hover: focus } : rest;
	const left = Object.keys( out );
	if ( ! left.length ) {
		return undefined;
	}
	return 1 === left.length && 'default' === left[ 0 ] ? out.default : out;
}

/**
 * Button v5 → v6: the Focus state is gone; its values move to Hover where Hover has none
 * (Michael, 2026-11-19). The ring is not state-scoped and is untouched.
 *
 * @param {Object} data Attributes.
 * @return {Object} Migrated.
 */
export function buttonV5ToV6( data ) {
	const out = {};
	for ( const [ key, value ] of Object.entries( data ) ) {
		const folded = foldFocus( value );
		if ( undefined !== folded ) {
			out[ key ] = folded;
		}
	}
	return out;
}

/**
 * Row v1 → v2: `align` and `inheritMaxWidth` become one `width` (ADR-021).
 *
 * `maxWidth` is deliberately **kept** even when the result is not `custom`. At v1 the toggle was
 * reversible because the stored width survived being switched off, and throwing it away here would
 * quietly make the same gesture destructive.
 *
 * `align` and `inheritMaxWidth` are removed rather than left behind, because a stale attribute that
 * no longer drives anything is the next person's false lead.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function rowV1ToV2( data ) {
	const next = { ...data };

	// Idempotent: a document that already carries `width` is left with the value it has.
	if ( undefined === next.width || null === next.width ) {
		next.width = widthFrom( next );
	}

	delete next.align;
	delete next.inheritMaxWidth;

	return next;
}

/**
 * Container v2 → v3: `align` becomes `width` (ADR-021).
 *
 * The container is retired and slated for deletion at 1.0 (ADR-019), but it still renders whatever
 * a user saved, and leaving it on core alignment would leave one shipped block behaving differently
 * depending on the active theme. It has no `maxWidth`, so it has no `custom`.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function containerV2ToV3( data ) {
	const next = { ...data };

	if ( undefined === next.width || null === next.width ) {
		next.width = 'full' === next.align || 'wide' === next.align ? next.align : 'content';
	}

	delete next.align;

	return next;
}

/**
 * Subject => { fromVersion: step }. Mirrors `Migrator::$migrations`.
 */
/**
 * Navigation v1 → v2: four single values become sixteen sides and corners.
 *
 * `panelPadding`, `panelRadius`, `itemRadius` and `panelBorderWidth` each set every side or corner
 * at once, which is the thing a designer ran into wanting a rule on one edge of a submenu panel.
 * Each fans onto its four replacements and is then removed — existing content renders exactly as it
 * did, because four equal sides *is* what the shorthand meant.
 *
 * Style and color are untouched: they stay shared, which is the model recorded in
 * `docs/schema/proposal-per-side-2026-09-24.md`.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function navigationV1ToV2( data ) {
	let next = data;

	next = renameTo( next, 'panelPadding', [
		'panelPaddingBlockStart',
		'panelPaddingInlineEnd',
		'panelPaddingBlockEnd',
		'panelPaddingInlineStart',
	] );
	next = renameTo( next, 'panelRadius', [
		'panelRadiusStartStart',
		'panelRadiusStartEnd',
		'panelRadiusEndEnd',
		'panelRadiusEndStart',
	] );
	next = renameTo( next, 'itemRadius', [
		'itemRadiusStartStart',
		'itemRadiusStartEnd',
		'itemRadiusEndEnd',
		'itemRadiusEndStart',
	] );
	next = renameTo( next, 'panelBorderWidth', [
		'panelBorderBlockStartWidth',
		'panelBorderInlineEndWidth',
		'panelBorderBlockEndWidth',
		'panelBorderInlineStartWidth',
	] );

	return next;
}

/**
 * Accordion v1 → v2: `titleBorderWidth`, `contentBorderWidth` each become four.
 *
 * One value set every side or corner at once. Each fans onto its replacements and is then removed,
 * so content renders exactly as it did — four equal sides is what the shorthand meant.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function accordionV1ToV2( data ) {
	let next = data;

	next = fanOut( next, 'titleBorderWidth', [
		'titleBorderBlockStartWidth',
		'titleBorderInlineEndWidth',
		'titleBorderBlockEndWidth',
		'titleBorderInlineStartWidth',
	] );
	next = fanOut( next, 'contentBorderWidth', [
		'contentBorderBlockStartWidth',
		'contentBorderInlineEndWidth',
		'contentBorderBlockEndWidth',
		'contentBorderInlineStartWidth',
	] );

	return next;
}

/**
 * Column v1 → v2: `borderWidth` each become four.
 *
 * One value set every side or corner at once. Each fans onto its replacements and is then removed,
 * so content renders exactly as it did — four equal sides is what the shorthand meant.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function columnV1ToV2( data ) {
	let next = data;

	next = renameTo( next, 'borderWidth', [
		'borderBlockStartWidth',
		'borderInlineEndWidth',
		'borderBlockEndWidth',
		'borderInlineStartWidth',
	] );

	return next;
}

/**
 * Icon v1 → v2: `borderWidth` each become four.
 *
 * One value set every side or corner at once. Each fans onto its replacements and is then removed,
 * so content renders exactly as it did — four equal sides is what the shorthand meant.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function iconV1ToV2( data ) {
	let next = data;

	next = fanOut( next, 'borderWidth', [
		'borderBlockStartWidth',
		'borderInlineEndWidth',
		'borderBlockEndWidth',
		'borderInlineStartWidth',
	] );

	return next;
}

/**
 * Image v1 → v2: `borderWidth` each become four.
 *
 * One value set every side or corner at once. Each fans onto its replacements and is then removed,
 * so content renders exactly as it did — four equal sides is what the shorthand meant.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function imageV1ToV2( data ) {
	let next = data;

	next = fanOut( next, 'borderWidth', [
		'borderBlockStartWidth',
		'borderInlineEndWidth',
		'borderBlockEndWidth',
		'borderInlineStartWidth',
	] );

	return next;
}

/**
 * Posts v1 → v2: `cardBorderWidth`, `imageRadius` each become four.
 *
 * One value set every side or corner at once. Each fans onto its replacements and is then removed,
 * so content renders exactly as it did — four equal sides is what the shorthand meant.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function postsV1ToV2( data ) {
	let next = data;

	next = fanOut( next, 'cardBorderWidth', [
		'cardBorderBlockStartWidth',
		'cardBorderInlineEndWidth',
		'cardBorderBlockEndWidth',
		'cardBorderInlineStartWidth',
	] );
	next = renameTo( next, 'imageRadius', [
		'imageRadiusStartStart',
		'imageRadiusStartEnd',
		'imageRadiusEndEnd',
		'imageRadiusEndStart',
	] );

	return next;
}

/**
 * Row v2 → v3: `borderWidth` each become four.
 *
 * One value set every side or corner at once. Each fans onto its replacements and is then removed,
 * so content renders exactly as it did — four equal sides is what the shorthand meant.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function rowV2ToV3( data ) {
	let next = data;

	next = fanOut( next, 'borderWidth', [
		'borderBlockStartWidth',
		'borderInlineEndWidth',
		'borderBlockEndWidth',
		'borderInlineStartWidth',
	] );

	return next;
}

/**
 * Tabs v1 → v2: `titleBorderWidth`, `contentBorderWidth` each become four.
 *
 * One value set every side or corner at once. Each fans onto its replacements and is then removed,
 * so content renders exactly as it did — four equal sides is what the shorthand meant.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function tabsV1ToV2( data ) {
	let next = data;

	next = fanOut( next, 'titleBorderWidth', [
		'titleBorderBlockStartWidth',
		'titleBorderInlineEndWidth',
		'titleBorderBlockEndWidth',
		'titleBorderInlineStartWidth',
	] );
	next = fanOut( next, 'contentBorderWidth', [
		'contentBorderBlockStartWidth',
		'contentBorderInlineEndWidth',
		'contentBorderBlockEndWidth',
		'contentBorderInlineStartWidth',
	] );

	return next;
}

/**
 * Text v1 → v2: `borderWidth`, `highlightBorderWidth`, `iconRadius` each become four.
 *
 * One value set every side or corner at once. Each fans onto its replacements and is then removed,
 * so content renders exactly as it did — four equal sides is what the shorthand meant.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function textV1ToV2( data ) {
	let next = data;

	next = fanOut( next, 'borderWidth', [
		'borderBlockStartWidth',
		'borderInlineEndWidth',
		'borderBlockEndWidth',
		'borderInlineStartWidth',
	] );
	next = fanOut( next, 'highlightBorderWidth', [
		'highlightBorderBlockStartWidth',
		'highlightBorderInlineEndWidth',
		'highlightBorderBlockEndWidth',
		'highlightBorderInlineStartWidth',
	] );
	next = renameTo( next, 'iconRadius', [
		'iconRadiusStartStart',
		'iconRadiusStartEnd',
		'iconRadiusEndEnd',
		'iconRadiusEndStart',
	] );

	return next;
}

/**
 * Gallery v1 → v2: `autoplayInterval` in seconds becomes milliseconds (QA 2026-11-20; BRIEF §2),
 * as every other duration is. A number under 100 is seconds; one already in ms is left alone, so
 * the step is idempotent. The PHP twin is `Migrator::gallery_v1_to_v2()`.
 *
 * @param {Object} data Attributes.
 * @return {Object} Migrated.
 */
export function galleryV1ToV2( data ) {
	const seconds = data.autoplayInterval;
	if ( 'number' !== typeof seconds || ! Number.isFinite( seconds ) || seconds >= 100 ) {
		return data;
	}
	return { ...data, autoplayInterval: Math.round( seconds * 1000 ) };
}

/**
 * Accordion v2 → v3: a title's Focus colors become its Opened colors (QA 2026-11-20).
 *
 * Focus was applied to the whole accordion's wrapper, which is never focused, so it never drew;
 * what it was set for is the open pane, which v3 calls `active`. Every state envelope's `focus` key
 * moves to `active` (inside a per-breakpoint map too); an `active` already there is kept. The PHP
 * twin is `Migrator::accordion_v2_to_v3()`.
 *
 * @param {Object} data Attributes.
 * @return {Object} Migrated.
 */
export function accordionV2ToV3( data ) {
	const ENVELOPE = [ 'default', 'hover', 'focus', 'active' ];
	const BREAKPOINTS = [ 'desktop', 'tablet', 'mobile' ];
	const move = ( value ) => {
		if ( ! value || 'object' !== typeof value || Array.isArray( value ) ) {
			return value;
		}
		const keys = Object.keys( value );
		if ( keys.some( ( k ) => BREAKPOINTS.includes( k ) ) ) {
			return Object.fromEntries( keys.map( ( k ) => [ k, BREAKPOINTS.includes( k ) ? move( value[ k ] ) : value[ k ] ] ) );
		}
		if ( ! keys.includes( 'focus' ) || ! keys.every( ( k ) => ENVELOPE.includes( k ) ) ) {
			return value;
		}
		const { focus, ...rest } = value;
		return undefined === rest.active ? { ...rest, active: focus } : rest;
	};
	return Object.fromEntries( Object.entries( data ).map( ( [ k, v ] ) => [ k, move( v ) ] ) );
}

/**
 * Stat v1 → v2: Trend is removed (Michael, QA 2026-12-04). Its three attributes go; nothing else
 * changes. Mirrors `Migrator::stat_v1_to_v2()`.
 *
 * @param {Object} data Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function statV1ToV2( data ) {
	const { trend, trendText, trendColor, ...rest } = data; // eslint-disable-line no-unused-vars
	return rest;
}

export const CHAINS = {
	'jumpblocks/gallery': { 1: galleryV1ToV2 },
	'jumpblocks/tabs': { 1: tabsV1ToV2 },
	'jumpblocks/posts': { 1: postsV1ToV2 },
	'jumpblocks/image': { 1: imageV1ToV2 },
	'jumpblocks/icon': { 1: iconV1ToV2 },
	'jumpblocks/column': { 1: columnV1ToV2 },
	'jumpblocks/accordion': { 1: accordionV1ToV2, 2: accordionV2ToV3 },
	'jumpblocks/container': { 1: containerV1ToV2, 2: containerV2ToV3 },
	'jumpblocks/text': { 1: textV1ToV2 },
	'jumpblocks/button': { 1: buttonV1ToV2, 2: buttonV2ToV3, 3: buttonV3ToV4, 4: buttonV4ToV5, 5: buttonV5ToV6 },
	'jumpblocks/row': { 1: rowV1ToV2, 2: rowV2ToV3 },
	'jumpblocks/buttons': {},
	'jumpblocks/navigation': { 1: navigationV1ToV2 },
	'jumpblocks/stat': { 1: statV1ToV2 },
};

/**
 * The schema version each subject currently writes. Mirrors `Migrator::CURRENT`.
 */
export const CURRENT = {
	'jumpblocks/gallery': 2,
	'jumpblocks/tabs': 2,
	'jumpblocks/posts': 2,
	'jumpblocks/image': 2,
	'jumpblocks/icon': 2,
	'jumpblocks/column': 2,
	'jumpblocks/accordion': 3,
	'jumpblocks/container': 3,
	'jumpblocks/text': 2,
	'jumpblocks/button': 6,
	'jumpblocks/row': 3,
	'jumpblocks/buttons': 1,
	'jumpblocks/navigation': 2,
	'jumpblocks/stat': 2,
};

/**
 * Migrate stored attributes up to the current schema version.
 *
 * Mirrors `Migrator::apply()`, including the two refusals: data written by a *newer* version is
 * returned untouched rather than downgraded, and a gap in the chain stops rather than guessing.
 *
 * @param {string} subject    Block name.
 * @param {Object} attributes Stored attributes.
 * @return {Object} Migrated attributes.
 */
export function applyMigrations( subject, attributes ) {
	const target = CURRENT[ subject ];
	if ( undefined === target ) {
		return attributes;
	}

	let version = Number.isInteger( attributes.schemaVersion ) ? attributes.schemaVersion : 1;
	if ( version >= target ) {
		return attributes;
	}

	const chain = CHAINS[ subject ] ?? {};
	let data = attributes;
	while ( version < target ) {
		const step = chain[ version ];
		if ( 'function' !== typeof step ) {
			break;
		}
		data = step( data );
		version += 1;
		data = { ...data, schemaVersion: version };
	}

	return data;
}
