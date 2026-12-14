/**
 * The box control — padding, margin, border radius.
 *
 * One container, four cells, captions inside, and a step slider below. Built to
 * `docs/design/box-control.md`, which carries the design bundle's rules and every place we depart
 * from them.
 *
 * ## The structure is load-bearing
 *
 * The container owns the border, background, radius and `overflow`. A cell owns nothing but a
 * right-hand divider. An input owns nothing at all. Get that wrong — put the border on each cell —
 * and every side becomes its own box, the caption has no home but outside it, and four values that
 * are one property read as four unrelated fields. **Linked is a grid change, not a new layout**:
 * `repeat(4, 1fr)` becomes `1fr`, same container, same cell component, caption reads "All sides".
 * The moment the collapsed cell gets its own wrapper you get a box inside a box.
 *
 * ## Why the steps dropdown became a slider
 *
 * Each cell used to open a listbox. With nine stops the menu overflowed the panel, covered the
 * sections beneath it, and still needed scrolling to reach the large end — which is exactly where
 * hero padding lives. One slider reaches any stop in a single gesture and covers nothing.
 *
 * The four cells become the *picker*: click one to aim the slider at that side. The bar stays a map
 * of all four values while you edit one of them, which is the comparison a designer is actually
 * making. Four stacked sliders would cost about 190px and answer a question nobody asked.
 *
 * A real `input[type=range]` at `opacity: 0` sits over the track, so dragging, arrow keys, Home/End
 * and screen-reader support come free. Hand-rolled pointer maths would reimplement all of it worse.
 *
 * ## Two modes, and why ours cannot work quite the way the bundle describes
 *
 * The bundle stores steps and custom values in separate attributes so toggling destroys neither.
 * Our value shape already carries both — `{ token, custom }`, per `attributes.md` §3.2 — so we keep
 * our schema and adopt the interface.
 *
 * But our resolution rule is `custom ?? token`: one value, one rendered output. If steps mode merely
 * *displayed* the token while a custom value stayed stored, the page would keep rendering the custom
 * one while the panel showed a step. That is Principle 5 broken by a mode toggle. So switching to
 * steps genuinely clears `custom` and stashes it in component state to restore. Lossless across the
 * toggle, not across a reload — an honest editor beats a durable undo buffer.
 *
 * Switching the other way invents nothing: a side holding only a token needs no write, because
 * `custom ?? token` keeps rendering exactly what it rendered, and the empty field carries the step's
 * name as its placeholder.
 *
 * `BoxSpacingControl` drives four *sides*, `BoxRadiusControl` four *corners*. They differ only in
 * which parts they name and which scale they read.
 */

import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { BREAKPOINT_LABELS } from './BreakpointSwitcher.js';
import { useBreakpoint } from './useBreakpoint.js';
import { ModeTrack } from './ModeTrack.js';

import {
	DEFAULTS,
	SCALES,
	currentTokenFor,
	isKnownToken,
	isLegacyToken,
	toCssVar,
	tokenIdsFor,
} from '../schema/tokens.js';
import { inheritedFrom, isSetAt, resolve, setAt } from '../schema/breakpoints.js';
import { DEFAULT_UNIT, UNITS, parseCustom, setCustom, tokenOrigin } from '../schema/values.js';

export const SIDES = [ 'top', 'right', 'bottom', 'left' ];

/**
 * Clockwise from the top left, which is the order the `border-radius` shorthand itself uses.
 *
 * Physical, like `SIDES`, and for the same reason: a designer looking at a comp sees a top-left
 * corner. What gets *stored* is logical (`borderStartStartRadius`), so the mapping happens in the
 * block that owns the attributes, not here.
 */
export const CORNERS = [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ];

const SIZE_WORDS = { small: 'S', medium: 'M', large: 'L' };
const SIZE_NAMES = {
	small: __( 'Small', 'jumpblocks' ),
	medium: __( 'Medium', 'jumpblocks' ),
	large: __( 'Large', 'jumpblocks' ),
};

/**
 * Compact a scale slug for a narrow cell: `xx-large` → `2XL`, `medium` → `M`.
 *
 * Four cells in a 280px sidebar cannot show `xx-large` without truncating to `xx-…`, which is
 * unreadable and, worse, ambiguous against `x-large`.
 *
 * Repeated x's are counted rather than repeated: `2XL`, not `XXL`. Designers write it that way, it
 * is shorter at every step past the first, and `XXL` versus `XXXL` is a glance away from being
 * misread where `2XL` versus `3XL` is not.
 *
 * @param {string} slug Scale slug.
 * @return {string} Abbreviation.
 */
export function abbreviateSlug( slug ) {
	const compact = compactSlug( slug );
	if ( compact ) {
		return compact;
	}

	const repeated = slug.match( /^(x+)-(small|large)$/ );
	if ( repeated ) {
		const count = repeated[ 1 ].length;
		const size = SIZE_WORDS[ repeated[ 2 ] ];
		return count > 1 ? `${ count }X${ size }` : `X${ size }`;
	}

	return slug
		.split( '-' )
		.map( ( part ) => SIZE_WORDS[ part ] ?? part.toUpperCase() )
		.join( '' );
}

