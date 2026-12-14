/**
 * Deep-ish equality for section values, which are flat maps of scalars and small objects.
 *
 * `JSON.stringify` is sufficient *because* the registry's field types are closed — every value is a
 * string, boolean, null, or a flat map of those. It would be the wrong tool the moment a field could
 * hold something whose key order is not stable.
 *
 * @param {*} a First.
 * @param {*} b Second.
 * @return {boolean} Whether they match.
 */
export const same = ( a, b ) => JSON.stringify( a ?? null ) === JSON.stringify( b ?? null );

/**
 * A value's entries, or null when the value is a single setting. PHP sends an empty map as `[]`.
 *
 * A fluid size's two ends (ADR-098) and an uploaded icon's parts (ADR-097) are one setting each:
 * half of either is not a value the server would keep.
 *
 * @param {*} value Candidate.
 * @return {Object|null} Entries, or null.
 */
function entriesOf( value ) {
	if ( null === value || undefined === value || ( Array.isArray( value ) && ! value.length ) ) {
		return {};
	}
	const isMap = 'object' === typeof value && ! Array.isArray( value ) && ! ( 'min' in value ) && ! ( 'viewBox' in value );
	return isMap ? value : null;
}

/**
 * What the screen holds once a save comes back: the server's answer for every setting left alone
 * since Save was clicked, and the newer edit for the rest (ADR-095, amended 2026-11-30).
 *
 * A removed key is an edit like any other, so it stays removed.
 *
 * @param {*} sent     Values when Save was clicked.
 * @param {*} current  Values now.
 * @param {*} response What the server stored.
 * @return {*} The values to show.
 */
export function mergeSaved( sent, current, response ) {
	if ( same( current, sent ) || same( current, response ) ) {
		return response;
	}

	const before = entriesOf( sent );
	const now = entriesOf( current );
	const after = entriesOf( response );
	if ( ! before || ! now || ! after ) {
		return current;
	}

	// The server's key order first: `same()` compares key order too.
	const merged = {};
	for ( const key of new Set( [ ...Object.keys( after ), ...Object.keys( now ) ] ) ) {
		const value = mergeSaved( before[ key ], now[ key ], after[ key ] );
		if ( undefined !== value ) {
			merged[ key ] = value;
		}
	}

	if ( Object.keys( merged ).length ) {
		return merged;
	}
	// Nothing left. Each side spells empty its own way (`[]`, `{}`, null), and a different spelling
	// would read as an unsaved change.
	if ( ! Object.keys( after ).length ) {
		return response;
	}
	return null === current || undefined === current ? current : merged;
}
