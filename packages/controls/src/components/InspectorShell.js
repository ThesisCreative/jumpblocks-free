/**
 * The inspector shell — four intent-based tabs, a global search, collapsible sections, and the
 * In Use tab.
 *
 * Spec §B.6, and the template for every block that follows (§B.13). It lives in
 * `@jumpblocks/controls` rather than in a block's directory deliberately: the spec's own test is
 * that if any of this ends up inside the Text+ block, the exercise has failed.
 *
 * ## What it is fixing
 *
 * Kadence's Text (Adv) sidebar is three tabs over eleven accordions holding ~60 controls, and two
 * failures follow from that shape:
 *
 * 1. **You must know where a control lives before you can touch it.** Nothing is searchable, and
 *    General / Style / Advanced mirrors CSS concepts rather than intent, so "make the highlight
 *    smaller" and "make the text smaller" live in different places.
 * 2. **You cannot see what the block actually does.** Every control renders identically whether it
 *    carries a value or inherits one.
 *
 * Search fixes the first for anyone who knows what they want; the In Use tab fixes the second, and
 * is what makes the other three tabs affordable — the common read-path ("what is going on with
 * this block?") no longer requires navigating them at all.
 *
 * ## The parts that are ours rather than the spec's
 *
 * The breakpoint model is already built and better than the prototype's: `BreakpointSwitcher` is
 * backed by core's `getDeviceType`, so switching also resizes the canvas and stays in sync with
 * core's own preview dropdown. The prototype hand-rolls a triad because it has no editor to talk
 * to. We keep ours and take the prototype's override badges, which are the genuinely new half.
 *
 * The cascade dots report only layers that exist (ADR-013). The spec's four-layer model needs
 * §B.14's block-type defaults, which are deferred; a dot naming a layer we never built would be
 * the editor lying in the one place built to stop it.
 */

import { Fragment, useLayoutEffect, useMemo, useRef, useState } from '@wordpress/element';
import { useRefEffect } from '@wordpress/compose';
import { useSelect, useDispatch } from '@wordpress/data';
import { getBlockType, store as blocksStore } from '@wordpress/blocks';
import { applyFilters } from '@wordpress/hooks';
import {
	BlockIcon,
	store as blockEditorStore,
	useBlockDisplayInformation,
	useBlockEditContext,
} from '@wordpress/block-editor';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Button, Dropdown, MenuGroup, MenuItem, TextControl, Tooltip } from '@wordpress/components';

import { NEXT_CONTROL_PROPS } from './wp.js';

import { ControlRow, controlMatches, ownedAttributes } from './ControlRow.js';
import { BreakpointSwitcher } from './BreakpointSwitcher.js';
import { useBreakpoint } from './useBreakpoint.js';
import { KitIcon } from './kitIcons.js';

import { isSetAt } from '../schema/breakpoints.js';

import { isSetAnywhere, valueUnlessDefault, defaultsFrom } from '../schema/cascade.js';

/**
 * The four tabs, cut by intent rather than by CSS concept.
 *
 * Kadence's General tab is dissolved: tag, alignment and color belong with the other text
 * properties, and Link is a sub-object like Icon.
 */
export const TABS = [
	{ id: 'layout', label: __( 'Layout', 'jumpblocks' ), icon: 'tabLayout' },
	{ id: 'styles', label: __( 'Styles', 'jumpblocks' ), icon: 'tabStyles' },
	/*
	 * Shown as "Adv." (ADR-104): four tabs have to fit 280px beside the set-apart In Use tab.
	 * "Advanced" stays the accessible name and the tooltip, so nothing that reads it changes.
	 */
	{
		id: 'advanced',
		label: __( 'Advanced', 'jumpblocks' ),
		short: __( 'Adv.', 'jumpblocks' ),
		icon: 'tabAdvanced',
	},
	/*
	 * In Use sits **last**, and never opens on its own.
	 *
	 * It used to be first and to auto-open whenever the block carried any value — which is nearly
	 * every block — so most selections landed on a read-only summary of what had already been set
	 * rather than on the controls. It answers "what have I changed here", which is a question you
	 * ask after the three tabs you go to in order to change something.
	 */
	{ id: 'inuse', label: __( 'In Use', 'jumpblocks' ), icon: 'tabInUse' },
];

/**
 * A tab's icon: its own, else the default tab's with the same id, so a renamed tab keeps its icon
 * unless the block names another.
 *
 * @param {Object} entry Tab entry.
 * @return {string} KitIcon name.
 */
const tabIcon = ( entry ) => entry.icon ?? TABS.find( ( t ) => t.id === entry.id )?.icon;

/**
 * How many of a control's attributes are in use anywhere on the block.
 *
 * @param {Object} control    Descriptor.
 * @param {Object} attributes Block attributes.
 * @param {Object} defaults   `block.json` defaults.
 * @return {boolean} True when the control carries a value.
 */
