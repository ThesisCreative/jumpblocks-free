/**
 * The Styles page's section editor (STYLES-PAGE-SPEC §2).
 *
 * Every section opens in its **easy editor**. Sections that also have **all settings** show "Show
 * all <Section> settings" at the foot of the easy editor. All settings is the registry-driven panel
 * (`Panel`), built from the block sidebar's own components, and it edits the same stored values.
 * Colors and Widths have no all-settings view: they are already exact.
 *
 * A section with no easy editor yet opens straight into all settings.
 */

import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon } from '@wordpress/components';
import { EXTRA_COLORS, resolvePalette } from '@jumpblocks/controls';

import { Panel } from '../Panel.js';
import { ColorsEasy } from './colors.js';
import { TypographyEasy } from './typography.js';
import { ViewToggle } from './parts.js';
import { WIDTHS, LINKS, MOTION, BUTTONS, easyFrom } from './sections.js';
import { SPACING, SHAPE, FOCUS, CONTENT, GRADIENTS, ICONS } from './more.js';

/** Easy editors, by section id. */
export const EASY = {
	palette: ColorsEasy,
	typography: TypographyEasy,
	widths: easyFrom( WIDTHS ),
	links: easyFrom( LINKS ),
	motion: easyFrom( MOTION ),
	buttons: easyFrom( BUTTONS ),
	spacing: easyFrom( SPACING ),
	shape: easyFrom( SHAPE ),
	focus: easyFrom( FOCUS ),
	content: easyFrom( CONTENT ),
	gradients: easyFrom( GRADIENTS ),
	icons: easyFrom( ICONS ),
};

// Sections whose easy view already reaches every setting (measured 2026-11-16): "Show all" there
// was the same settings again in plainer controls.
const NO_ALL_SETTINGS = [ 'palette', 'widths', 'gradients', 'spacing', 'motion', 'focus', 'icons', 'content', 'links' ];

/**
 * The palette as it reads right now, unsaved edits included.
 *
 * @param {Object} palette Resolved palette as loaded.
 * @param {Object} colors  Stored color overrides, possibly edited.
 * @return {Object} slug → hex.
 */
export function livePalette( palette, colors = {} ) {
	// Resolved from the edited colors alone, never layered over the palette as loaded: that one
	// already carries the saved colors, so a color the edit removes — a look applied, an accent
	// deleted — would otherwise keep showing its saved value instead of the default it now has.
	// The server builds `palette` the same way (`Tokens::resolve_palette( stored colors )`).
	const slugs = Object.keys( palette ).filter( ( slug ) => ! EXTRA_COLORS.includes( slug ) );
	const resolved = resolvePalette( colors );
	return Object.fromEntries(
		[ ...new Set( [ ...slugs, ...Object.keys( resolved ) ] ) ]
			.filter( ( slug ) => undefined !== resolved[ slug ] )
			.map( ( slug ) => [ slug, resolved[ slug ] ] ),
	);
}

/**
 * @param {Object}   props              Component props.
 * @param {Object}   props.section      The registry section.
 * @param {Object}   props.palette      Resolved palette as loaded.
 * @param {Object}   props.colors       Stored colors (live).
 * @param {Object}   props.labels       Stored color names (live).
 * @param {string}   props.units        `px` or `rem`.
 * @param {string}   props.breakpoint   The breakpoint the panel edits.
 * @param {string}   props.status       "N changed" or "Theme defaults".
 * @param {*}        props.icon         Section icon.
 * @param {string[]} props.governed     Pinned field keys.
 * @param {string}   [props.focusKey]   Row opened from the canvas.
 * @param {Function} props.onFocusField Told which row has focus.
 * @param {Function} props.onPreset     Told which role is selected.
 * @param {Function} props.getField     `( key, scope ) => value`.
 * @param {Function} props.setField     `( key, value, scope ) => void`.
 * @param {number}   [props.showAll]    Bumped to open all settings (a search result or In use link).
 * @return {Element} The editor.
 */
export function SectionEditor( props ) {
	const { section, palette, colors, labels, status, icon } = props;
	const Easy = EASY[ section.id ];
	const hasAll = ! NO_ALL_SETTINGS.includes( section.id );
	const [ all, setAll ] = useState( ! Easy );
	// The selected type/state (or heading role), shared by both views so "Show all" opens on the tab
	// the easy editor was on, and "Back to easy editor" returns to it (2026-11-16).
	const [ scope, setScope ] = useState( {} );
	const keepScope = useCallback( ( next ) => setScope( ( prev ) => ( JSON.stringify( prev ) === JSON.stringify( next ) ? prev : next ) ), [] );
	// A search result or an In use link names one setting; all settings is where every one is.
	useEffect( () => {
		if ( props.showAll && hasAll ) {
			setAll( true );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ props.showAll ] );
	const live = useMemo( () => livePalette( palette, colors ), [ palette, colors ] );

	if ( ! Easy || all ) {
		return (
			<>
				<Panel { ...props } palette={ live } initialScope={ scope } onScope={ keepScope } />
				{ Easy && (
					<div className="jb-easy-foot">
						<p className="jb-easy-note">
							{ sprintf(
								/* translators: %s: the breakpoint being edited, e.g. Desktop. */
								__( 'Same controls as the block sidebar · editing %s values', 'jumpblocks' ),
								props.breakpoint,
							) }
						</p>
						<ViewToggle title={ section.title } all onToggle={ () => setAll( false ) } />
					</div>
				) }
			</>
		);
	}

	return (
		<>
			<div className="jumpblocks-hub__panel-head">
				<h2 className="jumpblocks-hub__panel-title">
					<Icon className="jumpblocks-hub__panel-icon" icon={ icon } size={ 28 } />
					<span>{ section.title }</span>
				</h2>
				<span className="jumpblocks-hub__panel-meta">{ status }</span>
			</div>
			<Easy { ...props } palette={ live } labels={ labels } key={ section.id } viewScope={ scope } onViewScope={ keepScope } />
			{ hasAll && (
				<div className="jb-easy-foot">
					<ViewToggle title={ section.title } all={ false } onToggle={ () => setAll( true ) } />
				</div>
			) }
		</>
	);
}

export default SectionEditor;
