/**
 * The starting points (Screen A): previews that are not the live pane. ADR-129. (Review's three
 * sizes were here until 2026-11-24; Review now uses the live pane and its size switcher.)
 *
 * Every thumbnail is the site's own render of that preset, cropped to the header, with the same
 * stand-ins as the live preview: the brief asks for greyed thumbnails, and a drawing of a preset
 * would be one more thing that could disagree with what the preset builds.
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { Frame } from './Frame.js';
import { usePreviewUrl } from './Preview.js';
import { SIZES } from './rules.js';
import { PRESETS, presetRecipe } from './state.js';

const noop = () => {};

/**
 * One preset card.
 *
 * @param {Object}   props             Props.
 * @param {Object}   props.preset      `{ id, name, description }`.
 * @param {Object}   props.recipe      The preset as a recipe, with the site's pages.
 * @param {boolean}  props.checked     Chosen.
 * @param {Function} [props.onAdvance] Moves on after a pick, when picking is the step's action.
 * @param {Function} props.onPick      Choose it.
 * @param {number}   props.width       Thumbnail width.
 * @return {Element} The card.
 */
function PresetCard( { preset, recipe, checked, onPick, onAdvance, width } ) {
	const { url } = usePreviewUrl( recipe );
	const id = `jb-hs-preset-${ preset.id }`;
	return (
		// With onAdvance, a pick by mouse, Enter or Space moves on; arrow keys only select (their click has detail 0).
		// The radio inside carries the keyboard; the label only widens its hit area.
		// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
		<label htmlFor={ id } className={ `jb-hs-card js-pick${ checked ? ' is-checked' : '' }` } onClick={ ( event ) => {
			// Moving on unmounts the radio before its own click lands, so pick here; the chosen card is not re-picked, which would reset the answers.
			if ( onAdvance && event.detail > 0 ) {
				event.preventDefault();
				if ( ! checked ) {
					onPick();
				}
				onAdvance();
			}
		} }>
			<input
				id={ id }
				type="radio"
				name="jb-hs-preset"
				className="jb-ui-sr"
				checked={ checked }
				onChange={ onPick }
				onKeyDown={ ( event ) => {
					if ( onAdvance && ( 'Enter' === event.key || ' ' === event.key ) ) {
						event.preventDefault();
						if ( ! checked ) {
							onPick();
						}
						onAdvance();
					}
				} }
			/>
			<span className="jb-hs-card__thumb" aria-hidden="true">
				<Frame size="desktop" url={ url } onReport={ noop } shown scale={ width / SIZES.desktop.width } crop={ 220 } open={ false } title={ preset.name } />
			</span>
			<span className="jb-hs-card__name">{ preset.name }</span>
			<span className="jb-hs-card__desc">{ preset.description }</span>
		</label>
	);
}

/**
 * The preset gallery.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.chosen      The chosen preset.
 * @param {Function} props.onPick      `( id ) => void`.
 * @param {Function} [props.onAdvance] Moves on after a pick, when picking is the step's action.
 * @param {Function} props.dress       `( recipe ) => recipe`: the site's pages put in.
 * @param {Object}   [props.first]     A card before the presets, `{ id, name, description, recipe }`:
 *                                     the starter's own header when adjusting one (Michael, 2026-11-23:
 *                                     the list there was a dropdown of names).
 * @return {Element} The gallery.
 */
export function Gallery( { chosen, onPick, onAdvance, dress, first } ) {
	// Thumbnails span the card (SPEC.md): measured from the card's well, less its 12px padding.
	const ref = useRef();
	const [ width, setWidth ] = useState( 236 );
	useEffect( () => {
		const el = ref.current;
		if ( ! el || ! window.ResizeObserver ) {
			return undefined;
		}
		const measure = () => {
			const well = el.querySelector( '.jb-hs-card__thumb' );
			if ( well?.clientWidth ) {
				setWidth( well.clientWidth - 24 );
			}
		};
		const observer = new window.ResizeObserver( measure );
		observer.observe( el );
		measure();
		return () => observer.disconnect();
	}, [] );
	return (
		<div className="jb-hs-gallery" role="radiogroup" aria-label={ __( 'Starting point', 'jumpblocks' ) } ref={ ref }>
			{ first && (
				<PresetCard key={ first.id } preset={ first } recipe={ dress( first.recipe ) } checked={ chosen === first.id } onPick={ () => onPick( first.id ) } onAdvance={ onAdvance } width={ width } />
			) }
			{ PRESETS.map( ( preset ) => (
				<PresetCard key={ preset.id } preset={ preset } recipe={ dress( presetRecipe( preset.id ) ) } checked={ chosen === preset.id } onPick={ () => onPick( preset.id ) } onAdvance={ onAdvance } width={ width } />
			) ) }
		</div>
	);
}
