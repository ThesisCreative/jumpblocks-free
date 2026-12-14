/**
 * A `map` field: **one row per key**, using the control its declared value type already has.
 *
 * ## Why this deletes a component
 *
 * The palette used to be a bespoke editor, because two slug-keyed maps are not a control anyone can
 * use and the hub had no generic way to draw them. Once every field is a row, the palette is simply
 * ten rows — so `map` stops needing an exception and `src/hub/` loses the one component that knew
 * what a color palette was.
 *
 * ## The name is its own field
 *
 * A palette entry has a *name* the user chose and a *slug* the storage uses. The row is labeled with
 * the name, and the name is a library field under it (settings UI library, 2026-11-20).
 *
 * Those two live in different fields — `colors` and `labels` — and stay that way. `labelsFrom` names
 * the companion so one row can carry both without either field learning about the other, and without
 * the stored shape changing at all.
 */

import { __, sprintf } from '@wordpress/i18n';
import { UI } from '@jumpblocks/controls';

import { HubSetting, hubDescriptor, hubState } from './HubSetting.js';

/**
 * @param {Object}   props          Component props.
 * @param {Object}   props.field    Field declaration.
 * @param {Object}   props.value    Stored map, key => value.
 * @param {Object}   [props.labels] The companion map of display names.
 * @param {Object}   props.palette  Resolved palette.
 * @param {string[]} props.governed Field keys pinned by a theme file.
 * @param {Function} props.onChange Receives `( key, next )`.
 * @param {Function} props.onLabel  Receives `( key, next )` for the companion.
 * @return {Element} The rows.
 */
export function MapField( { field, value, labels, palette, governed, onChange, onLabel } ) {
	const keys = field.keys ?? Object.keys( value ?? {} );
	const pinned = governed?.includes?.( field.key ) ?? false;

	// One library row per key, drawn by the descriptor its value type calls for (HubSetting.js),
	// with the companion name as a library field under it.
	return (
		<>
			{ keys.map( ( slug ) => {
				const set = undefined !== value?.[ slug ] && null !== value?.[ slug ];
				return (
					<div key={ slug } className="jumpblocks-hub__map-entry">
						<HubSetting
							control={ `${ field.key }.${ slug }` }
							descriptor={ hubDescriptor( { key: slug, type: field.values ?? 'text', label: labels?.[ slug ] || slug }, palette ) }
							values={ { [ slug ]: value?.[ slug ] ?? null } }
							state={ hubState( { governed: pinned, set } ) }
							onReset={ () => onChange( slug, null ) }
							onChange={ ( key, next ) => onChange( key, next ) }
						/>
						{ field.labelsFrom && (
							<UI.Field
								label={ sprintf( /* translators: %s: color slug, e.g. primary. */ __( 'Name for %s', 'jumpblocks' ), slug ) }
								value={ labels?.[ slug ] ?? '' }
								placeholder={ slug }
								state={ labels?.[ slug ] ? 'set' : 'default' }
								onChange={ ( text ) => onLabel( slug, '' === text.trim() ? null : text ) }
							/>
						) }
					</div>
				);
			} ) }
		</>
	);
}

export default MapField;
