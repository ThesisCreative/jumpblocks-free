/**
 * Colors, easy editor (STYLES-PAGE-SPEC §4.1). Tabs: Brand · Surface · Neutrals.
 *
 * Each base color is the library color chip and picker (hex inside the picker) and its name, with a meaning tag naming the best text
 * color on it and how well it reads. Neutrals are mixed from Surface and are read-only. The ten base
 * colors can be recolored and renamed, never deleted, because content references them.
 *
 * Pro adds its Accents tab and logo colors through the `jumpblocks.hub.colorTabs` filter (ADR-158):
 * free ships none of that code (wp.org guideline 5). Saved accents still render without Pro.
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { applyFilters } from '@wordpress/hooks';
import { UI } from '@jumpblocks/controls';

import { TabStrip, EasyRow, MeaningTag } from './parts.js';
import { SLOTS, contrastTag, nameFor } from './helpers.js';

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * One base color: picker, hex and name.
 *
 * @param {Object}   props            Component props.
 * @param {string}   props.slug       Palette slot.
 * @param {Object}   props.palette    Resolved palette.
 * @param {Object}   props.colors     Stored colors.
 * @param {Object}   props.labels     Stored names.
 * @param {Function} props.setMap     `( key, map ) => void`.
 * @param {Function} props.onFocus    Row focus.
 * @param {boolean}  props.flash      Highlight.
 * @param {Element}  [props.children] Drawn last in the row (Pro's delete link).
 * @return {Element} The row.
 */
function ColorRow( { slug, palette, colors, labels, setMap, onFocus, flash, children } ) {
	const hex = palette[ slug ] ?? '#000000';
	const name = labels[ slug ] || nameFor( slug );
	const [ picking, setPicking ] = useState( false );
	const chip = useRef();
	const tag = contrastTag( hex, palette, labels );

	const setColor = ( next ) => setMap( 'colors', { ...colors, [ slug ]: next.toLowerCase() } );
	const reset = () => {
		const nextColors = { ...colors };
		delete nextColors[ slug ];
		const nextLabels = { ...labels };
		delete nextLabels[ slug ];
		setMap( 'colors', nextColors );
		setMap( 'labels', nextLabels );
	};

	return (
		<EasyRow
			label={ name }
			isSet={ undefined !== colors[ slug ] || undefined !== labels[ slug ] }
			onReset={ reset }
			editKey={ `palette:${ slug }` }
			flash={ flash }
			onFocus={ onFocus }
			control={
				<UI.ColorChip
					color={ hex }
					label={ sprintf( /* translators: %s: color name. */ __( '%s color', 'jumpblocks' ), name ) }
					title={ hex.toUpperCase() }
					state={ undefined !== colors[ slug ] ? 'set' : 'default' }
					open={ picking }
					chipRef={ chip }
					onClick={ () => setPicking( ! picking ) }
				/>
			}
		>
			<UI.Field
				label={ sprintf( /* translators: %s: color slot. */ __( 'Name for %s', 'jumpblocks' ), nameFor( slug ) ) }
				value={ labels[ slug ] ?? '' }
				placeholder={ nameFor( slug ) }
				state={ undefined !== labels[ slug ] ? 'set' : 'default' }
				onChange={ ( text ) => setMap( 'labels', { ...labels, [ slug ]: text } ) }
			/>
			{ picking && (
				<UI.Floating anchor={ chip.current } onClose={ () => setPicking( false ) }>
					<UI.ColorPicker
						title={ sprintf( /* translators: %s: color name. */ __( '%s color', 'jumpblocks' ), name ) }
						value={ hex }
						onClose={ () => setPicking( false ) }
						// A palette color is a plain six-digit hex (the registry's validator): no alpha.
						onChange={ ( next ) => next && HEX.test( next.slice( 0, 7 ) ) && setColor( next.slice( 0, 7 ) ) }
					/>
				</UI.Floating>
			) }
			<MeaningTag tone={ tag.tone }>{ tag.text }</MeaningTag>
			{ children }
		</EasyRow>
	);
}

