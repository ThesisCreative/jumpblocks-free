/**
 * Load, edit and save the design document from the editor.
 *
 * The resolved palette is computed **locally** from the shared schema rather than fetched. That
 * is what makes preview instant: `resolvePalette()` here is the same function the PHP side
 * mirrors, asserted against the same fixture, so a locally computed preview cannot disagree with
 * what will render.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { resolvePalette } from '@jumpblocks/controls';

import { flatten } from './flatten.js';
import { mergeSaved, same } from './mergeSaved.js';

const ROUTE = '/jumpblocks/v1/design';

/**
 * The parts of the response this panel edits. `links` is the site-wide link defaults: stored in the
 * same document and saved in the same request, but a separate section, so a save cannot silently
 * clobber the other.
 *
 * @param {Object} data Response.
 * @return {Object} Colors, labels and links.
 */
const pick = ( data ) => ( {
	colors: data.colors ?? {},
	labels: data.labels ?? {},
	links: data.links ?? {},
} );

/**
 * @return {Object} Palette state and actions.
 */
export function usePalette() {
	const [ values, setValues ] = useState( () => pick( {} ) );
	// What the server holds. Null until a load succeeds: PUT replaces, so saving before then would
	// erase every color, name and link setting that never arrived.
	const [ saved, setSaved ] = useState( null );
	const [ loading, setLoading ] = useState( true );
	const [ saving, setSaving ] = useState( false );
	const [ error, setError ] = useState( null );
	// A ref, because a second click can come before `saving` renders.
	const inFlight = useRef( false );

	const { colors, labels, links } = values;
	const loaded = null !== saved;
	const dirty = loaded && ! same( values, saved );

	useEffect( () => {
		let canceled = false;

		apiFetch( { path: ROUTE } )
			.then( ( data ) => {
				if ( canceled ) {
					return;
				}
				const next = pick( data );
				setValues( next );
				setSaved( next );
				setLoading( false );
			} )
			.catch( ( err ) => {
				if ( ! canceled ) {
					setError( err.message );
					setLoading( false );
				}
			} );

		return () => {
			canceled = true;
		};
	}, [] );

	// The complete ten-color palette, overrides and generated neutrals applied.
	const resolved = useMemo( () => resolvePalette( colors ), [ colors ] );

	const setColor = useCallback( ( slug, value ) => {
		setValues( ( previous ) => ( { ...previous, colors: { ...previous.colors, [ slug ]: value } } ) );
	}, [] );

	/**
	 * Drop an override so the value goes back to generated-or-default.
	 *
	 * Deleting the key is the whole mechanism — there is no "reset value" to write, because the
	 * absence of an override *is* the reset. That is why the endpoint replaces the palette
	 * wholesale rather than patching it.
	 */
	const clearColor = useCallback( ( slug ) => {
		setValues( ( previous ) => {
			const next = { ...previous.colors };
			delete next[ slug ];
			return { ...previous, colors: next };
		} );
	}, [] );

	const setLabel = useCallback( ( slug, value ) => {
		setValues( ( previous ) => {
			const next = { ...previous.labels };
			if ( value ) {
				next[ slug ] = value;
			} else {
				delete next[ slug ];
			}
			return { ...previous, labels: next };
		} );
	}, [] );

	/**
	 * Set one link default, or clear it by passing `undefined`.
	 *
	 * Clearing writes `null` rather than deleting the key: the endpoint replaces the whole
	 * section, so an absent key and an explicitly-cleared one have to be the same thing on the
	 * wire, and `null` is the one the sanitizer already understands.
	 *
	 * Flattened, because a color control sends `{ token, custom }` and the document stores a plain
	 * value: the server drops the object, and the link color with it.
	 */
	const setLink = useCallback( ( key, value ) => {
		setValues( ( previous ) => ( { ...previous, links: { ...previous.links, [ key ]: flatten( value ) } } ) );
	}, [] );

	const save = useCallback( () => {
		if ( ! loaded || inFlight.current ) {
			return;
		}
		inFlight.current = true;
		setSaving( true );
		setError( null );

		apiFetch( { path: ROUTE, method: 'PUT', data: values } )
			.then( ( data ) => {
				// The server's answer, except where an edit made since the click is newer.
				const next = pick( data );
				setSaved( next );
				setValues( ( current ) => mergeSaved( values, current, next ) );
			} )
			.catch( ( err ) => setError( err.message ) )
			.finally( () => {
				inFlight.current = false;
				setSaving( false );
			} );
	}, [ loaded, values ] );

	return {
		colors,
		labels,
		links,
		setLink,
		resolved,
		loading,
		loaded,
		saving,
		error,
		dirty,
		setColor,
		clearColor,
		setLabel,
		save,
	};
}
