/**
 * Block icons, and the one thing that makes a JumpBlock recognizable at a glance.
 *
 * Our blocks read as a blue-to-green gradient in the inserter, the list view and the block card
 * while core's read as black. That is deliberate: a user building a page needs to know which
 * blocks are ours without reading a namespace, and the capability sets genuinely differ — ours
 * carry per-breakpoint values and token references that a core block does not.
 *
 * The gradient is a **fixed brand mark, not `color.primary` and not the admin scheme**. It
 * identifies the product, not the site: a user whose brand is orange should not find our blocks
 * turning orange in the admin, and an icon that changes color when the palette changes stops
 * being an identifier. This is the deliberate counterpart to ADR-032, which moved all *chrome*
 * onto the user's admin color — chrome adapts so it disappears, identity holds still so it can
 * be recognized. The two rules point opposite ways on purpose.
 *
 * ## Why the gradient is inlined per icon rather than defined once
 *
 * `fill: url(#id)` resolves against the *document* the node is in, and block icons render in two
 * of them — the admin document (inserter, list view, block card) and the editor's canvas iframe.
 * A single shared `<defs>` injected into one document paints nothing in the other. Each icon
 * therefore carries its own `<defs>` under an id unique to that icon, which makes it correct in
 * any document it lands in. Repeated renders of the *same* icon duplicate an id, which is
 * harmless: every copy of a given id defines the identical gradient, so whichever the browser
 * resolves first paints the same thing.
 *
 * Each `fill` names a solid color after the reference — `url(#x) #1f4ed8`. That is SVG's own
 * paint fallback, and it is what shows if the gradient ever fails to resolve. Without it an
 * unresolvable reference paints nothing and the icon vanishes rather than degrading.
 */

/**
 * The two stops. Blue is the brand color the icons have always used; green is the far end.
 *
 * Both live here alone, so the mark is retuned in one place rather than in nine SVGs.
 */
const BRAND = '#1f4ed8';
const BRAND_FAR = '#00e07a';

/**
 * Wrap an SVG path set as a gradient-filled block icon.
 *
 * The gradient runs corner to corner rather than left to right: on a 24px glyph made of separate
 * shapes, a horizontal ramp gives each shape a nearly flat color of its own and the icon reads as
 * two-tone. Diagonal keeps the transition visible within every shape.
 *
 * @param {string}  name Icon name, used to build the gradient's document-unique id.
 * @param {Element} src  Icon element, whose shapes are filled by the wrapper.
 * @return {{src: Element, foreground: string}} Block icon descriptor.
 */
export const branded = ( name, src ) => {
	const id = `jb-icon-gradient-${ name }`;

	return {
		src: (
			<svg
				viewBox="0 0 24 24"
				xmlns="http://www.w3.org/2000/svg"
				aria-hidden="true"
				focusable="false"
				fill={ `url(#${ id }) ${ BRAND }` }
			>
				<defs>
					<linearGradient id={ id } x1="0" y1="0" x2="1" y2="1">
						<stop offset="0%" stopColor={ BRAND } />
						<stop offset="100%" stopColor={ BRAND_FAR } />
					</linearGradient>
				</defs>
				{ src }
			</svg>
		),
		/*
		 * Kept as the flat color for anywhere the icon is rendered without its markup — a menu that
		 * takes only a color, or a context that strips `<defs>`. It no longer paints the glyph,
		 * because an explicit `fill` on the SVG outranks the inherited `currentColor` it sets.
		 */
		foreground: BRAND,
	};
};

/**
 * Timeline — three markers on a line (ADR-125).
 */
export const timelineIcon = branded(
	'timeline',
	<>
		<rect x="4.25" y="5" width="1.5" height="14" rx="0.75" opacity="0.55" />
		<circle cx="5" cy="5" r="2.6" />
		<circle cx="5" cy="12" r="2.6" />
		<circle cx="5" cy="19" r="2.6" />
		<rect x="10" y="4" width="10" height="2" rx="1" opacity="0.55" />
		<rect x="10" y="11" width="8" height="2" rx="1" opacity="0.55" />
		<rect x="10" y="18" width="9" height="2" rx="1" opacity="0.55" />
	</>,
);

export const chartIcon = branded(
	'chart',
	<>
		<rect x="4" y="19" width="16" height="1.5" rx="0.75" opacity="0.55" />
		<rect x="5" y="11" width="3" height="7" rx="0.75" />
		<rect x="10.5" y="6" width="3" height="12" rx="0.75" />
		<rect x="16" y="9" width="3" height="9" rx="0.75" opacity="0.55" />
	</>,
);

