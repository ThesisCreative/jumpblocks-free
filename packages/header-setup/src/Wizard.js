/**
 * Header Setup: the wizard. ADR-129 §5; behavior brief §4–6; approved prototype (Main.dc.html).
 *
 * One component for every place it opens. The shell around it decides what Create does and what
 * Done says (tier 1 fills the Header block it was opened from; tiers 2 and 3 make a new header and
 * set the old one aside), so those are props. Everything between, the steps, the questions, their
 * defaults and the preview, is here once.
 *
 * Steps: Start · Layout · Buttons and menus · (Mega menus, JumpBlocks Pro) · Mobile and behavior ·
 * (Conditional headers, Jumpstarter Pro) · Review, then the shell's Done. Every question has a
 * default, so Next all the way through builds a good header.
 *
 * ## Accessibility
 *
 * The step indicator marks the current step with `aria-current="step"`; a live region announces
 * "Step 2 of 6: Layout"; focus moves to the step's heading on every step change. Every control is
 * labeled, and the segmented ones take arrow keys (the library's Track).
 *
 * Wording: "menu button" and "menu panel", never "drawer", "collapse", "tray" or "extras".
 */

import { useEffect, useId, useMemo, useRef, useState, createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { Gallery } from './Gallery.js';
import { Preview } from './Preview.js';
import { SIZES } from './rules.js';
import { DEFAULTS, PRESETS, defaultSecond, mainLabels, merge, pageRows, presetRecipe, secondLabels, withMenu, withPages } from './state.js';
import './style.css';

const { Row, Track, Switch, Dropdown, Field, UnitField, PageChecklist, ProTeaser, CollapsibleGroup, PictureTiles, Tip } = UI;

const AUTO_PHONE = __( 'Preview switched to Phone, because these questions are about phones and tablets.', 'jumpblocks' );
const SECOND_BLOCKED = __( 'Choose at least one page for the second menu, or turn it off.', 'jumpblocks' );

const LABELS = {
	topRow: { none: __( 'None', 'jumpblocks' ), 'contact-strip': __( 'Contact strip', 'jumpblocks' ), announcement: __( 'Announcement', 'jumpblocks' ), 'contact-social': __( 'Contact + social', 'jumpblocks' ) },
	// Short, so they never overlap (bug 4); the help under the tiles says what each does.
	logoPosition: { start: __( 'Left', 'jumpblocks' ), center: __( 'Center', 'jumpblocks' ), split: __( 'Split', 'jumpblocks' ), stacked: __( 'Stacked', 'jumpblocks' ) },
	// Menu position (Michael 2026-12-10): only the menu moves; the button always sits at the right.
	menuAlignment: { 'beside-logo': __( 'Left', 'jumpblocks' ), center: __( 'Center', 'jumpblocks' ), end: __( 'Right', 'jumpblocks' ) },
	onPhone: { hide: __( 'Hides', 'jumpblocks' ), 'top-bar': __( 'Stays in the top bar', 'jumpblocks' ), 'menu-panel': __( 'Moves into the menu panel, pinned at the bottom', 'jumpblocks' ) },
	// The menu button's side (2026-11-24). Automatic: left on desktop and right on smaller screens for a
	// centered or split logo with a button (the button holds the right side), the header's own side
	// otherwise.
	menuButtonSide: { auto: __( 'Automatic', 'jumpblocks' ), 'start-desktop': __( 'Left on desktop, right on tablet and phone', 'jumpblocks' ), start: __( 'Always left', 'jumpblocks' ), end: __( 'Always right', 'jumpblocks' ) },
	menuFolds: { 'out-of-room': __( 'When it runs out of room', 'jumpblocks' ), 'tablet-and-phone': __( 'On tablets and phones', 'jumpblocks' ), phone: __( 'On phones only', 'jumpblocks' ), always: __( 'Always', 'jumpblocks' ) },
	sticky: { off: __( 'No', 'jumpblocks' ), on: __( 'Yes', 'jumpblocks' ), 'scroll-up': __( 'Only when scrolling up', 'jumpblocks' ) },
	// The Colors group (2026-12-05): the site's own brand colors, never a free picker.
	colorsHeader: { light: __( 'Light', 'jumpblocks' ), dark: __( 'Dark', 'jumpblocks' ), brand: __( 'Brand', 'jumpblocks' ) },
	colorsTopRow: { dark: __( 'Dark', 'jumpblocks' ), brand: __( 'Brand', 'jumpblocks' ), accent: __( 'Accent', 'jumpblocks' ) },
	colorsEdge: { none: __( 'None', 'jumpblocks' ), line: __( 'Thin line', 'jumpblocks' ), shadow: __( 'Shadow', 'jumpblocks' ) },
	colorsButton: { primary: __( 'Primary', 'jumpblocks' ), secondary: __( 'Secondary', 'jumpblocks' ) },
	// Header search (2026-12-05): core's Search block in eight looks. The old Jumpstarter theme's
	// "replace" and "full" are Takes over the bar and Full screen.
	search: {
		none: __( 'None', 'jumpblocks' ),
		icon: __( 'Icon that expands', 'jumpblocks' ),
		box: __( 'Box in the bar', 'jumpblocks' ),
		'top-row': __( 'In the row above', 'jumpblocks' ),
		'shop-row': __( 'Wide box beside the logo (shop row)', 'jumpblocks' ),
		takeover: __( 'Icon that takes over the bar', 'jumpblocks' ),
		full: __( 'Icon that opens full screen', 'jumpblocks' ),
		dropdown: __( 'Icon that opens a dropdown', 'jumpblocks' ),
	},
	searchHelp: {
		none: __( 'No search in the header.', 'jumpblocks' ),
		icon: __( 'A magnifier; the field slides open beside it. Takes the least room.', 'jumpblocks' ),
		box: __( 'The field is always there. Takes about 220px from the menu.', 'jumpblocks' ),
		'top-row': __( 'A small field in the row above, beside the login or the social icons.', 'jumpblocks' ),
		'shop-row': __( 'A wide field between the logo and the button, with the menu on a row below. For shops and big sites.', 'jumpblocks' ),
		takeover: __( 'A magnifier; the field opens across the whole bar. Escape closes it.', 'jumpblocks' ),
		full: __( 'A magnifier; search opens over the whole screen. Escape closes it.', 'jumpblocks' ),
		dropdown: __( 'A magnifier; the field opens in a panel under it, like the menu’s dropdowns.', 'jumpblocks' ),
	},
	colorsStuck: { same: __( 'Same look', 'jumpblocks' ), shadow: __( 'Add a shadow', 'jumpblocks' ), light: __( 'Switch to light', 'jumpblocks' ), dark: __( 'Switch to dark', 'jumpblocks' ) },
	mega: {
		plain: __( 'Plain dropdown', 'jumpblocks' ),
		'link-columns': __( 'Link columns', 'jumpblocks' ),
		cards: __( 'Cards + offer', 'jumpblocks' ),
		'featured-image': __( 'Featured image', 'jumpblocks' ),
		'icon-list': __( 'Icon list', 'jumpblocks' ),
		'category-tabs': __( 'Category tabs', 'jumpblocks' ),
	},
	cond: { same: __( 'Same header', 'jumpblocks' ), transparent: __( 'Transparent, over the first section', 'jumpblocks' ), minimal: __( 'Minimal: logo and button only', 'jumpblocks' ) },
};
/*
 * Open question 5, decided (Michael, 2026-11-22): Home page and Blog posts. No "Landing pages":
 * Jumpstarter's Landing Page template has no header at all (ADR-085), so a rule giving it one would
 * never show.
 */
const COND_TYPES = [
	[ 'home', __( 'Home page', 'jumpblocks' ) ],
	[ 'posts', __( 'Blog posts', 'jumpblocks' ) ],
];

// A Conditional headers answer, as the generator's variant.
const VARIANT = { same: 'default', transparent: 'transparent', minimal: 'minimal' };

// Rows above the bar that carry contact details, hidden on phones.
const CONTACT_ROWS = [ 'contact-strip', 'contact-social' ];
// Past this many characters the button label starts taking room from the menu.
const LONG_LABEL = 22;

// One line under the Mega menus tiles: what the picked layout is (design handoff, 2026-12-04).
// A link with no layout picked (with Pro, the start): no dropdown at all (Michael, 2026-12-04).
const NO_DROPDOWN = __( 'No dropdown', 'jumpblocks' );

// The Mega menus step with every row closed (a name no link can have).
const CLOSED = '\u0000closed';

const MEGA_DESC = {
	plain: __( 'A simple list under the link. No mega menu.', 'jumpblocks' ),
	'link-columns': __( 'Grouped links in four columns, with a footer line for a call to action.', 'jumpblocks' ),
	cards: __( 'Six cards with icons and descriptions, plus an offer panel with a button.', 'jumpblocks' ),
	'featured-image': __( 'A large feature image (a guide, a story) beside described links.', 'jumpblocks' ),
	'icon-list': __( 'A compact panel anchored to the link: icons, titles and one-line descriptions.', 'jumpblocks' ),
	'category-tabs': __( 'Categories down the left; each shows its own links, with a promo card on the right.', 'jumpblocks' ),
};

const options = ( map ) => Object.entries( map ).map( ( [ value, label ] ) => ( { value, label } ) );

/**
 * The Colors group in a few words: the header's colors, then whatever differs from plain.
 *
 * @param {Object} recipe        Recipe.
 * @param {Object} recipe.colors The Colors answers.
 * @param {string} recipe.topRow The row above the header.
 * @return {string} E.g. "Dark · row above Brand · shadow".
 */
const colorsText = ( { colors, topRow } ) =>
	[
		LABELS.colorsHeader[ colors.header ],
		'none' !== topRow && 'dark' !== colors.topRow && sprintf( /* translators: %s: Dark, Brand or Accent. */ __( 'row above %s', 'jumpblocks' ), LABELS.colorsTopRow[ colors.topRow ].toLowerCase() ),
		'line' !== colors.edge && LABELS.colorsEdge[ colors.edge ].toLowerCase(),
	]
		.filter( Boolean )
		.join( ' · ' );

/*
 * Picture tiles' header sketches (SPEC.md, "Picture tiles"): `[ left %, top px, width %, height px, bar ]`,
 * in a 36px box. Decorative; the tile's label names the choice.
 */
const sk = ( parts ) =>
	parts.map( ( [ left, top, width, height, bar ] ) => (
		// `bar`: true for the dark part; a string names another tone (`is-box`, `is-soft`, `is-faint`).
		<span key={ `${ left }-${ top }-${ width }` } className={ `js-sk${ true === bar ? ' is-bar' : '' }${ 'string' === typeof bar ? ` ${ bar }` : '' }` } style={ { left: `${ left }%`, top, width: `${ width }%`, height } } />
	) );
// The mega layouts' sketches, from the prototype's MEGA_ART (44px tall there, 36px here).
const MEGA_BAR = [ [ 0, 0, 100, 7, 'is-soft' ], [ 4, 2, 12, 3, true ] ];
const SKETCH_MEGA = {
	plain: sk( [ ...MEGA_BAR, [ 30, 7, 30, 26, 'is-box' ], [ 35, 12, 18, 3 ], [ 35, 18, 14, 3, 'is-faint' ], [ 35, 24, 16, 3, 'is-faint' ] ] ),
	'link-columns': sk( [ ...MEGA_BAR, ...[ 0, 1, 2, 3 ].flatMap( ( i ) => [ [ 5 + ( i * 24 ), 12, 10, 3 ], [ 5 + ( i * 24 ), 18, 16, 3, 'is-faint' ], [ 5 + ( i * 24 ), 23, 13, 3, 'is-faint' ] ] ), [ 0, 29, 100, 7, 'is-soft' ] ] ),
	cards: sk( [
		...MEGA_BAR,
		...[ 0, 1, 2 ].flatMap( ( i ) => [ 0, 1 ].flatMap( ( j ) => [ [ 4 + ( i * 20 ), 11 + ( j * 12 ), 17, 9, 'is-box' ], [ 6 + ( i * 20 ), 13 + ( j * 12 ), 4, 4 ] ] ) ),
		[ 66, 11, 30, 21, true ],
	] ),
	'featured-image': sk( [ ...MEGA_BAR, [ 4, 11, 34, 21, true ], ...[ 0, 1, 2 ].flatMap( ( i ) => [ [ 44, 12 + ( i * 7 ), 20, 3, i ? 'is-faint' : undefined ], [ 70, 12 + ( i * 7 ), 20, 3, 'is-faint' ] ] ) ] ),
	'icon-list': sk( [ ...MEGA_BAR, [ 18, 7, 52, 27, 'is-box' ], ...[ 0, 1 ].flatMap( ( i ) => [ 0, 1 ].flatMap( ( j ) => [ [ 22 + ( i * 24 ), 11 + ( j * 10 ), 5, 5 ], [ 29 + ( i * 24 ), 12 + ( j * 10 ), 13, 3, 'is-faint' ] ] ) ) ] ),
	'category-tabs': sk( [
		...MEGA_BAR,
		[ 4, 11, 24, 6, 'is-soft' ],
		[ 4, 11, 1.5, 6 ],
		[ 7, 19, 16, 3, 'is-faint' ],
		[ 7, 25, 14, 3, 'is-faint' ],
		...[ 0, 1 ].flatMap( ( i ) => [ [ 34 + ( i * 18 ), 12, 14, 3 ], [ 34 + ( i * 18 ), 17, 12, 3, 'is-faint' ], [ 34 + ( i * 18 ), 23, 14, 3, 'is-faint' ] ] ),
		[ 74, 11, 22, 21, 'is-soft' ],
		[ 74, 11, 22, 7, true ],
	] ),
};
const SKETCH = {
	topRow: {
		none: sk( [ [ 6, 13, 16, 10 ], [ 44, 17, 48, 3 ] ] ),
		'contact-strip': sk( [ [ 0, 0, 100, 9, true ], [ 6, 18, 16, 10 ], [ 44, 22, 48, 3 ] ] ),
		announcement: sk( [ [ 0, 0, 100, 9, true ], [ 6, 18, 16, 10 ], [ 44, 22, 48, 3 ] ] ),
		'contact-social': sk( [ [ 0, 0, 100, 9, true ], [ 6, 18, 16, 10 ], [ 44, 22, 48, 3 ] ] ),
	},
	logoPosition: {
		start: sk( [ [ 6, 13, 16, 10 ], [ 50, 17, 44, 3 ] ] ),
		center: sk( [ [ 42, 13, 16, 10 ], [ 6, 17, 30, 3 ] ] ),
		split: sk( [ [ 6, 17, 30, 3 ], [ 42, 13, 16, 10 ], [ 64, 17, 30, 3 ] ] ),
		stacked: sk( [ [ 42, 5, 16, 10 ], [ 24, 25, 52, 3 ] ] ),
	},
	menuAlignment: {
		'beside-logo': sk( [ [ 6, 13, 16, 10 ], [ 28, 17, 36, 3 ] ] ),
		center: sk( [ [ 6, 13, 16, 10 ], [ 34, 17, 32, 3 ] ] ),
		end: sk( [ [ 6, 13, 16, 10 ], [ 58, 17, 36, 3 ] ] ),
	},
};
const tiles = ( key ) => Object.entries( LABELS[ key ] ).map( ( [ value, label ] ) => ( { value, label, sketch: SKETCH[ key ][ value ] } ) );

/**
 * The Mega menus step's top-level links (Michael, 2026-12-04): the open link's row holds its layout
 * tiles, so the choice sits under the link it changes and is drawn once. The first row opens on
 * arrival (the preview shows its menu); clicking the open row closes it, so all can be closed. Closed
 * rows are one line with their layout. Up and Down move between rows
 * and open the one they land on.
 *
 * @param {Object}   props          Props.
 * @param {Array}    props.links    `{ key, name, type }`: the link and its mega menu type.
 * @param {string}   props.value    The open link's key.
 * @param {Function} props.onChange `( key ) => void`.
 * @param {Function} props.onClose  Closes the open row, leaving none open.
 * @param {Function} props.onClear  `( key ) => void`: the link back to no layout, so no dropdown.
 * @param {Element}  props.children What the open row holds: its tiles.
 * @return {Element} The list.
 */
function MegaLinks( { links, value, onChange, onClose, onClear, children } ) {
	const ref = useRef();
	const base = useId();
	const move = ( event, at ) => {
		const by = { ArrowDown: 1, ArrowUp: -1 }[ event.key ];
		if ( ! by ) {
			return;
		}
		event.preventDefault();
		const next = links[ ( at + by + links.length ) % links.length ];
		onChange( next.key );
		ref.current?.querySelector( `[data-key="${ CSS.escape( next.key ) }"]` )?.focus();
	};
	return (
		<div className="jb-hs-megalinks">
			<p className="js-tiles__legend" id={ `${ base }-label` }>
				{ __( 'Top-level links', 'jumpblocks' ) }
			</p>
			<div className="jb-hs-megalinks__list" role="group" aria-labelledby={ `${ base }-label` } ref={ ref }>
				{ links.map( ( link, at ) => {
					const open = link.key === value;
					return (
						<div key={ link.key } className={ `jb-hs-megalinks__item${ open ? ' is-open' : '' }` }>
							<div className="jb-hs-megalinks__head">
								<button
									type="button"
									aria-expanded={ open }
									aria-controls={ open ? `${ base }-body` : undefined }
									data-key={ link.key }
									className="jb-hs-megalinks__row"
									onClick={ () => ( open ? onClose() : onChange( link.key ) ) }
									onKeyDown={ ( event ) => move( event, at ) }
								>
									<span className="jb-hs-megalinks__name">{ link.name }</span>
									<span className={ `jb-hs-megalinks__summary${ link.type ? '' : ' is-none' }` }>{ LABELS.mega[ link.type ] ?? NO_DROPDOWN }</span>
									<svg className="jb-hs-megalinks__chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
										<path d="M6 9l6 6 6-6" />
									</svg>
								</button>
								<UI.ResetSlot shown={ !! link.type } onReset={ () => onClear( link.key ) } label={ sprintf( /* translators: %s: a menu link. */ __( '%s dropdown', 'jumpblocks' ), link.name ) } />
							</div>
							{ open && (
								<div className="jb-hs-megalinks__body" id={ `${ base }-body` }>
									{ children }
								</div>
							) }
						</div>
					);
				} ) }
			</div>
		</div>
	);
}

/**
 * A value at a dotted path.
 *
 * @param {Object} obj  Object.
 * @param {string} path `a.b.c`.
 * @return {*} The value.
 */
const valueAt = ( obj, path ) => path.split( '.' ).reduce( ( o, k ) => o?.[ k ], obj );

/**
 * Where the menu links come from, in words (the Layout group's summary and Review).
 *
 * @param {Object} recipe The recipe.
 * @param {Array}  links  The main menu's words.
 * @param {Array}  menus  Saved menus.
 * @return {string} The words.
 */
const linksText = ( recipe, links, menus ) => {
	if ( 'menu' === recipe.mainMenu.source ) {
		return sprintf( /* translators: %s: a menu name. */ __( 'WordPress menu “%s”', 'jumpblocks' ), menus.find( ( m ) => m.id === recipe.mainMenu.menuId )?.title ?? '' );
	}
	if ( 'pages' === recipe.mainMenu.source ) {
		return links.length ? sprintf( /* translators: 1: count, 2: the names. */ __( '%1$d: %2$s', 'jumpblocks' ), links.length, links.join( ', ' ) ) : __( 'No pages ticked', 'jumpblocks' );
	}
	return __( 'Start empty', 'jumpblocks' );
};

/**
 * The menu panel, in words.
 *
 * @param {Object} panel `recipe.menuPanel`.
 * @return {string} The words.
 */
const panelText = ( panel ) =>
	[
		'full-screen' === panel.kind
			? __( 'Full screen', 'jumpblocks' )
			: sprintf( /* translators: 1: Left or Right, 2: a width. */ __( '%1$s side panel, %2$s', 'jumpblocks' ), 'right' === panel.side ? __( 'Right', 'jumpblocks' ) : __( 'Left', 'jumpblocks' ), panel.width.value + panel.width.unit ),
		panel.coversHeader ? __( 'covers the header', 'jumpblocks' ) : __( 'below the header', 'jumpblocks' ),
		'dim' === panel.backdrop ? __( 'dims the page', 'jumpblocks' ) : __( 'blurs the page', 'jumpblocks' ),
		'light' !== panel.background && sprintf( /* translators: %s: Dark or Brand. */ __( '%s background', 'jumpblocks' ), LABELS.colorsHeader[ panel.background ] ),
	]
		.filter( Boolean )
		.join( ', ' );

/**
 * What else is in the menu panel, in words.
 *
 * @param {Object} recipe The recipe.
 * @return {string} The words.
 */
const alsoText = ( recipe ) =>
	[ recipe.panelContent.hasContactDetails && __( 'Contact details', 'jumpblocks' ), recipe.panelContent.hasSocialIcons && __( 'Social icons', 'jumpblocks' ) ].filter( Boolean ).join( ', ' ) || __( 'Nothing', 'jumpblocks' );

/**
 * Site setup (`keep`): Start asks Keep it or Adjust it, and `keep.preview` (the real homepage) shows
 * while Keep is chosen. A shell with its own footer (site setup) draws the buttons there through
 * `renderFooter`.
 *
 * @param {Object}   props                Props.
 * @param {string}   props.surface        `page` (Header tab), `setup` (site setup) or `editor` (block editor).
 * @param {Array}    props.sitePages      `{ id, title, slug, parent }`, published pages.
 * @param {Array}    [props.menus]        `{ id, title, labels }`, saved WordPress menus.
 * @param {Object}   [props.pro]          `{ mega, conditional }`: which Pro steps are live.
 * @param {Object}   [props.urls]         `{ jumpblocksPro, jumpstarterPro, addPage, editHeader }`.
 * @param {Object}   [props.initial]      A recipe to start from (a starter's header).
 * @param {string}   [props.existing]     The active header's name, when Create will set it aside.
 * @param {string}   [props.notice]       What Create will do, said on Review instead of the set-aside line.
 * @param {Function} props.onCreate       `( recipe ) => Promise<*>`; resolves with what Done shows.
 * @param {Function} props.renderDone     `( result, { runAgain } ) => Element`.
 * @param {Function} [props.onExit]       Leave the wizard (Back on Start).
 * @param {string}   [props.exitLabel]    Its words.
 * @param {Object}   [props.keep]         Site setup only: the site's header now, `{ name, fromStarter, preview }`.
 * @param {Function} [props.onKeep]       Continue with Keep chosen.
 * @param {Function} [props.renderFooter] `( { back, backLabel, status, primary } ) => Element`.
 * @param {Element}  [props.reviewExtra]  More for Review, under what Create will do (tier 1's "Save the current header").
 * @param {Element}  [props.stageSwitch]  Site setup's Header | Footer tabs, above the step bar.
 * @return {Element} The wizard.
 */
export function Wizard( { surface = 'page', sitePages = [], menus = [], pro = {}, urls = {}, initial, existing, notice, onCreate, renderDone, onExit, exitLabel, keep, onKeep, renderFooter, reviewExtra, stageSwitch } ) {
	const id = useId();
	const editor = 'editor' === surface;
	const setup = 'setup' === surface;
	const keeping = setup && !! keep;
	const noPages = 0 === sitePages.length;

	// Site setup: keep the header the site has, or adjust it starting from…
	const [ choice, setChoice ] = useState( 'keep' );
	const [ from, setFrom ] = useState( () => {
		if ( initial ) {
			return 'starter';
		}
		// TODO(header-setup): starter pre-fill. Until each starter.json carries its header's answers,
		// Adjust starts from the preset the starter is named after, else the first.
		const name = ( keep?.name ?? '' ).toLowerCase();
		return PRESETS.find( ( p ) => 'scratch' !== p.id && name.includes( p.name.toLowerCase() ) )?.id ?? PRESETS[ 0 ].id;
	} );

	// The recipe, and the two page lists it is edited through.
	const dress = useMemo(
		() => ( recipe ) => {
			const rows = pageRows( sitePages, recipe );
			const second = recipe.secondMenu.items.length ? recipe.secondMenu.items.map( ( item ) => item.pageId ).filter( Boolean ) : defaultSecond( sitePages );
			return {
				...withPages( recipe, rows ),
				secondMenu: { ...recipe.secondMenu, items: second.map( ( pageId ) => ( { pageId } ) ) },
				button: { ...recipe.button, pageId: recipe.button.pageId || sitePages.find( ( page ) => 'contact' === page.slug )?.id || 0 },
			};
		},
		[ sitePages ],
	);
	const [ answers, setRecipe ] = useState( () => {
		if ( initial ) {
			return dress( merge( DEFAULTS, initial ) );
		}
		return dress( presetRecipe( keeping ? from : 'scratch' ) );
	} );
	// Worked out on every render, so the preview, Review and Create all use the menu that is shown.
	const recipe = withMenu( answers, menus );
	// The second menu on with no page ticked: nothing past Buttons and menus until one is (bug 6, SPEC.md).
	const secondBlocked = recipe.secondMenu.isShown && ! noPages && 0 === recipe.secondMenu.items.length;
	const [ rows, setRows ] = useState( () => pageRows( sitePages, recipe ) );
	const set = ( patch ) => setRecipe( ( was ) => merge( was, patch ) );

	// A preset fills every answer; the pages ticked so far stay as they are.
	const applyPreset = ( next ) =>
		setRecipe( withPages( { ...next, secondMenu: recipe.secondMenu.items.length ? { ...next.secondMenu, items: recipe.secondMenu.items } : next.secondMenu }, rows ) );

	const steps = [
		{ key: 'start', label: __( 'Start', 'jumpblocks' ) },
		{ key: 'layout', label: __( 'Layout and style', 'jumpblocks' ) },
		{ key: 'buttons', label: __( 'Buttons and menus', 'jumpblocks' ) },
		pro.mega && { key: 'mega', label: __( 'Mega menus', 'jumpblocks' ), pro: true },
		{ key: 'mobile', label: __( 'Mobile and behavior', 'jumpblocks' ) },
		pro.conditional && ! editor && { key: 'conditional', label: __( 'Conditional headers', 'jumpblocks' ), pro: true },
		{ key: 'review', label: __( 'Review', 'jumpblocks' ) },
	].filter( Boolean );

	const [ step, setStep ] = useState( 'start' );
	const [ done, setDone ] = useState( null );
	const [ creating, setCreating ] = useState( false );
	const [ createError, setCreateError ] = useState( '' );
	const index = steps.findIndex( ( s ) => s.key === step );
	const heading = useRef();
	const [ announce, setAnnounce ] = useState( '' );

	// The preview's size, and the size it was before a phone question switched it.
	const [ size, setSizeState ] = useState( 'desktop' );
	const [ saved, setSaved ] = useState( null );
	const [ autoNote, setAutoNote ] = useState( '' );
	const setSize = ( next ) => {
		setSizeState( next );
		setAutoNote( '' );
		setSaved( null );
	};
	const toPhone = () => {
		if ( 'phone' !== size ) {
			setSaved( size );
			setSizeState( 'phone' );
		}
		setAutoNote( AUTO_PHONE );
	};

	// Mega menus: the link whose panel the preview shows open. Conditional headers: the kind of page.
	const [ megaShown, setMegaShown ] = useState( '' );
	// Mega menus' placeholders, as the preview counted them: `[ { label, items, sample } ]`.
	const [ samples, setSamples ] = useState( [] );
	const [ condPreview, setCondPreview ] = useState( 'home' );

	// The menu panel's side and width show only where it is not full width: Desktop.
	const toDesktop = ( label ) => {
		if ( 'desktop' !== size ) {
			setSaved( size );
			setSizeState( 'desktop' );
		}
		setAutoNote( sprintf( /* translators: %s: a question's name. */ __( 'Preview switched to Desktop for “%s”: on phones the menu panel is always full width.', 'jumpblocks' ), label ) );
	};

	const go = ( wanted ) => {
		// Blocked: clicking ahead returns to Buttons and menus, its second menu open.
		const key = secondBlocked && steps.findIndex( ( s ) => s.key === wanted ) > steps.findIndex( ( s ) => 'buttons' === s.key ) ? 'buttons' : wanted;
		if ( 'mobile' === key ) {
			toPhone();
		} else if ( autoNote ) {
			setSizeState( saved ?? 'desktop' );
			setAutoNote( '' );
			setSaved( null );
		}
		// A mega menu is a desktop panel, so its step shows Desktop.
		if ( 'mega' === key ) {
			setSize( 'desktop' );
		}
		setMegaShown( '' );
		setStep( key );
	};

	useEffect( () => {
		if ( done ) {
			return;
		}
		const at = steps.findIndex( ( s ) => s.key === step );
		setAnnounce(
			setup
				? sprintf( /* translators: 1: step number, 2: how many, 3: its name. */ __( 'Header, step %1$d of %2$d: %3$s', 'jumpblocks' ), at + 1, steps.length, steps[ at ]?.label )
				: sprintf( /* translators: 1: step number, 2: how many, 3: its name. */ __( 'Step %1$d of %2$d: %3$s', 'jumpblocks' ), at + 1, steps.length, steps[ at ]?.label ),
		);
		heading.current?.focus();
	}, [ step, done ] ); // eslint-disable-line react-hooks/exhaustive-deps

	const labels = { links: mainLabels( recipe, sitePages, menus ), second: secondLabels( recipe, sitePages ) };
	const pageItems = sitePages.filter( ( page ) => ! page.parent ).map( ( page ) => ( { value: page.id, label: page.title } ) );

	const create = () => {
		setCreating( true );
		setCreateError( '' );
		Promise.resolve( onCreate( recipe ) )
			.then( ( result ) => {
				setDone( result ?? {} );
				setSizeState( 'desktop' );
				setAutoNote( '' );
			} )
			.catch( ( error ) => setCreateError( error?.message ?? String( error ) ) )
			.finally( () => setCreating( false ) );
	};

	const runAgain = () => {
		setDone( null );
		setStep( 'start' );
	};

	// The preset the answers started from: the changed dot marks only an answer that differs from it (SPEC.md).
	const base = useMemo(
		() => dress( 'starter' === recipe.preset && initial ? merge( DEFAULTS, initial ) : presetRecipe( recipe.preset ) ),
		[ recipe.preset ], // eslint-disable-line react-hooks/exhaustive-deps -- `dress` and `initial` do not change while the wizard is open.
	);
	const changed = ( ...paths ) => paths.some( ( path ) => JSON.stringify( valueAt( recipe, path ) ) !== JSON.stringify( valueAt( base, path ) ) );
	const dot = ( ...paths ) => ( changed( ...paths ) ? 'set' : 'default' );
	const legendDot = ( ...paths ) =>
		changed( ...paths ) && (
			<span className="jb-ui-dot is-set">
				<span className="jb-ui-sr">{ __( '(changed)', 'jumpblocks' ) }</span>
			</span>
		);

	// Groups on every step: the first opens, the rest start closed (SPEC.md).
	const [ openGroups, setOpenGroups ] = useState( { bar: true, links: false, colors: false, cta: true, search: false, second: false, fold: true, panel: false, also: false } );
	const group = ( key, force = false ) => ( {
		open: force || !! openGroups[ key ],
		onToggle: () => setOpenGroups( ( was ) => ( { ...was, [ key ]: ! ( force || was[ key ] ) } ) ),
	} );
	const secondTip = `${ id }-second-tip`;

	if ( done ) {
		return (
			<div className={ `jb-hs jb-ui jb-ui--safe js-ui is-${ surface } is-finished` }>
				{ setup ? (
					renderDone( done, { runAgain } )
				) : (
					<div className="jb-hs-shell">
						<div className="jb-hs-finish">{ renderDone( done, { runAgain } ) }</div>
					</div>
				) }
			</div>
		);
	}

	// ----- the questions -----

	// Review: what Create will do, and the shell's extra (tier 1's "Save the current header").
	let commitNote = notice;
	if ( ! notice && existing ) {
		commitNote = sprintf(
			/* translators: %s: the active header's name. */
			__( 'This makes a new header and makes it active. “%s” is set aside: it stays under Other headers and in the Site Editor, and you can make it active again.', 'jumpblocks' ),
			existing,
		);
	}
	const commit =
		commitNote || reviewExtra ? (
			<div className="jb-hs-commit">
				{ commitNote && (
					<div className="jb-hs-commit__note">
						<Tip>{ commitNote }</Tip>
					</div>
				) }
				{ reviewExtra && <div className="jb-hs-commit__extra">{ reviewExtra }</div> }
			</div>
		) : null;

	const q = {
		start: () =>
			keeping ? (
				<>
					<Row label={ keep.fromStarter ? __( 'The starter’s header', 'jumpblocks' ) : __( 'Your header', 'jumpblocks' ) }>
						<Track
							label={ keep.fromStarter ? __( 'The starter’s header', 'jumpblocks' ) : __( 'Your header', 'jumpblocks' ) }
							options={ [
								{ value: 'keep', label: __( 'Keep it', 'jumpblocks' ) },
								{ value: 'adjust', label: __( 'Adjust it', 'jumpblocks' ) },
							] }
							value={ choice }
							onChange={ setChoice }
							state="set"
						/>
					</Row>
					<p className="jb-hs-help">
						{ 'keep' === choice
							? __( 'Continue keeps it exactly as it is.', 'jumpblocks' )
							: __( 'Header Setup makes a new header from your answers. The one you have now is set aside, not deleted.', 'jumpblocks' ) }
					</p>
					{ 'adjust' === choice && (
						<>
							<p className="jb-hs-label">{ __( 'Start from', 'jumpblocks' ) }</p>
							<p className="jb-hs-help">{ __( 'A preset fills in every answer. You can change any of them in the next steps.', 'jumpblocks' ) }</p>
							<Gallery
								chosen={ from }
								dress={ dress }
								first={
									initial && {
										id: 'starter',
										/* translators: %s: the starter's name. */
										name: sprintf( __( 'The starter’s header (%s)', 'jumpblocks' ), keep.name ),
										description: __( 'Your current header, as a starting point.', 'jumpblocks' ),
										recipe: merge( DEFAULTS, initial ),
									}
								}
								onPick={ ( next ) => {
									setFrom( next );
									applyPreset( dress( 'starter' === next ? merge( DEFAULTS, initial ) : presetRecipe( next ) ) );
								} }
							/>
						</>
					) }
				</>
			) : (
				<Gallery chosen={ recipe.preset } dress={ dress } onPick={ ( preset ) => applyPreset( dress( presetRecipe( preset ) ) ) } onAdvance={ pickAdvances ? () => go( steps[ 1 ].key ) : undefined } />
			),
		layout: () => (
			<>
				<CollapsibleGroup
					title={ __( 'Header bar', 'jumpblocks' ) }
					summary={ [
						'none' === recipe.topRow ? __( 'No row above', 'jumpblocks' ) : LABELS.topRow[ recipe.topRow ],
						sprintf( /* translators: %s: Left, Center, Split or Stacked. */ __( 'logo %s', 'jumpblocks' ), LABELS.logoPosition[ recipe.logoPosition ].toLowerCase() ),
					].join( ' · ' ) }
					changed={ changed( 'topRow', 'logoPosition', 'menuAlignment' ) }
					{ ...group( 'bar' ) }
				>
					<PictureTiles
						legend={ __( 'Add a row above the main bar?', 'jumpblocks' ) }
						after={ legendDot( 'topRow' ) }
						options={ tiles( 'topRow' ) }
						value={ recipe.topRow }
						onChange={ ( topRow ) =>
							// Open question 1, decided (Michael, 2026-11-22): the row is hidden on phones, so
							// choosing a contact row turns on Contact details in the menu panel, where phones
							// still find the number. It can be turned off on Mobile and behavior.
							set( CONTACT_ROWS.includes( topRow ) ? { topRow, panelContent: { hasContactDetails: true } } : { topRow } )
						}
					/>
					{ CONTACT_ROWS.includes( recipe.topRow ) && (
						<p className="jb-hs-help">
							{ recipe.panelContent.hasContactDetails
								? __( 'On phones this row is hidden; the contact details are in the menu panel instead.', 'jumpblocks' )
								: __( 'On phones this row is hidden, and Contact details are off in the menu panel (Mobile and behavior), so phones show no phone number.', 'jumpblocks' ) }
						</p>
					) }
					<PictureTiles legend={ __( 'Logo position', 'jumpblocks' ) } after={ legendDot( 'logoPosition' ) } options={ tiles( 'logoPosition' ) } value={ recipe.logoPosition } onChange={ ( logoPosition ) => set( { logoPosition } ) } />
					{ 'start' !== recipe.logoPosition ? (
						<p className="jb-hs-help">
							{ {
								split: __( 'The menu is split around the logo: half its links on each side. Folded, they are one list in the menu panel.', 'jumpblocks' ),
								stacked: __( 'The menu sits on its own row under the logo, centered. The button stays beside the logo, on the right.', 'jumpblocks' ),
							}[ recipe.logoPosition ] ?? __( 'With a centered logo, the menu links sit on the left and the button on the right.', 'jumpblocks' ) }
						</p>
					) : (
						<PictureTiles legend={ __( 'Menu position', 'jumpblocks' ) } after={ legendDot( 'menuAlignment' ) } options={ tiles( 'menuAlignment' ) } value={ recipe.menuAlignment } onChange={ ( menuAlignment ) => set( { menuAlignment } ) } columns={ 3 } />
					) }
				</CollapsibleGroup>
				<CollapsibleGroup title={ __( 'Menu links', 'jumpblocks' ) } summary={ linksText( recipe, labels.links, menus ) } changed={ changed( 'mainMenu' ) } { ...group( 'links' ) }>
					<Row label={ __( 'Where do the menu links come from?', 'jumpblocks' ) } state={ dot( 'mainMenu.source' ) }>
						<Dropdown
							label={ __( 'Where do the menu links come from?', 'jumpblocks' ) }
							items={ [
								{ value: 'pages', label: __( 'Pick from my pages', 'jumpblocks' ) },
								menus.length ? { value: 'menu', label: __( 'An existing WordPress menu', 'jumpblocks' ) } : null,
								{ value: 'empty', label: __( 'Start empty', 'jumpblocks' ) },
							].filter( Boolean ) }
							value={ recipe.mainMenu.source }
							onChange={ ( source ) => set( { mainMenu: { source } } ) }
							state="set"
						/>
					</Row>
					{ 'empty' === recipe.mainMenu.source && <p className="jb-hs-help">{ __( 'The header gets an empty menu. Add links later in the editor.', 'jumpblocks' ) }</p> }
					{ 'menu' === recipe.mainMenu.source && (
						<Row label={ __( 'Which menu?', 'jumpblocks' ) } state={ dot( 'mainMenu.menuId' ) }>
							<Dropdown
								label={ __( 'Which menu?', 'jumpblocks' ) }
								items={ menus.map( ( menu ) => ( { value: menu.id, label: menu.title } ) ) }
								value={ recipe.mainMenu.menuId }
								onChange={ ( menuId ) => set( { mainMenu: { menuId } } ) }
								state="set"
							/>
						</Row>
					) }
					{ 'pages' === recipe.mainMenu.source && noPages && (
						<div className="jb-hs-empty">
							<p>
								<strong>{ __( 'This site has no published pages yet.', 'jumpblocks' ) }</strong>
							</p>
							<p>{ __( 'Add pages now, or start with placeholder links you can rename later in the editor.', 'jumpblocks' ) }</p>
							<p className="jb-hs-empty__actions">
								{ urls.addPage && (
									<a className="components-button is-secondary" href={ urls.addPage } target="_blank" rel="noreferrer">
										{ __( 'Add pages', 'jumpblocks' ) }
									</a>
								) }
								<button type="button" className="components-button is-secondary" onClick={ () => set( { mainMenu: { hasPlaceholders: ! recipe.mainMenu.hasPlaceholders } } ) }>
									{ recipe.mainMenu.hasPlaceholders ? __( 'Remove placeholder links', 'jumpblocks' ) : __( 'Start with placeholder links', 'jumpblocks' ) }
								</button>
							</p>
							{ recipe.mainMenu.hasPlaceholders && <p className="jb-hs-help">{ __( 'Four placeholder links are in the menu: Link one, Link two, Link three, Link four.', 'jumpblocks' ) }</p> }
						</div>
					) }
					{ 'pages' === recipe.mainMenu.source && ! noPages && (
						<Row label={ __( 'Pages in the menu', 'jumpblocks' ) } state={ dot( 'mainMenu.items' ) }>
							<p className="jb-hs-help">{ __( 'Tick the pages to include. Drag to reorder, or use the arrow buttons. Type a shorter name to rename a page in the menu. Pages with sub-pages get a dropdown of them.', 'jumpblocks' ) }</p>
							<PageChecklist
								label={ __( 'Pages in the menu', 'jumpblocks' ) }
								items={ rows }
								onChange={ ( next ) => {
									setRows( next );
									setRecipe( ( was ) => withPages( was, next ) );
								} }
							/>
						</Row>
					) }
				</CollapsibleGroup>
				<CollapsibleGroup title={ __( 'Colors', 'jumpblocks' ) } summary={ colorsText( recipe ) } changed={ changed( 'colors' ) } { ...group( 'colors' ) }>
					<Row label={ __( 'Header colors', 'jumpblocks' ) } state={ dot( 'colors.header' ) }>
						<Track label={ __( 'Header colors', 'jumpblocks' ) } options={ options( LABELS.colorsHeader ) } value={ recipe.colors.header } onChange={ ( header ) => set( { colors: { header } } ) } state="set" />
					</Row>
					<p className="jb-hs-help">{ __( 'Background and text together, from your site’s brand colors. Brand picks light or dark text, whichever reads better.', 'jumpblocks' ) }</p>
					{ 'none' !== recipe.topRow && (
						<Row label={ __( 'Row above the header', 'jumpblocks' ) } state={ dot( 'colors.topRow' ) }>
							<Track label={ __( 'Row above the header', 'jumpblocks' ) } options={ options( LABELS.colorsTopRow ) } value={ recipe.colors.topRow } onChange={ ( topRow ) => set( { colors: { topRow } } ) } state="set" />
						</Row>
					) }
					<Row label={ __( 'Bottom edge', 'jumpblocks' ) } state={ dot( 'colors.edge' ) }>
						<Track label={ __( 'Bottom edge', 'jumpblocks' ) } options={ options( LABELS.colorsEdge ) } value={ recipe.colors.edge } onChange={ ( edge ) => set( { colors: { edge } } ) } state="set" />
					</Row>
				</CollapsibleGroup>
				{ urls.editHeader && (
					<Tip>
						{ __( 'Want more control? Every layout and color in your header is fully customizable in the', 'jumpblocks' ) }{ ' ' }
						<a
							href={ urls.editHeader }
							target="_blank"
							rel="noreferrer"
							onClick={ ( event ) => {
								// Nothing is saved until Create, so say so before the editor opens (Michael, 2026-12-05).
								// eslint-disable-next-line no-alert
								if ( ! window.confirm( __( 'Finish Header Setup and create your header first: your answers here are not saved yet. Open the Site Editor in a new tab anyway?', 'jumpblocks' ) ) ) {
									event.preventDefault();
								}
							} }
						>
							{ __( 'Site Editor', 'jumpblocks' ) }
							<span className="jb-ui-sr">{ __( '(opens in a new tab)', 'jumpblocks' ) }</span>
						</a>
						.
					</Tip>
				) }
			</>
		),
		buttons: () => (
			<>
				<CollapsibleGroup
					title={ __( 'CTA button', 'jumpblocks' ) }
					summary={ recipe.button.isShown ? `“${ recipe.button.label }”` : __( 'No button', 'jumpblocks' ) }
					changed={ changed( 'button', 'colors.button' ) }
					{ ...group( 'cta' ) }
				>
					<Row label={ __( 'Add a call-to-action button?', 'jumpblocks' ) } layout="inline" state={ dot( 'button.isShown' ) }>
						<Switch label={ __( 'Add a call-to-action button?', 'jumpblocks' ) } checked={ recipe.button.isShown } onChange={ ( isShown ) => set( { button: { isShown } } ) } state="set" />
					</Row>
					{ recipe.button.isShown && (
						<div className="jb-hs-indent">
							<div className="jb-hs-group">
								<Row label={ __( 'Button label', 'jumpblocks' ) } state={ dot( 'button.label' ) }>
									{ /* Open question 3, decided: the one plain text field, with a hint once it gets long. */ }
									<Field label={ __( 'Button label', 'jumpblocks' ) } value={ recipe.button.label } onChange={ ( label ) => set( { button: { label: label.slice( 0, 40 ) } } ) } state="set" />
								</Row>
								{ recipe.button.label.trim().length > LONG_LABEL && <p className="jb-hs-help">{ __( 'Long labels take room from the menu.', 'jumpblocks' ) }</p> }
							</div>
							<Row label={ __( 'Button links to', 'jumpblocks' ) } state={ dot( 'button.pageId' ) }>
								<Dropdown label={ __( 'Button links to', 'jumpblocks' ) } items={ pageItems } value={ recipe.button.pageId } placeholder={ __( 'Choose a page', 'jumpblocks' ) } onChange={ ( pageId ) => set( { button: { pageId } } ) } state="set" />
							</Row>
							<Row label={ __( 'Button style', 'jumpblocks' ) } state={ dot( 'button.style' ) }>
								<Track
									label={ __( 'Button style', 'jumpblocks' ) }
									options={ [
										{ value: 'solid', label: __( 'Solid', 'jumpblocks' ) },
										{ value: 'outline', label: __( 'Outline', 'jumpblocks' ) },
									] }
									value={ recipe.button.style }
									onChange={ ( style ) => set( { button: { style } } ) }
									state="set"
								/>
							</Row>
							{ 'solid' === recipe.button.style && (
								<Row label={ __( 'Button color', 'jumpblocks' ) } state={ dot( 'colors.button' ) }>
									<Track
										label={ __( 'Button color', 'jumpblocks' ) }
										options={ options( LABELS.colorsButton ).map( ( o ) => ( { ...o, locked: 'brand' === recipe.colors.header && 'primary' === o.value } ) ) }
										value={ 'brand' === recipe.colors.header ? 'secondary' : recipe.colors.button }
										onChange={ ( button ) => set( { colors: { button } } ) }
										state="set"
									/>
								</Row>
							) }
							{ 'solid' === recipe.button.style && 'brand' === recipe.colors.header && (
								<p className="jb-hs-help">{ __( 'On a Brand header the button uses Secondary: Primary is the header’s own color.', 'jumpblocks' ) }</p>
							) }
							<div className="jb-hs-group" onFocusCapture={ toPhone }>
								<Row label={ __( 'On a phone, the button…', 'jumpblocks' ) } state={ dot( 'button.onPhone' ) }>
									<Dropdown label={ __( 'On a phone, the button…', 'jumpblocks' ) } items={ options( LABELS.onPhone ) } value={ recipe.button.onPhone } onChange={ ( onPhone ) => set( { button: { onPhone } } ) } state="set" />
								</Row>
								<p className="jb-hs-help">{ __( 'The preview switches to Phone for this question.', 'jumpblocks' ) }</p>
							</div>
						</div>
					) }
				</CollapsibleGroup>
				<CollapsibleGroup title={ __( 'Search', 'jumpblocks' ) } summary={ LABELS.search[ recipe.search.style ] } changed={ changed( 'search' ) } { ...group( 'search' ) }>
					<Row label={ __( 'Search in the header', 'jumpblocks' ) } state={ dot( 'search.style' ) }>
						<Dropdown
							label={ __( 'Search in the header', 'jumpblocks' ) }
							// Only the looks this layout can hold: the row above needs a contact row, the shop row a logo on the left.
							items={ options( LABELS.search ).filter(
								( o ) =>
									o.value === recipe.search.style ||
									( 'top-row' !== o.value && 'shop-row' !== o.value ) ||
									( 'top-row' === o.value && [ 'contact-strip', 'contact-social' ].includes( recipe.topRow ) ) ||
									( 'shop-row' === o.value && 'start' === recipe.logoPosition ),
							) }
							value={ recipe.search.style }
							onChange={ ( style ) => set( { search: { style } } ) }
							state="set"
						/>
					</Row>
					<p className="jb-hs-help">{ LABELS.searchHelp[ recipe.search.style ] }</p>
					{ 'none' !== recipe.search.style && <p className="jb-hs-help">{ __( 'On phones, and wherever the menu folds, search sits first in the menu panel.', 'jumpblocks' ) }</p> }
				</CollapsibleGroup>
				<CollapsibleGroup
					title={ __( 'Second menu', 'jumpblocks' ) }
					summary={
						recipe.secondMenu.isShown
							? labels.second.join( ', ' ) || __( 'On, no pages yet', 'jumpblocks' )
							: __( 'Off', 'jumpblocks' )
					}
					changed={ changed( 'secondMenu' ) }
					{ ...group( 'second', secondBlocked ) }
				>
					<Row label={ __( 'Add a menu button on desktop for a second menu?', 'jumpblocks' ) } layout="inline" state={ dot( 'secondMenu.isShown' ) }>
						<Switch
							label={ __( 'Add a menu button on desktop for a second menu?', 'jumpblocks' ) }
							checked={ recipe.secondMenu.isShown && ! noPages }
							onChange={ ( isShown ) => set( { secondMenu: { isShown } } ) }
							describedBy={ noPages ? `${ secondTip }-none` : secondTip }
							state={ noPages ? 'locked' : 'set' }
						/>
					</Row>
					{ noPages ? (
						<p className="jb-hs-help" id={ `${ secondTip }-none` }>
							{ __( 'This site has no published pages yet, so there is nothing to put in a second menu. Add pages first.', 'jumpblocks' ) }
						</p>
					) : (
						<Tip id={ secondTip }>
							<p>{ __( 'Some sites keep their main links in the top bar and put extra links (Careers, Login, Support) behind a menu button, even on desktop.', 'jumpblocks' ) }</p>
							<SecondMenuPicture />
						</Tip>
					) }
					{ recipe.secondMenu.isShown && ! noPages && (
						<div className="jb-hs-indent">
							<Row label={ __( 'Links in the second menu', 'jumpblocks' ) } state={ dot( 'secondMenu.items' ) }>
								<PageChecklist
									label={ __( 'Links in the second menu', 'jumpblocks' ) }
									items={ secondRows( sitePages, recipe ) }
									onChange={ ( next ) =>
										set( {
											secondMenu: {
												items: next.filter( ( row ) => row.checked ).map( ( row ) => ( row.label && row.label !== row.title ? { pageId: row.pageId, label: row.label } : { pageId: row.pageId } ) ),
											},
										} )
									}
								/>
							</Row>
							{ /* Blocked (bug 6, SPEC.md): pages are required while the switch is on. */ }
							{ secondBlocked && (
								<p className="js-alert" role="alert">
									<span aria-hidden="true">⛔</span>
									{ SECOND_BLOCKED }
								</p>
							) }
						</div>
					) }
				</CollapsibleGroup>
				{ ! pro.mega && (
					<ProTeaser
						title={ __( 'Mega menus', 'jumpblocks' ) }
						description={ __( 'Turn a dropdown into a panel with cards, link columns or an image.', 'jumpblocks' ) }
						product={ __( 'JumpBlocks Pro', 'jumpblocks' ) }
						url={ urls.jumpblocksPro }
					/>
				) }
			</>
		),
		mega: () => {
			// Only a menu built from pages gets mega panels (HeaderRecipe::main_items); a saved or empty
			// menu dropped every choice made here (disco E-04).
			if ( 'pages' !== recipe.mainMenu.source ) {
				return <p className="jb-hs-help">{ __( 'Mega menus are built from your pages. To add them, go back to Layout and style › Menu links and choose “Pick from my pages”.', 'jumpblocks' ) }</p>;
			}
			return megaLinks.length ? (
				<>
					<MegaLinks
						links={ megaLinks.map( ( link ) => ( { ...link, type: recipe.megaMenus[ link.key ] } ) ) }
						value={ megaSel?.key }
						onChange={ ( key ) => setMegaShown( megaLinks.find( ( link ) => link.key === key ).name ) }
						onClose={ () => setMegaShown( CLOSED ) }
						onClear={ ( key ) => setRecipe( ( was ) => {
							const { [ key ]: gone, ...megaMenus } = was.megaMenus; // eslint-disable-line no-unused-vars
							return { ...was, megaMenus };
						} ) }
					>
						<PictureTiles
							legend={ __( 'Layout', 'jumpblocks' ) }
							after={ megaSel && legendDot( `megaMenus.${ megaSel.key }` ) }
							options={ Object.entries( LABELS.mega ).map( ( [ value, label ] ) => ( { value, label, sketch: SKETCH_MEGA[ value ] } ) ) }
							value={ megaType }
							onChange={ ( type ) => megaSel && set( { megaMenus: { [ megaSel.key ]: type } } ) }
							describedBy={ `${ id }-mega-desc` }
						/>
						<p className="jb-hs-help" id={ `${ id }-mega-desc` }>
							{ megaType ? MEGA_DESC[ megaType ] : __( 'No dropdown: the link just goes to its page. Pick a layout to give it one.', 'jumpblocks' ) }
						</p>
					</MegaLinks>
					<Tip>{ __( 'A mega menu opens below the header. Once the menu folds into the menu button, its links show as a simple list in the menu panel instead. Everything in it is ordinary blocks you can edit later.', 'jumpblocks' ) }</Tip>
				</>
			) : (
				<p className="jb-hs-help">{ __( 'Add links in the Layout step first.', 'jumpblocks' ) }</p>
			);
		},
		mobile: () => (
			<>
				<CollapsibleGroup
					title={ __( 'Folding and scrolling', 'jumpblocks' ) }
					summary={ [ LABELS.menuFolds[ recipe.menuFolds ], 'off' === recipe.sticky ? __( 'not sticky', 'jumpblocks' ) : __( 'sticky', 'jumpblocks' ) ].join( ' · ' ) }
					changed={ changed( 'menuFolds', 'menuButtonSide', 'sticky', 'shrinksWhenStuck', 'colors.stuck' ) }
					{ ...group( 'fold' ) }
				>
					<Row label={ __( 'When should the main menu fold into the menu button?', 'jumpblocks' ) } state={ dot( 'menuFolds' ) }>
						<Dropdown label={ __( 'When should the main menu fold into the menu button?', 'jumpblocks' ) } items={ options( LABELS.menuFolds ) } value={ recipe.menuFolds } onChange={ ( menuFolds ) => set( { menuFolds } ) } state="set" />
					</Row>
					<Row label={ __( 'Which side should the menu button sit on?', 'jumpblocks' ) } state={ dot( 'menuButtonSide' ) }>
						<Dropdown label={ __( 'Which side should the menu button sit on?', 'jumpblocks' ) } items={ options( LABELS.menuButtonSide ) } value={ recipe.menuButtonSide ?? 'auto' } onChange={ ( menuButtonSide ) => set( { menuButtonSide } ) } state="set" />
					</Row>
					<Row label={ __( 'Keep the header at the top while scrolling?', 'jumpblocks' ) } state={ dot( 'sticky' ) }>
						<Dropdown label={ __( 'Keep the header at the top while scrolling?', 'jumpblocks' ) } items={ options( LABELS.sticky ) } value={ recipe.sticky } onChange={ ( sticky ) => set( { sticky } ) } state="set" />
					</Row>
					{ /* Header Setup has no see-through question; say where it is (disco site-07). */ }
					<p className="jb-hs-help">
						{ pro.conditional && ! editor
							? __( 'Want it see-through over your hero? Choose “Transparent, over the first section” in the Conditional headers step.', 'jumpblocks' )
							: __( 'Want it see-through over your hero? After you create it: Header+ › Sticky and transparent › Transparent on.', 'jumpblocks' ) }
					</p>
					{ 'off' !== recipe.sticky && (
						<div className="jb-hs-indent">
							<Row label={ __( 'Shrink when stuck', 'jumpblocks' ) } layout="inline" state={ dot( 'shrinksWhenStuck' ) }>
								<Switch label={ __( 'Shrink when stuck', 'jumpblocks' ) } checked={ recipe.shrinksWhenStuck } onChange={ ( shrinksWhenStuck ) => set( { shrinksWhenStuck } ) } state="set" />
							</Row>
							{ /* The stuck look sits with sticky, where it is decided (Michael, 2026-12-05). */ }
							<Row label={ __( 'When stuck', 'jumpblocks' ) } state={ dot( 'colors.stuck' ) }>
								<Dropdown label={ __( 'When stuck', 'jumpblocks' ) } items={ options( LABELS.colorsStuck ) } value={ recipe.colors.stuck } onChange={ ( stuck ) => set( { colors: { stuck } } ) } state="set" />
							</Row>
						</div>
					) }
				</CollapsibleGroup>
				<CollapsibleGroup title={ __( 'Menu panel style', 'jumpblocks' ) } summary={ panelText( recipe.menuPanel ) } changed={ changed( 'menuPanel' ) } { ...group( 'panel' ) }>
					<Row label={ __( 'Shape', 'jumpblocks' ) } state={ dot( 'menuPanel.kind' ) }>
						<Track
							label={ __( 'Shape', 'jumpblocks' ) }
							options={ [
								{ value: 'side', label: __( 'Side panel', 'jumpblocks' ) },
								{ value: 'full-screen', label: __( 'Full screen', 'jumpblocks' ) },
							] }
							value={ recipe.menuPanel.kind }
							onChange={ ( kind ) => set( { menuPanel: { kind } } ) }
							state="set"
						/>
					</Row>
					{ 'side' === recipe.menuPanel.kind && (
						<div className="jb-hs-indent jb-hs-fixed">
							{ /* Orange sticky, decided: on phones the panel is always full width, so these two show the preview at Desktop. One 160px width (SPEC.md). */ }
							<Row label={ __( 'Opens from', 'jumpblocks' ) } layout="inline" state={ dot( 'menuPanel.side' ) }>
								<Track
									label={ __( 'Opens from', 'jumpblocks' ) }
									options={ [
										{ value: 'left', label: __( 'Left', 'jumpblocks' ) },
										{ value: 'right', label: __( 'Right', 'jumpblocks' ) },
									] }
									value={ recipe.menuPanel.side }
									onChange={ ( side ) => {
										set( { menuPanel: { side } } );
										toDesktop( __( 'Opens from', 'jumpblocks' ) );
									} }
									state="set"
								/>
							</Row>
							<Row label={ __( 'Width', 'jumpblocks' ) } layout="inline" state={ dot( 'menuPanel.width' ) }>
								<UnitField
									label={ __( 'Width', 'jumpblocks' ) }
									type="number"
									value={ String( recipe.menuPanel.width.value ) }
									onChange={ ( value ) => {
										set( { menuPanel: { width: { value: Number( value ) || 0 } } } );
										toDesktop( __( 'Width', 'jumpblocks' ) );
									} }
									unit={ recipe.menuPanel.width.unit }
									units={ [ 'px', '%' ] }
									onUnitChange={ ( unit ) => {
										set( { menuPanel: { width: { unit, value: '%' === unit ? 35 : 400 } } } );
										toDesktop( __( 'Width', 'jumpblocks' ) );
									} }
									state="set"
								/>
							</Row>
							<Tip>{ __( 'On phones the menu panel is always full width.', 'jumpblocks' ) }</Tip>
						</div>
					) }
					<Row label={ __( 'Position', 'jumpblocks' ) } state={ dot( 'menuPanel.coversHeader' ) }>
						<Track
							label={ __( 'Position', 'jumpblocks' ) }
							options={ [
								{ value: 'below', label: __( 'Below the header', 'jumpblocks' ) },
								{ value: 'covers', label: __( 'Covers the header', 'jumpblocks' ) },
							] }
							value={ recipe.menuPanel.coversHeader ? 'covers' : 'below' }
							onChange={ ( v ) => set( { menuPanel: { coversHeader: 'covers' === v } } ) }
							state="set"
						/>
					</Row>
					<Row label={ __( 'Behind the panel', 'jumpblocks' ) } state={ dot( 'menuPanel.backdrop' ) }>
						<Track
							label={ __( 'Behind the panel', 'jumpblocks' ) }
							options={ [
								{ value: 'dim', label: __( 'Dim', 'jumpblocks' ) },
								{ value: 'blur', label: __( 'Blur', 'jumpblocks' ) },
							] }
							value={ recipe.menuPanel.backdrop }
							onChange={ ( backdrop ) => set( { menuPanel: { backdrop } } ) }
							state="set"
						/>
					</Row>
					<Row label={ __( 'Background', 'jumpblocks' ) } state={ dot( 'menuPanel.background' ) }>
						<Track label={ __( 'Background', 'jumpblocks' ) } options={ options( LABELS.colorsHeader ) } value={ recipe.menuPanel.background } onChange={ ( background ) => set( { menuPanel: { background } } ) } state="set" />
					</Row>
					<p className="jb-hs-help">{ __( 'The links and text switch to light or dark, whichever reads better.', 'jumpblocks' ) }</p>
				</CollapsibleGroup>
				<CollapsibleGroup title={ __( 'Also in the menu panel', 'jumpblocks' ) } summary={ alsoText( recipe ) } changed={ changed( 'panelContent' ) } { ...group( 'also' ) }>
					<div className="jb-hs-group">
						<Row label={ __( 'Contact details', 'jumpblocks' ) } layout="inline" state={ dot( 'panelContent.hasContactDetails' ) }>
							<Switch label={ __( 'Contact details', 'jumpblocks' ) } checked={ recipe.panelContent.hasContactDetails } onChange={ ( hasContactDetails ) => set( { panelContent: { hasContactDetails } } ) } state="set" />
						</Row>
						<p className="jb-hs-help">{ __( 'Phone and email, at the bottom of the panel.', 'jumpblocks' ) }</p>
					</div>
					<div className="jb-hs-group">
						<Row label={ __( 'Social icons', 'jumpblocks' ) } layout="inline" state={ dot( 'panelContent.hasSocialIcons' ) }>
							<Switch label={ __( 'Social icons', 'jumpblocks' ) } checked={ recipe.panelContent.hasSocialIcons } onChange={ ( hasSocialIcons ) => set( { panelContent: { hasSocialIcons } } ) } state="set" />
						</Row>
						{ /* The preview shows them faded until they have links; the site shows none (Michael, 2026-12-10). */ }
						<p className="jb-hs-help">{ __( 'Each icon shows once it has a link. Add them in Appearance › Editor › Patterns › Social profiles.', 'jumpblocks' ) }</p>
					</div>
				</CollapsibleGroup>
			</>
		),
		conditional: () => (
			<>
				{ /* Open question 5, decided: Same / Transparent / Minimal for Home page and Blog posts (COND_TYPES). */ }
				<Row label={ __( 'Preview the header for', 'jumpblocks' ) } state="set">
					<Track label={ __( 'Preview the header for', 'jumpblocks' ) } options={ COND_TYPES.map( ( [ value, label ] ) => ( { value, label } ) ) } value={ condPreview } onChange={ setCondPreview } state="set" />
				</Row>
				{ COND_TYPES.map( ( [ key, name ] ) => (
					<Row key={ key } label={ name } state={ dot( `conditionalHeaders.${ key }` ) }>
						<Dropdown
							label={ name }
							items={ options( LABELS.cond ) }
							value={ recipe.conditionalHeaders[ key ] }
							onChange={ ( v ) => {
								set( { conditionalHeaders: { [ key ]: v } } );
								setCondPreview( key );
							} }
							state="set"
						/>
					</Row>
				) ) }
				<Tip>{ __( 'Each one is its own header, made from these answers. Where it shows is set as a conditional header rule, which you can change on the Header tab. Creating again replaces the rules the last Create made, including changes made to them there.', 'jumpblocks' ) }</Tip>
			</>
		),
		// What Create will do sits beside Create in the footer; a shell with its own footer gets it here.
		review: () => <Review recipe={ recipe } sitePages={ sitePages } menus={ menus } steps={ steps } go={ go } commit={ renderFooter ? commit : null } pro={ pro } urls={ urls } editor={ editor } samples={ samples } />,
	};

	const conditionalText = __( 'Use a different version of this header on blog pages. You can create custom Conditional Headers later in <a>Appearance › Jumpstarter › Header</a>.', 'jumpblocks' );
	// eslint-disable-next-line jsx-a11y/anchor-has-content -- createInterpolateElement fills the link's text.
	const conditionalLink = <a href={ urls.conditionalHeaders } />;
	const conditionalIntro = urls.conditionalHeaders ? createInterpolateElement( conditionalText, { a: conditionalLink } ) : conditionalText.replace( /<\/?a>/g, '' );

	const intros = {
		start: [ __( 'Choose a starting point', 'jumpblocks' ), __( 'Presets fill in every answer. You can change any of them in the next steps.', 'jumpblocks' ) ],
		layout: [ __( 'Layout and style', 'jumpblocks' ), __( 'Where the logo and the main menu sit, which links go in the menu, and the header’s colors.', 'jumpblocks' ) ],
		buttons: [ __( 'Buttons and menus', 'jumpblocks' ), __( 'A call-to-action button, and an optional second menu.', 'jumpblocks' ) ],
		mega: [ __( 'Mega menus', 'jumpblocks' ), __( 'Choose which top-level links open a mega menu instead of a plain dropdown.', 'jumpblocks' ) ],
		mobile: [ __( 'Mobile and behavior', 'jumpblocks' ), __( 'How the header folds on smaller screens, how it scrolls, and how the menu panel opens.', 'jumpblocks' ) ],
		// Basic: these presets only; the full rules are on the Header tab (Michael, 2026-12-10).
		conditional: [
			__( 'Basic conditional headers', 'jumpblocks' ),
			conditionalIntro,
		],
		review: [ __( 'Review and create', 'jumpblocks' ), __( 'Check your answers, then create the header. You can change anything later in the editor.', 'jumpblocks' ) ],
	};

	if ( keeping ) {
		intros.start = [
			__( 'Header', 'jumpblocks' ),
			[
				keep.fromStarter
					? sprintf( /* translators: %s: the starter's name. */ __( 'Your starter, %s, comes with a header. Keep it, or adjust it with Header Setup.', 'jumpblocks' ), keep.name )
					: sprintf( /* translators: %s: the header's name. */ __( 'Your site’s header is “%s”. Keep it, or build a new one with Header Setup.', 'jumpblocks' ), keep.name ),
				__( 'Full design control of every header setting and its layout is available in Appearance › Editor › Patterns › Header.', 'jumpblocks' ),
			].join( ' ' ),
		];
	}

	// Review shows the same preview as the steps, with the same size switcher (Michael, 2026-11-24).
	const split = 'start' !== step || keeping;
	// Mega menus: the top-level links, and the one whose layout is being chosen (the preview opens it).
	const megaLinks = recipe.mainMenu.items.map( ( item ) => {
		const page = sitePages.find( ( p ) => p.id === item.pageId );
		const key = page?.slug ?? item.label;
		return { key, name: item.label ?? page?.title ?? key };
	} );
	// The first link opens on arrival; closing every row leaves none open (Michael, 2026-12-05).
	const megaSel = CLOSED === megaShown ? undefined : megaLinks.find( ( link ) => link.name === megaShown ) ?? megaLinks[ 0 ];
	const megaType = megaSel ? recipe.megaMenus[ megaSel.key ] : undefined;
	// The plain gallery has no footer: picking a starting point is the step's action (Michael, 2026-12-04).
	// Keep / Adjust still needs Continue, and a shell with its own footer keeps it.
	const pickAdvances = 'start' === step && ! keeping && ! renderFooter;
	const showKept = keeping && 'start' === step && 'keep' === choice;
	const last = 'review' === step;
	const first = 0 === index;
	const [ title, intro ] = intros[ step ];

	// The footer, as words and actions, so a shell with its own footer can draw it there.
	const nextKey = steps[ index + 1 ]?.key;
	let primaryLabel = setup ? __( 'Continue', 'jumpblocks' ) : __( 'Next', 'jumpblocks' );
	if ( last ) {
		primaryLabel = setup ? __( 'Create header and continue', 'jumpblocks' ) : __( 'Create header', 'jumpblocks' );
	} else if ( 'review' === nextKey ) {
		primaryLabel = setup ? __( 'Continue to review', 'jumpblocks' ) : __( 'Review', 'jumpblocks' );
	}
	const blockedHere = secondBlocked && 'buttons' === step;
	let footStatus = setup
		? sprintf( /* translators: 1: a step's name, 2: step number, 3: how many. */ __( 'Header · %1$s (%2$d of %3$d)', 'jumpblocks' ), steps[ index ].label, index + 1, steps.length )
		: sprintf( /* translators: 1: step number, 2: how many. */ __( 'Step %1$d of %2$d', 'jumpblocks' ), index + 1, steps.length );
	if ( blockedHere ) {
		footStatus = SECOND_BLOCKED;
	}
	const foot = {
		mark: blockedHere ? 'error' : undefined,
		back: first ? onExit ?? null : () => go( steps[ index - 1 ].key ),
		backLabel: first ? exitLabel ?? __( 'Cancel', 'jumpblocks' ) : __( 'Back', 'jumpblocks' ),
		// The footer's own way out on every step (QA 2026-12-04); on the first, Back is that way out.
		exit: ! first && onExit ? { label: exitLabel ?? __( 'Cancel', 'jumpblocks' ), onClick: onExit } : null,
		status: footStatus,
		primary: {
			label: creating ? __( 'Creating…', 'jumpblocks' ) : primaryLabel,
			busy: creating,
			disabled: blockedHere,
			onClick: () => {
				if ( blockedHere ) {
					return;
				}
				if ( last ) {
					create();
				} else if ( showKept ) {
					onKeep?.();
				} else {
					go( nextKey );
				}
			},
		},
	};

	/*
	 * Site setup's steps (SPEC.md): an eyebrow with what comes next, then one 8px segment per step that
	 * never wraps; the modal's own pills are above. Hidden while Keep it is chosen. Blocked, the steps
	 * after Buttons and menus dim.
	 */
	const blockedAfter = secondBlocked ? steps.findIndex( ( s ) => 'buttons' === s.key ) : steps.length;
	const stepBar = setup && ! showKept && (
		<nav className="jb-hs-stepbar" aria-label={ __( 'Header Setup steps', 'jumpblocks' ) }>
			<p className="jb-hs-stepbar__eyebrow">
				<span>{ sprintf( /* translators: 1: step number, 2: how many. */ __( 'Header Setup · step %1$d of %2$d', 'jumpblocks' ), index + 1, steps.length ) }</span>
				{ nextKey && <span className="jb-hs-stepbar__next">{ sprintf( /* translators: %s: the next step's name. */ __( 'Next: %s', 'jumpblocks' ), steps[ index + 1 ].label ) }</span> }
			</p>
			<ol className="jb-hs-stepbar__segments">
				{ steps.map( ( s, i ) => {
					let state = 'todo';
					let words = '';
					if ( i === index ) {
						state = 'current';
						words = __( '(current)', 'jumpblocks' );
					} else if ( i < index ) {
						state = 'done';
						words = __( '(done)', 'jumpblocks' );
					}
					return (
						<li key={ s.key }>
							<button
								type="button"
								className={ `jb-hs-stepbar__seg is-${ state }${ i > blockedAfter ? ' is-dim' : '' }` }
								aria-current={ i === index ? 'step' : undefined }
								aria-label={ sprintf( /* translators: 1: step number, 2: its name, 3: (current) or (done), or nothing. */ __( 'Step %1$d: %2$s %3$s', 'jumpblocks' ), i + 1, s.label, words ).trim() }
								onClick={ () => go( s.key ) }
							/>
						</li>
					);
				} ) }
			</ol>
		</nav>
	);

	// "● Changed from the preset", once above the questions, on the steps that have presets' answers.
	const legend = [ 'layout', 'buttons', 'mega', 'mobile', 'conditional' ].includes( step ) && (
		<p className="jb-hs-legend">
			<span className="jb-ui-dot is-set" aria-hidden="true" />
			{ __( 'Changed from the preset', 'jumpblocks' ) }
		</p>
	);

	return (
		<div className={ `jb-hs jb-ui jb-ui--safe js-ui is-${ surface }` }>
			{ ! setup && (
				<div className="jb-hs-mast">
					<nav className="jb-hs-steps" aria-label={ __( 'Header Setup steps', 'jumpblocks' ) }>
						<ol>
							{ steps.map( ( s, i ) => (
								<li key={ s.key }>
									<button type="button" aria-current={ s.key === step ? 'step' : undefined } className={ i < index ? 'is-done' : '' } onClick={ () => go( s.key ) }>
										<span className="jb-hs-steps__num" aria-hidden="true">
											{ i < index ? <DoneMark /> : i + 1 }
										</span>
										{ s.label }
										{ s.pro && <span className="jb-ui-pro-badge">{ __( 'Pro', 'jumpblocks' ) }</span> }
									</button>
								</li>
							) ) }
						</ol>
					</nav>
				</div>
			) }
			<p className="jb-ui-sr" aria-live="polite">
				{ announce }
			</p>

			<div className="jb-hs-shell">
				<div className={ `jb-hs-body${ split ? ' is-split' : '' }` }>
					<div className="jb-hs-questions">
						{ setup && stageSwitch }
						{ stepBar }
						{ ! setup && (
							<p className="jb-hs-eyebrow">
								{ sprintf( /* translators: 1: step number, 2: how many. */ __( 'Step %1$d of %2$d', 'jumpblocks' ), index + 1, steps.length ) }
							</p>
						) }
						<h2 className="jb-hs-title" tabIndex={ -1 } ref={ heading }>
							{ title }
						</h2>
						<p className="jb-hs-intro">{ intro }</p>
						{ legend }
						{ q[ step ]() }
						{ /* The step's own actions sit under its questions, not across the preview (Michael, 2026-12-04). */ }
						{ renderFooter ? (
							renderFooter( foot )
						) : ! pickAdvances && (
							<footer className="jb-hs-footer">
								{ /* A tip or alert takes its own row above the buttons; inline it is squeezed to a sliver (Michael, 2026-12-05). */ }
								{ last && commit }
								{ /* On the first step Back is the way out, and a way out is a link, not a box (Michael, 2026-12-04). */ }
								<button type="button" className={ `components-button ${ first ? 'is-tertiary' : 'is-secondary' }` } onClick={ () => foot.back?.() } disabled={ ! foot.back }>
									{ foot.backLabel }
								</button>
								{ /* Blocked says so once, in the alert above the footer (QA 2026-12-04). */ }
								<span className="jb-hs-footer__status" />
								{ foot.exit && (
									<button type="button" className="components-button is-tertiary" onClick={ foot.exit.onClick }>
										{ foot.exit.label }
									</button>
								) }
								<button type="button" className="components-button is-primary" onClick={ () => ! creating && foot.primary.onClick() } aria-disabled={ creating || blockedHere || undefined } aria-busy={ creating || undefined }>
									{ foot.primary.label }
								</button>
							</footer>
						) }
					</div>
					{ split &&
						( showKept ? (
							keep.preview
						) : (
							<Preview
								recipe={ recipe }
								variant={ 'conditional' === step ? VARIANT[ recipe.conditionalHeaders[ condPreview ] ] ?? 'default' : 'default' }
								submenu={ 'mega' === step ? megaSel?.name ?? '' : '' }
								onSamples={ setSamples }
								closeMenu={ 'mega' === step }
								what={
									'conditional' === step
										? sprintf( /* translators: %s: a kind of page, e.g. Home page. */ __( 'Header on: %s', 'jumpblocks' ), Object.fromEntries( COND_TYPES )[ condPreview ] )
										: undefined
								}
								labels={ labels }
								size={ size }
								setSize={ setSize }
								autoNote={ autoNote }
								undoSize={ autoNote ? saved ?? 'desktop' : null }
								idBase={ id }
							/>
						) ) }
				</div>

				{ createError && <p className="jb-hs-warning">{ createError }</p> }

			</div>
		</div>
	);
}

/**
 * A finished step's mark in the masthead: a check.
 *
 * @return {Element} The mark.
 */
function DoneMark() {
	return (
		<svg viewBox="0 0 24 24" width="14" height="14" focusable="false">
			<path d="M16.7 7.1l-6.3 8.5-3.3-2.5-.9 1.2 4.5 3.4L17.9 8z" fill="currentColor" />
		</svg>
	);
}

/**
 * The second menu's checklist rows: every top-level page, the second menu's ticked, in its order.
 *
 * @param {Array}  sitePages Pages.
 * @param {Object} recipe    The recipe.
 * @return {Array} Rows.
 */
function secondRows( sitePages, recipe ) {
	const items = recipe.secondMenu.items;
	const ticked = items.map( ( item ) => item.pageId );
	const labels = Object.fromEntries( items.map( ( item ) => [ item.pageId, item.label ?? '' ] ) );
	const rows = sitePages
		.filter( ( page ) => ! page.parent )
		.map( ( page ) => ( { key: String( page.id ), pageId: page.id, title: page.title, checked: ticked.includes( page.id ), label: labels[ page.id ] ?? '' } ) );
	const order = ( row ) => ( row.checked ? ticked.indexOf( row.pageId ) : ticked.length + rows.indexOf( row ) );
	return rows.sort( ( a, b ) => order( a ) - order( b ) );
}

/**
 * Question 8, explained in a picture rather than a paragraph (brief §4): main links stay in the
 * bar, extra links wait behind the menu button.
 *
 * @return {Element} The picture.
 */
function SecondMenuPicture() {
	return (
		<figure className="jb-hs-q8">
			<svg viewBox="0 0 320 96" role="img" aria-label={ __( 'Main links stay in the top bar; extra links wait behind the menu button.', 'jumpblocks' ) }>
				<rect x="1" y="1" width="318" height="34" rx="4" fill="#fff" stroke="#dcdcde" />
				<rect x="10" y="12" width="40" height="12" rx="6" fill="#c3c4c7" />
				<rect x="66" y="14" width="34" height="8" rx="4" fill="#a7aaad" />
				<rect x="108" y="14" width="40" height="8" rx="4" fill="#a7aaad" />
				<rect x="156" y="14" width="30" height="8" rx="4" fill="#a7aaad" />
				<rect x="278" y="8" width="30" height="20" rx="4" fill="none" stroke="currentColor" />
				<path d="M286 14h14M286 18h14M286 22h14" stroke="currentColor" strokeWidth="1.5" />
				<rect x="212" y="40" width="106" height="54" rx="4" fill="#fff" stroke="#dcdcde" />
				<rect x="222" y="52" width="52" height="8" rx="4" fill="#a7aaad" />
				<rect x="222" y="66" width="40" height="8" rx="4" fill="#a7aaad" />
				<rect x="222" y="80" width="60" height="8" rx="4" fill="#a7aaad" />
			</svg>
			<figcaption>
				<span>{ __( 'Main links stay in the bar', 'jumpblocks' ) }</span>
				<span>{ __( 'Extra links wait behind the menu button', 'jumpblocks' ) }</span>
			</figcaption>
		</figure>
	);
}

/**
 * Review and create: the answers by step, each with Edit. The preview beside it is the steps' own.
 *
 * @param {Object}   props           Props.
 * @param {Object}   props.recipe    The recipe.
 * @param {Array}    props.sitePages Pages.
 * @param {Array}    props.menus     Saved menus.
 * @param {Array}    props.steps     The wizard's steps.
 * @param {Function} props.go        Go to a step.
 * @param {Element}  [props.commit]  What Create will do, when the footer is the shell's.
 * @param {Object}   props.pro       Which Pro steps are live.
 * @param {Object}   props.urls      Teaser links.
 * @param {boolean}  props.editor    In the block editor (tier 1): no Conditional headers.
 * @param {Array}    [props.samples] Mega menus' placeholders, as the preview counted them.
 * @return {Element} The review.
 */
function Review( { recipe, sitePages, menus, steps, go, commit, pro, urls, editor, samples = [] } ) {
	const links = mainLabels( recipe, sitePages, menus );
	const second = secondLabels( recipe, sitePages );
	const button = recipe.button;
	const buttonPage = sitePages.find( ( page ) => page.id === button.pageId )?.title ?? __( 'no page yet', 'jumpblocks' );
	const preset = PRESETS.find( ( p ) => p.id === recipe.preset )?.name ?? __( 'Start from scratch', 'jumpblocks' );

	const groups = [
		[ 'start', [ [ __( 'Starting point', 'jumpblocks' ), preset ] ] ],
		[
			'layout',
			[
				[ __( 'Row above', 'jumpblocks' ), LABELS.topRow[ recipe.topRow ] ],
				[ __( 'Logo', 'jumpblocks' ), LABELS.logoPosition[ recipe.logoPosition ] ],
				'start' === recipe.logoPosition && [ __( 'Menu position', 'jumpblocks' ), LABELS.menuAlignment[ recipe.menuAlignment ] ],
				[ __( 'Menu links', 'jumpblocks' ), linksText( recipe, links, menus ) ],
				[ __( 'Colors', 'jumpblocks' ), colorsText( recipe ) ],
			],
		],
		[
			'buttons',
			[
				[ __( 'Button', 'jumpblocks' ), button.isShown ? `“${ button.label }” → ${ buttonPage }, ${ 'solid' === button.style ? __( 'solid', 'jumpblocks' ) : __( 'outline', 'jumpblocks' ) }` : __( 'None', 'jumpblocks' ) ],
				button.isShown && [ __( 'On a phone', 'jumpblocks' ), LABELS.onPhone[ button.onPhone ] ],
				[ __( 'Search', 'jumpblocks' ), LABELS.search[ recipe.search.style ] ],
				[ __( 'Second menu', 'jumpblocks' ), recipe.secondMenu.isShown ? second.join( ', ' ) || __( 'On, no links yet', 'jumpblocks' ) : __( 'No', 'jumpblocks' ) ],
			],
		],
		pro.mega && 'pages' === recipe.mainMenu.source && [ 'mega', recipe.mainMenu.items.map( ( item ) => {
			const page = sitePages.find( ( p ) => p.id === item.pageId );
			const key = page?.slug ?? item.label;
			const name = item.label ?? page?.title ?? key;
			const type = recipe.megaMenus[ key ];
			// Placeholders it will create, so they are replaced, not shipped (SPEC.md › Placeholders).
			const count = ! type || 'plain' === type ? null : samples.find( ( s ) => s.label === name );
			return [
				name,
				count?.sample
					? sprintf(
						/* translators: 1: a mega menu layout, 2: placeholder items, 3: all its items. */
						__( '%1$s. %2$d of %3$d items are placeholders. Replace them in the editor.', 'jumpblocks' ),
						LABELS.mega[ type ],
						count.sample,
						count.items,
					)
					: LABELS.mega[ type ] ?? NO_DROPDOWN,
			];
		} ) ],
		[
			'mobile',
			[
				[ __( 'Folds into the menu button', 'jumpblocks' ), LABELS.menuFolds[ recipe.menuFolds ] ],
				[ __( 'Menu button side', 'jumpblocks' ), LABELS.menuButtonSide[ recipe.menuButtonSide ?? 'auto' ] ],
				[ __( 'Sticky', 'jumpblocks' ), 'off' === recipe.sticky ? __( 'No', 'jumpblocks' ) : LABELS.sticky[ recipe.sticky ] + ( recipe.shrinksWhenStuck ? __( ', shrinks', 'jumpblocks' ) : '' ) + ( 'same' !== recipe.colors.stuck ? `, ${ LABELS.colorsStuck[ recipe.colors.stuck ].toLowerCase() }` : '' ) ],
				[ __( 'Menu panel', 'jumpblocks' ), panelText( recipe.menuPanel ) ],
				[ __( 'Also in the panel', 'jumpblocks' ), alsoText( recipe ) ],
			],
		],
		pro.conditional && ! editor && [ 'conditional', COND_TYPES.map( ( [ key, name ] ) => [ name, LABELS.cond[ recipe.conditionalHeaders[ key ] ] ] ) ],
	].filter( Boolean );

	return (
		<div className="jb-hs-review">
			{ groups.map( ( [ key, items ] ) => {
				const s = steps.find( ( x ) => x.key === key );
				return (
					<section key={ key } className="jb-hs-review__group">
						<h3>
							{ s?.label }
							{ s?.pro && <span className="jb-ui-pro-badge">{ __( 'Pro', 'jumpblocks' ) }</span> }
							<button type="button" className="jb-hs-link" onClick={ () => go( key ) }>
								{ sprintf( /* translators: %s: a step name. */ __( 'Edit %s', 'jumpblocks' ), s?.label ) }
							</button>
						</h3>
						<dl>
							{ items.filter( Boolean ).map( ( [ k, v ] ) => (
								<div key={ k }>
									<dt>{ k }</dt>
									<dd>{ v }</dd>
								</div>
							) ) }
						</dl>
					</section>
				);
			} ) }
			{ ! editor && ! pro.conditional && (
				<ProTeaser
					title={ __( 'Conditional headers', 'jumpblocks' ) }
					description={ __( 'Use a different header on the home page, blog posts and more.', 'jumpblocks' ) }
					product={ __( 'Jumpstarter Pro', 'jumpblocks' ) }
					url={ urls.jumpstarterPro }
				/>
			) }
			{ commit }
		</div>
	);
}

export { SIZES };
