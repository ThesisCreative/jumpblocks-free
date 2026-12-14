/**
 * Toolbar icons — one icon per meaning (ADR-157).
 *
 * Three sources, in this order of preference:
 *
 * 1. **The sidebar's own drawing** (`KitIcon`, kitIcons.js) wherever the settings panel already shows
 *    an icon for the meaning — alignment, vertical position, add, reset, calendar, upload, image.
 *    Drawn at 24px here because the toolbar is a 24px surface.
 * 2. **`@wordpress/icons`** where the sidebar uses them too (widths, table rows and columns) or where
 *    the meaning is core's (link, list type, row/stack, seen, heading). Callers import those
 *    directly; this file only wraps the one that needs changing (the pin).
 * 3. **New drawings below**, in the kit's line style (24 grid, stroke 1.7, round caps and joins),
 *    for meanings nothing else draws yet.
 */

import { pin } from '@wordpress/icons';

import { KitIcon } from '@jumpblocks/controls';

/**
 * A line icon in the kit's style.
 *
 * @param {Object}  props          Component props.
 * @param {Element} props.children SVG contents.
 * @return {Element} The SVG.
 */
const Line = ( { children } ) => (
	<svg
		width="24"
		height="24"
		viewBox="0 0 24 24"
		className="jb-tb-line"
		fill="none"
		stroke="currentColor"
		strokeWidth="1.7"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
		focusable="false"
	>
		{ children }
	</svg>
);

const DRAWINGS = {
	expand: <path d="M3.5 12h17M7.5 8l-4 4 4 4M16.5 8l4 4-4 4" />,
	paste: (
		<>
			<rect x="6" y="5" width="12" height="15" rx="1.5" />
			<path d="M9.5 3.5h5v3h-5z" />
		</>
	),
	pasteReplace: (
		<>
			<rect x="6" y="5" width="12" height="15" rx="1.5" />
			<path d="M9.5 3.5h5v3h-5zM9 11.5h6M9 15h6" />
		</>
	),
	iconBefore: (
		<>
			<path d="M12 12h8" />
			<path d="M6 9.2l.9 1.9 2 .2-1.5 1.4.4 2-1.8-1-1.8 1 .4-2L3.1 11.3l2-.2z" />
		</>
	),
	iconAfter: (
		<>
			<path d="M4 12h8" />
			<path d="M18 9.2l.9 1.9 2 .2-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.2z" />
		</>
	),
	lineSolid: <path d="M4 12h16" />,
	lineDashed: <path d="M4 12h3.5M10.25 12h3.5M16.5 12H20" />,
	lineDotted: <path d="M4 12h.01M8 12h.01M12 12h.01M16 12h.01M20 12h.01" strokeWidth="2.4" />,
	lineDouble: <path d="M4 10h16M4 14h16" />,
	masonry: (
		<>
			<rect x="4" y="4" width="7" height="9" rx="1" />
			<rect x="13" y="4" width="7" height="5" rx="1" />
			<rect x="4" y="15" width="7" height="5" rx="1" />
			<rect x="13" y="11" width="7" height="9" rx="1" />
		</>
	),
	tiles: (
		<>
			<rect x="4" y="4" width="10" height="10" rx="1" />
			<rect x="16" y="4" width="4" height="4" rx="1" />
			<rect x="16" y="10" width="4" height="4" rx="1" />
			<rect x="4" y="16" width="16" height="4" rx="1" />
		</>
	),
	carousel: (
		<>
			<rect x="7" y="6" width="10" height="12" rx="1" />
			<path d="M4 8v8M20 8v8" />
		</>
	),
	// Open ring, complete to 90% (Michael, 2026-12-11).
	ring: <path d="M12 5a7 7 0 1 1-4.11 1.34" />,
	bar: (
		<>
			<rect x="4" y="10" width="16" height="4" rx="2" />
			<path d="M5.5 12h7" strokeWidth="2.6" />
		</>
	),
	chartHorizontal: <path d="M5 5v14M5 8h9M5 12h13M5 16h6" />,
	circle: <circle cx="12" cy="12" r="7" />,
	rounded: <rect x="5" y="5" width="14" height="14" rx="4" />,
	square: <rect x="5" y="5" width="14" height="14" />,
	hexagon: <path d="M12 4l7 4v8l-7 4-7-4V8z" />,
	diamond: <path d="M12 4l8 8-8 8-8-8z" />,
	logoStart: (
		<>
			<rect x="3.5" y="9" width="5" height="6" rx="1" />
			<path d="M12 12h8.5" />
		</>
	),
	logoCenter: (
		<>
			<rect x="9.5" y="9" width="5" height="6" rx="1" />
			<path d="M3.5 12h3.5M17 12h3.5" />
		</>
	),
	logoStacked: (
		<>
			<rect x="9.5" y="4.5" width="5" height="6" rx="1" />
			<path d="M5 16h14M8 19.5h8" />
		</>
	),
	tabsTop: <path d="M4 9h16v10H4zM4 9V5.5h5V9M9 5.5h5V9" />,
	tabsSide: <path d="M9 4h11v16H9zM9 4H4.5v5H9M4.5 9v5H9" />,
	oneOpen: (
		<>
			<rect x="4" y="4" width="16" height="4" rx="1" />
			<rect x="4" y="10" width="16" height="10" rx="1" />
			<path d="M7 13.5h10M7 16.5h7" strokeOpacity=".45" />
		</>
	),
	diagonal: <path d="M5 7h14M5 12h14M11 17h8" />,
	hash: <path d="M9.5 4.5l-2 15M16.5 4.5l-2 15M5 9h15M4 15h15" />,
	dot: <circle cx="12" cy="12" r="3.2" fill="currentColor" />,
};

