/**
 * The Styles page on the settings UI library (Phase 3, 2026-11-20).
 *
 * A hub field is drawn by the **same descriptor a block uses** (`shared/ui.js` builders and
 * `typeControls()`), rendered against a small context that reads and writes the design document
 * instead of block attributes. That is what makes the two surfaces draw the same control row for row:
 * there is one renderer, not two that agree today.
 *
 * Stored values are unchanged. The document's own formats are kept where they differ from a block's
 * (a duration may be `0.15s`, an angle is `135deg`), so those few rows compose the same library parts
 * with the document's read and write rather than reusing the block's. The site font is the one
 * exception: the existing catalog FontPicker inside a library row (it installs fonts).
 *
 * The row's dot follows the hub's three sources (grammar §3): set on this screen → `set`; pinned by
 * a theme's `jumpblocks.json` → `locked`; following another state (Hover follows Initial) →
 * `inherited`; otherwise `default`.
 */

import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { UI, FontPicker, SCALES, SHADOW_PRESETS, useInstalledFonts } from '@jumpblocks/controls';

import {
	ColorRow,
	colorSetting,
	trackSetting,
	switchSetting,
	textSetting,
	lengthSetting,
	boxSetting,
	borderSetting,
	shadowSetting,
	dropdownSetting,
	easingSetting,
	upward,
} from '../shared/ui.js';
import { typeControls } from '../shared/sections/typography.js';
import { ICON_SIZE_STEPS, GAP_STEPS } from '../shared/sections/icon.js';
import { ICON_CATEGORIES, ICON_SET } from '../shared/icon-index.js';
import { pickerCategories, pickerIcons } from '../shared/IconMark.js';

/**
 * The token scale a declared default belongs to (`radius.medium` → `radius`), or null.
 *
 * @param {*} fallback Declared default.
 * @return {string|null} Scale name.
 */
export function scaleOf( fallback ) {
	if ( 'string' !== typeof fallback ) {
		return null;
	}
	const group = fallback.split( '.' )[ 0 ];
	return Object.hasOwn( SCALES, group ) && 'color' !== group && 'breakpoint' !== group ? group : null;
}

/** Token scale → the library's steps. */
const STEPS = {
	spacing: UI.SPACING_STEPS,
	radius: UI.RADIUS_STEPS,
	'font-size': UI.FONT_SIZE_STEPS,
};

/**
 * The library state for a hub row.
 *
 * @param {Object}  options          Options.
 * @param {boolean} options.governed Pinned by a theme file.
 * @param {boolean} options.set      Set on this screen.
 * @param {string}  options.follows  The state an unset value follows, if any.
 * @return {string} `locked`, `set`, `inherited` or `default`.
 */
export function hubState( { governed, set, follows } ) {
	if ( governed ) {
		return 'locked';
	}
	if ( set ) {
		return 'set';
	}
	return follows ? 'inherited' : 'default';
}

/**
 * An enum option's words: the field's own labels, else the slug in sentence case.
 *
 * @param {Object} field Field declaration.
 * @param {string} value Option.
 * @return {string} Label.
 */
const optionLabel = ( field, value ) =>
	field.labels?.[ value ] ?? String( value ).replace( /-/g, ' ' ).replace( /^./, ( first ) => first.toUpperCase() );

/**
 * `135deg` / `0.15s` / `150ms` readers and writers.
 *
 * @param {*} stored Stored value.
 * @return {number|undefined} Number.
 */
const degrees = ( stored ) => {
	const n = parseFloat( stored );
	return Number.isFinite( n ) ? n : undefined;
};

/**
 * A descriptor that composes library parts directly, for a document format a block builder does not
 * store.
 *
 * @param {Object}   field  Field declaration.
 * @param {Function} render `( ctx ) => Element`.
 * @return {Object} Descriptor.
 */
const own = ( field, render ) => ( { id: field.key, library: true, label: field.label, render } );

/**
 * Font family by slug (ADR-045: the site level stores a reference the server resolves).
 *
 * The existing FontPicker inside a library row: it is the one place fonts are found in the Google
 * Fonts catalog and installed, which the library's font menu (installed fonts only) does not do.
 * A wrapped picker, like Header Drawer's burger chooser; flagged for review.
 *
 * @param {Object} props       Props.
 * @param {Object} props.ctx   Row context.
 * @param {Object} props.field Field declaration.
 * @return {Element} Row.
 */
