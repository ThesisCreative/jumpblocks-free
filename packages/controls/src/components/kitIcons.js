/**
 * The control icons picked on the design canvas (ADR-104, spec §5).
 *
 * All 24×24, no fill, `currentColor` stroke at 1.7 with round caps and joins, drawn at 16px. Two
 * families by job: **Diagram** for structure (corners, sides, steps) and **Geometric line** for
 * actions (custom value, reset). Search, chevron, close, check and warning come from
 * `@wordpress/icons`.
 *
 * Decorative by default: every icon-only button that uses one carries its own `aria-label` and a
 * tooltip with the same words.
 */

const PATHS = {
	cornersLinked: (
		<>
			<rect x="5" y="5" width="14" height="14" rx="4.5" />
			<circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
		</>
	),
	cornersSeparate: (
		<path d="M5 10.5V9.5A4.5 4.5 0 0 1 9.5 5h1M13.5 5h1A4.5 4.5 0 0 1 19 9.5v1M19 13.5v1a4.5 4.5 0 0 1-4.5 4.5h-1M10.5 19h-1A4.5 4.5 0 0 1 5 14.5v-1" />
	),
	sidesLinked: (
		<>
			<rect x="5" y="5" width="14" height="14" rx="1" />
			<rect x="9" y="9" width="6" height="6" rx=".5" fill="currentColor" fillOpacity=".25" stroke="none" />
		</>
	),
	sidesSeparate: (
		<>
			<path d="M8 4.5h8M19.5 8v8M16 19.5H8M4.5 16V8" />
			<rect x="9" y="9" width="6" height="6" rx=".5" fill="currentColor" fillOpacity=".25" stroke="none" />
		</>
	),
	// Table lines (QA 2026-11-20): the frame, the lines between rows, the lines between columns.
	linesOuter: (
		<>
			<rect x="5" y="5" width="14" height="14" rx="1" />
			<path d="M5 12h14M12 5v14" strokeOpacity=".3" />
		</>
	),
	linesRows: (
		<>
			<rect x="5" y="5" width="14" height="14" rx="1" strokeOpacity=".3" />
			<path d="M5 9.67h14M5 14.33h14" />
		</>
	),
	linesColumns: (
		<>
			<rect x="5" y="5" width="14" height="14" rx="1" strokeOpacity=".3" />
			<path d="M9.67 5v14M14.33 5v14" />
		</>
	),
	presetSteps: (
		<>
			<path d="M5 17h14" />
			<path d="M5 17v-3.5M9.67 17v-3.5M14.33 17v-3.5M19 17v-3.5" />
			<path d="M9.67 10l-2-3h4z" fill="currentColor" />
		</>
	),
	customValue: (
		<>
			<path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
			<circle cx="15" cy="8" r="2" />
			<circle cx="9" cy="16" r="2" />
		</>
	),
	reset: (
		<>
			<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
			<path d="M4.5 4.5v4h4" />
		</>
	),
	lock: (
		<>
			<rect x="5" y="11" width="14" height="9" rx="2" />
			<path d="M8 11V8a4 4 0 0 1 8 0v3" />
		</>
	),
	desktop: (
		<>
			<rect x="3" y="5" width="18" height="11" rx="1" />
			<path d="M2 19h20" />
		</>
	),
	tablet: <rect x="5" y="3" width="14" height="18" rx="1.5" />,
	mobile: <rect x="7" y="3" width="10" height="18" rx="1.5" />,
	initial: <path d="M5 12h14" />,
	hover: <path d="M7 4l11 8-5 1-2 6z" />,
	focus: (
		<path d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z" />
	),
	solid: <path d="M5 5h14v14H5z" fill="currentColor" />,
	gradient: <path d="M5 5h14v14H5zM9.5 5v14M14 5v14M18.5 5v14" />,
	none: <path d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM5.6 18.4L18.4 5.6" />,
	search: (
		<>
			<circle cx="11" cy="11" r="6" />
			<path d="M15.5 15.5L20 20" />
		</>
	),
	close: <path d="M6 6l12 12M18 6L6 18" />,
	calendar: (
		<>
			<rect x="4" y="5" width="16" height="15" rx="2" />
			<path d="M4 10h16M9 3v4M15 3v4" />
		</>
	),

	// A continuous range: a track with one knob. Typed value: a field with a cursor.
	slider: (
		<>
			<path d="M4 12h16" />
			<circle cx="14" cy="12" r="2.6" fill="currentColor" stroke="none" />
		</>
	),
	typeValue: (
		<>
			<rect x="3" y="7" width="18" height="10" rx="2" />
			<path d="M8 10v4" />
		</>
	),

	// Tab icons (icon over label, ADR-105). Same family and stroke as the rest.
	tabLayout: (
		<>
			<rect x="4" y="4" width="16" height="16" rx="2" />
			<path d="M12 4v16M4 12h8" />
		</>
	),
	tabStyles: <path d="M12 3.5c3.6 4.2 5.5 7.3 5.5 10a5.5 5.5 0 0 1-11 0c0-2.7 1.9-5.8 5.5-10z" />,
	tabAdvanced: (
		<>
			<path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
			<circle cx="15" cy="8" r="2" />
			<circle cx="9" cy="16" r="2" />
		</>
	),
	tabInUse: (
		<>
			<path d="M10 6h10M10 12h10M10 18h10" />
			<circle cx="5.5" cy="6" r="1.5" />
			<circle cx="5.5" cy="12" r="1.5" />
			<circle cx="5.5" cy="18" r="1.5" />
		</>
	),
	tabText: <path d="M6 5h12M12 5v14M9 19h6" />,
	tabLink: (
		<>
			<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
			<path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
		</>
	),

	/* Settings UI grammar (Nov 19): the glyphs its parts need, in the same drawing style. */
	chevronDown: <path d="M7 10l5 5 5-5" />,
	plus: <path d="M12 6v12M6 12h12" />,
	minus: <path d="M6 12h12" />,
	italic: <path d="M14 5h-4M14 19h-4M13 5l-2 14" />,
	underline: <path d="M8 5v6a4 4 0 0 0 8 0V5M7 19h10" />,
	strikethrough: <path d="M6 12h12M15.5 8.5C15 6.5 13.6 5.5 12 5.5c-2 0-3.5 1.2-3.5 2.8M8.5 15.5c.5 2 1.9 3 3.5 3 2.1 0 3.6-1.2 3.6-2.9" />,
	alignLeft: <path d="M5 7h14M5 11h9M5 15h14M5 19h9" />,
	alignCenter: <path d="M5 7h14M7.5 11h9M5 15h14M7.5 19h9" />,
	alignRight: <path d="M5 7h14M10 11h9M5 15h14M10 19h9" />,
	alignJustify: <path d="M5 7h14M5 11h14M5 15h14M5 19h14" />,
	alignTop: <path d="M5 5h14M9 8v8M15 8v5" />,
	alignMiddle: <path d="M5 12h14M9 7v10M15 9v6" />,
	alignBottom: <path d="M5 19h14M9 8v8M15 11v5" />,
	alignStretch: <path d="M5 5h14M5 19h14M9 8v8M15 8v8" />,
	alignSpread: <path d="M5 5h14M5 19h14M8 9h8M8 15h8" />,
	bgColor: <rect x="5" y="5" width="14" height="14" rx="2" />,
	/* The gradient icon everywhere: the square with three bands, light to dark (grammar §6). */
	bgGradient: (
		<>
			<rect x="5" y="5" width="14" height="14" rx="2" />
			<rect x="7.5" y="7.5" width="3" height="9" fill="currentColor" fillOpacity=".18" stroke="none" />
			<rect x="10.5" y="7.5" width="3" height="9" fill="currentColor" fillOpacity=".5" stroke="none" />
			<rect x="13.5" y="7.5" width="3" height="9" fill="currentColor" stroke="none" />
		</>
	),
	bgImage: (
		<>
			<rect x="5" y="5" width="14" height="14" rx="2" />
			<path d="M5 16l4-4 3 3 2-2 5 5" />
			<circle cx="14.5" cy="9.5" r="1.2" />
		</>
	),
	bgSlides: (
		<>
			<rect x="4" y="7" width="12" height="11" rx="1.5" />
			<path d="M8 4.5h10.5A1.5 1.5 0 0 1 20 6v9.5" />
		</>
	),
	bgVideo: (
		<>
			<rect x="4" y="7" width="11" height="10" rx="1.5" />
			<path d="M15 10.5l5-2.5v8l-5-2.5" />
		</>
	),
	linear: <path d="M6 18L18 6" />,
	radial: (
		<>
			<circle cx="12" cy="12" r="7" />
			<circle cx="12" cy="12" r="2.5" />
		</>
	),
	arrowUp: <path d="M12 19V5M7 10l5-5 5 5" />,
	arrowRight: <path d="M5 12h14M14 7l5 5-5 5" />,
	arrowDown: <path d="M12 5v14M7 14l5 5 5-5" />,
	arrowLeft: <path d="M19 12H5M10 7l-5 5 5 5" />,
	upload: <path d="M12 16V5M7 10l5-5 5 5M5 19h14" />,
	play: <path d="M9 7l8 5-8 5z" fill="currentColor" />,
	cursor: <path d="M7 4l10 7-4.5 1L15 18l-2 1-2.5-5.5L7 16z" />,
	dash: <path d="M8 12h8" />,
};

/**
 * One kit icon.
 *
 * @param {Object} props        Component props.
 * @param {string} props.name   Key in the set above.
 * @param {number} [props.size] Drawn size in px; 16 everywhere but the 12px lock.
 * @return {Element|null} The SVG.
 */
export function KitIcon( { name, size = 16 } ) {
	const body = PATHS[ name ];
	if ( ! body ) {
		return null;
	}

	return (
		<svg
			className={ `jb-kit-icon jb-kit-icon--${ name }` }
			width={ size }
			height={ size }
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={ 'lock' === name ? 2 : 1.7 }
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			{ body }
		</svg>
	);
}

export const KIT_ICON_NAMES = Object.keys( PATHS );

export default KitIcon;
