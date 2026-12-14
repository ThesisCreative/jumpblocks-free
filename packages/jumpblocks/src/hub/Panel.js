/**
 * The right pane: a section's scopes, its groups, and its fields.
 *
 * ## A 22-field section is six sections, not one list
 *
 * Six group rules in one scrolling column is why Buttons felt endless. Groups are **collapsible with
 * counts**, and only the first opens — six collapsed headers are one screen, and the counts are how
 * you decide what to open. The Row's Layout tab had the identical problem and took the identical
 * answer.
 *
 * No tabs inside a section. They would be a third level of navigation under a rail that already has
 * two, and a twelve-group section is better met by collapse than by hiding groups behind tabs.
 *
 * ## The scopes sit inside the section
 *
 * A scope sits at the level it actually governs — the rule the Button+'s state switcher follows.
 * PRESET and STATE govern only the visual groups, so neither belongs above the rail. Both carry
 * per-segment dots, so you can see that a hover value exists without selecting it.
 */

import { useEffect, useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, Icon } from '@wordpress/components';

import { MapField } from './MapField.js';
import { IconLibraryField } from './IconLibraryField.js';
import { iconFor } from './icons.js';
import { KitIcon } from '@jumpblocks/controls';

import { HubSetting, hubDescriptor, compositeDescriptor, hubState } from './HubSetting.js';

/**
 * A group's fields by key.
 *
 * @param {Object} group Registry group.
 * @return {Object} Key → field.
 */
const byKeyOf = ( group ) => Object.fromEntries( ( group.fields ?? [] ).map( ( field ) => [ field.key, field ] ) );

/**
 * Fold runs of composite fields into single entries, leaving everything else alone.
 *
 * A composite is several stored keys a designer thinks of as one setting — a border, a padding box —
 * and the block inspector has always drawn them that way. Order comes from the registry, so the run
 * appears exactly where its first field does.
 *
 * @param {Object[]} fields A group's fields, in declared order.
 * @return {Object[]} `{ field }` or `{ composite, fields }`, in order.
 */
/**
 * Drop fields whose condition is not met.
 *
 * The gradient stops mean nothing while the background is solid, and the inspector has always hidden
 * them rather than graying them out: an absent control is honest, a disabled one invites clicking at
 * something inert. Values are **kept**, so switching type and back restores what was set.
 *
 * @param {Object[]} fields  A group's fields.
 * @param {Function} valueOf Reads a sibling's current value.
 * @return {Object[]} The fields that apply.
 */
export function visibleFields( fields, valueOf ) {
	const byKey = Object.fromEntries( fields.map( ( field ) => [ field.key, field ] ) );

	/*
	 * The **effective** value, not the stored one.
	 *
	 * `backgroundType` is unset on a fresh site and still means Solid, so comparing the stored value
	 * would hide the background color on every site that had never touched the control — a row
	 * missing until you set the thing it depends on to the value it already had.
	 */
	const effective = ( key ) => valueOf( key ) ?? byKey[ key ]?.default;

	return fields.filter( ( field ) =>
		Object.entries( field.requires ?? {} ).every( ( [ key, wanted ] ) => {
			const held = effective( key );
			return Array.isArray( wanted ) ? wanted.includes( held ) : held === wanted;
		} ),
	);
}

export function withComposites( fields ) {
	const out = [];
	const seen = new Set();

	fields.forEach( ( field ) => {
		if ( ! field.composite ) {
			out.push( { field } );
			return;
		}
		if ( seen.has( field.composite ) ) {
			return;
		}
		seen.add( field.composite );
		out.push( {
			composite: field.composite,
			fields: fields.filter( ( other ) => other.composite === field.composite ),
		} );
	} );

	return out;
}

/**
 * Does a stored value hold anything at all?
 *
 * @param {*} value Stored value.
 * @return {boolean} True when something is set.
 */