function FontSlugRow( { ctx, field } ) {
	/*
	 * The installed fonts, as every other font menu is, with "Add fonts" opening the catalog under
	 * it (Michael, 2026-11-20: font pickers the same everywhere). A font installed there is chosen
	 * and joins the menu at once; the installed list itself is read when the page loads.
	 */
	const fonts = useInstalledFonts();
	const [ adding, setAdding ] = useState( false );
	const [ added, setAdded ] = useState( [] );
	const known = [ ...fonts, ...added.filter( ( a ) => ! fonts.some( ( f ) => f.slug === a.slug ) ) ];
	const [ inherit, , , ...rest ] = UI.fontFamilyItems( known );
	return (
		<UI.Row
			label={ field.label }
			state={ ctx.state }
			onReset={ ctx.reset }
			trailing={
				<button type="button" className="jb-ui-link" aria-expanded={ adding } onClick={ () => setAdding( ! adding ) }>
					{ adding ? __( 'Done', 'jumpblocks' ) : __( 'Add fonts', 'jumpblocks' ) }
				</button>
			}
		>
			<UI.Dropdown
				label={ field.label }
				items={ [ inherit, ...rest ] }
				value={ ctx.attributes[ field.key ] }
				placeholder={ __( 'Inherit', 'jumpblocks' ) }
				state={ ctx.state }
				search
				searchLabel={ __( 'Search fonts', 'jumpblocks' ) }
				onChange={ ( next ) => ctx.setAttributes( { [ field.key ]: 'inherit' === next ? undefined : next } ) }
			/>
			{ adding && (
				<div className="jb-hub-font-catalog">
					<FontPicker
						value={ ctx.attributes[ field.key ] }
						label={ __( 'Find a font to add', 'jumpblocks' ) }
						onChange={ ( next ) => {
							if ( next?.slug ) {
								setAdded( ( list ) => [ ...list, next ] );
								ctx.setAttributes( { [ field.key ]: next.slug } );
								setAdding( false );
							}
						} }
					/>
				</div>
			) }
		</UI.Row>
	);
}

/**
 * Font family by slug, from the installed fonts (the library font menu, as a block's).
 *
 * @param {Object} props       Props.
 * @param {Object} props.ctx   Row context.
 * @param {Object} props.field Field declaration.
 * @return {Element} Row.
 */
function InstalledFontRow( { ctx, field } ) {
	const fonts = useInstalledFonts();
	// The shared menu without its Heading/Body roles: the site level stores a font's slug.
	const [ inherit, , , ...rest ] = UI.fontFamilyItems( fonts );
	return (
		<UI.Row label={ field.label } state={ ctx.state } onReset={ ctx.reset }>
			<UI.Dropdown
				label={ field.label }
				items={ [ inherit, ...rest ] }
				value={ ctx.attributes[ field.key ] }
				placeholder={ __( 'Inherit', 'jumpblocks' ) }
				state={ ctx.state }
				search
				searchLabel={ __( 'Search fonts', 'jumpblocks' ) }
				onChange={ ( next ) => ctx.setAttributes( { [ field.key ]: 'inherit' === next ? undefined : next } ) }
			/>
		</UI.Row>
	);
}

/**
 * The descriptor that draws one hub field.
 *
 * @param {Object} field     Field declaration (with `default` set to the fallback in force).
 * @param {Object} palette   Live palette, slug → hex.
 * @param {Object} [section] The section (`id`, `fields`), so a field can see its siblings (Style owns
 *                           two keys) and where it is drawn (fonts are installed in Typography).
 * @return {Object} Descriptor.
 */
