/**
 * A declarative easy editor (STYLES-PAGE-SPEC §2.1), for the sections whose rows are all of a few
 * kinds. A section's config returns its tab strips and rows; this draws them with the shared parts.
 *
 * Row kinds:
 *
 * - `presets` — a Preset group. With `custom`, it gets a Steps | Custom track; Custom swaps the
 *   presets for the exact field and tags the row. With `field: true` (Widths, Motion speed) the
 *   presets and the field show together, with no track.
 * - `swatches` — palette swatches, storing a palette reference.
 * - `switch` — on/off.
 * - `render` — anything else, drawn by the config. With `bare`, the render draws its own library
 *   row and the shell adds only the focus wrapper.
 *
 * Every row may carry `tag( value )` → `{ text, tone, other }`, a `badge`, `pro`, and a `scope`.
 */

import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { UI } from '@jumpblocks/controls';

import { TabStrip, EasyRow, EasyColorRow, PresetGroup, MeaningTag, Switch } from './parts.js';
import { NumberSlider } from './typography.js';
import { has } from './helpers.js';

/**
 * @param {Object}   props         Component props.
 * @param {Object}   props.row     Row descriptor.
 * @param {Object}   props.api     `{ get, set, palette, labels, units, focusKey, onFocusField }`.
 * @param {Object}   props.modes   Rows the user switched to Custom, by key.
 * @param {Function} props.setMode `( key, custom ) => void`.
 * @return {Element} The row.
 */
function Row( { row, api, modes, setMode } ) {
	if ( 'note' === row.type ) {
		return (
			<p className="jb-easy-note jb-easy-row">
				{ row.text }
				{ row.link && (
					<>
						{ ' ' }
						<a href={ row.link.href } target="_blank" rel="noreferrer">{ row.link.text }</a>
					</>
				) }
			</p>
		);
	}
	// The value in effect (a declared default counts) drives the control; only a stored value
	// marks the row as set.
	const stored = api.get( row.key, row.scope );
	const value = api.effective( row.key, row.scope );
	const set = ( next ) => api.set( row.key, next, row.scope );
	const tag = row.tag ? row.tag( value ) : null;
	const editKey = row.edit ?? `${ api.sectionId }:${ row.key }`;
	const shell = {
		label: row.label,
		// A row that stands for several fields (a whole gradient) says for itself what set means.
		isSet: row.isSet ? row.isSet( api ) : has( stored ),
		onReset: row.reset ? () => row.reset( api ) : () => api.set( row.key, undefined, row.scope ),
		badge: row.badge,
		pro: row.pro,
		editKey,
		flash: api.focusKey === ( row.edit ? row.edit.split( ':' )[ 1 ] : row.key ),
		onFocus: () => api.onFocusField( row.edit ? row.edit.split( ':' )[ 1 ] : row.key ),
	};

	let body = null;
	let mode;
	let control;

	if ( 'presets' === row.type ) {
		const isPreset = row.options.some( ( option ) => JSON.stringify( option.value ) === JSON.stringify( value ) );
		const custom = row.custom && ! row.field && ( modes[ row.key ] ?? ( has( stored ) && ! isPreset ) );
		if ( row.custom && ! row.field ) {
			mode = {
				value: custom ? 'custom' : 'steps',
				onChange: ( next ) => {
					setMode( row.key, 'custom' === next );
					// Back to Steps snaps to the nearest preset.
					if ( 'steps' === next && has( stored ) && ! isPreset && row.custom.toNumber ) {
						const target = row.custom.toNumber( value );
						const nearest = row.options.reduce( ( best, option ) =>
							Math.abs( row.custom.toNumber( option.value ) - target ) < Math.abs( row.custom.toNumber( best.value ) - target ) ? option : best,
						);
						set( nearest.value );
					}
				},
			};
		}
		const field = row.custom && ( row.field || custom ) && (
			<NumberSlider
				label={ row.label }
				value={ has( value ) ? row.custom.toNumber( value ) : row.custom.toNumber( row.placeholder ?? row.options[ 0 ].value ) }
				unit={ row.custom.unit }
				min={ row.custom.min }
				max={ row.custom.max }
				step={ row.custom.step }
				onChange={ ( next ) => set( row.custom.fromNumber( next ) ) }
			/>
		);
		body = (
			<>
				{ ! custom && <PresetGroup label={ row.label } options={ row.options } value={ value } onChange={ set } twoRow={ !! row.twoRow } /> }
				{ field }
				{ custom && ! row.field && (
					<MeaningTag tone="warn">{ __( 'Custom value · won’t follow changes to the scale', 'jumpblocks' ) }</MeaningTag>
				) }
			</>
		);
	} else if ( 'swatches' === row.type ) {
		// The block's color row: chip on the label row, the one picker (grammar §4).
		return (
			<EasyColorRow { ...shell } value={ stored } fallback={ has( stored ) ? undefined : row.fallback ?? value } palette={ api.palette } onChange={ set }>
				{ tag && tag.text && (
					<MeaningTag tone={ tag.tone ?? 'info' } other={ tag.other }>
						{ tag.text }
					</MeaningTag>
				) }
			</EasyColorRow>
		);
	} else if ( 'switch' === row.type ) {
		control = <Switch label={ row.label } checked={ true === value } onChange={ set } />;
	} else if ( 'render' === row.type ) {
		body = row.render( { value, set, api } );
		// A render that draws its own library row (the gradient) skips the shell's label row.
		if ( row.bare ) {
			return (
				// eslint-disable-next-line jsx-a11y/no-static-element-interactions -- focus is delegated from the controls inside.
				<div className={ shell.flash ? 'jb-easy-row jb-ui is-flash' : 'jb-easy-row jb-ui' } data-row={ shell.editKey } onFocusCapture={ shell.onFocus } onMouseDown={ shell.onFocus }>
					{ body }
				</div>
			);
		}
	}

	return (
		<EasyRow { ...shell } mode={ mode } control={ control }>
			{ body }
			{ tag && tag.text && (
				<MeaningTag tone={ tag.tone ?? 'info' } other={ tag.other }>
					{ tag.text }
				</MeaningTag>
			) }
		</EasyRow>
	);
}

