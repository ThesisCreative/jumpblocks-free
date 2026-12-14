/**
 * One row of the inspector: the cascade dot, the label, the override badges, the reset, and the
 * control itself.
 *
 * ## The descriptor, and why controls are declared as data
 *
 * The In Use tab and the search field both have to answer questions *about* controls without
 * rendering them — "which of these carry a value?", "which match the word 'space'?". That is only
 * possible if a control is a described thing rather than an anonymous piece of JSX. So a block
 * declares its panels as data:
 *
 * ```js
 * {
 *   id: 'fontSize',                       // primary attribute; also the React key
 *   attributes: [ 'fontSize' ],           // every attribute this control owns; defaults to [ id ]
 *   label: __( 'Font size' ),
 *   keywords: 'type scale big small',     // search synonyms; the label is matched separately
 *   responsive: true,                     // draw override badges
 *   everyScreen: ( attributes, breakpoint ) => [ 'borderColor' ],
 *                                         // in a responsive `library` row, the attributes it shows
 *                                         // that have one value for every screen size
 *   site: false,                          // there is a site-wide layer behind this one
 *   header: true,                         // draw the standard row header
 *   render: ( { values, setAttribute, attributes, setAttributes } ) => <TokenControl … />,
 * }
 * ```
 *
 * **`render` is a callback rather than a `kind` string on purpose.** The prototype dispatches on
 * `kind` because it had no component library; we do. A `kind` switch here would mean
 * reimplementing `BoxSpacingControl`, `ColorControl` and `TypographyControl` inside a dispatcher,
 * and every new control type would have to be added to it. A callback keeps the metadata
 * declarative — which is all search and In Use need — while leaving rendering to the components
 * that already exist.
 *
 * **`attributes` is a list because a control can own several.** `BoxSpacingControl` owns four
 * sides and draws one dot, so the dot has to answer for all four; `combinedSourceOf()` does that.
 * Without this, a padding control with only `left` set would read as unset.
 *
 * `header: false` is for controls that carry their own label — toggles, notes, buttons — where a
 * second label above them would be duplication.
 *
 * `half: true` makes the row half width, so two consecutive halves sit side by side. Used for
 * pairs a designer reads together — line height and letter spacing — and preferred over merging
 * them into one descriptor, which would cost each its own cascade dot, label and reset.
 *
 * `inline: true` puts the control *in* the header rather than below it. For a control whose whole
 * visual is a swatch and a readout, a full row underneath the label wastes a line each time, and a
 * panel with four colors wastes four. The label, the value and the swatch belong on one line.
 *
 * `tools` and `uiState` are for controls with their own switches that belong *in* the header — the
 * box control's steps/custom toggle and link button sit between the breakpoint badges and the
 * reset. Without this slot such a control has to draw a whole second header of its own, and that
 * header then has to reimplement the cascade dot, the badges and the reset. It did, and the two
 * drifted; a duplicated list is how `tagName` ended up offering options the block silently ignored.
 *
 * ```js
 * uiState: ( { attributes } ) => ( { mode: 'steps', linked: false } ),  // object or initializer
 * tools:   ( { ui, setUi, attributes, setAttributes } ) => <BoxTools … />,
 * ```
 *
 * Both `tools` and `render` receive the same `{ ui, setUi }`, so the switch in the header and the
 * control below it are looking at one piece of state rather than two copies. `setUi` merges, so a
 * caller changing `mode` does not have to restate `linked`.
 */

import { createContext, useState } from '@wordpress/element';
import { useBreakpoint } from './useBreakpoint.js';

import { combinedSourceOf, setForEveryScreen, SOURCES, valueUnlessDefault } from '../schema/cascade.js';
import { resolve, setAt } from '../schema/breakpoints.js';
import { GroupHeading, Row as GridRow } from '../library/structure.js';

/**
 * The settings UI state (grammar §5) for a cascade reading: where the shown value comes from.
 *
 * @param {Object} reading `combinedSourceOf()` result.
 * @return {string} `set` · `inherited` · `site` · `default`.
 */
export function uiStateOf( reading ) {
	switch ( reading?.source ) {
		case SOURCES.BLOCK:
			return 'set';
		case SOURCES.BREAKPOINT:
			return 'inherited';
		case SOURCES.SITE:
			return 'site';
		default:
			return 'default';
	}
}

/**
 * The label row's tools element, for a control drawn in the row's body that owns a mode track — the
 * size controls' Steps | Custom. It portals the track here so the track sits on the label row, after
 * the reserved reset slot, like every other row's (UI rules §1–§2). Null outside a `ControlRow`,
 * where the control draws its track in place.
 */
export const RowToolsSlot = createContext( null );

/**
 * The attributes a control owns.
 *
 * @param {Object} control Descriptor.
 * @return {string[]} Attribute names.
 */
export function ownedAttributes( control ) {
	return control.attributes ?? [ control.id ];
}

/**
 * Does any word in the query match this control?
 *
 * Matched against the label and an explicit synonym list, because designers do not search for our
 * vocabulary. "space" has to find padding, margin and letter spacing; "aos" has to find Motion.
 *
 * @param {Object} control Descriptor.
 * @param {string} query   Lowercased search text.
 * @return {boolean} True on a match.
 */
