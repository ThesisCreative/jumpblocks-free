/**
 * The rail — search, In use, the registry's sections, and the file operations.
 *
 * It replaces a stack of cards with a set of destinations, which is what makes a twelve-section
 * registry survivable. Nothing here knows what a button is: the list *is* `Registry::to_json()`.
 *
 * **Search lives here rather than in the panel.** In a block inspector, search scopes to one block
 * because there is only one. Here there are four sections and twenty-nine fields, and "where do I
 * set the button hover color" is the commonest question this screen has to answer — so it searches
 * the registry, and a result names its whole path.
 */

import { useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, Icon } from '@wordpress/components';

import { IN_USE_ICON, iconFor } from './icons.js';
import { groupRegistry } from './sections.js';

export const IN_USE = '__in-use';

/**
 * Every field in the registry, flattened to a searchable list.
 *
 * @param {Object[]} registry Sections.
 * @return {Object[]} `{ sectionId, sectionTitle, group, field }`.
 */
export function flattenFields( registry ) {
	return registry.flatMap( ( section ) =>
		( section.fields ?? [] ).map( ( field ) => ( {
			sectionId: section.id,
			sectionTitle: section.title,
			// A per-role group is titled "%s Settings" for the tray to fill; search names the default role (disco site-09).
			group: field.group
				? ( section.groups?.[ field.group ]?.label ?? '' ).replace( '%s', section.scopes?.presets?.[ section.defaultPreset ] ?? '' ).trim()
				: '',
			field,
		} ) ),
	);
}

/**
 * @param {Object}   props          Component props.
 * @param {Object[]} props.registry Sections.
 * @param {string}   props.active   Selected section id, or `IN_USE`.
 * @param {Object}   props.counts   Per-section count of settings in use.
 * @param {Function} props.onSelect Receives `( sectionId, fieldKey )`.
 * @param {Function} props.onExport Export handler.
 * @param {Function} props.onImport Import handler.
 * @param {Object[]} [props.panels] Extra destinations from `jumpblocks.hub.panels` (ADR-158).
 * @return {Element} The rail.
 */
