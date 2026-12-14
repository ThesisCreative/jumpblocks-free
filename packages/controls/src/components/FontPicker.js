/**
 * One font picker, used by the Styles hub and by every block inspector. ADR-045.
 *
 * ## Why the two surfaces share it and store different things
 *
 * The hub is choosing what a **token** means: pick Inter for Body and every block that asks for the
 * body font gets Inter. So it stores a family **slug** — a reference, resolved server-side, the same
 * shape the design document uses for `color.primary`.
 *
 * A block is choosing what **this** block looks like, and its attributes have to render with no
 * database lookup: `render.php` and `edit()` both turn attributes into CSS with zero I/O. So a block
 * stores either a token id — following the site — or the finished CSS stack.
 *
 * Same list, same search, same install; two `onChange` shapes. Splitting them into two components
 * would give a designer two pickers that look alike and behave differently, which is the drift this
 * package exists to prevent.
 *
 * ## Why the catalog is fetched once, lazily
 *
 * It is 1,949 families. Loading it with the editor would put a network round trip in front of every
 * page load for a control most sessions never open, and inlining it would put a megabyte in the
 * page. It is fetched the first time a picker is opened and shared by every picker after that — the
 * promise is cached, not just the result, so twelve inspectors mounting at once make one request.
 */

import apiFetch from '@wordpress/api-fetch';
import { ComboboxControl, Spinner } from '@wordpress/components';
import { useEffect, useMemo, useState } from '@wordpress/element';

import { NEXT_CONTROL_PROPS } from './wp.js';
import { __, sprintf } from '@wordpress/i18n';

/**
 * The in-flight or completed catalog request, shared by every instance.
 *
 * @type {Promise<Object>|null}
 */
let request = null;

/**
 * Fetch the catalog and installed list, once per page.
 *
 * @return {Promise<{catalog: Object[], installed: Object}>} The library.
 */
function library() {
	request =
		request ??
		apiFetch( { path: '/jumpblocks/v1/fonts' } ).then( ( data ) => {
			// Recorded as it arrives, so anything installed this session can be resolved by the
			// canvas without waiting for the page to be saved and reloaded.
			Object.entries( data.installed ?? {} ).forEach( ( [ slug, family ] ) => {
				stacks[ slug ] = family.stack;
			} );

			return data;
		} );

	return request;
}

/**
 * Every installed family's CSS stack, kept current as pickers fetch and install.
 *
 * The Styles hub is handed a slug => stack map at page load, which is a *snapshot*: a font installed
 * during the session is not in it, so the canvas could not resolve the font that had just been
 * chosen. The symptom was precise — the first pick previewed (that family was already installed) and
 * the second did not, until a save and a reload reprinted the map.
 *
 * @type {Object<string, string>}
 */
const stacks = {};

/**
 * The stacks known right now, including anything installed since the page loaded.
 *
 * @return {Object<string, string>} Slug => CSS stack.
 */
export function fontStacks() {
	return stacks;
}

/**
 * Forget the cached catalog, so the next picker sees a newly installed family.
 *
 * Called after an install rather than on a timer: the one moment the list is known to be stale is
 * the moment we changed it.
 *
 * @return {void}
 */
/**
 * The installed fonts, for the settings UI's font menus: `{ slug, name, stack, weights }`, or an
 * empty list until the library has loaded (or if it fails, when the menus still offer the roles).
 *
 * @return {Array} Installed fonts.
 */
export function useInstalledFonts() {
	const [ fonts, setFonts ] = useState( [] );
	useEffect( () => {
		let live = true;
		library()
			.then( ( data ) => live && setFonts( Object.entries( data?.installed ?? {} ).map( ( [ slug, family ] ) => ( { slug, ...family } ) ) ) )
			.catch( () => {
				request = null;
			} );
		return () => {
			live = false;
		};
	}, [] );
	return fonts;
}

export function refreshFontLibrary() {
	request = null;
}

