/**
 * The live preview: the most important part of Header Setup (brief §5; ADR-129 §3).
 *
 * The site renders the header the answers build (`Frame`, one per size). This pane adds what the
 * brief asks around it:
 *
 * - **Desktop · Tablet · Phone** and **Menu closed · Menu open**. With no menu button at a size,
 *   Menu open is off and says why.
 * - **On change:** the last render stays, dimmed, until the new one has reported at every size. Then
 *   it updates in place, the blocks that moved flash, and one line says what happened. If something
 *   moved into the menu panel, the panel opens (open question 2). If nothing changed at the size on
 *   screen, the line names the size that did change and offers to show it.
 * - **Where everything goes:** the top bar and the menu panel at each size, from `rules.js` with the
 *   rendered header's own fit. The same text is the frame's accessible description.
 * - **Warnings:** the links do not fit (naming the setting that fixes it), and the button will be
 *   hidden on phones.
 * - **Sticky and shrink** as a caption: they change no layout.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { __, sprintf } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { Frame } from './Frame.js';
import { SIZES, SIZE_KEYS, describeChange, place } from './rules.js';

const { Track } = UI;

/**
 * Ask the site for a preview of a recipe, at most every 350ms.
 *
 * @param {Object} recipe  The recipe.
 * @param {string} variant The variant.
 * @return {{url: string, key: string, error: string}} The latest URL, the answers it was made from
 *                                                    (`key`), or why there is none.
 */
export function usePreviewUrl( recipe, variant = 'default' ) {
	const [ state, setState ] = useState( { url: '', key: '', error: '' } );
	const key = JSON.stringify( [ recipe, variant ] );

	useEffect( () => {
		let current = true;
		const timer = setTimeout( () => {
			apiFetch( { path: '/jumpblocks/v1/header-recipe/preview', method: 'POST', data: { recipe, variant } } )
				.then( ( result ) => current && setState( { url: result.url, key, error: '' } ) )
				.catch( ( error ) => current && setState( ( was ) => ( { url: was.url, error: error.message ?? String( error ) } ) ) );
		}, 350 );
		return () => {
			current = false;
			clearTimeout( timer );
		};
	}, [ key ] ); // eslint-disable-line react-hooks/exhaustive-deps -- `key` is the recipe.

	return state;
}

/**
 * The fit the rendered header measured at each size, in the form `place()` takes.
 *
 * @param {Object} reports Report by size.
 * @param {Object} recipe  The recipe.
 * @return {Object} `fits` by size (undefined where there is no report yet: estimated).
 */
const fitsFrom = ( reports, recipe ) =>
	Object.fromEntries(
		SIZE_KEYS.map( ( size ) => {
			const report = reports[ size ];
			if ( ! report ) {
				return [ size, undefined ];
			}
			return [ size, report.folded ? 'out-of-room' !== recipe.menuFolds : ! report.overflow ];
		} ),
	);

/**
 * "Where everything goes" at one size, in words.
 *
 * @param {Object} placed A `place()` result.
 * @return {{bar: string, panel: string}} The two lines.
 */
const whereText = ( placed ) => ( {
	bar: ( placed.above ? placed.above + ' · ' : '' ) + placed.bar.join( ', ' ),
	panel: placed.menuButton ? placed.panel.join( ', ' ) || __( 'Empty', 'jumpblocks' ) : __( 'No menu button', 'jumpblocks' ),
} );

/**
 * @param {Object}   props             Props.
 * @param {Object}   props.recipe      The recipe being answered.
 * @param {string}   [props.variant]   The variant.
 * @param {Object}   props.labels      `{ links, second }`: the menus' words, for the rules.
 * @param {string}   props.size        Size on screen.
 * @param {Function} props.setSize     Change it.
 * @param {string}   [props.autoNote]  A line saying the size was switched for this question.
 * @param {string}   [props.undoSize]  The size to offer going back to.
 * @param {string}   props.idBase      Unique id prefix.
 * @param {string}   [props.submenu]   A main-menu link whose dropdown or mega menu is shown open.
 * @param {boolean}  [props.closeMenu] Close the menu panel on arriving (Mega menus: the panel would cover them).
 * @param {string}   [props.what]      What is previewed, after "Preview" in the top bar.
 * @param {Function} [props.onSamples] `( [ { label, items, sample } ] ) => void`: mega menu placeholders, at desktop.
 * @return {Element} The preview pane.
 */