/**
 * The same slug spelled out, for the slider readout: `xx-large` → `2X Large`.
 *
 * The readout has a full line to itself, so it can afford the words a 60px cell cannot. The
 * abbreviation is a space-constrained compromise; this is the name.
 *
 * @param {string} slug Scale slug.
 * @return {string} Human-readable name.
 */
export function nameForSlug( slug ) {
	const compact = compactSlug( slug );
	if ( compact ) {
		return compact;
	}

	const repeated = slug.match( /^(x+)-(small|large)$/ );
	if ( repeated ) {
		const count = repeated[ 1 ].length;
		const size = SIZE_NAMES[ repeated[ 2 ] ];
		return count > 1 ? `${ count }X ${ size }` : `X ${ size }`;
	}
	return SIZE_NAMES[ slug ] ?? slug;
}

/**
 * The spacing scale's short slugs (ADR-103), and `none`, as a designer reads them.
 *
 * `xxs` → `2XS`, `xxxl` → `3XL`, `m` → `M`, `none` → `0`. Counted x's for the same reason as
 * `abbreviateSlug`. These slugs are already short, so the cell and the readout say the same thing.
 *
 * @param {string} slug Scale slug.
 * @return {string|null} The label, or null for a slug this does not cover.
 */
function compactSlug( slug ) {
	if ( 'none' === slug ) {
		return '0';
	}
	if ( 'm' === slug ) {
		return 'M';
	}
	const match = slug.match( /^(x*)([sl])$/ );
	if ( ! match ) {
		return null;
	}
	const count = match[ 1 ].length;
	const size = match[ 2 ].toUpperCase();
	if ( 0 === count ) {
		return size;
	}
	return count > 1 ? `${ count }X${ size }` : `X${ size }`;
}

/**
 * A shipped token value as pixels at the default root size: `3rem` → `48px`, `0` → `0px`.
 *
 * A fluid value reads as its range, `24–32px`, because no single figure is true of it. Anything
 * this cannot read comes back unchanged.
 *
 * @param {string} raw Shipped value.
 * @return {string} Figure for display.
 */
export function figureFor( raw ) {
	const px = ( rem ) => Math.round( parseFloat( rem ) * 16 );
	if ( '0' === raw ) {
		return '0px';
	}
	if ( '9999px' === raw ) {
		return '';
	}
	const fluid = raw.match( /^clamp\(\s*([\d.]+)rem,.*,\s*([\d.]+)rem\s*\)$/ );
	if ( fluid ) {
		return `${ px( fluid[ 1 ] ) }–${ px( fluid[ 2 ] ) }px`;
	}
	return /^[\d.]+rem$/.test( raw ) ? `${ px( raw ) }px` : raw;
}

/**
 * What a cell shows for the token on it.
 *
 * A current step shows its name. An **old-scale** step (ADR-103) shows its size instead: the old
 * `small` abbreviates to `S` exactly as the new `s` does, at a different size, so a name there
 * would say something false.
 *
 * @param {string} token Token id.
 * @param {string} group Token group.
 * @return {string} Cell text.
 */
function cellTextFor( token, group ) {
	const slug = token.slice( group.length + 1 );
	if ( isLegacyToken( token ) ) {
		return figureFor( DEFAULTS[ group ]?.[ slug ] ?? '' ).replace( /px$/, '' );
	}
	return abbreviateSlug( slug );
}

/**
 * Visible and accessible labels per part.
 *
 * Sides get a short visible caption and their full name for assistive technology — the cell is
 * about 60px wide, so "Bottom" is abbreviated on screen but never in the accessible name.
 */
const PART_LABELS = {
	top: { short: __( 'Top', 'jumpblocks' ), full: __( 'Top', 'jumpblocks' ) },
	right: { short: __( 'Right', 'jumpblocks' ), full: __( 'Right', 'jumpblocks' ) },
	bottom: { short: __( 'Bot', 'jumpblocks' ), full: __( 'Bottom', 'jumpblocks' ) },
	left: { short: __( 'Left', 'jumpblocks' ), full: __( 'Left', 'jumpblocks' ) },
	'top-left': { short: __( 'TL', 'jumpblocks' ), full: __( 'Top left', 'jumpblocks' ) },
	'top-right': { short: __( 'TR', 'jumpblocks' ), full: __( 'Top right', 'jumpblocks' ) },
	'bottom-right': { short: __( 'BR', 'jumpblocks' ), full: __( 'Bottom right', 'jumpblocks' ) },
	'bottom-left': { short: __( 'BL', 'jumpblocks' ), full: __( 'Bottom left', 'jumpblocks' ) },
};