export function isSet( value ) {
	if ( null === value || undefined === value || '' === value ) {
		return false;
	}
	if ( Array.isArray( value ) ) {
		return value.length > 0;
	}
	if ( 'object' === typeof value ) {
		return Object.values( value ).some( isSet );
	}

	return true;
}

/**
 * The fields of a section, in their declared groups.
 *
 * Group order comes from the `groups` map rather than from field order, so moving a field cannot
 * reshuffle the headings. Anything naming no group falls into a leading unlabeled run — a section
 * that never asks for groups renders exactly as it did before.
 *
 * @param {Object} section Section declaration.
 * @return {Object[]} `{ key, label, scope, fields }`.
 */
export function groupsOf( section ) {
	const declared = Object.entries( section.groups ?? {} );
	const fields = section.fields ?? [];
	const loose = fields.filter(
		( field ) => ! field.group || ! ( field.group in ( section.groups ?? {} ) ),
	);

	return [
		...( loose.length ? [ { key: '', label: null, scope: [], fields: loose } ] : [] ),
		...declared
			.map( ( [ key, group ] ) => ( {
				key,
				label: group?.label ?? group,
				scope: group?.scope ?? [],
				fields: fields.filter( ( field ) => field.group === key ),
			} ) )
			.filter( ( group ) => group.fields.length ),
	];
}

/**
 * The "not narrowed" segment on a scope track.
 *
 * A wildcard rather than a word, because a scope track's ids come from the registry and a section
 * registered later could name a preset `all`. `*` cannot collide with an identifier, and it reads as
 * what it is in a `data-segment` attribute.
 */
export const ALL = '*';

/**
 * The axes a field is stored along: its own declaration, else its group's.
 *
 * The field wins, and it has to — `translateY` is state-scoped inside a group that is not, and the
 * four radii are preset-only inside a group that carries both axes.
 *
 * @param {Object} group One group.
 * @param {Object} field One field.
 * @return {string[]} Axis ids.
 */
export function axesOf( group, field ) {
	return field.scope ?? group.scope ?? [];
}

/**
 * Whether the current scope selection governs a field — which is the same question as whether the
 * field should be on screen.
 *
 * The rule, in one line: **a setting appears where its edits land.**
 *
 * - A field with axes appears once every axis it uses is narrowed to something specific. Picking a
 *   preset but leaving state on All shows what varies by preset alone; narrowing both shows those
 *   *and* what varies by preset and state, because both are edits confined to that selection.
 * - A field with **no** axes appears only under All + All. This is the case the panel used to get
 *   wrong: Typography and Icon are global, and they sat under a Preset chip that did not apply.
 * - A **shared** field is preset-scoped and also editable at All, where it sets the value every
 *   preset falls back to. Spacing is the one that needs this: a Link button carries far less padding
 *   than a filled one, and four sets of padding to keep in step is what ADR-024 refused.
 * - A **`showAt`** field is pinned to one value of an axis by display rather than by storage. The
 *   focus ring is stored once per preset — it *is* the focus state (ADR-026 §1) — and is only worth
 *   looking at while Focus is selected. A ring sitting beside the Normal colors invites the reading
 *   that it applies to them.
 *
 * @param {Object}   field  The field, for its `shared` and `showAt` declarations.
 * @param {string[]} axes   The field's storage axes.
 * @param {string}   preset Selected preset, or `ALL`.
 * @param {string}   state  Selected state, or `ALL`.
 * @return {boolean} Whether to show it.
 */
export function governs( field, axes, preset, state ) {
	const at = { preset, state };
	const showAt = field.showAt ?? {};

	// A display gate is absolute: pinned elsewhere means hidden here, whatever the storage says.
	// The gate may name several values — Colors & Border belongs to Normal *and* Hover.
	for ( const axis of Object.keys( showAt ) ) {
		if ( ! [].concat( showAt[ axis ] ).includes( at[ axis ] ) ) {
			return false;
		}
	}

	if ( ! axes.length ) {
		return ALL === preset && ALL === state;
	}

	return axes
		.filter( ( axis ) => ! ( axis in showAt ) )
		.every( ( axis ) =>
			ALL !== at[ axis ] || ( 'preset' === axis && Boolean( field.shared ) ),
		);
}