/**
 * A WordPress icon (`@wordpress/icons`) as a JumpBlocks block icon: its shapes inside the same
 * gradient wrapper, so every JumpBlock reads as ours in the inserter, list view and block card —
 * not only those with a drawing of their own (Michael, 2026-11-20).
 *
 * @param {string}  name Icon name, for the gradient's id.
 * @param {Element} icon The core icon element (an `<SVG>` with `<Path>` children).
 * @return {{src: Element, foreground: string}} Block icon descriptor.
 */
export const brandedCore = ( name, icon ) => branded( name, icon?.props?.children ?? icon );

export const containerIcon = branded(
	'container',
	<>
		<path d="M4 4h16v16H4V4Zm1.5 1.5v13h13v-13h-13Z" />
		<path d="M7.5 8h9v1.5h-9zM7.5 11.25h9v1.5h-9zM7.5 14.5h5.5V16H7.5z" />
	</>,
);

export const columnIcon = branded(
	'column',
	<>
		<rect x="4" y="6" width="6.4" height="12" rx="1" />
		<rect x="13.6" y="6" width="6.4" height="12" rx="1" />
	</>,
);

export const textIcon = branded(
	'text',
	<path d="M4 5h16v2.5h-6.75V19h-2.5V7.5H4V5Z" />,
);

export const buttonIcon = branded(
	'button',
	<>
		<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5v-7Zm2.5-1a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-13Z" />
		<path d="M8 11.25h8v1.5H8z" />
	</>,
);

/**
 * Button Group — three stacked pills against the Button+'s one.
 *
 * The cheapest fix in the Buttons review and the one that removes the most common "which block am I
 * on" question: Kadence's two button blocks share an icon *and* share the leading word, so the panel
 * header cannot tell them apart. Distinct silhouettes at 24px do what a name cannot.
 */
/**
 * Tabs+ — three tabs above a panel, the front one solid.
 *
 * The silhouette has to survive 24px next to Accordion+, which is the same mechanism underneath
 * (ADR-038) and would otherwise be easy to confuse with it. A row of tabs above a box says
 * "one of several, side by side"; a stack of chevrons says "one of several, stacked".
 */
export const tabsIcon = branded(
	'tabs',
	<>
		<path d="M4 8.5h16V20H4V8.5Zm1.5 1.5v8.5h13V10h-13Z" />
		<rect x="4" y="4.6" width="5.6" height="3.3" rx="0.8" />
		<rect x="10.5" y="5.5" width="4.6" height="2.4" rx="0.7" opacity="0.45" />
		<rect x="16" y="5.5" width="4" height="2.4" rx="0.7" opacity="0.45" />
	</>,
);

/**
 * Table+ — a frame with a filled header band, one rule and one divider.
 *
 * The header band is the part that carries the meaning: it is what separates this from the Container
 * icon, which is also a rectangle with lines in it.
 */
export const tableIcon = branded(
	'table',
	<>
		<path d="M4 4h16v16H4V4Zm1.5 1.5v13h13v-13h-13Z" />
		<rect x="5.5" y="5.5" width="13" height="2.9" />
		<rect x="5.5" y="12.2" width="13" height="1.1" opacity="0.55" />
		<rect x="11.45" y="8.4" width="1.1" height="10.1" opacity="0.55" />
	</>,
);

/**
 * Posts — a card with an image band and two lines of text, repeated.
 *
 * The repetition is the subject: the block is a *loop*, and one card drawn alone would be an
 * excerpt block. Two cards is the fewest that reads as "many".
 */
export const postsIcon = branded(
	'posts',
	<>
		<rect x="3" y="4" width="8" height="6" rx="1" />
		<rect x="3" y="11.4" width="8" height="1.5" opacity="0.55" />
		<rect x="3" y="14" width="5.6" height="1.2" opacity="0.55" />
		<rect x="13" y="4" width="8" height="6" rx="1" opacity="0.75" />
		<rect x="13" y="11.4" width="8" height="1.5" opacity="0.55" />
		<rect x="13" y="14" width="5.6" height="1.2" opacity="0.55" />
	</>,
);

/**
 * Gallery — a grid of four tiles, one of them lifted.
 *
 * Four rather than nine, because the subject is "a set laid out in a grid" and four is the fewest
 * that reads as a grid rather than as a row. The lifted tile is the lightbox: the one thing this
 * block does that a row of images does not.
 */