/**
 * @param {Object}   props              Component props.
 * @param {Function} props.getField     `( key ) => value`.
 * @param {Function} props.setField     `( key, value ) => void`.
 * @param {Object}   props.palette      Resolved palette.
 * @param {string}   [props.focusKey]   Row opened from the canvas.
 * @param {Function} props.onFocusField Told which row has focus.
 * @param {Object}   [props.allValues]  Every section's values, to count an accent's uses.
 * @return {Element} The editor.
 */
export function ColorsEasy( { getField, setField, palette, focusKey, onFocusField, allValues = {} } ) {
	const colors = getField( 'colors' ) ?? {};
	const labels = getField( 'labels' ) ?? {};

	const changed = ( slugs ) => slugs.some( ( slug ) => undefined !== colors[ slug ] || undefined !== labels[ slug ] );
	// `{ id, label, dot, pro, slugs, render, after }`: a tab with `render` draws its own body; `after`
	// goes below the rows. Pro passes these in (ADR-158); the parts come along so it reuses them.
	const tabs = applyFilters(
		'jumpblocks.hub.colorTabs',
		[
			{ id: 'brand', label: __( 'Brand', 'jumpblocks' ), dot: changed( SLOTS.brand ), slugs: SLOTS.brand },
			{ id: 'surface', label: __( 'Surface', 'jumpblocks' ), dot: changed( SLOTS.surface ), slugs: SLOTS.surface },
			{ id: 'neutrals', label: __( 'Neutrals', 'jumpblocks' ), slugs: SLOTS.neutrals },
		],
		{
			colors,
			labels,
			palette,
			setField,
			focusKey,
			onFocusField,
			allValues,
			nameOf: ( slug ) => labels[ slug ] || nameFor( slug ),
			ColorRow,
			EasyRow,
			MeaningTag,
		},
	);

	const tabOf = ( slug ) => tabs.find( ( entry ) => entry.slugs?.includes( slug ) )?.id ?? 'brand';
	const [ tab, setTab ] = useState( focusKey ? tabOf( focusKey ) : 'brand' );
	// A click on the canvas opens the right tab.
	useEffect( () => {
		if ( focusKey ) {
			setTab( tabOf( focusKey ) );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ focusKey ] );

	const current = tabs.find( ( entry ) => entry.id === tab ) ?? tabs[ 0 ];

	let body;
	if ( current.render ) {
		body = current.render();
	} else if ( 'neutrals' === current.id ) {
		body = (
			<EasyRow label={ __( 'Neutrals', 'jumpblocks' ) } badge={ __( 'Auto', 'jumpblocks' ) }>
				<div className="jb-easy-neutrals">
					{ SLOTS.neutrals.map( ( slug ) => (
						<span key={ slug } className="jb-easy-neutrals__chip" data-edit={ `palette:${ slug }` }>
							<span className="jb-easy-neutrals__swatch" style={ { background: palette[ slug ] } } />
							<span>{ labels[ slug ] || nameFor( slug ) }</span>
						</span>
					) ) }
				</div>
				<MeaningTag>
					{ sprintf(
						/* translators: 1: surface color, 2: text color. */
						__( 'Mixed from %1$s and %2$s', 'jumpblocks' ),
						labels.base || nameFor( 'base' ),
						labels.contrast || nameFor( 'contrast' ),
					) }
				</MeaningTag>
			</EasyRow>
		);
	} else {
		body = ( current.slugs ?? [] ).map( ( slug ) => (
			<ColorRow
				key={ slug }
				slug={ slug }
				palette={ palette }
				colors={ colors }
				labels={ labels }
				setMap={ setField }
				flash={ focusKey === slug }
				onFocus={ () => onFocusField( slug ) }
			/>
		) );
	}

	return (
		<div className="jb-easy">
			<TabStrip label={ null } tabs={ tabs } value={ current.id } onChange={ setTab } />
			{ body }
			{ current.after }
		</div>
	);
}