/**
 * @param {Object}   props             Component props.
 * @param {string}   [props.value]     Current selection — a family slug.
 * @param {Function} props.onChange    Receives `{ slug, name, stack }`, or null when cleared.
 * @param {string}   [props.label]     Control label.
 * @param {boolean}  [props.hideLabel] Suppress the visible label.
 * @param {Object[]} [props.extra]     Options to list above the fonts, e.g. the site's tokens.
 * @return {Element} The picker.
 */
export function FontPicker( { value, onChange, label, hideLabel, extra = [] } ) {
	const [ data, setData ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( null );

	useEffect( () => {
		let live = true;

		library()
			.then( ( next ) => live && setData( next ) )
			.catch( () => {
				if ( live ) {
					// A failed catalog is a real state, not an empty one: the picker says so rather
					// than showing three system fonts and implying that is all there is.
					setError( __( 'The font catalog could not be loaded.', 'jumpblocks' ) );
					request = null;
				}
			} );

		return () => {
			live = false;
		};
	}, [] );

	const options = useMemo( () => {
		const installed = Object.entries( data?.installed ?? {} ).map( ( [ slug, family ] ) => ( {
			value: slug,
			label: sprintf(
				/* translators: %s: font family name. */
				__( '%s — installed', 'jumpblocks' ),
				family.name,
			),
		} ) );

		const seen = new Set( installed.map( ( option ) => option.value ) );

		return [
			...extra,
			...installed,
			...( data?.catalog ?? [] )
				.filter( ( family ) => ! seen.has( family.slug ) )
				.map( ( family ) => ( { value: family.slug, label: family.name } ) ),
		];
	}, [ data, extra ] );

	/*
	 * What to show as selected.
	 *
	 * A block stores the finished CSS stack rather than a slug, so the stored value often matches no
	 * option's `value`. Matching an installed family by its stack turns `"Raleway, sans-serif"` back
	 * into `raleway`, and the control shows the font's name instead of going blank on a value it
	 * actually understands.
	 */
	const selected = useMemo( () => {
		if ( ! value ) {
			return null;
		}
		if ( options.some( ( option ) => option.value === value ) ) {
			return value;
		}

		const match = Object.entries( data?.installed ?? {} ).find(
			( [ , family ] ) => family.stack === value,
		);

		return match ? match[ 0 ] : null;
	}, [ value, options, data ] );

	const choose = async ( slug ) => {
		if ( ! slug ) {
			onChange( null );
			return;
		}

		// An entry the caller supplied is not a font: it is a token, or "inherit". Pass it straight
		// back rather than trying to install something that was never in the catalog.
		if ( extra.some( ( option ) => option.value === slug ) ) {
			onChange( { slug, name: slug, stack: null } );
			return;
		}

		const family = data?.installed?.[ slug ];
		if ( family ) {
			onChange( { slug, name: family.name, stack: family.stack } );
			return;
		}

		setBusy( true );
		setError( null );

		try {
			/*
			 * Selecting installs. A dropdown of two thousand fonts implies that picking one makes it
			 * work, and a separate "now install it" step would be a second decision about something
			 * the user already decided.
			 */
			const installed = await apiFetch( {
				path: '/jumpblocks/v1/fonts/install',
				method: 'POST',
				data: { slug },
			} );

			refreshFontLibrary();
			const next = await library();
			setData( next );

			onChange( {
				slug,
				name: next.installed?.[ slug ]?.name ?? slug,
				stack: installed.stack ?? next.installed?.[ slug ]?.stack ?? null,
			} );
		} catch ( failure ) {
			setError(
				failure?.message ?? __( 'That font could not be installed.', 'jumpblocks' ),
			);
		} finally {
			setBusy( false );
		}
	};

	return (
		<div className="jb-font-picker">
			<ComboboxControl
				label={ label ?? __( 'Font', 'jumpblocks' ) }
				hideLabelFromVision={ hideLabel }
				value={ selected }
				options={ options }
				onChange={ choose }
				allowReset
				{ ...NEXT_CONTROL_PROPS }
			/>

			{ busy && (
				<p className="jb-font-picker__status">
					<Spinner />
					{ __( 'Downloading the font…', 'jumpblocks' ) }
				</p>
			) }

			{ error && <p className="jb-font-picker__error">{ error }</p> }
		</div>
	);
}

export default FontPicker;
