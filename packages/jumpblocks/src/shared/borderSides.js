/**
 * Per-side borders (ADR-108): what each side of a border actually draws.
 *
 * A border is stored as two layers:
 *
 * - **Linked:** `…Color`, `…Style` and `…Width`, one value for every side.
 * - **Separate:** `…BlockStartColor`, `…BlockStartStyle`, `…BlockStartWidth` and so on, per side.
 *
 * `…Sides` (`linked` | `separate`) says which layer draws. The other is kept, not drawn, so switching
 * back and forth loses nothing.
 *
 * This resolves the two into the per-side attributes the stylesheets read, so every block's CSS
 * stays one rule per side. `render.php` does the same through `JumpBlocks\Styles\BorderSides` —
 * keep the two identical.
 *
 * Content made before ADR-108 has no `…Sides` and no `…Width`: linked meant the four widths agreed,
 * and a border whose widths disagree was edited per side. Both resolve to exactly what they drew
 * before.
 */

/** Physical side => the logical part of the attribute name. */
export const BORDER_SIDES = Object.freeze( {
	top: 'BlockStart',
	right: 'InlineEnd',
	bottom: 'BlockEnd',
	left: 'InlineStart',
} );

/**
 * The attribute names of one border.
 *
 * @param {string} prefix Attribute prefix (`title`, `card` …), or `''` for a block's own border.
 * @return {Object} `{ head, color, style, width, sides, side( side, part ) }`.
 */
export function borderNames( prefix = '' ) {
	const head = prefix ? `${ prefix }Border` : 'border';
	return {
		head,
		color: `${ head }Color`,
		style: `${ head }Style`,
		width: `${ head }Width`,
		sides: `${ head }Sides`,
		side: ( side, part ) => `${ head }${ BORDER_SIDES[ side ] }${ part }`,
	};
}

const same = ( a, b ) => JSON.stringify( a ?? null ) === JSON.stringify( b ?? null );

/**
 * Is this border edited (and drawn) per side?
 *
 * @param {Object} attributes Block attributes.
 * @param {string} prefix     Border prefix.
 * @return {boolean} True when separate.
 */
export function isSeparate( attributes, prefix = '' ) {
	const n = borderNames( prefix );
	if ( attributes[ n.sides ] ) {
		return 'separate' === attributes[ n.sides ];
	}
	// Before ADR-108: widths that disagree were set per side.
	const widths = Object.keys( BORDER_SIDES ).map( ( side ) => attributes[ n.side( side, 'Width' ) ] );
	return ! widths.every( ( width ) => same( width, widths[ 0 ] ) );
}

/**
 * The attributes with each listed border resolved to what its sides draw.
 *
 * Separate: each side's own value, else the linked one. Linked: the linked width (else the side
 * widths, for older content), and no per-side color or style, so the stylesheet's fallback to the
 * linked color and style applies.
 *
 * Separate, with a width on at least one side and none on another: that side draws 0. Otherwise it
 * fell through to a preset's width, so a Boxed tab with only a 3px left rule drew a 1px box on the
 * other three sides, painted in the active color (F61, stress test 2026-11-18).
 *
 * @param {Object}   attributes Block attributes.
 * @param {string[]} prefixes   The block's border prefixes.
 * @return {Object} A copy, for styling only. Never write it back.
 */
export function resolveBorders( attributes, prefixes ) {
	const out = { ...attributes };

	for ( const prefix of prefixes ) {
		const n = borderNames( prefix );
		const separate = isSeparate( attributes, prefix );
		// A side someone drew makes the undrawn ones 0, not the preset's width (F61).
		const drawn = Object.keys( BORDER_SIDES ).some(
			( side ) => undefined !== attributes[ n.side( side, 'Width' ) ] && null !== attributes[ n.side( side, 'Width' ) ],
		);

		for ( const side of Object.keys( BORDER_SIDES ) ) {
			const w = n.side( side, 'Width' );
			const c = n.side( side, 'Color' );
			const s = n.side( side, 'Style' );

			if ( separate ) {
				out[ w ] = attributes[ w ] ?? attributes[ n.width ] ?? ( drawn ? '0' : undefined );
				out[ c ] = attributes[ c ] ?? attributes[ n.color ];
				out[ s ] = attributes[ s ] ?? attributes[ n.style ];
			} else {
				out[ w ] = attributes[ n.width ] ?? attributes[ w ];
				out[ c ] = undefined;
				out[ s ] = undefined;
			}
		}
	}

	return out;
}