function controlInUse( control, attributes, defaults ) {
	// A row whose value is part of an attribute (one binding in `metadata`) says for itself.
	if ( 'function' === typeof control.inUse ) {
		return control.inUse( attributes );
	}
	return ownedAttributes( control ).some( ( name ) =>
		isSetAnywhere( valueUnlessDefault( attributes[ name ], defaults[ name ] ) ),
	);
}

/**
 * One collapsible section.
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.section       Section descriptor.
 * @param {Array}    props.controls      Controls to draw — a filtered subset when searching.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block attribute setter.
 * @param {boolean}  props.open          Whether the body is shown.
 * @param {Function} props.onToggle      Toggles the section.
 * @param {boolean}  props.collapsible   False while searching, when all sections force open.
 * @param {boolean}  props.tint          Render on the In Use tint.
 * @param {string}   props.tag           Parent-tab name, shown on the In Use tab.
 * @param {Object}   props.defaults      `block.json` defaults.
 * @return {Element} The section.
 */
function Section( {
	section,
	controls,
	attributes,
	setAttributes,
	open,
	onToggle,
	collapsible,
	tint,
	tag,
	defaults,
} ) {
	const inUse = section.controls.filter( ( c ) => controlInUse( c, attributes, defaults ) ).length;

	return (
		<div className={ tint ? 'jb-section is-tinted' : 'jb-section' }>
			<Button
				className={ open ? 'jb-section__header is-open' : 'jb-section__header' }
				// A stable handle for tests and for anyone scripting the editor. Section titles are
				// translated and can be reworded, so matching on them is how a spec breaks for a
				// reason that has nothing to do with the behavior it checks.
				data-section={ section.id }
				onClick={ collapsible ? onToggle : undefined }
				aria-expanded={ collapsible ? open : undefined }
				disabled={ ! collapsible }
			>
				<span
					className={ inUse ? 'jb-section__dot is-set' : 'jb-section__dot' }
					aria-hidden="true"
				/>
				<span className="jb-section__title">{ section.title }</span>
				{ tag && <span className="jb-section__tag">{ tag }</span> }
				<span className="jb-section__meta">
					{ inUse
						? sprintf(
							/* translators: %d: number of settings in use. */
							__( '%d in use', 'jumpblocks' ),
							inUse,
						)
						: '' }
				</span>
				{ collapsible && (
					<span
						className={ open ? 'jb-section__chevron is-open' : 'jb-section__chevron' }
						aria-hidden="true"
					/>
				) }
			</Button>

			{ open && (
				<div className="jb-section__body">
					{ controls.map( ( control ) => {
						const row = (
							<ControlRow
								key={ control.id }
								control={ control }
								attributes={ attributes }
								setAttributes={ setAttributes }
								defaults={ defaults }
							/>
						);
						// Search still finds a setting that does nothing right now, dimmed and saying why (disco feedback w1).
						return control.offInSearch ? (
							<div key={ control.id } className="jb-control-off">
								{ row }
								<p className="jb-panel-hint jb-control-off__why">
									{ control.offNote ?? __( 'Not used with the current settings.', 'jumpblocks' ) }
								</p>
							</div>
						) : row;
					} ) }
				</div>
			) }
		</div>
	);
}

/**
 * @param {Object}   props                   Component props.
 * @param {Array}    props.panels            Section descriptors — see `ControlRow` for the shape.
 *                                           Falsy entries are dropped, because a section helper is
 *                                           allowed to return null to omit itself.
 * @param {Object}   props.attributes        Block attributes.
 * @param {Function} props.setAttributes     Block attribute setter.
 * @param {Object}   [props.attributeSchema] The block's `block.json` `attributes`. Used to tell a
 *                                           declared default apart from a choice — without it a
 *                                           control like `tagName` reads as in use forever.
 * @param {string}   [props.emptyNote]       Footer text when nothing is set. A block whose defaults
 *                                           come from an ancestor should say so here; it is the one
 *                                           place a designer learns the cascade exists.
 * @param {string}   [props.clientId]        This block, for the ancestor trail.
 * @param {Object}   [props.scope]           `{ tab, render }` — a scope switcher pinned to the one
 *                                           tab it governs, such as the Button+'s interaction
 *                                           state. Rendered above the sections, hidden while
 *                                           searching, because search crosses tabs (ADR-023).
 * @param {string}   [props.defaultTab]      Which tab opens. Tab *order* is fixed across every
 *                                           block — a panel whose tabs move is one you re-read
 *                                           every time — but which one leads is the block's to
 *                                           answer. Ignored when the block has no such tab, so it
 *                                           can never open an empty panel.
 * @param {Array}    [props.tabs]            Tabs overriding the default label and order, as
 *                                           `{ id, label }`. `inuse` is always appended, so a
 *                                           block cannot drop it. Used where a generic name buries
 *                                           the block's own subject — the Text block leads with
 *                                           "Text" rather than "Styles".
 * @return {Element} The inspector.
 */
