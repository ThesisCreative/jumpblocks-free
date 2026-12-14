/**
 * "In use" — every value this site has actually set, across every section.
 *
 * Every block panel opens on In Use because the first question is always *what has been changed
 * here*. On the hub it is sharper: this screen defines a brand, and what you want on arrival is the
 * brand as it stands rather than field one of section one.
 *
 * It also answers a question the old screen could not answer at all — *what have we customized?* —
 * which previously meant opening four cards and reading every control.
 *
 * And it is the only sensible home for **Reset all**, which belongs somewhere and belongs nowhere
 * else.
 */

import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

import { isSet } from './Panel.js';

/**
 * A stored value as one short line.
 *
 * A state envelope shows its resting value and says how many states it holds, because "primary" and
 * "primary, plus a hover" are different facts and the second is the one you would otherwise have to
 * go looking for.
 *
 * @param {*} value Stored value.
 * @return {string} Summary.
 */
export function summarize( value ) {
	if ( Array.isArray( value ) ) {
		return sprintf(
			/* translators: %d: number of entries. */
			__( '%d set', 'jumpblocks' ),
			value.length,
		);
	}

	if ( value && 'object' === typeof value ) {
		const states = Object.keys( value ).filter( ( key ) => isSet( value[ key ] ) );
		const resting = value.default;

		if ( 1 === states.length && undefined !== resting ) {
			return String( resting );
		}
		if ( undefined !== resting ) {
			return sprintf(
				/* translators: 1: resting value, 2: number of extra states. */
				__( '%1$s, +%2$d', 'jumpblocks' ),
				String( resting ),
				states.length - 1,
			);
		}

		return sprintf(
			/* translators: %d: number of states. */
			__( '%d states', 'jumpblocks' ),
			states.length,
		);
	}

	return String( value );
}

/**
 * Every set field, grouped by section, with the preset it belongs to when it has one.
 *
 * @param {Object[]} registry Sections.
 * @param {Object}   values   Pending values.
 * @return {Object[]} `{ section, entries }`.
 */
export function inUseEntries( registry, values ) {
	return registry
		.map( ( section ) => {
			const held = values[ section.id ] ?? {};
			const entries = [];

			( section.fields ?? [] ).forEach( ( field ) => {
				const axes = field.scope ?? section.groups?.[ field.group ]?.scope ?? [];

				if ( ! axes.includes( 'preset' ) ) {
					if ( isSet( held[ field.key ] ) ) {
						entries.push( { field, value: held[ field.key ] } );
					}
					return;
				}

				Object.entries( section.scopes?.presets ?? {} ).forEach( ( [ id, label ] ) => {
					const value = held.presets?.[ id ]?.[ field.key ];
					if ( isSet( value ) ) {
						entries.push( { field, value, preset: label } );
					}
				} );
			} );

			return { section, entries };
		} )
		.filter( ( group ) => group.entries.length );
}

/**
 * @param {Object}   props            Component props.
 * @param {Object[]} props.registry   Sections.
 * @param {Object}   props.values     Pending values.
 * @param {Function} props.onSelect   Receives `( sectionId, fieldKey )`.
 * @param {Function} props.onResetAll Clears everything.
 * @return {Element} The panel.
 */
export function InUse( { registry, values, onSelect, onResetAll } ) {
	const groups = inUseEntries( registry, values );

	return (
		<div className="jumpblocks-hub__panel jumpblocks-hub__panel--in-use">
			<div className="jumpblocks-hub__panel-head">
				<h2 className="jumpblocks-hub__panel-title">{ __( 'In use', 'jumpblocks' ) }</h2>
			</div>

			{ groups.length ? (
				<>
					{ groups.map( ( { section, entries } ) => (
						<section className="jumpblocks-hub__group" key={ section.id }>
							<div className="jumpblocks-hub__group-header is-static">
								<span className="jumpblocks-hub__group-title">
									{ section.title }
								</span>
								<span className="jumpblocks-hub__group-count">
									{ entries.length }
								</span>
							</div>
							<div className="jumpblocks-hub__group-body">
								{ entries.map( ( entry ) => (
									<Button
										key={ `${ entry.field.key }.${ entry.preset ?? '' }` }
										className="jumpblocks-hub__in-use-row"
										onClick={ () => onSelect( section.id, entry.field.key ) }
									>
										<span
											className="jumpblocks-hub__dot is-set"
											aria-hidden="true"
										/>
										<span className="jumpblocks-hub__row-label">
											{ entry.preset
												? `${ entry.preset } · ${ entry.field.label }`
												: entry.field.label }
										</span>
										<span className="jumpblocks-hub__in-use-value">
											{ summarize( entry.value ) }
										</span>
									</Button>
								) ) }
							</div>
						</section>
					) ) }

					<div className="jumpblocks-hub__reset-all">
						<Button variant="tertiary" isDestructive onClick={ onResetAll }>
							{ __( 'Reset all', 'jumpblocks' ) }
						</Button>
					</div>
				</>
			) : (
				<p className="jumpblocks-hub__empty">
					{ __(
						'Nothing is set yet. Everything on this site is using its shipped default.',
						'jumpblocks',
					) }
				</p>
			) }
		</div>
	);
}

export default InUse;