export function controlMatches( control, query ) {
	if ( ! query ) {
		return true;
	}
	const haystack = `${ control.label ?? '' } ${ control.keywords ?? '' }`.toLowerCase();
	return query
		.split( /\s+/ )
		.filter( Boolean )
		.every( ( word ) => haystack.includes( word ) );
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.control       Descriptor.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block attribute setter.
 * @param {Object}   [props.defaults]    `block.json` defaults, so a value merely restating one
 *                                       reads as unset rather than as a choice.
 * @return {Element} The row.
 */
export function ControlRow( { control, attributes, setAttributes, defaults = {} } ) {
	const [ breakpoint ] = useBreakpoint();

	const owned = ownedAttributes( control );

	// Read through the defaults, but *render* from the raw attributes: a select still has to show
	// "Paragraph" selected when `tagName` is its default, even though the dot must stay hollow.
	const values = owned.map( ( name ) =>
		valueUnlessDefault( attributes[ name ], defaults[ name ] ),
	);
	const reading = combinedSourceOf( values, breakpoint, { site: !! control.site } );

	/**
	 * Clear this control at the active breakpoint only.
	 *
	 * Resetting removes the key rather than writing a falsy value. The spec calls this out at
	 * §B.14 and it is load-bearing here too: absent means "ask the next layer", while an explicit
	 * `0` is a real override that stops the cascade. If reset wrote `0`, the dot could never go
	 * back to hollow and the In Use tab would count the control forever.
	 */
	const reset = () => {
		setAttributes(
			Object.fromEntries(
				owned.map( ( name ) => [
					name,
					setAt( attributes[ name ], breakpoint, undefined ),
				] ),
			),
		);
	};

	const setAttribute = ( name, value ) => setAttributes( { [ name ]: value } );

	// Control-local UI state shared by the header tools and the control body. Lazily initialized so
	// a descriptor can seed it from the block — radius starts linked when the four corners already
	// agree, which it can only know by looking at them.
	const [ ui, setUiState ] = useState( () =>
		( 'function' === typeof control.uiState
			? control.uiState( { attributes } )
			: control.uiState ) ?? {},
	);
	const setUi = ( patch ) => setUiState( ( prev ) => ( { ...prev, ...patch } ) );

	// `label` rides along because some controls need it for an accessible name — a compact color
	// swatch draws no text of its own, and "Color" on every swatch in the panel is not a name.
	const context = {
		values,
		setAttribute,
		attributes,
		setAttributes,
		breakpoint,
		ui,
		setUi,
		label: control.label,
	};

	// The label row's tools slot, for a control in the body that draws its own mode track there.
	const [ toolsSlot, setToolsSlot ] = useState( null );

	/*
	 * A settings-UI descriptor (`library: true`, Phase 3 of the Nov 19 standardization) draws its
	 * own library Row, label row included, so the shell adds nothing around it but the hooks search
	 * and In Use rely on. It gets the row's state and reset, and `at` / `put` that read and write at
	 * the active screen size when the control is responsive.
	 */
	// A group heading (grammar §1): names a part inside a section that holds several. Owns nothing.
	if ( control.heading ) {
		return <GroupHeading>{ control.label }</GroupHeading>;
	}

	if ( control.library ) {
		const responsive = !! control.responsive;
		const everyScreen = setForEveryScreen(
			Object.fromEntries( owned.map( ( name, i ) => [ name, values[ i ] ] ) ),
			responsive ? control.everyScreen?.( attributes, breakpoint ) ?? [] : owned,
			breakpoint,
		);
		const resetRow = everyScreen.length
			? () => setAttributes( Object.fromEntries( everyScreen.map( ( name ) => [ name, setAt( attributes[ name ], 'desktop', undefined ) ] ) ) )
			: reset;
		const rowState = everyScreen.length ? 'set' : uiStateOf( reading );
		return (
			<div className="jb-row jb-ui is-library" data-control={ control.id }>
				{ control.render( {
					...context,
					// A state-scoped descriptor (Button+'s Styles tab) answers for itself: set in
					// this state, inherited from Initial, or default; and its reset clears only this
					// state's value.
					state: control.stateOf ? control.stateOf( attributes ) : rowState,
					reset: control.resetOf ? () => setAttributes( control.resetOf( attributes ) ) : resetRow,
					at: ( value ) => ( responsive ? resolve( value, breakpoint ) : value ),
					put: ( value, next ) => ( responsive ? setAt( value, breakpoint, next ) : next ),
				} ) }
			</div>
		);
	}

	const body = (
		<RowToolsSlot.Provider value={ toolsSlot }>{ control.render( context ) }</RowToolsSlot.Provider>
	);

	if ( false === control.header ) {
		return (
			<div
				className={ control.half ? 'jb-row is-half' : 'jb-row' }
				data-control={ control.id }
			>
				{ body }
			</div>
		);
	}

	/*
	 * Every row draws the settings UI label row (grammar §3: label · dot · reset slot · trailing),
	 * including descriptors whose control is not a library one yet (Phase 3, 2026-11-19). Their tools
	 * (mode tracks) sit in the trailing slot; an inline control goes there too.
	 */
	const tools = <span className="jb-row__tools" ref={ setToolsSlot }>{ control.tools && control.tools( context ) }</span>;
	return (
		<div className={ control.half ? 'jb-row jb-ui is-half' : 'jb-row jb-ui' } data-control={ control.id }>
			<GridRow
				label={ control.label }
				state={ uiStateOf( reading ) }
				onReset={ reset }
				layout={ control.inline ? 'inline' : 'stacked' }
				trailing={ tools }
			>
				{ control.inline ? (
					<>
						{ tools }
						{ body }
					</>
				) : (
					body
				) }
			</GridRow>
		</div>
	);
}

export default ControlRow;