export function InspectorShell( {
	panels: givenPanels,
	attributes,
	setAttributes,
	attributeSchema,
	emptyNote,
	clientId,
	scope,
	defaultTab,
	tabs,
} ) {
	/*
	 * Absent sections are dropped here, once, rather than by every caller.
	 *
	 * `customCssSection()` is documented to return **null** when the session may not write CSS, and
	 * `visibilitySection()` and friends may grow the same shape. Every block spread those helpers
	 * straight into its list, so a null reached this component and the first `section.controls`
	 * threw — which in the Site Editor, where there is no current post and the capability resolves
	 * to false, meant *every* block carrying a Custom CSS section rendered
	 * "This block has encountered an error and cannot be previewed."
	 *
	 * Filtering in each caller would work and would be four places to forget. The contract says a
	 * section may be absent; the component that consumes sections is where absence is handled.
	 */
	/*
	 * The block being edited, from the edit context when the caller passed no `clientId`: its name
	 * gives the registered defaults, without which a `block.json` default (`exclusive: false`) read as
	 * set on every block that passed neither `clientId` nor `attributeSchema`.
	 */
	const editing = useBlockEditContext()?.clientId;
	// The title, the trail and the panel filters need it too: Accordion+ passed none and its header was blank (QA 2026-12-05).
	const self = clientId || editing;
	const blockName = useSelect(
		( select ) => ( self ? select( blockEditorStore ).getBlockName( self ) : null ),
		[ self ],
	);

	/*
	 * `jumpblocks.panelSections` lets another plugin add a section, or controls to one, by id —
	 * JumpBlocks Pro's Animation section and audience rules arrive this way (ADR-091). Filtered after
	 * the nulls are dropped, and again after, so a filter can neither see nor return a hole.
	 */
	const panels = useMemo(
		() =>
			applyFilters(
				'jumpblocks.panelSections',
				( givenPanels ?? [] ).filter( Boolean ),
				blockName,
				self,
			).filter( Boolean ),
		[ givenPanels, blockName, self ],
	);

	/*
	 * The chain above this block, nearest last. Read here rather than passed in so every block gets
	 * it without remembering to ask — a trail that only some blocks have is worse than none.
	 */
	const { ancestors, blockTitle } = useSelect(
		( select ) => {
			const store = select( blockEditorStore );
			/*
			 * Variation-aware, as the name in the header block is: a Modal inserted as "Pro Video
			 * Popup" is called that in the breadcrumb too, not "Pro Modal" beside its own name.
			 */
			const name = ( id ) => {
				const type = store.getBlockName( id );
				const variation = select( blocksStore ).getActiveBlockVariation?.(
					type,
					store.getBlockAttributes( id ),
				);
				return variation?.title ?? getBlockType( type )?.title ?? __( 'Block', 'jumpblocks' );
			};
			return {
				blockTitle: self ? name( self ) : '',
				ancestors: self
					? store
						.getBlockParents( self )
						.map( ( id ) => ( { clientId: id, title: name( id ) } ) )
					: [],
			};
		},
		[ self ],
	);
	const { selectBlock } = useDispatch( blockEditorStore );

	const proTeaser = useMemo(
		() => applyFilters( 'jumpblocks.proTeaser', null, blockName ),
		[ blockName ],
	);

	/*
	 * The breadcrumb shows at most three parents (ADR-104). Deeper than that, it starts with a "…"
	 * button whose menu holds the hidden ones, so the trail is always one line.
	 */
	const CRUMBS = 3;
	const hiddenAncestors = ancestors.slice( 0, Math.max( 0, ancestors.length - CRUMBS ) );
	const shownAncestors = ancestors.slice( -CRUMBS );
	const [ findOpen, setFindOpen ] = useState( false );

	/*
	 * `null` means "not chosen yet", which is not the same as choosing In Use.
	 *
	 * The tab used to default to `inuse` outright, so the moment a block gained its first value the
	 * panel jumped there — mid-edit, away from the control someone had just used. Blocks that write
	 * defaults on insert (the Row) hid this, because they were never empty; the Button+ starts
	 * with nothing and surfaced it immediately.
	 *
	 * Now the automatic choice is made **once**, on the first render, and a later click pins it.
	 */
	const [ requestedTab, setTab ] = useState( null );
	const autoTab = useRef( null );
	const [ query, setQuery ] = useState( '' );
	const [ open, setOpen ] = useState( {} );
	// Subscribed so the strip re-renders when the screen size changes.
	useBreakpoint();

	// The registered type as well as `block.json`, so attributes another plugin declares have defaults too.
	const defaults = useMemo(
		() => defaultsFrom( { ...( ( blockName && getBlockType( blockName )?.attributes ) || {} ), ...( attributeSchema ?? {} ) } ),
		[ attributeSchema, blockName ],
	);

	const search = query.trim().toLowerCase();
	const searching = search.length > 0;

	const totalInUse = useMemo(
		() =>
			panels.reduce(
				( n, section ) =>
					n + section.controls.filter( ( c ) => controlInUse( c, attributes, defaults ) ).length,
				0,
			),
		[ panels, attributes, defaults ],
	);

	/*
	 * A block may rename its tabs and reorder them. `tabs` is that override, defaulting to `TABS`.
	 *
	 * The note below this says tab order is fixed, and that reasoning still holds for the general
	 * case: a panel whose tabs move between blocks is a panel you have to read every time. The
	 * override exists because a block whose whole subject *is* one of the tabs reads badly under a
	 * generic name — the Text block's first tab is "Text", holding its type, font, highlight, icon,
	 * border and link, and calling that "Styles" while "Layout" sits to its left buries the thing a
	 * designer opened the block to change. `inuse` is always appended, so a block cannot lose it.
	 */
	const tabSet = tabs ? [ ...tabs, ...TABS.filter( ( t ) => 'inuse' === t.id ) ] : TABS;

	const tabLabel = ( id ) => tabSet.find( ( t ) => t.id === id )?.label ?? '';

	/**
	 * `hidden` — a descriptor that does not apply right now.
	 *
	 * **This is not for hiding controls**, and the distinction is the whole reason it is safe.
	 * Gating a *control* on state is what buried Highlight+'s settings behind a text selection,
	 * where neither browsing nor searching could find them. This is for notices that explain why
	 * something is not taking effect — the control they describe is always present and always
	 * editable, and the notice is the alternative to a setting that looks applied while the page
	 * renders otherwise.
	 *
	 * The one control it hides is the Row's Column layout, off Desktop (ADR-048): its widths exist
	 * only at Desktop, so wherever it was found it could only change a screen you are not looking at.
	 *
	 * It applies to search too, deliberately: a notice about a conflict that does not exist is not
	 * a useful search result.
	 *
	 * @param {Object} control Descriptor.
	 * @return {boolean} True when the control should render.
	 */
	const applies = ( control ) =>
		'function' !== typeof control.hidden || ! control.hidden( attributes );

	/**
	 * `when` — a control that does not apply to the block's current configuration.
	 *
	 * Distinct from `hidden`, and the distinction is deliberate rather than a near-duplicate.
	 * `hidden` suppresses a *notice* everywhere, including search, because a notice about a
	 * conflict that does not exist is not a useful search result. `when` suppresses a *control*
	 * from the tab view **only**.
	 *
	 * Both halves of that are load-bearing:
	 *
	 * - **Hidden in the tab**, because a control that cannot affect anything is a control that
	 *   lies. Column widths on a one-column row, or a max-width while the row inherits the
	 *   theme's, would sit there looking operable and do nothing (Principle 5).
	 * - **Still found by search, and still counted by In Use**, because gating a control on state
	 *   is exactly what buried Highlight+'s settings where neither browsing nor searching could
	 *   reach them. A designer typing "max width" has to find it and learn why it is off.
	 *
	 * A value set while a control applied is not cleared when it stops applying — switching a row
	 * back to two columns restores the widths it had. That is why In Use keeps counting it.
	 *
	 * @param {Object} control Descriptor.
	 * @return {boolean} True when the control applies right now.
	 */
	const inConfiguration = ( control ) =>
		'function' !== typeof control.when || control.when( attributes );

	// What to show: searching cuts across every tab; In Use filters to controls carrying values;
	// otherwise it is the plain contents of the active tab.
	/*
	 * With nothing in use there is no In Use tab, so a block that landed there would show an empty
	 * panel. Falling through to Styles keeps the first thing a designer sees useful.
	 *
	 * **Declared before `visible`**, which reads it. Below the memo it is in the temporal dead zone,
	 * and the whole inspector fails to mount — every panel in the editor came up as a bare block
	 * card with no error visible on the page.
	 */
	/*
	 * Which tabs this block actually has.
	 *
	 * Not every block has every tab. The Button Group holds nothing visual, so it declares no
	 * `styles` section and must not show a Styles tab — that is honest rather than unfinished
	 * (ADR-023), and an empty tab invites filling it.
	 *
	 * This also fixes the fallback below, which used to hardcode `styles`: a Layout-only block
	 * opened onto a tab it did not have and showed an empty panel, which reads as a broken block
	 * rather than as a block with nothing there.
	 */
	const tabsPresent = useMemo( () => {
		// A tab whose every control is off for this configuration (a Loop's carousel styles, in a grid) is not shown either.
		const present = new Set(
			panels
				.filter( ( section ) => section.controls.some( ( c ) => applies( c ) && inConfiguration( c ) ) )
				.map( ( section ) => section.tab ),
		);
		return tabSet.filter( ( entry ) => 'inuse' === entry.id || present.has( entry.id ) );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ panels, tabs, attributes ] );

	/*
	 * Which tab a block opens on.
	 *
	 * Tab order is fixed — Layout, Styles, Advanced, In Use — because a panel whose tabs move between
	 * blocks is a panel you have to read every time. *Which* one opens is a different question, and
	 * it is the block's to answer: on a list the first decision is nearly always stack-or-inline and
	 * one-column-or-three, which changes what every other setting means.
	 *
	 * Honored only when the block actually has that tab, so a `defaultTab` naming a tab whose
	 * sections were all filtered out cannot open an empty panel.
	 */
	const firstRealTab =
		( defaultTab && tabsPresent.some( ( entry ) => entry.id === defaultTab ) ? defaultTab : null ) ??
		tabsPresent.find( ( entry ) => 'inuse' !== entry.id )?.id ??
		'styles';

	/*
	 * **Selection always opens the first tab, never In Use.**
	 *
	 * This was `totalInUse > 0 ? 'inuse' : firstRealTab`, so any block carrying a single value opened
	 * on a summary instead of on its controls. Selecting a block is the start of changing it, and the
	 * panel should open where the changing happens. In Use is one click away and still counts
	 * everything; it is simply no longer the thing you land on.
	 *
	 * Still captured once, so a value set while the panel is open cannot move the tab under the
	 * pointer.
	 */
	if ( null === autoTab.current ) {
		autoTab.current = firstRealTab;
	}

	const chosen = requestedTab ?? autoTab.current;
	const tab = tabsPresent.some( ( entry ) => entry.id === chosen ) ? chosen : firstRealTab;

	const visible = useMemo( () => {
		if ( searching ) {
			return panels
				.map( ( section ) => ( {
					section,
					controls: section.controls.filter(
						( c ) => applies( c ) && controlMatches( c, search ) &&
							// A hint (no attributes) about a state that is not on is noise, even in search.
							( inConfiguration( c ) || ! Array.isArray( c.attributes ) || c.attributes.length ),
					).map( ( c ) => ( inConfiguration( c ) ? c : { ...c, offInSearch: true } ) ),
					tag: tabLabel( section.tab ),
				} ) )
				.filter( ( entry ) => entry.controls.length );
		}
		if ( 'inuse' === tab ) {
			return panels
				.map( ( section ) => ( {
					section,
					controls: section.controls.filter(
						( c ) => applies( c ) && controlInUse( c, attributes, defaults ),
					),
					tag: tabLabel( section.tab ),
				} ) )
				.filter( ( entry ) => entry.controls.length );
		}
		return panels
			.filter( ( section ) => section.tab === tab )
			.map( ( section ) => ( {
				section,
				controls: section.controls.filter( ( c ) => applies( c ) && inConfiguration( c ) ),
				tag: '',
			} ) )
			// A section whose every control is inapplicable is a heading over an empty box.
			.filter( ( entry ) => entry.controls.length );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ panels, attributes, defaults, tab, search, searching ] );

	/*
	 * Off Initial, settings that cannot vary by state collapse into one grey row (ADR-104).
	 *
	 * Only on the scope's own tab, only when the block says which attributes are stateful
	 * (`scope.stateful`), and never while searching — search must still find everything.
	 */
	const stateScoped =
		!! scope?.stateful &&
		!! scope.state &&
		'default' !== scope.state &&
		scope.tab === tab &&
		! searching;
	const sectionVaries = ( section ) =>
		section.controls.some( ( control ) =>
			ownedAttributes( control ).some( ( attr ) => scope.stateful.includes( attr ) ),
		);
	const sameEveryState = stateScoped
		? visible.filter( ( entry ) => ! sectionVaries( entry.section ) )
		: [];
	const shown = stateScoped ? visible.filter( ( entry ) => sectionVaries( entry.section ) ) : visible;

	const collapsible = ! searching;
	const inUseTab = 'inuse' === tab && ! searching;

	// Only the first section of a tab starts open. Eleven accordions all open is the wall of
	// controls this shell exists to avoid; all closed makes the panel look empty.
	const isOpen = ( sectionId, index ) =>
		! collapsible || ( open[ sectionId ] ?? 0 === index );

	// "Collapse all" once every section is open; "Expand all" otherwise (ADR-105).
	const everyOpen = visible.every( ( entry, i ) => isOpen( entry.section.id, i ) );

	/*
	 * Tell the block inspector which of our tabs is showing, so core's own panel can follow it.
	 *
	 * Core renders its **Advanced** panel — the HTML anchor and the additional CSS class — as a
	 * sibling of this shell, outside our tabs. So it sat below Layout, below Styles and below
	 * Advanced, all three, on every block we ship. Reported as "Advanced shows under each of the
	 * block's 3 settings tabs… on ALL of our JumpBlocks".
	 *
	 * There is no slot to move it into, so the tab is published as a data attribute on the shared
	 * ancestor and one rule in `style.css` hides core's panel unless our Advanced tab is the one on
	 * screen. The attribute exists **only while this shell is mounted**, which is only for our own
	 * blocks — so a core block's Advanced panel is untouched, and the rule cannot strand it if a
	 * future refactor stops rendering us.
	 */
	const inspector = useRefEffect(
		( node ) => {
			const host = node.closest( '.block-editor-block-inspector' );

			if ( ! host ) {
				return undefined;
			}

			host.setAttribute( 'data-jb-tab', tab );

			return () => host.removeAttribute( 'data-jb-tab' );
		},
		[ tab ],
	);

	/*
	 * The block's own icon and title, as core's block card shows them — variation-aware, so a Row
	 * inserted as "Hero" says so. Core's card is hidden while the shell is mounted (style.css): the
	 * header block below is where the name lives now (ADR-105).
	 */
	const blockInfo = useBlockDisplayInformation( self );

	const findShown = findOpen || searching;

	const resetAll = () => {
		const all = panels.flatMap( ( section ) => section.controls );
		const patch = Object.fromEntries( all.flatMap( ownedAttributes ).map( ( name ) => [ name, undefined ] ) );
		// A row that owns part of an attribute (`inUse`) resets its part, each seeing the last one's result.
		for ( const control of all ) {
			if ( control.inUse && control.resetOf ) {
				Object.assign( patch, control.resetOf( { ...attributes, ...patch } ) );
			}
		}
		setAttributes( patch );
	};

	/*
	 * Tabs stick (grammar §1) under whatever the sidebar keeps stuck above them: WordPress's own
	 * Post · Block header is sticky in the same scroller, so a plain `top: 0` slides the tabs
	 * underneath it. Measured rather than hard-coded, so a core change to that header's height, or
	 * a host with no such header (the hub), still lines up.
	 */
	const tabsRef = useRef();
	useLayoutEffect( () => {
		const strip = tabsRef.current;
		const header = strip?.closest( '.interface-complementary-area' )?.querySelector( '.interface-complementary-area-header' );
		if ( ! strip || ! header || 'undefined' === typeof window.ResizeObserver ) {
			return undefined;
		}
		const place = () => {
			strip.style.top = 'sticky' === window.getComputedStyle( header ).position ? `${ header.getBoundingClientRect().height }px` : '';
		};
		const observer = new window.ResizeObserver( place );
		observer.observe( header );
		place();
		return () => observer.disconnect();
	}, [] );

	return (
		// A block with its own Dynamic content section: WordPress's Attributes panel is hidden for it (style.css).
		<div className={ panels.some( ( section ) => 'dynamicContent' === section.id ) ? 'jb-inspector has-dynamic' : 'jb-inspector' } ref={ inspector }>
			{ /*
			 * The header block (ADR-105): breadcrumbs, block name, tool row — one block tinted from
			 * the admin color, with no dividers inside it.
			 */ }
			<div className="jb-inspector__head">
				{ /*
				 * The ancestor trail.
				 *
				 * Clicking a row's text selects the innermost block, so reaching the Row's own
				 * settings meant two hops through Gutenberg's breadcrumb — which sits at the far
				 * bottom-left of the screen, the opposite corner from the panel it leads to. This
				 * puts the trail where the destination is.
				 *
				 * At most three parents; deeper than that it starts with a "…" menu of the rest, so
				 * the trail is always one line.
				 */ }
				{ ancestors.length > 0 && (
					<nav className="jb-inspector__trail" aria-label={ __( 'Block ancestors', 'jumpblocks' ) }>
						{ hiddenAncestors.length > 0 && (
							<>
								<Dropdown
									popoverProps={ { placement: 'bottom-start' } }
									renderToggle={ ( { isOpen: menuOpen, onToggle } ) => (
										<Button
											className="jb-inspector__more"
											onClick={ onToggle }
											aria-expanded={ menuOpen }
											label={ __( 'Show hidden parent blocks', 'jumpblocks' ) }
											showTooltip
										>
											…
										</Button>
									) }
									renderContent={ ( { onClose } ) => (
										<MenuGroup>
											{ hiddenAncestors.map( ( ancestor ) => (
												<MenuItem
													key={ ancestor.clientId }
													onClick={ () => {
														selectBlock( ancestor.clientId );
														onClose();
													} }
												>
													{ ancestor.title }
												</MenuItem>
											) ) }
										</MenuGroup>
									) }
								/>
								<span className="jb-inspector__crumb-sep" aria-hidden="true">›</span>
							</>
						) }
						{ shownAncestors.map( ( ancestor ) => (
							<span key={ ancestor.clientId } className="jb-inspector__crumb">
								<Tooltip text={ ancestor.title }>
									<Button
										className="jb-inspector__ancestor"
										variant="link"
										onClick={ () => selectBlock( ancestor.clientId ) }
									>
										{ ancestor.title }
									</Button>
								</Tooltip>
								<span className="jb-inspector__crumb-sep" aria-hidden="true">›</span>
							</span>
						) ) }
						<span className="jb-inspector__ancestor is-current" title={ blockTitle }>
							{ blockTitle }
						</span>
					</nav>
				) }

				<h2 className="jb-inspector__name">
					{ blockInfo?.icon && (
						<span className="jb-inspector__name-icon" aria-hidden="true">
							<BlockIcon icon={ blockInfo.icon } />
						</span>
					) }
					<span className="jb-inspector__name-text">{ blockInfo?.title ?? blockTitle }</span>
				</h2>

				{ /*
				 * The tool row: screen size · Expand all · Find.
				 *
				 * Find is a search icon until it is used, then a field across the space Expand all
				 * used; screen size stays. The input is always mounted — collapsed, not absent — so
				 * focus, typing and every caller that fills it by placeholder keep working. It stays
				 * open while it holds text; × closes it and clears the query.
				 */ }
				<div className={ findShown ? 'jb-inspector__tools is-finding' : 'jb-inspector__tools' }>
					<BreakpointSwitcher
						label={ __( 'Screen size', 'jumpblocks' ) }
						isSet={ ( name ) =>
							'desktop' !== name &&
							panels.some( ( section ) =>
								section.controls.some( ( control ) =>
									ownedAttributes( control ).some( ( attr ) =>
										isSetAt(
											valueUnlessDefault( attributes[ attr ], defaults[ attr ] ),
											name,
										),
									),
								),
							)
						}
					/>
					{ collapsible && ! inUseTab && ! findShown && visible.length > 0 && (
						<Button
							className="jb-inspector__toggle-all"
							variant="link"
							onClick={ () =>
								setOpen(
									Object.fromEntries(
										visible.map( ( entry ) => [ entry.section.id, ! everyOpen ] ),
									),
								)
							}
						>
							{ everyOpen
								? __( 'Collapse all', 'jumpblocks' )
								: __( 'Expand all', 'jumpblocks' ) }
						</Button>
					) }
					<div className={ findShown ? 'jb-inspector__find-wrap is-open' : 'jb-inspector__find-wrap' }>
						<span className="jb-inspector__find-icon" aria-hidden="true">
							<KitIcon name="search" />
						</span>
						<TextControl
							className="jb-inspector__search"
							value={ query }
							onChange={ setQuery }
							placeholder={ __( 'Find a setting', 'jumpblocks' ) }
							label={ __( 'Find a setting', 'jumpblocks' ) }
							hideLabelFromVision
							onFocus={ () => setFindOpen( true ) }
							onBlur={ () => setFindOpen( false ) }
							onKeyDown={ ( event ) => {
								if ( 'Escape' === event.key ) {
									setQuery( '' );
									event.currentTarget.blur();
								}
							} }
							{ ...NEXT_CONTROL_PROPS }
						/>
						{ searching && (
							<Button
								className="jb-inspector__find-clear"
								size="small"
								label={ __( 'Close search', 'jumpblocks' ) }
								onClick={ () => {
									setQuery( '' );
									setFindOpen( false );
								} }
							>
								<KitIcon name="close" />
							</Button>
						) }
					</div>
				</div>
			</div>

			<div className="jb-inspector__tabs" role="tablist" ref={ tabsRef }>
				{ /*
				 * Icon over label; the active tab is solid admin color (ADR-105).
				 *
				 * The In Use tab disappears at zero rather than offering an empty list. On a Column —
				 * which usually holds nothing of its own — a tab reading `In Use 0` beside an empty
				 * panel is correct and reads like a fault.
				 */ }
				{ tabsPresent
					.filter( ( entry ) => 'inuse' !== entry.id || totalInUse > 0 )
					.map( ( entry ) => {
						const active = entry.id === tab && ! searching;
						const isInUse = 'inuse' === entry.id;
						return (
							<Button
								key={ entry.id }
								role="tab"
								aria-selected={ active }
								aria-label={ entry.short ? entry.label : undefined }
								label={ entry.short ? entry.label : undefined }
								showTooltip={ !! entry.short }
								className={ active ? 'jb-tab is-active' : 'jb-tab' }
								data-tab={ entry.id }
								onClick={ () => {
									setTab( entry.id );
									setQuery( '' );
								} }
							>
								<span className="jb-tab__icon" aria-hidden="true">
									<KitIcon name={ tabIcon( entry ) } size={ 20 } />
									{ isInUse && totalInUse > 0 && (
										<span className="jb-tab__count">{ totalInUse }</span>
									) }
								</span>
								<span className="jb-tab__label">{ entry.short ?? entry.label }</span>
							</Button>
						);
					} ) }
			</div>

			{ /* No banner off Desktop (R13): the selected button and the canvas say it. */ }

			{ /*
			 * The state row (ADR-105): only on the tab whose values vary by state (ADR-023),
			 * directly under the tabs — the live preview of the chosen state, then the full-width
			 * Initial · Hover · Focus track.
			 *
			 * Hidden while searching: search crosses tabs, so a scope pinned to one of them would be
			 * claiming authority over results it does not govern.
			 */ }
			{ scope && scope.tab === tab && ! searching && ( scope.render || scope.strip ) && (
				<div className="jb-inspector__state">
					{ scope.render }
					{ scope.strip && <div className="jb-inspector__state-row">{ scope.strip }</div> }
				</div>
			) }

			<div className={ inUseTab ? 'jb-inspector__body is-tinted' : 'jb-inspector__body' }>
				{ inUseTab && totalInUse > 0 && (
					<p className="jb-inspector__summary">
						{ sprintf(
							/* translators: %d: number of settings in use. */
							_n(
								'%d setting is in use on this block. Everything else follows your theme.',
								'%d settings are in use on this block. Everything else follows your theme.',
								totalInUse,
								'jumpblocks',
							),
							totalInUse,
						) }
					</p>
				) }

				{ inUseTab && 0 === totalInUse && (
					<div className="jb-inspector__empty">
						<p className="jb-inspector__empty-title">
							{ __( 'Nothing is set on this block.', 'jumpblocks' ) }
						</p>
					</div>
				) }

				{ searching && ! visible.length && (
					<div className="jb-inspector__empty">
						<p className="jb-inspector__empty-title">
							{ __( 'No setting matches', 'jumpblocks' ) }
						</p>
						<p className="jb-inspector__empty-body">
							{ __(
								'Try a plain word — “space”, “size”, “color”.',
								'jumpblocks',
							) }
						</p>
					</div>
				) }

				{ sameEveryState.length > 0 && (
					<p className="jb-same-every-state">
						<strong>{ __( 'Same in every state', 'jumpblocks' ) }</strong>
						{ /* Each name goes to its section: back to Initial, where it is set, and open. */ }
						<span>
							{ sameEveryState.map( ( entry, i ) => (
								<Fragment key={ entry.section.id }>
									{ i > 0 && ' · ' }
									{ scope.onState ? (
										<button
											type="button"
											className="jb-same-every-state__link"
											onClick={ () => {
												setOpen( ( prev ) => ( { ...prev, [ entry.section.id ]: true } ) );
												scope.onState( 'default' );
											} }
										>
											{ entry.section.title }
										</button>
									) : (
										entry.section.title
									) }
								</Fragment>
							) ) }
						</span>
					</p>
				) }

				{ shown.map( ( entry, index ) => (
					<Section
						key={ entry.section.id }
						section={ entry.section }
						controls={ entry.controls }
						attributes={ attributes }
						setAttributes={ setAttributes }
						collapsible={ collapsible }
						tint={ inUseTab }
						tag={ entry.tag }
						defaults={ defaults }
						open={ isOpen( entry.section.id, index ) }
						onToggle={ () =>
							setOpen( ( prev ) => ( {
								...prev,
								[ entry.section.id ]: ! isOpen( entry.section.id, index ),
							} ) )
						}
					/>
				) ) }
			</div>

			{ proTeaser && (
				/*
				 * One compact row naming every Pro section this block would gain (R12). Supplied by
				 * the `jumpblocks.proTeaser` filter; JumpBlocks Pro returns null for it.
				 */
				<p className="jb-pro-teaser">
					<span className="jb-pro-badge">{ __( 'PRO', 'jumpblocks' ) }</span>
					<span>
						{ sprintf(
							/* translators: %s: list of Pro section names, e.g. "Scroll animation, Audience rules". */
							__( 'Add %s with JumpBlocks Pro.', 'jumpblocks' ),
							proTeaser.sections.join( ', ' ),
						) }{ ' ' }
						<a href={ proTeaser.url } target="_blank" rel="noreferrer">
							{ __( 'Learn more', 'jumpblocks' ) }
						</a>
					</span>
				</p>
			) }

			{ /*
			 * The footer is the **action**, not a second statement of the count: "Reset all N" sits
			 * at the foot (ADR-105). With nothing set it says what the state means instead — which
			 * on a Column is also the one place a designer learns the cascade exists.
			 */ }
			<div className="jb-inspector__footer">
				<span
					className={ totalInUse ? 'jb-section__dot is-set' : 'jb-section__dot' }
					aria-hidden="true"
				/>
				{ totalInUse ? (
					<Button className="jb-inspector__reset-all" variant="link" onClick={ resetAll }>
						{ sprintf(
							/* translators: %d: number of settings that would be cleared. */
							__( 'Reset all %d', 'jumpblocks' ),
							totalInUse,
						) }
					</Button>
				) : (
					<span className="jb-inspector__footer-note">
						{ emptyNote ?? __( 'Nothing set here yet', 'jumpblocks' ) }
					</span>
				) }
			</div>
		</div>
	);
}

export default InspectorShell;