export function hubDescriptor( field, palette, section ) {
	const { key, label } = field;

	switch ( field.control ) {
		case 'font':
			// Typography is where the site's fonts are chosen and installed: the catalog picker.
			// Elsewhere (a button's font) the library font menu of installed fonts, as on the block.
			return 'typography' === section?.id
				? own( field, ( ctx ) => <FontSlugRow ctx={ ctx } field={ field } /> )
				: own( field, ( ctx ) => <InstalledFontRow ctx={ ctx } field={ field } /> );
		case 'fontSize':
		case 'fontWeight':
		case 'lineHeight':
		case 'letterSpacing':
			return { ...typeControls( { only: [ field.control ] } )[ 0 ], id: key };
		case 'segmented':
			if ( 'textTransform' === key ) {
				return typeControls( { only: [ 'textTransform' ] } )[ 0 ];
			}
			// Style is one row for italic, underline and strikethrough where the section stores both.
			if ( 'fontStyle' === key && ( section?.fields ?? [] ).some( ( f ) => 'textDecoration' === f.key ) ) {
				return typeControls( { only: [ 'fontStyle' ] } )[ 0 ];
			}
			return trackSetting( { id: key, label, options: ( field.options ?? [] ).map( ( value ) => ( { value, label: optionLabel( field, value ) } ) ), defaultValue: field.options?.[ 0 ] } );
		case 'range':
			if ( 'angle' === field.type || 'deg' === field.range?.unit ) {
				return own( field, ( ctx ) => (
					<UI.Angle
						label={ label }
						value={ degrees( ctx.attributes[ key ] ) }
						defaultValue={ degrees( field.default ) ?? 180 }
						state={ ctx.state }
						onReset={ ctx.reset }
						onChange={ ( next ) => ctx.setAttributes( { [ key ]: `${ next }deg` } ) }
					/>
				) );
			}
			// The icon's size and gap are the shared icon section's step tracks, as on the block.
			if ( 'iconSize' === key || 'iconGap' === key ) {
				return lengthSetting( { id: key, label, steps: 'iconSize' === key ? ICON_SIZE_STEPS : GAP_STEPS, units: [ 'px', 'em', 'rem' ], responsive: false } );
			}
			return lengthSetting( { id: key, label, units: [ 'px', 'rem', 'em' ], placeholder: field.default ?? undefined, responsive: false } );
		case 'icon':
			return own( field, ( ctx ) => (
				<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset }>
					<UI.IconField
						label={ label }
						value={ ctx.attributes[ key ] }
						icons={ pickerIcons() }
						categories={ pickerCategories( ICON_CATEGORIES ) }
						set={ ICON_SET }
						state={ ctx.state }
						onChange={ ( next ) => ctx.setAttributes( { [ key ]: next || undefined } ) }
					/>
				</UI.Row>
			) );
		default:
			break;
	}

	switch ( field.type ) {
		case 'color':
			// The block's color row, showing the color in force while nothing is set here.
			return { ...colorSetting( { id: key, label, themeColors: palette } ), render: ( ctx ) => (
				<ColorRow
					label={ label }
					value={ ctx.attributes[ key ] }
					fallback={ field.default ?? undefined }
					state={ ctx.state }
					onReset={ ctx.reset }
					themeColors={ palette }
					onChange={ ( next ) => ctx.setAttributes( { [ key ]: next } ) }
				/>
			) };
		case 'boolean':
			return switchSetting( { id: key, label, defaultOn: true === field.default } );
		case 'enum': {
			const options = ( field.options ?? [] ).map( ( value ) => ( { value, label: optionLabel( field, value ) } ) );
			// An easing is the library Easing row (inline dropdown), as on every block.
			if ( /easing$/i.test( key ) ) {
				const named = Object.fromEntries( UI.EASINGS.map( ( e ) => [ e.value, e.label ] ) );
				return { ...easingSetting( { id: key, items: options.map( ( o ) => ( { ...o, label: named[ o.value ] ?? o.label } ) ) } ), label };
			}
			// A track while the words fit across the panel (grammar §4); a dropdown beyond that.
			const long = options.length > 4 || options.some( ( o ) => o.label.length > 9 );
			return long
				? dropdownSetting( { id: key, label, items: options, placeholder: field.default ? optionLabel( field, field.default ) : __( 'Default', 'jumpblocks' ) } )
				: trackSetting( { id: key, label, options, defaultValue: field.default ?? undefined } );
		}
		case 'length': {
			if ( 'translateY' === key ) {
				// The block's Lift row: up reads positive, stored as before.
				return lengthSetting( { id: key, label, units: [ 'px', 'em', 'rem' ], placeholder: '0', responsive: false, ...upward() } );
			}
			const scale = scaleOf( field.default );
			return lengthSetting( {
				id: key,
				label,
				steps: STEPS[ scale ],
				defaultValue: scale ? field.default : undefined,
				placeholder: scale ? undefined : field.default ?? undefined,
				units: [ 'px', 'rem', 'em', '%', 'vw' ],
				responsive: false,
			} );
		}
		case 'number':
			return own( field, ( ctx ) => (
				<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset } layout="inline">
					<UI.Field
						type="number"
						label={ label }
						value={ ctx.attributes[ key ] ?? '' }
						placeholder={ null === field.default || undefined === field.default ? '' : String( field.default ) }
						step={ field.step ?? 0.05 }
						min={ field.min }
						max={ field.max }
						state={ ctx.state }
						onChange={ ( text ) => ctx.setAttributes( { [ key ]: '' === text ? undefined : Number( text ) } ) }
					/>
				</UI.Row>
			) );
		case 'duration':
			return own( field, ( ctx ) => {
				const ms = UI.parseMs( String( ctx.attributes[ key ] ?? '' ) );
				return (
					<UI.Duration
						label={ label }
						value={ Number.isFinite( ms ) ? ms : undefined }
						defaultValue={ UI.parseMs( String( field.default ?? '150ms' ) ) ?? 150 }
						state={ ctx.state }
						onReset={ ctx.reset }
						onChange={ ( next ) => ctx.setAttributes( { [ key ]: undefined === next ? undefined : `${ next }ms` } ) }
					/>
				);
			} );
		case 'angle':
			return hubDescriptor( { ...field, control: 'range' }, palette, section );
		case 'text':
			return textSetting( { id: key, label } );
		default:
			return null;
	}
}