export const galleryIcon = branded(
	'gallery',
	<>
		<rect x="3" y="3" width="8" height="8" rx="1.2" opacity="0.55" />
		<rect x="3" y="13" width="8" height="8" rx="1.2" opacity="0.55" />
		<rect x="13" y="13" width="8" height="8" rx="1.2" opacity="0.55" />
		<rect x="12.4" y="2.4" width="9.2" height="9.2" rx="1.6" />
	</>,
);

/**
 * Icon — a rounded square with a mark centered in it.
 *
 * The frame is the subject, not the mark. Every other block that carries an icon draws the icon
 * itself; what this block adds is the box around one — its own size, padding, background and
 * border. A bare glyph here would look like the icon *picker*, which is a control and not a block.
 */
export const iconBlockIcon = branded(
	'icon',
	<>
		<rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
		<path d="M12 8.2l1.35 2.73 3.02.44-2.18 2.13.51 3-2.7-1.42-2.7 1.42.51-3-2.18-2.13 3.02-.44z" />
	</>,
);

/**
 * Stat+ (ADR-112) — a ring three-quarters full around a number, which is the block at a glance.
 */
export const statIcon = branded(
	'stat',
	<>
		<circle cx="12" cy="12" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.32" />
		<path d="M12 3.75A8.25 8.25 0 1 1 3.75 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
		<rect x="9" y="9.25" width="1.5" height="5.5" rx="0.6" />
		<rect x="12" y="9.25" width="3" height="5.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
	</>,
);

/**
 * Divider+ — a rule with air above and below it, which is what the block is.
 */
export const dividerIcon = branded(
	'divider',
	<>
		<rect x="4" y="11.25" width="16" height="1.5" rx="0.75" />
		<rect x="7" y="5.5" width="10" height="1.2" rx="0.6" opacity="0.45" />
		<rect x="7" y="17.3" width="10" height="1.2" rx="0.6" opacity="0.45" />
	</>,
);

export const mapIcon = branded(
	'map',
	<>
		{ /* A folded map: three panels with a pin standing on the middle one. */ }
		<path d="M9 4 3.6 5.8A1 1 0 0 0 3 6.7v12a.6.6 0 0 0 .8.6L9 17.6l6 1.9 5.4-1.8a1 1 0 0 0 .6-.9v-12a.6.6 0 0 0-.8-.6L15 5.9 9 4Zm-.75 1.9v10.2l-3.75 1.3V7.2l3.75-1.3Zm7.5 12.2-3.75-1.2V6.7l3.75 1.2v10.2Zm5.25-1.3-3.75 1.3V7.9l3.75-1.3v10.2Z" opacity="0.45" />
		<path d="M12 8.25a2.6 2.6 0 0 0-2.6 2.6c0 1.95 2.6 4.9 2.6 4.9s2.6-2.95 2.6-4.9A2.6 2.6 0 0 0 12 8.25Zm0 3.6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
	</>,
);

export const modalIcon = branded(
	'modal',
	<>
		{ /* A panel lifted off a dimmed page behind it. */ }
		<path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h15A1.5 1.5 0 0 1 21 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-13Z" opacity="0.32" />
		<path d="M6 8.5A1.5 1.5 0 0 1 7.5 7h9A1.5 1.5 0 0 1 18 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 15.5v-7Zm1.5 0v7h9v-7h-9Z" />
		<path d="M9 10.5h4.5V12H9zM9 13h3v1.5H9z" />
	</>,
);

export const buttonGroupIcon = branded(
	'button-group',
	<>
		<rect x="4" y="4.75" width="16" height="4" rx="2" />
		<rect x="4" y="10" width="16" height="4" rx="2" />
		<rect x="4" y="15.25" width="16" height="4" rx="2" />
	</>,
);

/**
 * The highlight format's toolbar icon.
 */
export const highlightIcon = (
	<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
		<path d="M14.8 3.5 7.4 10.9l-1 3.9 3.9-1 7.4-7.4-2.9-2.9Zm0 2.1 0.8 0.8-6.1 6.1-1.1 0.3 0.3-1.1 6.1-6.1Z" />
		<path d="M4 18.5h16V21H4z" />
	</svg>
);

/**
 * The Jumpstarter mark, for the inserter's JumpBlocks collection (Michael, 2026-11-23: "can we use
 * the Jumpstarter infinity icon?"). From jumpstarterlabs-site `assets/logo/mark.svg`, its own
 * gradients kept and their ids prefixed so they cannot meet another SVG's on the page. Not
 * `branded()`: the mark carries its own colors.
 */