export function Preview( { recipe, variant = 'default', labels, size, setSize, autoNote, undoSize, idBase, submenu = '', closeMenu = false, what = __( 'Header', 'jumpblocks' ), onSamples } ) {
	const { url, key: urlKey, error } = usePreviewUrl( recipe, variant );
	// The answers on screen are not the ones the frames show until a URL made from them has rendered.
	const answered = JSON.stringify( [ recipe, variant ] );
	const [ open, setOpen ] = useState( false );
	const [ reports, setReports ] = useState( {} );
	const [ note, setNote ] = useState( { text: '', other: '' } );
	const [ command, setCommand ] = useState( null );
	const pending = useRef( { url: '', got: {} } );
	const settled = useRef( null );
	const settledUrl = useRef( '' );
	// The sticky answers the shown render was made from: a change to them plays the pretend scroll.
	const stuckKey = JSON.stringify( [ recipe.sticky, recipe.shrinksWhenStuck, recipe.colors?.stuck ] );
	const settledStuck = useRef( stuckKey );
	const box = useRef();
	const [ width, setWidth ] = useState( 600 );

	useEffect( () => {
		const observer = new window.ResizeObserver( () => setWidth( box.current?.clientWidth || 600 ) );
		if ( box.current ) {
			observer.observe( box.current );
		}
		return () => observer.disconnect();
	}, [] );

	const options = { links: labels.links, secondLinks: labels.second, variant };

	// Collect one render's reports at every size, then say what changed.
	const onReport = useCallback(
		( reportSize, report, reportUrl ) => {
			if ( reportUrl !== pending.current.url ) {
				pending.current = { url: reportUrl, got: {} };
			}
			pending.current.got[ reportSize ] = report;
			setReports( ( was ) => ( { ...was, [ reportSize ]: report } ) );
		},
		[],
	);

	// The desktop frame counts each mega menu's placeholders; Review says how many.
	const samplesText = JSON.stringify( reports.desktop?.samples ?? [] );
	useEffect( () => {
		onSamples?.( JSON.parse( samplesText ) );
	}, [ samplesText ] ); // eslint-disable-line react-hooks/exhaustive-deps

	const loading = ! url || urlKey !== answered || SIZE_KEYS.some( ( s ) => ! reports[ s ] || pending.current.url !== url || ! pending.current.got[ s ] );
	const fits = fitsFrom( reports, recipe );
	const places = useMemo(
		() => Object.fromEntries( SIZE_KEYS.map( ( s ) => [ s, place( recipe, s, { ...options, fits: fits[ s ] } ) ] ) ),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ JSON.stringify( [ recipe, labels, variant, fits ] ) ],
	);

	/*
	 * Once all three sizes of a render are in: the note, the flash, the panel.
	 *
	 * Only between two renders. One render reports more than once (on load, then after the fonts
	 * and the runtime's own fit check), and a later report of the same render is the header
	 * settling, not the answer changing it: it moves the baseline quietly.
	 */
	const placesKey = JSON.stringify( places );
	useEffect( () => {
		// Nothing rendered yet is not a baseline: the estimate it would hold is not the header.
		if ( loading || ! url ) {
			return;
		}
		const before = settled.current;
		settled.current = places;
		const fresh = settledUrl.current !== url;
		settledUrl.current = url;
		const stuckChanged = settledStuck.current !== stuckKey;
		settledStuck.current = stuckKey;
		if ( ! before || ! fresh ) {
			return;
		}
		// Stuck is never seen without a scroll: show it for a few seconds (Michael, 2026-12-10).
		if ( stuckChanged && 'off' !== recipe.sticky ) {
			setCommand( { action: 'stuck', id: Date.now() } );
		}
		const here = describeChange( before[ size ], places[ size ] );
		if ( here.changed ) {
			setNote( { text: here.note, other: '' } );
			setCommand( { action: 'flash', names: here.moved, id: Date.now() } );
			if ( here.intoPanel && places[ size ].menuButton ) {
				// Open question 2, decided (Michael, 2026-11-22): the panel opens on its own when something moves into it.
				setOpen( true );
			}
			return;
		}
		const elsewhere = SIZE_KEYS.find( ( s ) => s !== size && describeChange( before[ s ], places[ s ] ).changed );
		if ( ! elsewhere ) {
			setNote( { text: '', other: '' } );
			return;
		}
		setNote( {
			text: sprintf(
				/* translators: 1: the size on screen, 2: the size the answer changes. */
				__( 'Nothing changes at %1$s size. This answer changes %2$s.', 'jumpblocks' ),
				SIZES[ size ].label,
				SIZES[ elsewhere ].label,
			),
			other: elsewhere,
		} );
	}, [ loading, url, placesKey ] ); // eslint-disable-line react-hooks/exhaustive-deps -- `places` is `placesKey`.

	// Arriving on Mega menus with the panel open hid the menus it is about (Michael, 2026-12-04).
	useEffect( () => {
		if ( closeMenu ) {
			setOpen( false );
		}
	}, [ closeMenu ] );

	const current = places[ size ];
	const menuButton = reports[ size ] ? reports[ size ].menuButton : current.menuButton;
	useEffect( () => {
		if ( ! menuButton && open ) {
			setOpen( false );
		}
	}, [ menuButton ] ); // eslint-disable-line react-hooks/exhaustive-deps

	const scale = Math.min( 1, ( width - 2 ) / SIZES[ size ].width );
	const describedBy = `${ idBase }-where`;

	const warnings = [];
	if ( current.overflow ) {
		warnings.push(
			sprintf(
				/* translators: %s: Desktop, Tablet or Phone. */
				__( 'At %s size the menu links don’t fit in the top bar. Choose “When it runs out of room” under Mobile and behavior, or use fewer links.', 'jumpblocks' ),
				SIZES[ size ].label,
			),
		);
	}
	if ( places.phone.stranded ) {
		warnings.push( __( 'On phones the button will be hidden: it should move into the menu panel, but the phone header has no menu button.', 'jumpblocks' ) );
	}

	const sticky = recipe.sticky;
	let caption = __( 'Scrolls away with the page.', 'jumpblocks' );
	if ( 'off' !== sticky ) {
		caption = 'scroll-up' === sticky ? __( 'Comes back when scrolling up', 'jumpblocks' ) : __( 'Stays at the top while scrolling', 'jumpblocks' );
		caption += recipe.shrinksWhenStuck ? __( ', and shrinks when stuck.', 'jumpblocks' ) : '.';
	}

	let chip = { text: __( 'Matches your answers', 'jumpblocks' ), tone: 'ok' };
	if ( loading ) {
		chip = { text: __( 'Updating preview…', 'jumpblocks' ), tone: 'busy' };
	} else if ( warnings.length ) {
		chip = { text: __( 'See the warning', 'jumpblocks' ), tone: 'warn' };
	}

	return (
		<section className="jb-hs-preview" aria-label={ __( 'Preview', 'jumpblocks' ) }>
			{ /* One flush top bar on every step (SPEC.md): what is previewed, its status, then the tracks. */ }
			<div className="jb-hs-preview__tools">
				<span className="jb-hs-preview__what">
					<strong>{ __( 'Preview', 'jumpblocks' ) }</strong> { what }
				</span>
				<span className={ `jb-hs-chip is-${ chip.tone }` } role="status">
					{ chip.text }
				</span>
				<Track
					label={ __( 'Preview size', 'jumpblocks' ) }
					options={ SIZE_KEYS.map( ( s ) => ( { value: s, label: SIZES[ s ].label } ) ) }
					value={ size }
					onChange={ setSize }
					state="set"
				/>
				<Track
					label={ __( 'Menu panel', 'jumpblocks' ) }
					options={ [
						{ value: 'closed', label: __( 'Menu closed', 'jumpblocks' ) },
						{ value: 'open', label: __( 'Menu open', 'jumpblocks' ) },
					] }
					value={ open ? 'open' : 'closed' }
					onChange={ ( v ) => setOpen( 'open' === v && menuButton ) }
					state={ menuButton ? 'set' : 'locked' }
				/>
			</div>

			{ ! menuButton && <p className="jb-hs-preview__hint">{ __( 'No menu button at this size, so Menu open is off.', 'jumpblocks' ) }</p> }
			{ submenu && reports[ size ]?.folded && (
				<p className="jb-hs-preview__hint">
					{ __( 'At this size the main menu is folded into the menu button, so a mega menu shows as a list of links in the menu panel. It opens as a panel where the links are in the top bar.', 'jumpblocks' ) }
				</p>
			) }

			{ autoNote && (
				<p className="jb-hs-preview__note">
					{ autoNote }{ ' ' }
					{ undoSize && (
						<button type="button" className="jb-hs-link" onClick={ () => setSize( undoSize ) }>
							{ sprintf( /* translators: %s: a size. */ __( 'Show %s', 'jumpblocks' ), SIZES[ undoSize ].label ) }
						</button>
					) }
				</p>
			) }

			<div className="jb-hs-preview__stage" ref={ box }>
				{ SIZE_KEYS.map( ( s ) => (
					<Frame
						key={ s }
						size={ s }
						url={ url }
						onReport={ onReport }
						shown={ s === size }
						scale={ s === size ? scale : 1 }
						open={ s === size && open }
						submenu={ s === size ? submenu : '' }
						command={ s === size ? command : null }
						dim={ loading }
						describedBy={ describedBy }
					/>
				) ) }
				{ ! url && ! error && <div className="jb-hs-preview__first">{ __( 'Preparing the preview…', 'jumpblocks' ) }</div> }
			</div>

			<div aria-live="polite" className="jb-hs-preview__live">
				{ note.text && ! loading && (
					<p className="jb-hs-preview__note">
						{ note.text }{ ' ' }
						{ note.other && (
							<button type="button" className="jb-hs-link" onClick={ () => setSize( note.other ) }>
								{ sprintf( /* translators: %s: a size. */ __( 'Show %s', 'jumpblocks' ), SIZES[ note.other ].label ) }
							</button>
						) }
					</p>
				) }
			</div>

			{ warnings.map( ( text ) => (
				<p key={ text } className="jb-hs-warning" role="note">
					{ text }
				</p>
			) ) }
			{ error && <p className="jb-hs-warning">{ error }</p> }

			<p className="jb-hs-preview__caption">{ caption }</p>

			{ /* Collapsible, open by default (SPEC.md). Closed, its words still describe the frame. */ }
			<details className="jb-hs-where" id={ describedBy } open>
				<summary className="jb-hs-where__title">{ __( 'Where everything goes', 'jumpblocks' ) }</summary>
				<dl>
					{ SIZE_KEYS.map( ( s ) => {
						const text = whereText( places[ s ] );
						return (
							<div key={ s } className={ s === size ? 'is-current' : '' }>
								<dt>{ SIZES[ s ].label }</dt>
								<dd>
									<span>{ __( 'Top bar:', 'jumpblocks' ) } { text.bar }.</span>{ ' ' }
									<span>{ __( 'Menu panel:', 'jumpblocks' ) } { text.panel }.</span>
								</dd>
							</div>
						);
					} ) }
				</dl>
			</details>
		</section>
	);
}