/**
 * One toolbar icon by name: `kit:<name>` for the sidebar's drawings, or a name from DRAWINGS.
 *
 * @param {string} name Icon name.
 * @return {Element|null} The icon.
 */
export function toolbarIcon( name ) {
	if ( name.startsWith( 'kit:' ) ) {
		return <KitIcon name={ name.slice( 4 ) } size={ 24 } />;
	}
	return DRAWINGS[ name ] ? <Line>{ DRAWINGS[ name ] }</Line> : null;
}

/**
 * Column splits drawn to their real widths: `[ 1, 2 ]` is a third and two thirds.
 *
 * @param {number[]} parts Relative widths.
 * @return {Element} The icon.
 */
export function splitIcon( parts ) {
	const total = parts.reduce( ( a, b ) => a + b, 0 ) || 1;
	const gap = 1.5;
	const room = 18 - ( gap * ( parts.length - 1 ) );
	let x = 3;
	return (
		<Line>
			{ parts.map( ( part, index ) => {
				const width = ( room * part ) / total;
				const rect = (
					// eslint-disable-next-line react/no-array-index-key
					<rect key={ index } x={ x.toFixed( 2 ) } y="6" width={ width.toFixed( 2 ) } height="12" rx="1" />
				);
				x += width + gap;
				return rect;
			} ) }
		</Line>
	);
}

/**
 * Equal columns, `count` of them.
 *
 * @param {number} count Column count.
 * @return {Element} The icon.
 */
export const columnsIcon = ( count ) => splitIcon( Array( Math.max( 1, count ) ).fill( 1 ) );

/**
 * An aspect ratio drawn to scale.
 *
 * @param {number} w Width part.
 * @param {number} h Height part.
 * @return {Element} The icon.
 */
export function ratioIcon( w, h ) {
	const scale = 16 / Math.max( w, h );
	const width = w * scale;
	const height = h * scale;
	return (
		<Line>
			<rect x={ ( 12 - ( width / 2 ) ).toFixed( 2 ) } y={ ( 12 - ( height / 2 ) ).toFixed( 2 ) } width={ width.toFixed( 2 ) } height={ height.toFixed( 2 ) } rx="1" />
		</Line>
	);
}

/**
 * Core's pin, mirrored. Core draws it leaning the same way as the "off" slash, so the slash
 * vanished into it; mirrored, the two cross (Michael, 2026-12-11).
 */
export const pinIcon = (
	<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
		<g transform="translate(24 0) scale(-1 1)">{ pin.props.children }</g>
	</svg>
);