/**
 * The caption on the single cell shown while linked, and the slider's target readout.
 *
 * Specific about *what* is linked — "All" alone would leave a screen-reader user to guess all of
 * what.
 */
const ALL_LABELS = {
	sides: { short: __( 'All sides', 'jumpblocks' ), full: __( 'All sides', 'jumpblocks' ) },
	corners: { short: __( 'All corners', 'jumpblocks' ), full: __( 'All corners', 'jumpblocks' ) },
};

/**
 * Is this resolved value a manual entry rather than a token step?
 *
 * @param {*} value Token-reference value.
 * @return {boolean} True when a custom value is present.
 */
const isManual = ( value ) =>
	!! ( value && typeof value === 'object' && typeof value.custom === 'string' && value.custom );

/**
 * A stored side, in the shape this control works in.
 *
 * A bare literal (`"80px"`) is a valid stored value: the schema reads any string that is not a token
 * id as a literal CSS value (attributes.md §3.2), and the page renders it. It is what a REST writer,
 * an import or an agent writes. This control only understood the `{ custom }` shape it writes itself,
 * so a bare literal showed "—" in every cell while the page drew it correctly (a client's header,
 * 2026-11-14). Read it as the custom value it is; a write then stores the canonical `{ custom }`.
 *
 * @param {*} value Resolved value for one side.
 * @return {*} `{ custom }` for a bare literal, otherwise the value unchanged.
 */
const asValue = ( value ) =>
	typeof value === 'string' && '' !== value.trim() && ! tokenOrigin( value )
		? { custom: value.trim() }
		: value;

/**
 * The slider's stops: "Default" first, then the scale.
 *
 * Index 0 is unset rather than zero. An explicit `0` is a real override that stops the cascade,
 * while unset asks the next layer — they can never be collapsed into one stop. Spacing and radius
 * both have a `none` step (0), so sliding left goes Default → 0 → the scale (ADR-103).
 *
 * Each stop carries its size in pixels at the default root size, so the readout says "L · 48px"
 * rather than a name alone.
 *
 * @param {string} group Token group.
 * @return {Array<{token: string, name: string, value: string}>} Stops, in scale order.
 */
function stopsFor( group ) {
	return [
		{ token: '', name: __( 'Default', 'jumpblocks' ), value: '' },
		...tokenIdsFor( group ).map( ( id ) => {
			const slug = id.slice( group.length + 1 );
			return {
				token: id,
				name: nameForSlug( slug ),
				value: figureFor( DEFAULTS[ group ]?.[ slug ] ?? '' ),
			};
		} ),
	];
}

/**
 * Shared implementation behind `BoxSpacingControl` and `BoxRadiusControl`.
 *
 * @param {Object}   props                 Component props.
 * @param {string}   props.label           Control label, e.g. "Margin".
 * @param {Object}   props.values          Responsive values keyed by part id.
 * @param {Function} props.onChange        Receives `( part, nextValue )`.
 * @param {string[]} props.parts           Part ids, in display order.
 * @param {string}   props.kind            `sides` or `corners`.
 * @param {string}   props.group           Token group.
 * @param {Object}   [props.ui]            Shared header/body state from `ControlRow`.
 * @param {Function} [props.setUi]         Updates that state.
 * @param {boolean}  [props.allowNegative] Permit negative manual values.
 * @param {Object}   [props.captions]      Per-part `{ short, full }`, overriding side names.
 * @return {Element} The control.
 */