export function Rail( { registry, active, counts, onSelect, onExport, onImport, panels = [] } ) {
	const [ query, setQuery ] = useState( '' );
	const fields = useMemo( () => flattenFields( registry ), [ registry ] );

	const results = useMemo( () => {
		const needle = query.trim().toLowerCase();
		if ( ! needle ) {
			return [];
		}

		// Every word, anywhere in the row: "content width" finds Reading width, whose key is `content` (disco site-08).
		const words = needle.split( /\s+/ );
		return fields
			.filter( ( entry ) => {
				const haystack = `${ entry.field.label } ${ entry.group } ${ entry.sectionTitle } ${ entry.field.key ?? '' } ${
					entry.field.help ?? ''
				}`.toLowerCase();
				return words.every( ( word ) => haystack.includes( word ) );
			} )
			.slice( 0, 12 );
	}, [ fields, query ] );

	const total = registry.reduce( ( sum, section ) => sum + ( counts?.[ section.id ] ?? 0 ), 0 );

	return (
		<nav className="jumpblocks-hub__rail" aria-label={ __( 'Settings sections', 'jumpblocks' ) }>
			<div className="jumpblocks-hub__rail-head">
				<h1 className="jumpblocks-hub__title">
					{ __( 'Styles', 'jumpblocks' ) }
				</h1>
				<input
					type="search"
					className="jumpblocks-hub__search"
					value={ query }
					placeholder={ __( 'Search all settings', 'jumpblocks' ) }
					aria-label={ __( 'Search all settings', 'jumpblocks' ) }
					onChange={ ( event ) => setQuery( event.target.value ) }
				/>
			</div>

			{ query.trim() ? (
				<ul className="jumpblocks-hub__results">
					{ results.length ? (
						results.map( ( entry ) => (
							<li key={ `${ entry.sectionId }.${ entry.field.key }` }>
								<Button
									className="jumpblocks-hub__result"
									onClick={ () => {
										setQuery( '' );
										onSelect( entry.sectionId, entry.field.key );
									} }
								>
									<span className="jumpblocks-hub__result-label">
										{ entry.field.label }
									</span>
									{ /* The whole path, because "Color" alone appears in three
										sections and tells you nothing about which one you found. */ }
									<span className="jumpblocks-hub__result-path">
										{ entry.group
											? `${ entry.sectionTitle } › ${ entry.group }`
											: entry.sectionTitle }
									</span>
								</Button>
							</li>
						) )
					) : (
						<li className="jumpblocks-hub__no-results">
							{ __( 'Nothing matches.', 'jumpblocks' ) }
						</li>
					) }
				</ul>
			) : (
				<ul className="jumpblocks-hub__sections">
					<li>
						<Button
							className={
								IN_USE === active
									? 'jumpblocks-hub__nav is-active'
									: 'jumpblocks-hub__nav'
							}
							aria-current={ IN_USE === active }
							onClick={ () => onSelect( IN_USE ) }
						>
							<Icon
								className="jumpblocks-hub__mark"
								icon={ IN_USE_ICON }
								size={ 20 }
							/>
							<span className="jumpblocks-hub__nav-label">
								{ __( 'In use', 'jumpblocks' ) }
							</span>
							{ total > 0 && (
								<span className="jumpblocks-hub__badge">{ total }</span>
							) }
						</Button>
					</li>

					{ panels.map( ( panel ) => (
						<li key={ panel.id }>
							<Button
								className={ panel.id === active ? 'jumpblocks-hub__nav is-active' : 'jumpblocks-hub__nav' }
								aria-current={ panel.id === active }
								onClick={ () => onSelect( panel.id ) }
							>
								<Icon className="jumpblocks-hub__mark" icon={ panel.icon } size={ 20 } />
								<span className="jumpblocks-hub__nav-label">{ panel.label }</span>
								{ panel.badge }
							</Button>
						</li>
					) ) }

					<li className="jumpblocks-hub__rail-rule" aria-hidden="true" />

					{ /* Foundations · Elements · Behavior (STYLES-PAGE-SPEC §1.1): the canvas's order too. */ }
					{ groupRegistry( registry ).map( ( group ) => (
						<li key={ group.id } className="jumpblocks-hub__rail-group">
							<span className="jumpblocks-hub__rail-group-label">{ group.label }</span>
							<ul>
								{ group.sections.map( ( section ) => {
									const used = counts?.[ section.id ] ?? 0;
									return (
										<li key={ section.id }>
											<Button
												className={
													section.id === active
														? 'jumpblocks-hub__nav is-active'
														: 'jumpblocks-hub__nav'
												}
												aria-current={ section.id === active }
												onClick={ () => onSelect( section.id ) }
											>
												{ /*
										   * A rail is scanned before it is read, and four words stacked
										   * in a column all look alike from the corner of an eye.
										   *
										   * These were CSS-drawn shapes, on the argument that an icon set
										   * is bytes the budget does not owe. That argument was borrowed
										   * from the wrong place: Locked Decision 6's budget is a *front
										   * end* budget, and this screen is wp-admin, where
										   * `@wordpress/icons` is already loaded. The shapes cost the
										   * same and said less.
										   */ }
												<Icon
													className="jumpblocks-hub__mark"
													icon={ iconFor( section.id ) }
													size={ 20 }
												/>
												<span className="jumpblocks-hub__nav-label">
													{ section.title }
												</span>
												{ /* A dash rather than a zero: nothing set is a different
											statement from a count that happens to be nought. */ }
												<span
													className={
														used
															? 'jumpblocks-hub__count is-set'
															: 'jumpblocks-hub__count'
													}
													aria-label={
														used
															? sprintf(
																/* translators: %d: number of settings. */
																__( '%d in use', 'jumpblocks' ),
																used,
															)
															: __( 'Nothing set', 'jumpblocks' )
													}
												>
													{ used || '—' }
												</span>
											</Button>
										</li>
									);
								} ) }
							</ul>
						</li>
					) ) }
				</ul>
			) }

			{ /* File operations sit at the foot: rare, and not part of the edit loop. */ }
			<div className="jumpblocks-hub__rail-foot">
				<Button variant="link" onClick={ onExport }>
					{ __( 'Export', 'jumpblocks' ) }
				</Button>
				<Button variant="link" onClick={ onImport }>
					{ __( 'Import', 'jumpblocks' ) }
				</Button>
			</div>
		</nav>
	);
}

export default Rail;