/**
 * The descriptor for a composite (ADR-027: several stored keys, one control).
 *
 * @param {string} id      Composite id (`border`, `radius`, `shadow`, `padding`).
 * @param {Object} palette Live palette.
 * @param {Object} fields  The composite's fields, by key, plus siblings it draws (`shadowColor`).
 * @return {Object|null} Descriptor.
 */
export function compositeDescriptor( id, palette, fields ) {
	switch ( id ) {
		case 'border':
			// The hub sees only this scope's own values, so a Hover width would overwrite a style
			// Normal set (and a preset's declared style): no Solid auto-pick here (disco blk-10 follow-up).
			return borderSetting( { themeColors: palette, sides: false, pickSolid: false } );
		case 'radius':
			return boxSetting( {
				id: 'radius',
				label: __( 'Corners', 'jumpblocks' ),
				kind: 'corners',
				steps: UI.RADIUS_STEPS,
				map: { 'top-left': 'radiusStartStart', 'top-right': 'radiusStartEnd', 'bottom-right': 'radiusEndEnd', 'bottom-left': 'radiusEndStart' },
			} );
		case 'padding':
			return boxSetting( {
				id: 'padding',
				label: __( 'Padding', 'jumpblocks' ),
				steps: UI.SPACING_STEPS,
				map: { top: 'paddingBlockStart', right: 'paddingInlineEnd', bottom: 'paddingBlockEnd', left: 'paddingInlineStart' },
			} );
		case 'shadow':
			return shadowSetting( {
				id: 'shadow',
				label: __( 'Shadow', 'jumpblocks' ),
				presets: SHADOW_PRESETS,
				themeColors: palette,
				responsive: false,
				names: { x: 'shadowX', y: 'shadowY', blur: 'shadowBlur', spread: 'shadowSpread', ...( fields.shadowColor ? { color: 'shadowColor' } : {} ) },
			} );
		default:
			return null;
	}
}

/**
 * One library row on the Styles page: a descriptor rendered against the design document.
 *
 * @param {Object}   props            Props.
 * @param {Object}   props.descriptor From `hubDescriptor()` / `compositeDescriptor()`.
 * @param {Object}   props.values     Key → stored value (null when unset).
 * @param {Function} props.onChange   `( key, value|null ) => void`.
 * @param {string}   props.state      Row state (`hubState()`).
 * @param {Function} props.onReset    Clears every key the row owns.
 * @param {string}   [props.control]  `data-control`, for search, the canvas and tests.
 * @param {string}   [props.breadth]  Said when the edit reaches wider than the selection above it
 *                                    ("All states" on a radius while Hover is selected).
 * @param {string}   [props.help]     The registry's help for the field, under the row.
 * @return {Element} The row.
 */
export function HubSetting( { descriptor, values, onChange, state, onReset, control, breadth, help } ) {
	const attributes = Object.fromEntries( Object.entries( values ).map( ( [ k, v ] ) => [ k, null === v ? undefined : v ] ) );
	const [ ui, setUiState ] = useState( () => ( 'function' === typeof descriptor?.uiState ? descriptor.uiState( { attributes } ) : descriptor?.uiState ) ?? {} );
	if ( ! descriptor ) {
		return null;
	}
	const setAttributes = ( patch ) => Object.entries( patch ).forEach( ( [ k, v ] ) => onChange( k, undefined === v ? null : v ) );
	const ctx = {
		attributes,
		setAttributes,
		setAttribute: ( k, v ) => setAttributes( { [ k ]: v } ),
		breakpoint: 'desktop',
		ui,
		setUi: ( patch ) => setUiState( ( prev ) => ( { ...prev, ...patch } ) ),
		state,
		reset: onReset,
		// The hub edits one screen size at a time already (its own breakpoint switcher), so each
		// value here is that size's value.
		at: ( v ) => v,
		put: ( v, next ) => next,
		label: descriptor.label,
	};
	return (
		<div className={ `jumpblocks-hub__row jb-ui is-library${ 'locked' === state ? ' is-governed' : '' }` } data-control={ control ?? descriptor.id }>
			{ descriptor.render( ctx ) }
			{ /* The library row has no badge slot, so the reach is said in words under the row. */ }
			{ breadth && (
				<p className="jumpblocks-hub__row-reach">
					{ sprintf( /* translators: %s: e.g. "all states" or "all types, all states". */ __( 'Applies to %s', 'jumpblocks' ), breadth ) }
				</p>
			) }
			{ /* Written in the registry and only ever searched by the rail until now (disco styles-20). */ }
			{ help && <p className="jb-panel-hint">{ help }</p> }
		</div>
	);
}

export default HubSetting;