/**
 * What to say on a row whose edit is **broader** than the selection above it.
 *
 * At Primary + Hover the four radii are on screen, because they vary by preset — but they carry no
 * state, so editing one there changes Primary at every state. Nothing said so, and that silence is
 * the whole complaint this filtering exists to answer; narrowing the panel without marking these
 * would move the surprise rather than remove it.
 *
 * An axis pinned by `showAt` is not marked. The focus ring only ever appears at Focus, so telling
 * someone it applies to "all states" there is true, useless and confusing at once — it is stored
 * once because focus is the only state it means anything in.
 *
 * Only the mismatch is labeled. A row that matches the selection exactly needs no chip, and chips on
 * every row would be noise that teaches nobody anything.
 *
 * @param {Object}   field  The field, for its `showAt` declaration.
 * @param {string[]} axes   The field's storage axes.
 * @param {string}   preset Selected preset, or `ALL`.
 * @param {string}   state  Selected state, or `ALL`.
 * @return {string|undefined} A short label, or nothing.
 */
export function breadthOf( field, axes, preset, state ) {
	const showAt = field.showAt ?? {};

	/*
	 * A gate silences the chip only when it names **one** value.
	 *
	 * The focus ring appears at Focus and nowhere else, so saying it applies to "all states" there
	 * is true, useless and confusing at once. Colors & Border is gated too — to Normal *and* Hover —
	 * and that is a different situation: the selection still moves between two states, so a field
	 * inside it that cannot vary by state still has to say so. Treating both gates alike dropped the
	 * chip from Background type, which is a gate CSS cannot rewrite on hover.
	 */
	const pinned = ( axis ) => 1 === [].concat( showAt[ axis ] ?? [] ).length;
	const wide = [];

	if ( ALL !== preset && ! axes.includes( 'preset' ) && ! pinned( 'preset' ) ) {
		wide.push( __( 'all types', 'jumpblocks' ) );
	}
	if ( ALL !== state && ! axes.includes( 'state' ) && ! pinned( 'state' ) ) {
		wide.push( __( 'all states', 'jumpblocks' ) );
	}

	return wide.length ? wide.join( ', ' ) : undefined;
}

/**
 * A segmented scope track with a dot on any segment that holds a value.
 *
 * @param {Object}   props          Component props.
 * @param {string}   props.label    Track label.
 * @param {Object}   props.options  id => label.
 * @param {string}   props.value    Selected id.
 * @param {Function} props.isMarked `( id ) => boolean`.
 * @param {Function} props.onChange Receives the next id.
 * @return {Element} The track.
 */
function Scope( { label, options, value, isMarked, onChange } ) {
	/*
	 * Drawn as the easy editor's tab strip (2026-11-16), so switching to "Show all" keeps the same
	 * tabs, in the same place, on the same selection — the settings stay organized by type rather
	 * than turning into a different control.
	 */
	return (
		<div className="jb-tabstrip jumpblocks-hub__scope" data-scope={ label.toLowerCase() }>
			<span className="jb-tabstrip__label">{ label }</span>
			<div className="jb-tabstrip__tabs" role="tablist" aria-label={ label }>
				{ Object.entries( options ).map( ( [ id, text ] ) => (
					<button
						key={ id }
						type="button"
						role="tab"
						aria-selected={ id === value }
						className={ id === value ? 'jb-tabstrip__tab is-active' : 'jb-tabstrip__tab' }
						data-segment={ id }
						onClick={ () => onChange( id ) }
					>
						{ text }
						{ isMarked( id ) && (
							<span className="jb-tabstrip__dot" aria-label={ __( 'Changed', 'jumpblocks' ) } />
						) }
					</button>
				) ) }
			</div>
		</div>
	);
}

