/**
 * The hub's state: what is registered, what the user set, and what is unsaved.
 *
 * Initial values arrive with the page (`window.jumpBlocksHub`) rather than over the wire, so the
 * screen draws its real state on first paint instead of flashing empty controls and filling them in
 * — which reads as the settings having been lost.
 *
 * Saving goes through `jumpblocks/v1/design`, the same endpoint the design sidebar uses. One write
 * path, one sanitization boundary. A second one could disagree with the first, and the disagreement
 * would only ever be discovered by a user.
 */

import { useCallback, useMemo, useRef, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';

import { flatten } from '../design/flatten.js';
import { mergeSaved, same } from '../design/mergeSaved.js';

const BOOT = window.jumpBlocksHub ?? {};

/**
 * @return {Object} Registry, values, and the actions that change them.
 */
export function useDesign() {
	const registry = useMemo( () => BOOT.registry ?? [], [] );
	const palette = useMemo( () => BOOT.palette ?? {}, [] );

	// `{ sectionId: [ key, … ] }` — what a `jumpblocks.json` is pinning. Held in state rather than a
	// constant because an import can change it, and a control that stays editable after the file
	// takes over would accept a change that silently does nothing.
	const [ governed, setGoverned ] = useState( () => BOOT.governed ?? {} );

	const [ saved, setSaved ] = useState( () => BOOT.values ?? {} );
	const [ values, setValues ] = useState( () => BOOT.values ?? {} );
	const [ saving, setSaving ] = useState( false );
	const [ error, setError ] = useState( null );
	// The save or import still running. A ref, because a second click can come before `saving` renders.
	const inFlight = useRef( null );

	const dirty = useMemo(
		() => registry.some( ( section ) => ! same( values[ section.id ], saved[ section.id ] ) ),
		[ registry, values, saved ],
	);

	/**
	 * How many leaves a section holds, and how many differ from what is saved.
	 *
	 * Leaves, not keys: a state envelope holding a hover value is one setting in use, not one key
	 * with an object in it. The rail's count and the save bar's count are the same number counted at
	 * different depths, so they are computed in one place rather than twice with two definitions.
	 */
	const counts = useMemo( () => {
		const leaves = ( value ) => {
			if ( null === value || undefined === value ) {
				return 0;
			}
			if ( Array.isArray( value ) ) {
				return value.length ? 1 : 0;
			}
			if ( 'object' === typeof value ) {
				return Object.values( value ).reduce( ( total, v ) => total + leaves( v ), 0 );
			}
			return 1;
		};

		const out = {};
		let changed = 0;
		let sectionsChanged = 0;

		// An uploaded icon is one setting, not the four parts of its record (`label`, `viewBox`,
		// `body`, `color`) — eight icons read as "32 changed" (2026-11-16).
		const count = ( section, held ) =>
			Object.entries( held ?? {} ).reduce( ( total, [ key, value ] ) => {
				const field = section.fields?.find( ( entry ) => entry.key === key );
				if ( 'icons' === field?.type ) {
					return total + Object.keys( value ?? {} ).length;
				}
				return total + leaves( value );
			}, 0 );

		registry.forEach( ( section ) => {
			const held = values[ section.id ] ?? {};
			out[ section.id ] = count( section, held );

			if ( ! same( held, saved[ section.id ] ) ) {
				sectionsChanged += 1;
				changed += Math.abs( count( section, held ) - count( section, saved[ section.id ] ?? {} ) ) || 1;
			}
		} );

		return { inUse: out, changed, sectionsChanged };
	}, [ registry, values, saved ] );

	/**
	 * Write one field, at an optional preset and state. ADR-024.
	 *
	 * The scope is a *storage path*, not a filter: a preset-scoped field lives under
	 * `presets[ id ]`, and a state-scoped one holds `{ default, hover, focus }` inside that. Writing
	 * through one function keeps the shape in a single place — the alternative is every caller
	 * knowing which of four shapes a key is in.
	 *
	 * A `null` at the leaf clears that leaf only. Clearing Hover must not take Normal with it.
	 */
	const setField = useCallback( ( sectionId, key, incoming, scope = {} ) => {
		const { preset, state } = scope;

		/*
		 * Flatten the block's token envelope to a plain value. **The one boundary that does this.**
		 *
		 * Block attributes store `{ token, custom }` so that overriding a token remembers what it
		 * came from and "reset to token" stays meaningful (attributes.md §3.2). The design document
		 * stores a plain value — a token id or a literal — because a *default* has no origin to
		 * remember; it **is** the origin.
		 *
		 * Since ADR-027 the hub renders the inspector's own controls, and those speak the envelope:
		 * `BorderBar` writes `setCustom( …, '4px' )`. Sanitization dropped that shape on the floor,
		 * so a border width typed into the hub marked the panel dirty, saved, and stored `null` —
		 * visibly accepted and silently discarded, which is the worst of the two ways to fail.
		 *
		 * Flattened here rather than in each control, so a control added later cannot forget to.
		 */
		const next = flatten( incoming );

		setValues( ( current ) => {
			const section = { ...( current[ sectionId ] ?? {} ) };

			const withState = ( existing ) => {
				if ( ! state ) {
					return next;
				}
				const envelope =
					existing && 'object' === typeof existing && ! Array.isArray( existing )
						? { ...existing }
						: {};

				if ( null === next || undefined === next ) {
					delete envelope[ state ];
				} else {
					envelope[ state ] = next;
				}

				return 0 === Object.keys( envelope ).length ? null : envelope;
			};

			if ( ! preset ) {
				section[ key ] = withState( section[ key ] );
				return { ...current, [ sectionId ]: section };
			}

			const presets = { ...( section.presets ?? {} ) };
			const target = { ...( presets[ preset ] ?? {} ) };
			target[ key ] = withState( target[ key ] );
			presets[ preset ] = target;
			section.presets = presets;

			return { ...current, [ sectionId ]: section };
		} );
	}, [] );

	/**
	 * Read one field at a scope, without the caller learning the storage shape.
	 *
	 * @param {string} sectionId Section id.
	 * @param {string} key       Field key.
	 * @param {Object} [scope]   `{ preset, state }`.
	 * @return {*} The stored value, or undefined.
	 */
	const getField = useCallback(
		( sectionId, key, scope = {} ) => {
			const { preset, state } = scope;
			const section = values[ sectionId ] ?? {};
			const held = preset ? section.presets?.[ preset ]?.[ key ] : section[ key ];

			if ( ! state ) {
				return held;
			}

			return held && 'object' === typeof held && ! Array.isArray( held )
				? held[ state ]
				: undefined;
		},
		[ values ],
	);

	/**
	 * Clear every value on the site.
	 *
	 * Emptying each section outright rather than walking its fields, because a field walk only
	 * reaches the *top level* — and a preset-scoped value lives under `presets[ id ]`. The first
	 * version did exactly that and left every button preset untouched, so the control said "Reset
	 * all" and skipped the section holding the most settings.
	 *
	 * Recoverable until saved: this writes pending values, so Discard restores what is stored.
	 */
	const resetAll = useCallback( () => {
		setValues( Object.fromEntries( registry.map( ( section ) => [ section.id, {} ] ) ) );
	}, [ registry ] );

	/**
	 * Replace every section's pending values at once — a Look being applied, or its Undo. Unsaved
	 * like any other edit, so Save commits it and Discard restores what is stored.
	 *
	 * @param {Object} sections Section id → values.
	 */
	const replaceValues = useCallback( ( sections ) => {
		setValues( Object.fromEntries( registry.map( ( section ) => [ section.id, sections?.[ section.id ] ?? {} ] ) ) );
	}, [ registry ] );

	const reset = useCallback( () => {
		setValues( saved );
		setError( null );
	}, [ saved ] );

	const save = useCallback( async () => {
		if ( inFlight.current ) {
			return;
		}
		setSaving( true );
		setError( null );

		// Only what changed. Sending every section would let this screen clobber a section it never
		// showed a control for — which is precisely the `map` fields it currently cannot draw.
		const changed = {};
		registry.forEach( ( section ) => {
			if ( ! same( values[ section.id ], saved[ section.id ] ) ) {
				changed[ section.id ] = values[ section.id ] ?? {};
			}
		} );

		try {
			inFlight.current = apiFetch( {
				path: '/jumpblocks/v1/design',
				method: 'PUT',
				data: { sections: changed },
			} );
			const response = await inFlight.current;

			// Adopt what the *server* stored rather than what was sent. A refused value has to show
			// as refused — a control that keeps displaying a rejected number is the panel lying
			// about what the site will render (Principle 5). Anything edited since the click is newer
			// than the answer, so it stays, and stays unsaved.
			const next = response?.sections ?? {};
			setSaved( next );
			setValues( ( current ) => mergeSaved( values, current, next ) );
		} catch ( failure ) {
			setError( failure?.message ?? __( 'Could not save.', 'jumpblocks' ) );
		} finally {
			inFlight.current = null;
			setSaving( false );
		}
	}, [ registry, values, saved ] );

	/**
	 * The brand kit as a file the user can keep.
	 *
	 * Exported through the REST route rather than serialized from the values held here, because the
	 * server's document is the one that will be imported somewhere else. Exporting what the screen
	 * happens to be showing would quietly include unsaved edits.
	 *
	 * @return {Promise<void>} Resolves once the download has been offered.
	 */
	const exportDocument = useCallback( async () => {
		setError( null );
		try {
			const document = await apiFetch( { path: '/jumpblocks/v1/design/portable' } );
			const blob = new window.Blob( [ JSON.stringify( document, null, '\t' ) ], {
				type: 'application/json',
			} );
			const url = window.URL.createObjectURL( blob );
			const link = window.document.createElement( 'a' );
			link.href = url;
			link.download = 'jumpblocks.json';
			link.click();
			window.URL.revokeObjectURL( url );
		} catch ( failure ) {
			setError( failure?.message ?? __( 'Could not export.', 'jumpblocks' ) );
		}
	}, [] );

	/**
	 * Replace the stored document with an imported one.
	 *
	 * @param {string} json Raw file contents.
	 * @return {Promise<Object|null>} Result, or null on failure.
	 */
	const importDocument = useCallback( async ( json ) => {
		// Both write the same document, so an import waits for a running save: started together, the
		// save could land last and undo it.
		while ( inFlight.current ) {
			await inFlight.current.catch( () => {} );
		}
		setSaving( true );
		setError( null );
		try {
			inFlight.current = apiFetch( {
				path: '/jumpblocks/v1/design/portable',
				method: 'POST',
				data: { document: json },
			} );
			const response = await inFlight.current;

			// Adopt the server's state wholesale. An import is a replace, so anything the screen was
			// holding is now wrong — including sections the imported file did not mention, which have
			// been cleared rather than left behind.
			const next = response?.state?.sections ?? {};
			setSaved( next );
			setValues( next );
			setGoverned( response?.state?.governed ?? {} );
			return response;
		} catch ( failure ) {
			setError( failure?.message ?? __( 'Could not import that file.', 'jumpblocks' ) );
			return null;
		} finally {
			inFlight.current = null;
			setSaving( false );
		}
	}, [] );

	return {
		registry,
		palette,
		governed,
		values,
		dirty,
		saving,
		error,
		setField,
		getField,
		counts,
		save,
		reset,
		resetAll,
		replaceValues,
		exportDocument,
		importDocument,
	};
}