function Box( {
	label,
	values,
	onChange,
	parts,
	kind,
	group,
	ui = {},
	setUi = () => {},
	allowNegative = false,
	captions,
} ) {
	const [ breakpoint ] = useBreakpoint();

	const [ unitOpen, setUnitOpen ] = useState( false );

	/*
	 * Which cell the slider edits, and whether it is showing at all.
	 *
	 * `null` means no cell is selected and **the tray is not rendered**. Spacing is set on a
	 * minority of blocks, so a permanently-open tray spent ~70px of panel on a control most blocks
	 * never use, on every one of them. Clicking a cell opens it; clicking the same cell again or
	 * pressing Escape closes it.
	 *
	 * UI state, never a block attribute — it describes where the designer is looking, not what the
	 * page renders. Deliberately survives a breakpoint switch so the comparison stays put.
	 */
	const [ target, setTarget ] = useState( null );

	const rootRef = useRef( null );

	const isSteps = 'custom' !== ui.mode;
	// One part cannot be linked to anything — the collapsed grid and the "all sides" caption both
	// describe a box that does not exist when a control has a single cell.
	const linked = 1 !== parts.length && !! ui.linked;
	const allLabel = ALL_LABELS[ kind ];

	/**
	 * A part's caption and full name.
	 *
	 * **One lookup, used everywhere.** `PART_LABELS` only knows the four sides and the four corners,
	 * so a single-part control — a gutter — resolved to `undefined` and every `.full` on it threw.
	 * The cell rendered, and the block crashed the moment its step tray opened.
	 *
	 * The fallback is the part's own name rather than a blank: a control with an odd caption is a
	 * cosmetic bug, and one that throws takes the whole block preview down.
	 *
	 * @param {string} part Part name.
	 * @return {Object} `{ short, full }`.
	 */
	const nameFor = ( part ) =>
		captions?.[ part ] ?? PART_LABELS[ part ] ?? { short: part, full: part };

	const stops = useMemo( () => stopsFor( group ), [ group ] );
	const units = UNITS[ group ] ?? UNITS.spacing;

	// The value shown for a part at the active breakpoint, inherited or explicit.
	const at = ( part ) => asValue( resolve( values[ part ], breakpoint ) );

	/*
	 * Custom values arrive in steps mode, so show them as what they are (2026-11-14).
	 *
	 * The row seeds the mode as `steps`, and a block whose sides are custom pixels then showed "—"
	 * in every cell: a step picker has nothing to say about `43px`. Switching to steps moves custom
	 * values aside (`BoxTools`), so in steps mode a custom value can only have come from storage,
	 * and the honest view of it is custom mode. Runs when the values or the breakpoint change, so a
	 * device that holds custom values switches too.
	 */
	const holdsCustom = parts.some( ( part ) => isManual( at( part ) ) );
	useEffect( () => {
		if ( isSteps && holdsCustom && setUi ) {
			setUi( { mode: 'custom' } );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ isSteps, holdsCustom ] );

	/**
	 * The unit the stored values are actually in.
	 *
	 * Read from the values first and only then from the picker. Deriving it the other way round is
	 * what made the old control reset to `px` on every remount while the block held `em`.
	 */
	const unit = useMemo( () => {
		for ( const part of parts ) {
			const current = at( part );
			if ( isManual( current ) ) {
				const parsed = parseCustom( current.custom );
				if ( parsed?.unit ) {
					return parsed.unit;
				}
			}
		}
		return ui.unit ?? DEFAULT_UNIT;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ values, breakpoint, ui.unit ] );

	/*
	 * Escape closes whichever surface is open, and so does a click outside the row.
	 *
	 * **The boundary is the row, not this component.** The mode and link toggles live in the row
	 * header, which is a sibling of the control — treating them as "outside" would dismiss the
	 * tray the moment a designer reached for either of them mid-edit, which is worse than the tray
	 * lingering. Closing on the row is what makes "click out to dismiss" mean what it looks like it
	 * means.
	 */
	useEffect( () => {
		if ( ! unitOpen && null === target ) {
			return undefined;
		}
		const onDocClick = ( event ) => {
			const row = rootRef.current?.closest( '.jb-row' ) ?? rootRef.current;
			if ( row && ! row.contains( event.target ) ) {
				setUnitOpen( false );
				setTarget( null );
				return;
			}
			if ( unitOpen && rootRef.current && ! rootRef.current.contains( event.target ) ) {
				setUnitOpen( false );
			}
		};
		const onKey = ( event ) => {
			if ( 'Escape' === event.key ) {
				setUnitOpen( false );
				setTarget( null );
			}
		};
		document.addEventListener( 'mousedown', onDocClick );
		document.addEventListener( 'keydown', onKey );
		return () => {
			document.removeEventListener( 'mousedown', onDocClick );
			document.removeEventListener( 'keydown', onKey );
		};
	}, [ unitOpen, target ] );

	const write = ( part, next ) => onChange( part, setAt( values[ part ], breakpoint, next ) );

	// Linked writes every part, so unlinking later leaves four real values rather than three empty
	// ones that silently inherit.
	const writeAll = ( next ) => parts.forEach( ( part ) => write( part, next ) );

	const setPart = ( part, next ) => ( linked ? writeAll( next ) : write( part, next ) );

	/**
	 * Which breakpoint a part's displayed value came from, or null when it was set here.
	 *
	 * @param {string} part Part id.
	 * @return {string|null} Source breakpoint.
	 */
	const inheritedFor = ( part ) =>
		isSetAt( values[ part ], breakpoint ) ? null : inheritedFrom( values[ part ], breakpoint );

	const setUnit = ( next ) => {
		setUi( { unit: next } );
		setUnitOpen( false );

		// Re-unit without converting: 16px becomes 16em, never 1em. Converting would store a
		// computed value, which attributes.md §6 forbids, and would silently change the design.
		parts.forEach( ( part ) => {
			const current = at( part );
			if ( ! isManual( current ) || ! isSetAt( values[ part ], breakpoint ) ) {
				return;
			}
			const parsed = parseCustom( current.custom );
			if ( parsed ) {
				write( part, setCustom( current, `${ parsed.number }${ next }` ) );
			}
		} );
	};

	/*
	 * Linked shows one cell, not four identical ones.
	 *
	 * A grid change, not a new layout — same container, same cell component. Render an extra
	 * wrapper here and you get a box inside a box.
	 */
	const shown = linked ? [ parts[ 0 ] ] : parts;

	/*
	 * Linked collapses to one cell, so any selection means that cell. Without this, toggling link
	 * on while `bottom` was selected would leave the tray notched at a cell that is no longer
	 * rendered.
	 */
	const isEditing = null !== target;
	const activePart = linked ? parts[ 0 ] : target;
	const activeToken = isEditing ? tokenOrigin( at( activePart ) ) ?? '' : '';
	/*
	 * An old-scale step (ADR-103) is not one of the stops. The knob sits on the current step nearest
	 * it and the readout names the old one; nothing is written until the slider moves, so opening
	 * the tray never changes a published page.
	 */
	const isLegacy = !! activeToken && isLegacyToken( activeToken );
	const stopIndex = Math.max(
		0,
		stops.findIndex( ( stop ) => stop.token === currentTokenFor( activeToken ) ),
	);
	const isUnset = ! activeToken;
	const legacySlug = isLegacy ? activeToken.slice( group.length + 1 ) : '';
	const readoutName = isLegacy
		? sprintf(
			/* translators: %s: an old spacing step's name, e.g. Large. */
			__( '%s (old scale)', 'jumpblocks' ),
			nameForSlug( legacySlug ),
		)
		: stops[ stopIndex ].name;
	const readoutValue = isLegacy
		? figureFor( DEFAULTS[ group ]?.[ legacySlug ] ?? '' )
		: stops[ stopIndex ].value;
	const fillPercent = stops.length > 1 ? ( stopIndex / ( stops.length - 1 ) ) * 100 : 0;

	// Notch points at the center of the cell being edited: (i + 0.5) / n.
	const targetIndex = linked ? 0 : Math.max( 0, parts.indexOf( activePart ) );
	const notchPercent = linked ? 50 : ( ( targetIndex + 0.5 ) / parts.length ) * 100;

	return (
		<div className="jb-box-control" ref={ rootRef }>
			<div
				className={ [
					'jb-box',
					isSteps ? 'jb-box--steps' : '',
					linked ? 'jb-box--linked' : '',
					// One cell, so the four-column grid would leave three empty tracks beside it.
					1 === parts.length ? 'jb-box--single' : '',
					unitOpen ? 'is-menu-open' : '',
				]
					.filter( Boolean )
					.join( ' ' ) }
				/*
				 * The track count comes from the parts, not from a constant.
				 *
				 * The grid was `repeat( 4, … )` with a one-cell special case beside it, so a control
				 * with *two* parts — the list's row and column gaps — drew two cells and left a dead
				 * third track. Counting the parts covers two, three and anything later without
				 * another variant class each time.
				 */
				style={ { '--jb-box-parts': parts.length } }
			>
				{ shown.map( ( part ) => {
					const current = at( part );
					const inherited = inheritedFor( part );
					const setHere = ! inherited;
					/*
					 * `captions` lets a one-part control name its own cell.
					 *
					 * A gutter is a single value on the same eleven-stop scale as padding, so it
					 * reuses this whole control — but "ALL SIDES" over one cell would be describing
					 * a box that does not exist. One prop was cheaper than a second component that
					 * would then have to be kept in step with this one.
					 */
					const names = linked && ! captions?.[ part ] ? allLabel : nameFor( part );
					const caption = names.short;
					const fullName = names.full;
					const token = tokenOrigin( current );

					const title = inherited
						? sprintf(
							/* translators: %s: breakpoint name, e.g. Desktop. */
							__( 'Inherited from %s', 'jumpblocks' ),
							BREAKPOINT_LABELS[ inherited ],
						)
						: undefined;

					const cellClass = [
						'jb-box__cell',
						isSteps ? 'jb-box__cell--step' : '',
						setHere && ( isSteps ? !! token : isManual( current ) ) ? 'is-set' : '',
						inherited ? 'is-inherited' : '',
						isSteps && isEditing && ( linked || part === target ) ? 'is-target' : '',
						token && isLegacyToken( token ) ? 'is-legacy' : '',
					]
						.filter( Boolean )
						.join( ' ' );

					if ( isSteps ) {
						// In steps mode the cells ARE the slider's picker, so they are buttons.
						return (
							<button
								key={ part }
								type="button"
								className={ cellClass }
								data-side={ linked ? 'all' : part }
								title={
									title ??
									( token && isLegacyToken( token )
										? __(
											'From the old spacing scale. Move the slider to pick a current step.',
											'jumpblocks',
										)
										: undefined )
								}
								// `aria-expanded`, not `aria-pressed`: the button reveals the
								// slider, and that is what a screen reader needs to hear.
								aria-expanded={ isEditing && ( linked || part === target ) }
								aria-label={ sprintf(
									/* translators: 1: part name, e.g. Top. 2: control label. */
									__( '%1$s %2$s, edit with the step slider', 'jumpblocks' ),
									fullName,
									label,
								) }
								onClick={ () => setTarget( part === target ? null : part ) }
							>
								<span className="jb-box__cap">{ caption }</span>
								<span className="jb-box__step">
									{ token ? cellTextFor( token, group ) : '—' }
								</span>
							</button>
						);
					}

					const parsed = isManual( current ) ? parseCustom( current.custom ) : null;

					return (
						// eslint-disable-next-line jsx-a11y/label-has-associated-control
						<label
							key={ part }
							className={ cellClass }
							data-side={ linked ? 'all' : part }
							title={ title }
						>
							<span className="jb-box__cap">{ caption }</span>
							<input
								type="text"
								inputMode={ allowNegative ? 'text' : 'numeric' }
								className="jb-box__input"
								aria-label={ sprintf(
									/* translators: 1: part name, e.g. Top. 2: control label. */
									__( '%1$s %2$s', 'jumpblocks' ),
									fullName,
									label,
								) }
								// Empty means inherited, never zero. An explicit 0 is a real
								// override that stops the cascade, so the two can never be merged.
								value={ setHere && parsed ? parsed.number : '' }
								// What is applying right now, when this field is not carrying it:
								// an inherited number, or the step the side is still on. The step
								// is named rather than converted, because converting `L` into the
								// current unit would print a number the page never uses.
								placeholder={
									( ! setHere && parsed && String( parsed.number ) ) ||
									( token && cellTextFor( token, group ) ) ||
									'—'
								}
								onChange={ ( event ) => {
									const next = event.target.value.trim();
									setPart(
										part,
										'' === next
											? tokenOrigin( current ) ?? undefined
											: setCustom( current, `${ next }${ unit }` ),
									);
								} }
							/>
						</label>
					);
				} ) }

				{ /* Steps carry no unit, so the fifth cell only exists in custom mode. */ }
				{ ! isSteps && (
					<div className="jb-box__cell jb-box__cell--unit">
						<span className="jb-box__cap">{ __( 'Unit', 'jumpblocks' ) }</span>
						<button
							type="button"
							className="jb-box__unit"
							aria-haspopup="listbox"
							aria-expanded={ unitOpen }
							aria-label={ __( 'Change unit', 'jumpblocks' ) }
							onClick={ () => setUnitOpen( ! unitOpen ) }
						>
							<span>{ unit.toUpperCase() }</span>
							<span className="jb-box__caret" aria-hidden="true">
								⌄
							</span>
						</button>

						{ unitOpen && (
							<div
								className="jb-box__menu"
								role="listbox"
								aria-label={ __( 'Unit', 'jumpblocks' ) }
							>
								{ units.map( ( name ) => (
									<button
										key={ name }
										type="button"
										role="option"
										data-value={ name }
										aria-selected={ name === unit }
										className="jb-box__option"
										onClick={ () => setUnit( name ) }
									>
										<span className="jb-box__check" aria-hidden="true">
											✓
										</span>
										<span>{ name.toUpperCase() }</span>
									</button>
								) ) }
							</div>
						) }
					</div>
				) }
			</div>

			{ isSteps && isEditing && (
				<div className={ isUnset ? 'jb-steps is-unset' : 'jb-steps' }>
					{ /*
					 * `left` is a bare percentage and is never transitioned. A transitioned `left`
					 * does not commit inside the editor iframe — the notch sticks at whatever value
					 * it first rendered with and points at the wrong cell for the rest of the
					 * session. Animate `transform` if this ever needs to slide.
					 */ }
					<div className="jb-steps__notch" style={ { left: `${ notchPercent }%` } } />

					<div className="jb-steps__readout">
						<span className="jb-steps__name">
							{ isUnset ? __( 'Default', 'jumpblocks' ) : readoutName }
						</span>
						{ ! isUnset && readoutValue && (
							<span className="jb-steps__value">{ readoutValue }</span>
						) }
						<span className="jb-steps__target">
							{ linked ? allLabel.full : nameFor( activePart ).full }
						</span>
					</div>

					<div className="jb-steps__slider">
						<div className="jb-steps__track" />
						<div className="jb-steps__fill" style={ { width: `${ fillPercent }%` } } />
						{ /*
						 * A real range input does the dragging, the arrow keys, Home/End and the
						 * screen-reader announcement. Hand-rolled pointer maths would reimplement
						 * every one of those, worse.
						 */ }
						<input
							type="range"
							className="jb-steps__input"
							min="0"
							max={ stops.length - 1 }
							step="1"
							value={ stopIndex }
							aria-label={ sprintf(
								/* translators: 1: control label, e.g. Margin. 2: part name. */
								__( '%1$s step for %2$s', 'jumpblocks' ),
								label,
								linked ? allLabel.full : nameFor( activePart ).full,
							) }
							aria-valuetext={
								isUnset
									? __( 'Default', 'jumpblocks' )
									: [ readoutName, readoutValue ].filter( Boolean ).join( ', ' )
							}
							onChange={ ( event ) => {
								const stop = stops[ parseInt( event.target.value, 10 ) ];
								setPart( activePart, '' === stop.token ? undefined : stop.token );
							} }
						/>
						<div className="jb-steps__knob" style={ { left: `${ fillPercent }%` } } />
					</div>
				</div>
			) }
		</div>
	);
}

/*
 * The toggle glyphs are the kit's (ADR-104): Diagram icons for steps and linked/separate parts, the
 * Geometric line icon for a custom value. Each pair shows the current state, and the tint says on.
 */
/**
 * The two switches the box control contributes to its row header.
 *
 * Rendered by `ControlRow` between the breakpoint badges and the reset, so the control keeps the
 * standard cascade dot, label and reset instead of drawing a second header of its own. The header
 * and the body share state through the row's `ui` slot.
 *
 * @param {Object}   props          Component props.
 * @param {Object}   props.ui       Shared state.
 * @param {Function} props.setUi    Updates it.
 * @param {string}   props.kind     `sides` or `corners`.
 * @param {string[]} props.parts    Part ids, needed to stash and restore custom values.
 * @param {Object}   props.values   Responsive values keyed by part id.
 * @param {Function} props.onChange Receives `( part, nextValue )`.
 * @return {Element} The tools.
 */
/**
 * A token's rendered size, in pixels, measured rather than parsed.
 *
 * ## Why measured
 *
 * The previous attempt at converting between modes **parsed** the token's CSS and was reverted for
 * two good reasons, both recorded in `toggleMode` below: five of the eight spacing steps are
 * `clamp()` and parsed to 0, and the three that did parse produced a `rem` figure under a header
 * reading PX. Measuring has neither failure — the browser resolves `clamp()` and reports pixels.
 *
 * ## Which document
 *
 * The **canvas**, when there is one. A fluid step is viewport-dependent, and the two documents
 * disagree: `spacing.large` measures 31.98px in the admin document and 29.98px in the canvas at the
 * same moment, because the canvas is narrower. The canvas is the width the designer is looking at
 * and judging, so it is the honest source; the admin document is only a fallback for contexts with
 * no canvas, such as the Styles hub.
 *
 * Read through `column-gap` because it is `normal`, not 0px, when the length cannot be resolved.
 *
 * @param {string} token Token id, e.g. `spacing.large`.
 * @return {number|null} Pixels, or null when the token cannot be resolved.
 */
export function measureStepPx( token ) {
	if ( ! isKnownToken( token ) ) {
		return null;
	}

	const frame = document.querySelector( 'iframe[name="editor-canvas"]' );
	const doc = frame?.contentDocument ?? document;

	const probe = doc.createElement( 'div' );
	probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
	probe.style.columnGap = toCssVar( token );
	doc.body.appendChild( probe );

	const measured = parseFloat( doc.defaultView.getComputedStyle( probe ).columnGap );
	probe.remove();

	return Number.isFinite( measured ) ? Math.round( measured ) : null;
}

/**
 * The step whose rendered size is closest to a pixel figure.
 *
 * @param {number} pixels Target size.
 * @return {string|null} Slug, or null when nothing resolves.
 */
export function nearestStep( pixels ) {
	let best = null;

	for ( const slug of SCALES.spacing ) {
		const size = measureStepPx( `spacing.${ slug }` );
		if ( null === size ) {
			continue;
		}

		const distance = Math.abs( size - pixels );
		if ( null === best || distance < best.distance ) {
			best = { slug, distance };
		}
	}

	return best?.slug ?? null;
}

export function BoxTools( { ui, setUi, kind, parts, values, onChange } ) {
	const [ breakpoint ] = useBreakpoint();

	const isSteps = 'custom' !== ui.mode;

	const linked = !! ui.linked;

	const at = ( part ) => asValue( resolve( values[ part ], breakpoint ) );
	const write = ( part, next ) => onChange( part, setAt( values[ part ], breakpoint, next ) );

	/**
	 * Switch modes, moving custom values out of and back into the stored value.
	 *
	 * Going to steps clears `custom` for real, because `custom ?? token` means anything still stored
	 * would still render.
	 *
	 * **Both directions now convert every side.** An earlier version restored only what it had
	 * stashed and invented nothing, which left a token sitting in a field headed PX — one side
	 * reading `131` and the next reading `2XL` in the same control. That is the mixing this now
	 * prevents: after a toggle, every side is the same kind, which also means the canvas drag (which
	 * reads the value's kind) always agrees with what the panel is showing.
	 *
	 * The earlier note said seeding a number from a token "was tried and was wrong twice over: half
	 * the spacing scale is `clamp()` and seeded 0, and the half that parsed produced a rem figure
	 * under a header reading PX." Both failures came from **parsing** the token's CSS.
	 * `measureStepPx()` asks the browser instead, which resolves `clamp()` and answers in pixels, so
	 * neither applies. The decision is reversed on that evidence rather than by preference.
	 *
	 * What is genuinely lost is fluidity: `spacing.large` is a `clamp()` that grows with the
	 * viewport, and a pixel figure is one width's answer frozen. The tooltip says so before the
	 * click, because the toggle is the moment to say it.
	 */
	const toggleMode = () => {
		if ( isSteps ) {
			const stash = ui.stash ?? {};

			parts.forEach( ( part ) => {
				const current = at( part );

				// An exact figure the designer had before beats a measurement of the step.
				const restored = stash[ part ];
				if ( restored ) {
					write( part, setCustom( current ?? {}, restored ) );
					return;
				}

				const token = tokenOrigin( current );
				if ( ! token ) {
					return;
				}

				const pixels = measureStepPx( token );
				if ( null !== pixels ) {
					write( part, setCustom( current, `${ pixels }px` ) );
				}
			} );

			setUi( { mode: 'custom' } );
			return;
		}

		const stash = {};
		parts.forEach( ( part ) => {
			const current = at( part );

			if ( isManual( current ) ) {
				stash[ part ] = current.custom;
			}

			const token = tokenOrigin( current );
			if ( token ) {
				write( part, token );
				return;
			}

			// A figure with no token behind it snaps to the nearest step rather than vanishing.
			const parsed = isManual( current ) ? parseCustom( current.custom ) : null;
			const snapped = parsed?.number ? nearestStep( parsed.number ) : null;

			write( part, snapped ? `spacing.${ snapped }` : undefined );
		} );
		setUi( { mode: 'steps', stash } );
	};

	const noun = 'corners' === kind ? 'corners' : 'sides';

	/*
	 * Two tracks, both options shown (R2 as amended, UI rules §1): Linked | Separate, then
	 * Steps | Custom, 6px apart so they never read as one four-way setting. Clicking the selected
	 * option does nothing; the other switches, converting values exactly as before.
	 */
	return (
		<>
			<ModeTrack
				label={ __( 'Link values', 'jumpblocks' ) }
				value={ linked ? 'linked' : 'separate' }
				onChange={ ( next ) => setUi( { linked: 'linked' === next } ) }
				options={ [
					{
						value: 'linked',
						label:
							'corners' === noun
								? __( 'Linked: one value for all corners', 'jumpblocks' )
								: __( 'Linked: one value for all sides', 'jumpblocks' ),
						icon: `${ noun }Linked`,
					},
					{
						value: 'separate',
						label:
							'corners' === noun
								? __( 'Separate: each of the corners on its own', 'jumpblocks' )
								: __( 'Separate: each of the sides on its own', 'jumpblocks' ),
						icon: `${ noun }Separate`,
					},
				] }
			/>
			<ModeTrack
				label={ __( 'Value type', 'jumpblocks' ) }
				value={ isSteps ? 'steps' : 'custom' }
				onChange={ toggleMode }
				options={ [
					{ value: 'steps', label: __( 'Preset steps', 'jumpblocks' ), icon: 'presetSteps' },
					{ value: 'custom', label: __( 'Custom value', 'jumpblocks' ), icon: 'customValue' },
				] }
			/>
		</>
	);
}

/**
 * Do all four parts already hold the same value?
 *
 * Linked is only an honest starting state when they agree. Opening linked over four different
 * values would show one of them and silently overwrite the other three on the next edit.
 *
 * @param {Object}   values Responsive values keyed by part id.
 * @param {string[]} parts  Part ids.
 * @return {boolean} True when every part matches the first.
 */
export function partsAgree( values, parts ) {
	const first = JSON.stringify( values[ parts[ 0 ] ] ?? null );
	return parts.every( ( part ) => JSON.stringify( values[ part ] ?? null ) === first );
}

/**
 * Four sides of a spacing property — margin or padding.
 *
 * @param {Object}   props            Component props.
 * @param {string}   [props.group]    Token group. Defaults to `spacing`.
 * @param {string[]} [props.parts]    Parts to render. Defaults to the four sides.
 * @param {Object}   [props.captions] Per-part `{ short, full }`, overriding the side/corner names.
 * @return {Element} The control.
 */
export function BoxSpacingControl( { group = 'spacing', parts, captions, ...props } ) {
	return (
		<Box
			{ ...props }
			parts={ parts ?? SIDES }
			captions={ captions }
			kind="sides"
			group={ group }
		/>
	);
}

/**
 * Four corners of a border radius.
 *
 * Keeps steps mode, unlike the bundle's version: our radius scale is a real token group and ADR-007
 * routes design values through tokens.
 *
 * @param {Object} props Component props.
 * @return {Element} The control.
 */
export function BoxRadiusControl( props ) {
	return <Box { ...props } parts={ CORNERS } kind="corners" group="radius" />;
}

export default BoxSpacingControl;