/**
 * @param {Object}   props               Component props.
 * @param {Function} props.config        `( api, tabs ) => { strips: [ { label, tabs, value, onChange, dense } ], rows }`.
 * @param {Object}   props.section       The registry section.
 * @param {Function} props.getField      `( key, scope ) => value`.
 * @param {Function} props.setField      `( key, value, scope ) => void`.
 * @param {Object}   props.palette       Live palette.
 * @param {Object}   props.labels        Color names.
 * @param {string}   props.units         `px` or `rem`.
 * @param {string}   [props.focusKey]    Row opened from the canvas.
 * @param {Function} props.onFocusField  Told which row has focus.
 * @param {Object}   props.initialTabs   Tab state to start from, by strip id.
 * @param {Function} [props.tabForFocus] `( focusKey ) => { stripId: tabId }`, so a canvas click opens the right tab.
 * @param {Object}   [props.allValues]   Every section's values, by section id.
 * @param {Object}   [props.scopeTabs]   Strip id → scope axis (`{ type: 'preset' }`), to share tabs with "Show all".
 * @param {Object}   [props.viewScope]   `{ preset, state }` the other view was on.
 * @param {Function} [props.onViewScope] Told the selection when a tab changes.
 * @return {Element} The editor.
 */
export function RowsEditor( { config, section, allValues, getField, setField, palette, labels, units, focusKey, onFocusField, initialTabs, tabForFocus, scopeTabs, viewScope, onViewScope } ) {
	// `scopeTabs` maps a strip id to the scope axis it selects (`type` → `preset`), so the tab carries
	// over to "Show all" and back.
	const fromScope = Object.fromEntries(
		Object.entries( scopeTabs ?? {} )
			.filter( ( [ , axis ] ) => viewScope?.[ axis ] )
			.map( ( [ strip, axis ] ) => [ strip, viewScope[ axis ] ] ),
	);
	const [ tabs, setTabs ] = useState( () => ( { ...initialTabs, ...fromScope, ...( focusKey && tabForFocus ? tabForFocus( focusKey ) : {} ) } ) );
	useEffect( () => {
		if ( scopeTabs && onViewScope ) {
			onViewScope( Object.fromEntries( Object.entries( scopeTabs ).map( ( [ strip, axis ] ) => [ axis, tabs[ strip ] ?? null ] ) ) );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ tabs ] );
	const [ modes, setModes ] = useState( {} );

	useEffect( () => {
		if ( focusKey && tabForFocus ) {
			const next = tabForFocus( focusKey );
			if ( next ) {
				setTabs( ( prev ) => ( { ...prev, ...next } ) );
			}
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ focusKey ] );

	const api = {
		sectionId: section.id,
		get: ( key, scope ) => getField( key, scope ),
		effective: ( key, scope ) => {
			const stored = getField( key, scope );
			return has( stored ) ? stored : section.fields.find( ( field ) => field.key === key )?.default ?? null;
		},
		set: ( key, value, scope ) => setField( key, value, scope ),
		// Another section's values, unsaved edits included.
		other: ( id ) => allValues?.[ id ],
		// A field's declaration, for rows built from what a section offers (a Pro field, say).
		field: ( key ) => section.fields.find( ( entry ) => entry.key === key ),
		palette,
		labels,
		units,
		focusKey,
		onFocusField,
		tab: ( id ) => tabs[ id ],
		setTab: ( id, value ) => setTabs( ( prev ) => ( { ...prev, [ id ]: value } ) ),
	};
	const { strips = [], rows } = config( api );

	return (
		<div className="jb-easy">
			{ strips.map( ( strip ) => 'state' === strip.kind ? (
				// A state strip is the library's state track, as on a block (Michael, 2026-11-20).
				<div key={ strip.id } className="jb-easy-state jb-ui">
					<UI.StateTrack
						states={ strip.tabs.map( ( t ) => ( { value: t.id, label: t.label, icon: t.icon } ) ) }
						value={ tabs[ strip.id ] }
						onChange={ ( next ) => api.setTab( strip.id, next ) }
						withValues={ strip.tabs.filter( ( t ) => t.dot ).map( ( t ) => t.id ) }
					/>
				</div>
			) : (
				<TabStrip
					key={ strip.id }
					label={ strip.label }
					tabs={ strip.tabs }
					value={ tabs[ strip.id ] }
					onChange={ ( next ) => api.setTab( strip.id, next ) }
					dense={ strip.dense }
				/>
			) ) }
			{ rows.filter( Boolean ).map( ( row ) => (
				<Row
					key={ `${ row.key }:${ JSON.stringify( row.scope ?? {} ) }` }
					row={ row }
					api={ api }
					modes={ modes }
					setMode={ ( key, custom ) => setModes( ( prev ) => ( { ...prev, [ key ]: custom } ) ) }
				/>
			) ) }
		</div>
	);
}

export default RowsEditor;