export const jumpstarterMark = (
	<svg xmlns="http://www.w3.org/2000/svg" viewBox="55 45 225 265" aria-hidden="true" focusable="false">
		<defs>
			<radialGradient id="jb-js-radial-gradient" cx="168.799" cy="165.338" fx="168.799" fy="165.338" r="104.895" gradientUnits="userSpaceOnUse">
				<stop offset="0" stopColor="#ebf0f5" />
				<stop offset=".168" stopColor="#dae3eb" />
				<stop offset=".434" stopColor="#c8d4e0" />
				<stop offset=".708" stopColor="#bccad9" />
				<stop offset="1" stopColor="#b9c8d7" />
			</radialGradient>
			<linearGradient id="jb-js-linear-gradient" x1="111.277" y1="270.792" x2="213.36" y2="83.039" gradientUnits="userSpaceOnUse">
				<stop offset="0" stopColor="#43c4ee" />
				<stop offset=".92" stopColor="#005b97" />
			</linearGradient>
			<linearGradient id="jb-js-linear-gradient-2" x1="130.76" y1="277.456" x2="105.351" y2="208.564" gradientUnits="userSpaceOnUse">
				<stop offset=".258" stopColor="#005b97" />
				<stop offset=".433" stopColor="#0464a0" />
				<stop offset=".722" stopColor="#107db9" />
				<stop offset="1" stopColor="#1e9cd7" />
			</linearGradient>
			<linearGradient id="jb-js-linear-gradient-3" x1="187.708" y1="90.453" x2="258.986" y2="90.453" gradientUnits="userSpaceOnUse">
				<stop offset="0" stopColor="#ebf0f5" />
				<stop offset=".332" stopColor="#e7edf3" />
				<stop offset=".582" stopColor="#dee5ed" />
				<stop offset=".804" stopColor="#ced9e3" />
				<stop offset="1" stopColor="#b9c8d7" />
			</linearGradient>
		</defs>
		<path d="M81.641,248.653c15.093,21.356,68.591,43.888,68.591-3.455v-58.045s-8.723,1.751-23.972,5.015C98.353,198.143,63.584,223.122,81.641,248.653ZM85.396,253.788c-20.9-25.279-21.38-60.636-3.6-80.001,17.793-19.364,68.484-26.563,68.484-26.563v-41.992s-.42-26.683,22.172-41.128c2.471-1.584,5.219-3.012,8.17-4.26,4.463-1.883,9.43-3.359,14.661-4.307-1.931,1.284-3.647,3.06-4.523,5.135-1.307,3.096-3.191,9.119-3.191,13.966,0,13.809.192,65.232.192,65.232,0,0,8.818-1.692,24.019-5.615,27.631-7.127,61.513-37.421,40.805-60.841-.276-.324-.732-.936-1.452-1.764.516.516,1.02,1.056,1.524,1.608,27.259,30.066,14.841,69.971-2.964,84.344-17.36,14.038-61.812,20.732-61.812,20.732l.084,42.461s.948,33.077-26.527,47.079C133.951,281.887,102.745,274.784,85.396,253.788Z" fill="url(#jb-js-radial-gradient)" />
		<path d="M172.012,64.08c14.518-9.899,28.243-10.678,28.243-10.678-6.023,1.211-12.55,6.802-12.55,25.159,0,11.998.264,142.186.264,142.186,0,0,1.608,32.394-26.827,47.559-13.569,7.246-40.432,13.101-65.148-4.439.624.191,14.77,4.691,27.067.887,14.074-4.355,26.935-18.08,26.935-38.309,0-20.672-.156-121.237-.156-121.237C149.84,105.208,150.068,79.041,172.012,64.08Z" fill="url(#jb-js-linear-gradient)" />
		<path d="M117.678,194.53s-27.469,21.301-7.913,43.225c9.31,10.437,24.903,7.545,32.65,1.66,7.545-5.732,7.565-17.661,7.594-17.661v5.118c0,31.22-34.091,53.249-55.935,35.595-11.631-9.401-17.59-19.062-17.59-28.438,0-8.678,4.618-19.106,19.051-28.826C105.31,198.62,117.678,194.53,117.678,194.53Z" fill="url(#jb-js-linear-gradient-2)" />
		<path d="M252.616,106.951c8.58-12.49,8.839-24.277-1.346-35.21-11.091-11.905-27.101-18.833-43.759-18.833-2.637,0-4.721.076-7.254.498-5.463.91-12.549,6.186-12.549,25.155,0,18.579.022,32,.022,32,1.945-23.492,29.163-30.214,40.993-18.612,7.318,7.175,10.199,25.59-1.129,36.048C227.594,127.997,243.581,120.104,252.616,106.951Z" fill="url(#jb-js-linear-gradient-3)" />
	</svg>
);