/**
 * @param {Object}   props                Component props.
 * @param {Object}   props.section        Section declaration.
 * @param {Object}   props.palette        Resolved palette.
 * @param {string[]} props.governed       Field keys pinned by a theme file.
 * @param {Function} props.getField       `( key, scope ) => value`.
 * @param {Function} props.setField       `( key, value, scope ) => void`.
 * @param {string}   [props.focusKey]     Field to scroll to and highlight, from search.
 * @param {Function} [props.onPreset]     Told which role is selected, so the canvas can mark it.
 * @param {Object}   [props.initialScope] `{ preset, state }` to open on, from the easy editor's tabs.
 * @param {Function} [props.onScope]      Told the selection, for the easy editor to open on.
 * @param {string}   [props.status]       Header status, "N changed" or "Theme defaults".
 * @return {Element} The panel.
 */
export function Panel( { section, palette, governed, getField, setField, focusKey, onPreset, status, initialScope, onScope } ) {
	const groups = useMemo( () => groupsOf( section ), [ section ] );
	const presets = section.scopes?.presets ?? {};
	const states = section.scopes?.states ?? {};

	/*
	 * Both tracks open on **All**, not on the first preset.
	 *
	 * The panel now shows what the selection governs, so the opening view has to be the one that
	 * explains the section rather than the one that happens to be first. All + All is the section's
	 * shared layer — typography, icon, spacing — and narrowing from there reads as narrowing.
	 * Opening on Primary + Normal would instead open with three quarters of the settings missing and
	 * nothing on screen saying where they went.
	 */
	/*
	 * Type opens on All; State opens on its resting value, and **State has no All**.
	 *
	 * Measured rather than assumed: storing a value bare and storing it under the resting state emit
	 * byte-identical CSS, because everything falls back to the resting declaration. "The value for
	 * all states" *is* the Normal value, so a separate All segment would be a second door into a
	 * room that already has one — and anything set through either would appear on both.
	 *
	 * Type keeps its All, because all-types and one-type really are different storage.
	 */
	/*
	 * All is offered only when something is actually stored there.
	 *
	 * Buttons have a shared level — padding set once for every type — so All is a real place. The
	 * typography section has none: a value belongs to Body or to a heading level, and an unset
	 * heading follows Body in CSS rather than through a shared slot. Offering All there would open
	 * the panel on a segment that governs nothing and draws no rows.
	 */
	const offersAll = useMemo(
		() =>
			groups.some( ( group ) =>
				group.fields.some( ( field ) => Boolean( field.shared ) ),
			),
		[ groups ],
	);

	// The easy editor's tab is where this opens (2026-11-16): a known preset or state carries over.
	const [ preset, setPreset ] = useState( () =>
		initialScope?.preset && presets[ initialScope.preset ]
			? initialScope.preset
			: ( offersAll ? ALL : section.defaultPreset ?? Object.keys( presets )[ 0 ] ) ?? ALL,
	);
	const [ state, setState ] = useState( () =>
		initialScope?.state && states[ initialScope.state ] ? initialScope.state : Object.keys( states )[ 0 ] ?? ALL,
	);
	// …and the selection goes back with "Back to easy editor".
	useEffect( () => {
		onScope?.( { preset: ALL === preset ? null : preset, state: ALL === state ? null : state } );
	}, [ preset, state, onScope ] );
	const [ open, setOpen ] = useState( '' );

	/*
	 * Which group is actually open, as opposed to which one was last clicked.
	 *
	 * One group opens at a time, and changing the scope changes which groups exist — so the
	 * remembered key routinely names a group that is no longer on screen, and the panel would render
	 * as a stack of closed headers with no way to tell that anything had happened. Falling back to
	 * the first shown group keeps "the first one is open" true at every selection.
	 */

	/*
	 * A search result opens the group holding it **and moves the scope tracks to where it lives**.
	 *
	 * Opening the group was enough while every field was on screen at every selection. Now it is
	 * not: a result for Padding while a preset is selected would open a group that does not contain
	 * it at this scope, which looks exactly like a broken search. Search is also the escape hatch
	 * for "where did that setting go", so it is the one path that must never leave you on a blank.
	 */
	useEffect( () => {
		if ( ! focusKey ) {
			return;
		}
		const home = groups.find( ( group ) =>
			group.fields.some( ( field ) => field.key === focusKey ),
		);
		if ( ! home ) {
			return;
		}

		const axes = axesOf(
			home,
			home.fields.find( ( field ) => field.key === focusKey ),
		);

		if ( ! axes.length ) {
			// A global setting lives at All + All and nowhere else.
			setPreset( ALL );
			setState( ALL );
		} else {
			// Narrow only the axes it needs, and only when they are still wide — landing on Hover
			// because you searched for a border color would be its own small surprise.
			if ( axes.includes( 'preset' ) ) {
				setPreset( ( held ) =>
					ALL === held ? Object.keys( presets )[ 0 ] ?? held : held,
				);
			}
			if ( axes.includes( 'state' ) ) {
				setState( ( held ) => ( ALL === held ? Object.keys( states )[ 0 ] ?? held : held ) );
			}
		}

		setOpen( home.key );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ focusKey, groups ] );

	/**
	 * The scope a field is stored at, from its group's declaration.
	 *
	 * @param {Object} group One group.
	 * @param {Object} field One field.
	 * @return {Object} `{ preset, state }`, either possibly undefined.
	 */
	const scopeFor = ( group, field ) => {
		const axes = axesOf( group, field );
		return {
			preset: axes.includes( 'preset' ) && ALL !== preset ? preset : undefined,
			state: axes.includes( 'state' ) && ALL !== state ? state : undefined,
		};
	};

	/**
	 * A group's fields, narrowed to the ones the current selection governs.
	 *
	 * @param {Object} group One group.
	 * @return {Object[]} Fields to draw.
	 */
	const fieldsOf = ( group ) =>
		group.fields.filter( ( field ) =>
			governs( field, axesOf( group, field ), preset, state ),
		);

	// The state a section calls "at rest": its first declared one, read rather than assumed.
	const resting = Object.keys( states )[ 0 ];

	/**
	 * What an unset control at this scope is actually falling back to.
	 *
	 * **Hover and Focus follow Normal.** An unset hover resolves to the resting value — that is the
	 * whole state model, in the block's envelope and in the emitted CSS alike — so editing Normal
	 * really does change Hover, right up until Hover is given a value of its own.
	 *
	 * That is correct and it was invisible, which is a fair way to read it as a bug: an unset Hover
	 * row showed the *shipped* default as its placeholder while the button was actually wearing
	 * whatever Normal had been set to. This returns what is really being used, and the row says
	 * where it came from.
	 *
	 * @param {Object} group One group.
	 * @param {Object} field One field.
	 * @param {Object} scope The storage scope from `scopeFor`.
	 * @return {Object} `{ fallback, follows }`.
	 */
	const fallbackFor = ( group, field, scope ) => {
		const inherited =
			scope.state && scope.state !== resting
				? getField( field.key, { ...scope, state: resting } )
				: undefined;

		if ( isSet( inherited ) ) {
			return { fallback: inherited, follows: states[ resting ] };
		}

		const shipped =
			( scope.preset ? field.presets?.[ scope.preset ] : undefined ) ?? field.default;

		return {
			fallback: shipped,
			// Still worth naming where an unset Hover would look first, even when Normal is unset
			// too — otherwise the only two rows that inherit are the two that never say so.
			follows: scope.state && scope.state !== resting ? states[ resting ] : undefined,
		};
	};

	/**
	 * How many fields in a group hold a value, at the scope being viewed.
	 *
	 * @param {Object} group One group.
	 * @return {number} Count.
	 */
	const countOf = ( group ) =>
		fieldsOf( group ).filter( ( field ) =>
			isSet( getField( field.key, scopeFor( group, field ) ) ),
		).length;

	// Groups with nothing to show at this selection are dropped rather than drawn empty: a header
	// that opens onto nothing is a worse answer than an absent header.
	const shown = useMemo(
		() => groups.filter( ( group ) => fieldsOf( group ).length > 0 ),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ groups, preset, state ],
	);

	/*
	 * The canvas is told which role is selected so it can mark that level in the gutter.
	 *
	 * Marked rather than isolated: dimming the other seven would answer "which am I editing" by
	 * destroying the thing the specimen is for, which is reading the levels *together* — a heading is
	 * too heavy next to its body copy, never on its own.
	 */
	useEffect( () => {
		onPreset?.( ALL === preset ? null : preset );
	}, [ preset, onPreset ] );

	const openKey = shown.some( ( group ) => group.key === open ) ? open : shown[ 0 ]?.key ?? '';

	// Read from the fields rather than the groups, now that a field can be scoped inside a group
	// that is not — `translateY` is the case, and it was invisible while this asked the group.
	const scoped = groups.some( ( group ) =>
		group.fields.some( ( field ) => axesOf( group, field ).length > 0 ),
	);

	return (
		<div className="jumpblocks-hub__panel" aria-label={ section.title }>
			{ /*
			   * The header block, as the block inspector draws it (ADR-105): tinted from the admin
			   * color, the section's icon and name at 21px.
			   */ }
			<div className="jumpblocks-hub__panel-head">
				<h2 className="jumpblocks-hub__panel-title">
					<Icon className="jumpblocks-hub__panel-icon" icon={ iconFor( section.id ) } size={ 28 } />
					<span>{ section.title }</span>
				</h2>
				<span className="jumpblocks-hub__panel-meta">
					{ /* "N changed" or "Theme defaults" (STYLES-PAGE-SPEC §1.3); the field count before. */ }
					{ status ??
						sprintf(
							/* translators: %d: number of settings. */
							__( '%d settings', 'jumpblocks' ),
							( section.fields ?? [] ).length,
						) }
				</span>
			</div>

			{ governed?.length > 0 && (
				/*
				 * Said once per section rather than beside every disabled control.
				 *
				 * A grayed control with no explanation is indistinguishable from a bug, so locked
				 * has to read as *authored*: name the file, say how many it pins, and let the rows
				 * carry a lock glyph instead of repeating the same sentence eight times.
				 */
				<p className="jumpblocks-hub__governed-note">
					<KitIcon name="lock" size={ 12 } />
					<span>
						{ sprintf(
							/* translators: %d: number of settings pinned by the theme. */
							__(
								'%d settings here are set by your theme’s jumpblocks.json. The rest are yours to change.',
								'jumpblocks',
							),
							governed.length,
						) }
					</span>
				</p>
			) }

			{ /*
			   * Both tracks lead with **All**, and that segment is what makes the rest of them honest.
			   *
			   * Without it there was no way to say "this applies everywhere", so settings that apply
			   * everywhere sat under a preset chip that did not govern them. `governs()` carries the rule;
			   * these two segments are the only way to reach the layer it describes.
			   */ }
			{ scoped && Object.keys( presets ).length > 0 && (
				<Scope
					/*
					 * "Type", not "Preset". `presets` stays the stored key and the block attribute —
					 * renaming those would be a migration for no user-visible gain — but nobody
					 * picking between Primary and Link thinks of it as choosing a preset.
					 */
					label={ __( 'Type', 'jumpblocks' ) }
					options={
						offersAll ? { [ ALL ]: __( 'All', 'jumpblocks' ), ...presets } : presets
					}
					value={ preset }
					onChange={ setPreset }
					isMarked={ ( id ) =>
						groups.some( ( group ) =>
							group.fields.some( ( field ) => {
								const axes = axesOf( group, field );

								// The All segment answers for the settings that have no preset axis at
								// all — the ones it exists to reach.
								if ( ALL === id ) {
									return ! axes.length && isSet( getField( field.key, {} ) );
								}

								return (
									axes.includes( 'preset' ) &&
									isSet( getField( field.key, { preset: id } ) )
								);
							} ),
						)
					}
				/>
			) }

			{ scoped && Object.keys( states ).length > 0 && (
				<Scope
					label={ __( 'State', 'jumpblocks' ) }
					options={ states }
					value={ state }
					onChange={ setState }
					isMarked={ ( id ) =>
						groups.some( ( group ) =>
							group.fields.some( ( field ) => {
								const axes = axesOf( group, field );

								return (
									axes.includes( 'state' ) &&
									isSet(
										getField( field.key, {
											preset:
												axes.includes( 'preset' ) && ALL !== preset
													? preset
													: undefined,
											state: id,
										} ),
									)
								);
							} ),
						)
					}
				/>
			) }

			{ shown.map( ( group ) => {
				const isOpen = group.key === openKey;
				const used = countOf( group );

				return (
					<section className="jumpblocks-hub__group" key={ group.key }>
						<Button
							className="jumpblocks-hub__group-header"
							data-group={ group.key }
							aria-expanded={ isOpen }
							onClick={ () => setOpen( isOpen ? '' : group.key ) }
						>
							<span
								className={
									used
										? 'jumpblocks-hub__dot is-set'
										: 'jumpblocks-hub__dot'
								}
								aria-hidden="true"
							/>
							<span className="jumpblocks-hub__group-title">
								{ /*
								   * A `%s` in a group's label is the selected role, so the heading
								   * under the tray says which of eight you are editing — "H2
								   * Settings" — rather than a static word that is equally true of
								   * all of them.
								   */ }
								{ group.label?.includes( '%s' ) && presets[ preset ]
									? group.label.replace( '%s', presets[ preset ] )
									: group.label ?? section.title }
							</span>
							{ used > 0 && (
								<span className="jumpblocks-hub__group-count">
									{ sprintf(
										/* translators: %d: number of settings. */
										__( '%d in use', 'jumpblocks' ),
										used,
									) }
								</span>
							) }
						</Button>

						{ isOpen && (
							<div className="jumpblocks-hub__group-body">
								{ withComposites(
									/*
									 * Narrowed to the selection, but the sibling lookup still reads
									 * the *whole* group — a `requires` can name a field this
									 * selection hides. Background type is exactly that: it is
									 * preset-scoped and gates the colors beside it, so at All + All
									 * the gate is off screen and its value still has to be readable
									 * or every gated row would vanish with it.
									 */
									visibleFields( fieldsOf( group ), ( key ) =>
										getField(
											key,
											scopeFor(
												group,
												group.fields.find(
													( field ) => field.key === key,
												) ?? { key },
											),
										),
									),
								).map( ( entry ) => {
									/*
									 * A composite is several stored keys drawn as one control
									 * (ADR-027) — a border is one `BorderBar`, not three rows saying
									 * Width, Style and Color. It gets one row, one dot, and a reset
									 * that clears every key it owns, because from a designer's side
									 * it is one setting.
									 */
									if ( entry.composite ) {
										const keys = entry.fields.map( ( field ) => field.key );
										const scope = scopeFor( group, entry.fields[ 0 ] );
										const values = Object.fromEntries(
											keys.map( ( key ) => [ key, getField( key, scope ) ] ),
										);
										const pinned = keys.some(
											( key ) => governed?.includes?.( key ) ?? false,
										);
										// The shadow's color is its own field in the registry; the library
										// Shadow draws it as the compound's color cell.
										const shadowColor = 'shadow' === entry.composite && byKeyOf( group ).shadowColor;
										const owned = shadowColor ? [ ...keys, 'shadowColor' ] : keys;
										if ( shadowColor ) {
											values.shadowColor = getField( 'shadowColor', scope );
										}
										return (
											<HubSetting
												key={ entry.composite }
												control={ entry.composite }
												breadth={ breadthOf(
													entry.fields[ 0 ],
													axesOf( group, entry.fields[ 0 ] ),
													preset,
													state,
												) }
												descriptor={ compositeDescriptor( entry.composite, palette, { shadowColor } ) }
												values={ values }
												state={ hubState( { governed: pinned, set: owned.some( ( key ) => isSet( values[ key ] ) ) } ) }
												onReset={ () => owned.forEach( ( key ) => setField( key, null, scope ) ) }
												onChange={ ( key, next ) => setField( key, next, scope ) }
											/>
										);
									}

									const field = entry.field;
									// Drawn by another control (a map's labels, a gradient's stop
									// positions on its bar), so no row of its own.
									if ( field.hidden ) {
										return null;
									}
									/*
								 * A `map` draws its own rows — one per key — so it is not wrapped in
								 * a single row the way a scalar is. That is field-type knowledge,
								 * which this file already has; it is not knowledge of what a palette
								 * is, which it still does not have.
								 */
									// An `icons` field draws its own list and upload (ADR-097), for
									// the same reason a map draws its own rows.
									if ( 'icons' === field.type ) {
										return (
											<IconLibraryField
												key={ field.key }
												field={ field }
												value={ getField( field.key ) ?? {} }
												onChange={ ( next ) => setField( field.key, next ) }
											/>
										);
									}

									if ( 'map' === field.type ) {
										return (
											<MapField
												key={ field.key }
												field={ field }
												value={ getField( field.key ) ?? {} }
												labels={
													field.labelsFrom
														? getField( field.labelsFrom ) ?? {}
														: undefined
												}
												palette={ palette }
												governed={ governed }
												onChange={ ( slug, next ) =>
													setField( field.key, {
														...( getField( field.key ) ?? {} ),
														[ slug ]: next,
													} )
												}
												onLabel={ ( slug, next ) =>
													setField( field.labelsFrom, {
														...( getField( field.labelsFrom ) ?? {} ),
														[ slug ]: next,
													} )
												}
											/>
										);
									}

									const scope = scopeFor( group, field );
									const pinned = governed?.includes?.( field.key ) ?? false;
									// A preset's placeholder names what *this* preset falls back
									// to, not what a preset-less button would get — and at Hover or
									// Focus, what it falls back to is Normal.
									const { fallback, follows } = fallbackFor( group, field, scope );

									// Drawn by the descriptor a block uses for the same setting (HubSetting.js).
									const descriptor = hubDescriptor( { ...field, default: fallback }, palette, { ...group, id: section.id } );
									if ( ! descriptor ) {
										return (
											<p key={ field.key } className="jumpblocks-hub__unsupported">
												{ sprintf(
													/* translators: 1: field label, 2: field type. */
													__( '%1$s (%2$s) has no control on this screen yet.', 'jumpblocks' ),
													field.label,
													field.type,
												) }
											</p>
										);
									}
									// The Style row owns textDecoration with fontStyle, so it is not drawn twice.
									if ( 'textDecoration' === field.key && byKeyOf( group ).fontStyle ) {
										return null;
									}
									// The shadow compound draws its color.
									if ( 'shadowColor' === field.key && Object.values( byKeyOf( group ) ).some( ( f ) => 'shadow' === f.composite ) ) {
										return null;
									}
									const owned = descriptor.attributes ?? [ field.key ];
									const values = Object.fromEntries( owned.map( ( key ) => [ key, getField( key, scope ) ] ) );
									return (
										<HubSetting
											key={ field.key }
											control={ field.key }
											breadth={ breadthOf(
												field,
												axesOf( group, field ),
												preset,
												state,
											) }
											descriptor={ descriptor }
											help={ field.help }
											values={ values }
											state={ hubState( { governed: pinned, set: owned.some( ( key ) => isSet( values[ key ] ) ), follows } ) }
											onReset={ () => owned.forEach( ( key ) => setField( key, null, scope ) ) }
											onChange={ ( key, next ) => setField( key, next, scope ) }
										/>
									);
								} ) }
							</div>
						) }
					</section>
				);
			} ) }
		</div>
	);
}

export default Panel;
