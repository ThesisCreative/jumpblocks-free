/**
 * Settings UI descriptor builders (Phase 3 of the Nov 19 standardization): one function per kind
 * of setting, so a block declares *what* it has and the library draws it. Every builder returns an
 * InspectorShell descriptor with `library: true` and keeps the block's stored attribute names and
 * values exactly as before; only the sidebar changes.
 *
 * Builders take `read` / `write` accessors so a state-scoped block (Button+) can use them as a
 * plain one does.
 */

import { __, sprintf } from '@wordpress/i18n';
import { useRef, useState } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';

import { DEFAULTS, UI, convertForMode, figureFor, isLegacyToken, isSetAt, isSetAtState, measureStepPx, nameForSlug, paletteFrom, resolve, resolveValue, setAt, setAtState, setCustom } from '@jumpblocks/controls';

import { BORDER_SIDES, borderNames, isSeparate } from './borderSides.js';
import { asPx } from './sections/perSideBorder.js';

/**
 * Plain attribute access.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} name       Attribute name.
 * @return {*} Value.
 */
export const plainRead = ( attributes, name ) => attributes[ name ];

/**
 * Plain attribute writing.
 *
 * @param {Function} setAttributes Block attribute setter.
 * @return {Function} `( name, value ) => void`.
 */
export const plainWrite = ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: value } );

const equal = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

/**
 * What a write would change, without changing it.
 *
 * @param {Function} write      Accessor.
 * @param {Object}   attributes Block attributes.
 * @param {string}   name       Attribute.
 * @param {*}        value      New value.
 * @return {Object} Attribute → value.
 */
const patchFor = ( write, attributes, name, value ) => {
	const patch = {};
	write( ( next ) => Object.assign( patch, next ), attributes )( name, value );
	return patch;
};

const changes = ( patch, attributes ) => Object.entries( patch ).some( ( [ name, value ] ) => ! equal( value, attributes[ name ] ) );

/**
 * Is a setting stored at this screen size and in this state, not inherited or a default?
 *
 * @param {Object}   ctx                  Row context.
 * @param {string}   name                 Attribute.
 * @param {Object}   [options]            Options.
 * @param {boolean}  [options.responsive] Per screen size.
 * @param {Function} [options.read]       Accessor.
 * @param {Function} [options.write]      Accessor.
 * @return {boolean} True when it is.
 */
export const isOwn = ( ctx, name, { responsive = true, read = plainRead, write = plainWrite } = {} ) =>
	! [ 'default', 'site', 'locked' ].includes( ctx.state ) &&
	isSetAt( read( ctx.attributes, name ), responsive ? ctx.breakpoint : 'desktop' ) &&
	// A state's accessor reads Initial's value when the state has none; clearing it then changes nothing.
	changes( patchFor( write, ctx.attributes, name, undefined ), ctx.attributes );

/* ---------------------------------------------------------------- colors */

/**
 * The picker's two palettes: ours (Styles › Colors) and the host theme's, minus any it repeats.
 *
 * @param {Object} themeColors Our palette, slug → hex (the editor's resolved values).
 * @return {{site:Array, theme:Array}} Palettes as `{ slug, name, color }`.
 */
export function useColorLists( themeColors ) {
	const host = useSelect( ( select ) => {
		const settings = select( 'core/block-editor' )?.getSettings?.();
		return Array.isArray( settings?.colors ) ? settings.colors : [];
	}, [] );
	const site = paletteFrom( themeColors )
		.filter( ( c ) => c.color )
		.slice( 0, 10 )
		.map( ( c ) => ( { slug: c.slug, name: c.name, color: c.color } ) );
	const seen = new Set( site.map( ( c ) => String( c.color ).toLowerCase() ) );
	const theme = host
		.filter( ( c ) => c.color && ! seen.has( String( c.color ).toLowerCase() ) )
		.map( ( c ) => ( { slug: `theme-${ c.slug }`, name: c.name, color: c.color } ) );
	return { site, theme };
}

/**
 * A stored color (token id, or `{ token?, custom }`) as the picker's value: `color.<slug>` or hex.
 *
 * @param {*} stored Stored value.
 * @return {string|undefined} Picker value.
 */
export function colorToUi( stored ) {
	const resolved = resolveValue( stored );
	if ( ! resolved ) {
		return undefined;
	}
	return 'token' === resolved.type ? resolved.value : resolved.value;
}

/**
 * The picker's value back to storage, as the old control stored it: a site color by name, anything
 * else as a custom value that keeps the token it came from (Locked Decision 5).
 *
 * @param {*}      current Stored value.
 * @param {string} next    Picker value.
 * @return {*} Stored value.
 */
export function colorFromUi( current, next ) {
	if ( undefined === next || '' === next ) {
		return undefined;
	}
	return String( next ).startsWith( 'color.' ) ? next : setCustom( current, next );
}

/**
 * A color row: label left, chip right, the one color picker floating beside it (grammar §4, R10).
 *
 * @param {Object}   props             Props.
 * @param {string}   props.label       Label.
 * @param {*}        props.value       Stored value.
 * @param {Function} props.onChange    `( stored ) => void`.
 * @param {Function} props.onReset     Reset.
 * @param {string}   props.state       Row state.
 * @param {Object}   props.themeColors Our palette, slug → hex.
 * @param {*}        [props.fallback]  The color in force when nothing is stored (shown, not stored).
 * @return {Element} The row and, when open, the picker.
 */
export function ColorRow( { label, value, onChange, onReset, state, themeColors, fallback } ) {
	const [ open, setOpen ] = useState( false );
	const chip = useRef();
	const { site, theme } = useColorLists( themeColors );
	// Unset, the chip shows the color in force (a Styles page default) rather than an empty chip;
	// the row's dot still says nothing is set here.
	const shown = colorToUi( value ?? fallback );
	const swatch = String( shown ?? '' ).startsWith( 'color.' ) ? site.find( ( c ) => `color.${ c.slug }` === shown )?.color : shown;
	return (
		<>
			<UI.ColorSetting label={ label } title={ UI.colorName( shown ) } color={ swatch } state={ state } onReset={ onReset } open={ open } chipRef={ chip } onOpen={ () => setOpen( ! open ) } />
			{ open && (
				<UI.Floating anchor={ chip.current } onClose={ () => setOpen( false ) }>
					<UI.ColorPicker
						title={ label }
						value={ shown }
						siteColors={ site }
						themeColors={ theme }
						onClose={ () => setOpen( false ) }
						onChange={ ( next ) => onChange( colorFromUi( value, next ) ) }
					/>
				</UI.Floating>
			) }
		</>
	);
}

/**
 * A color setting.
 *
 * @param {Object}   options             Options.
 * @param {string}   options.id          Attribute (and descriptor id).
 * @param {string}   options.label       Label.
 * @param {string}   options.keywords    Search words.
 * @param {Object}   options.themeColors Our palette.
 * @param {boolean}  options.site        Falls back to a site-wide value.
 * @param {boolean}  options.responsive  Per screen size.
 * @param {Function} options.when        Show only when this returns true.
 * @param {Function} options.read        Accessor.
 * @param {Function} options.write       Accessor.
 * @return {Object} Descriptor.
 */
export const colorSetting = ( { id, label, keywords = '', themeColors, site = false, responsive = false, when, read = plainRead, write = plainWrite } ) => ( {
	id,
	library: true,
	label,
	keywords: `color ${ keywords }`,
	site,
	responsive,
	when,
	render: ( ctx ) => {
		const stored = read( ctx.attributes, id );
		return (
			<ColorRow
				key={ ctx.breakpoint }
				label={ label }
				value={ ctx.at( stored ) }
				state={ ctx.state }
				onReset={ ctx.reset }
				themeColors={ themeColors }
				onChange={ ( next ) => write( ctx.setAttributes, ctx.attributes )( id, ctx.put( stored, next ) ) }
			/>
		);
	},
} );

/* ---------------------------------------------------------------- choices, switches, fields */

/**
 * A pick-one track (2–6 short options), stacked. Clicking the chosen item again does nothing; reset
 * clears.
 *
 * @param {Object}   options              Options.
 * @param {string}   options.id           Attribute.
 * @param {string}   options.label        Label.
 * @param {string}   options.keywords     Search words.
 * @param {Array|Function} options.options `{ value, label, icon }`, or `( attributes ) => options` for a choice shown only while stored.
 * @param {*}        options.defaultValue What applies when unset (outlined).
 * @param {boolean}  options.responsive   Per screen size.
 * @param {boolean}  options.iconOnly     Icons without words.
 * @param {boolean}  options.twoRow       The library's two-row track (options marked `wide` take a third).
 * @param {boolean}  options.site         Falls back to a site-wide value.
 * @param {Function} options.when         Show only when.
 * @param {Function} options.read         Accessor.
 * @param {Function} options.write        Accessor.
 * @return {Object} Descriptor.
 */
export const trackSetting = ( { id, label, keywords = '', options, defaultValue, responsive = false, iconOnly = false, twoRow = false, site = false, when, offNote, read = plainRead, write = plainWrite } ) => ( {
	id,
	offNote,
	library: true,
	label,
	keywords,
	responsive,
	site,
	when,
	render: ( ctx ) => {
		const stored = read( ctx.attributes, id );
		return (
			<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset }>
				<UI.Track
					label={ label }
					options={ 'function' === typeof options ? options( ctx.attributes ) : options }
					iconOnly={ iconOnly }
					twoRow={ twoRow }
					state={ ctx.state }
					value={ ctx.at( stored ) }
					defaultValue={ defaultValue }
					onChange={ ( next ) => write( ctx.setAttributes, ctx.attributes )( id, ctx.put( stored, next ) ) }
				/>
			</UI.Row>
		);
	},
} );

/**
 * An on/off setting: a switch, inline. Off stores nothing (unset), as the old toggles did.
 *
 * @param {Object}   options           Options.
 * @param {string}   options.id        Attribute.
 * @param {string}   options.label     Label.
 * @param {string}   options.keywords  Search words.
 * @param {*}        options.on        The value stored when on (default `true`).
 * @param {boolean}  options.defaultOn The attribute defaults to on (block.json `default: true`): off
 *                                     stores `false`, and unset reads as on.
 * @param {Function} options.when      Show only when.
 * @param {Function} options.read      Accessor.
 * @param {Function} options.write     Accessor.
 * @return {Object} Descriptor.
 */
export const switchSetting = ( { id, label, keywords = '', on = true, defaultOn = false, when, offNote, read = plainRead, write = plainWrite } ) => {
	const offValue = defaultOn ? false : undefined;
	return { ...switchDescriptor( { id, label, keywords, on, defaultOn, offValue, when, read, write } ), offNote };
};

/**
 * The switch descriptor (see `switchSetting`).
 *
 * @param {Object}   o           Options.
 * @param {string}   o.id        Attribute.
 * @param {string}   o.label     Label.
 * @param {string}   o.keywords  Search words.
 * @param {*}        o.on        Stored when on.
 * @param {boolean}  o.defaultOn Unset reads as on.
 * @param {*}        o.offValue  Stored when off.
 * @param {Function} o.when      Show only when.
 * @param {Function} o.read      Accessor.
 * @param {Function} o.write     Accessor.
 * @return {Object} Descriptor.
 */
const switchDescriptor = ( { id, label, keywords, on, defaultOn, offValue, when, read, write } ) => ( {
	id,
	library: true,
	label,
	keywords,
	when,
	render: ( ctx ) => (
		<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset } layout="inline">
			<UI.Switch
				label={ label }
				state={ ctx.state }
				checked={ defaultOn ? false !== read( ctx.attributes, id ) : Boolean( read( ctx.attributes, id ) ) }
				onChange={ ( next ) => write( ctx.setAttributes, ctx.attributes )( id, next ? on : offValue ) }
			/>
		</UI.Row>
	),
} );

/**
 * A text setting: a Field, inline for short text, stacked for long (URL, alt text). Empty stores
 * nothing.
 *
 * @param {Object}   options             Options.
 * @param {string}   options.id          Attribute.
 * @param {string}   options.label       Label.
 * @param {string}   options.keywords    Search words.
 * @param {boolean}  options.long        Stacked (long text).
 * @param {string}   options.type        Input type (`url`).
 * @param {string}   options.placeholder Placeholder (the default).
 * @param {Function} options.error       `( attributes ) => message|''`: the field's error state.
 * @param {Function} options.when        Show only when.
 * @param {Function} options.read        Accessor.
 * @param {Function} options.write       Accessor.
 * @return {Object} Descriptor.
 */
export const textSetting = ( { id, label, keywords = '', long = false, type = 'text', placeholder, error, when, read = plainRead, write = plainWrite } ) => ( {
	id,
	library: true,
	label,
	keywords,
	when,
	render: ( ctx ) => {
		const message = error?.( ctx.attributes ) || '';
		return (
			<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset } layout={ long ? 'stacked' : 'inline' } error={ message }>
				<UI.Field
					label={ label }
					type={ type }
					state={ ctx.state }
					error={ message }
					placeholder={ placeholder }
					value={ read( ctx.attributes, id ) ?? '' }
					onChange={ ( next ) => write( ctx.setAttributes, ctx.attributes )( id, '' === next.trim() ? undefined : next ) }
				/>
			</UI.Row>
		);
	},
} );

/**
 * A length on a scale, or free (Size: preset steps + Steps · Custom). Without steps it is a
 * Field + unit, inline (grammar §6, "a free number with a unit").
 *
 * @param {Object}   options              Options.
 * @param {string}   options.id           Attribute.
 * @param {string}   options.label        Label.
 * @param {string}   options.keywords     Search words.
 * @param {Array}    options.steps        Steps, or none for a free length.
 * @param {string[]} options.units        Units.
 * @param {*}        options.defaultValue Default step.
 * @param {string}   options.placeholder  Shown when unset (free length).
 * @param {boolean}  options.responsive   Per screen size.
 * @param {Function} options.when         Show only when.
 * @param {Function} options.read         Accessor.
 * @param {Function} options.write        Accessor.
 * @return {Object} Descriptor.
 */
export const lengthSetting = ( { id, label, keywords = '', steps, units = [ 'px', '%', 'rem', 'em', 'vw', 'vh' ], defaultValue, placeholder, responsive = true, when, read = plainRead, write = plainWrite } ) => ( {
	id,
	library: true,
	label,
	keywords,
	responsive,
	when,
	render: ( ctx ) => {
		const stored = read( ctx.attributes, id );
		const value = ctx.at( stored );
		const save = ( next ) => write( ctx.setAttributes, ctx.attributes )( id, ctx.put( stored, next ) );
		if ( steps ) {
			return <UI.Size own={ isOwn( ctx, id, { responsive, read, write } ) } label={ label } steps={ steps } units={ units } value={ value } defaultValue={ defaultValue } state={ ctx.state } onReset={ ctx.reset } onChange={ save } />;
		}
		return <FreeLength label={ label } value={ value } units={ units } placeholder={ placeholder } state={ ctx.state } onReset={ ctx.reset } onChange={ save } />;
	},
} );

/**
 * A length with its sign flipped, leaf by leaf (`-5px` ⇄ `5px`; per-screen objects and `{ custom }`
 * envelopes keep their shape). Zero and non-numbers pass through.
 *
 * @param {*} v Stored or shown length.
 * @return {*} The same length, negated.
 */
export function negateLength( v ) {
	if ( undefined === v || null === v || '' === v ) {
		return v;
	}
	if ( 'object' === typeof v ) {
		return 'custom' in v ? { ...v, custom: negateLength( v.custom ) } : Object.fromEntries( Object.entries( v ).map( ( [ k, x ] ) => [ k, negateLength( x ) ] ) );
	}
	const m = /^(-?)([\d.]+)(.*)$/.exec( String( v ) );
	if ( ! m || 0 === parseFloat( m[ 2 ] ) ) {
		return v;
	}
	return `${ m[ 1 ] ? '' : '-' }${ m[ 2 ] }${ m[ 3 ] }`;
}

/**
 * Accessors for a lift: CSS moves an element up with a negative `translateY`, which reads backwards
 * in a panel. The row shows and takes "up" as positive; the stored value is unchanged (negative = up).
 *
 * @param {Object}   [accessors]       The row's own accessors (a state-scoped read/write).
 * @param {Function} [accessors.read]  `( attributes, name ) => value`.
 * @param {Function} [accessors.write] `( setAttributes, attributes ) => ( name, value ) => void`.
 * @return {Object} `{ read, write }`.
 */
export const upward = ( { read = plainRead, write = plainWrite } = {} ) => ( {
	read: ( attributes, name ) => negateLength( read( attributes, name ) ),
	write: ( setAttributes, attributes ) => ( name, value ) => write( setAttributes, attributes )( name, negateLength( value ) ),
} );

/**
 * A free length: Field + unit, inline. Keeps the unit chosen before a number is typed.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.label       Label.
 * @param {string}   props.value       Stored length ("640px").
 * @param {string[]} props.units       Units.
 * @param {string}   props.placeholder Shown when unset.
 * @param {string}   props.state       Row state.
 * @param {Function} props.onReset     Reset.
 * @param {Function} props.onChange    `( length ) => void`.
 * @return {Element} Row.
 */
export function FreeLength( { label, value, units, placeholder, state, onReset, onChange } ) {
	const m = /^(-?[\d.]+)([a-z%]*)$/i.exec( String( value ?? '' ) );
	const [ pending, setPending ] = useState( units[ 0 ] );
	const n = m ? m[ 1 ] : '';
	const unit = m ? m[ 2 ] || units[ 0 ] : pending;
	return (
		<UI.Row label={ label } state={ state } onReset={ onReset } layout="inline">
			<UI.UnitField
				label={ label }
				state={ state }
				value={ n }
				unit={ unit }
				units={ units }
				placeholder={ placeholder }
				onChange={ ( next ) => onChange( '' === next ? undefined : `${ next }${ unit }` ) }
				onUnitChange={ ( next ) => ( n ? onChange( `${ n }${ next }` ) : setPending( next ) ) }
			/>
		</UI.Row>
	);
}

/* ---------------------------------------------------------------- Box: padding, margin, corners */

/** Our part names → the library Box's keys. */
const BOX_KEYS = { top: 'top', right: 'right', bottom: 'bottom', left: 'left', 'top-left': 'topLeft', 'top-right': 'topRight', 'bottom-right': 'bottomRight', 'bottom-left': 'bottomLeft' };

/**
 * One stored part at a screen size → the Box's cell value: a step token, or a number in Custom. A
 * custom value that isn't a plain length (`auto`, `calc()`) shows as its own text.
 *
 * @param {*} v Stored part value at this screen size.
 * @return {{v:*, custom:boolean, unit:string, text:string|undefined}} Cell value; `text` is a custom
 *                                                                     value in full.
 */
const partToUi = ( v ) => {
	const resolved = resolveValue( v );
	if ( ! resolved ) {
		return { v: undefined, custom: false, unit: '' };
	}
	if ( 'token' === resolved.type ) {
		return { v: resolved.value, custom: false, unit: '' };
	}
	const m = /^(-?[\d.]+)([a-z%]*)$/i.exec( String( resolved.value ) );
	const text = String( resolved.value );
	return m ? { v: Number( m[ 1 ] ), custom: true, unit: m[ 2 ] || 'px', text } : { v: resolved.value || undefined, custom: true, unit: '', text };
};

/**
 * Switch a Box between Steps and Custom: one write, so one undo step.
 *
 * Switching back before anything else changes restores exactly what was there (ADR-037), so the row
 * remembers each part before and after. A part is restored only if it is still as the switch left it
 * and writing its old value here gives back what was stored, so not at another screen size or state.
 *
 * @param {Object}   ctx   Row context.
 * @param {string[]} names The parts' attributes.
 * @param {string}   mode  `steps` or `custom`.
 * @param {Array}    steps The scale.
 * @param {Function} read  Accessor.
 * @param {Function} write Accessor.
 */
function switchBoxMode( ctx, names, mode, steps, read, write ) {
	const patch = {};
	const switched = {};
	names.forEach( ( name ) => {
		const stored = read( ctx.attributes, name );
		const put = ( next ) => patchFor( write, ctx.attributes, name, ctx.put( stored, next ) );
		const last = ctx.ui.switched?.[ name ];
		const back = last && ! changes( last.after, ctx.attributes ) && equal( put( last.value ), last.before );
		if ( ! back && ! isOwn( ctx, name, { read, write } ) ) {
			return;
		}
		const value = ctx.at( stored );
		const next = back ? last.value : convertForMode( value, mode, steps, measureStepPx );
		const after = put( next );
		if ( next !== value && changes( after, ctx.attributes ) ) {
			Object.assign( patch, after );
			switched[ name ] = { value, after, before: Object.fromEntries( Object.keys( after ).map( ( key ) => [ key, ctx.attributes[ key ] ] ) ) };
		}
	} );
	ctx.setUi( { mode, switched } );
	if ( Object.keys( patch ).length ) {
		UI.asUndoStep( () => ctx.setAttributes( patch ) );
	}
}

/**
 * Box compound for four sides or corners (grammar §4). Linked/Separate and Steps/Custom live in the
 * row's UI state, seeded from the stored parts. Switching Steps/Custom converts the parts set at this
 * screen size and state (UI-RULES §1, ADR-037); otherwise only parts the designer changes are
 * written, so an untouched side keeps its stored form exactly.
 *
 * @param {Object}   options          Options.
 * @param {string}   options.id       Descriptor id.
 * @param {string}   options.label    Label.
 * @param {string}   options.keywords Search words.
 * @param {Object}   options.map      Part → attribute (`PADDING_SIDES`, `RADIUS_CORNERS` …).
 * @param {string}   options.kind     `sides` or `corners`.
 * @param {Array}    options.steps    The scale (SPACING_STEPS, RADIUS_STEPS).
 * @param {Function} options.when     Show only when.
 * @param {Function} options.read     Accessor.
 * @param {Function} options.write    Accessor.
 * @return {Object} Descriptor.
 */
export const boxSetting = ( { id, label, keywords = '', map, kind = 'sides', steps, when, read = plainRead, write = plainWrite } ) => ( {
	id,
	attributes: Object.values( map ),
	library: true,
	label,
	keywords,
	responsive: true,
	when,
	uiState: ( { attributes } ) => {
		const parts = Object.values( map ).map( ( name ) => partToUi( resolve( read( attributes, name ), 'desktop' ) ) );
		const values = parts.map( ( p ) => JSON.stringify( p.v ) );
		return {
			// Linked when every part agrees and something is set; unset boxes open linked, the common case.
			linked: values.every( ( v ) => v === values[ 0 ] ),
			mode: parts.some( ( p ) => p.custom ) ? 'custom' : 'steps',
		};
	},
	render: ( ctx ) => {
		const stored = Object.fromEntries( Object.entries( map ).map( ( [ part, name ] ) => [ part, read( ctx.attributes, name ) ] ) );
		const shown = Object.fromEntries( Object.entries( stored ).map( ( [ part, v ] ) => [ part, partToUi( ctx.at( v ) ) ] ) );
		const unit = Object.values( shown ).find( ( p ) => p.custom && p.unit )?.unit || 'px';
		// A step from the old spacing scale (ADR-103) is listed while it is the value, labeled by its
		// size, so it shows as itself and is never rewritten until someone picks another step. The
		// slider's heading names it as old: the old Medium and the new XS both measure 16.
		const legacy = [ ...new Set( Object.values( shown ).map( ( p ) => p.v ).filter( ( v ) => 'string' === typeof v && isLegacyToken( v ) ) ) ];
		const allSteps = legacy.length
			? [ ...steps, ...legacy.map( ( v ) => {
				const px = UI.stepMeasure( { value: v } );
				const [ group, slug ] = v.split( '.' );
				const name = sprintf( /* translators: %s: an old spacing step's name, e.g. Large. */ __( '%s (old scale)', 'jumpblocks' ), nameForSlug( slug ) );
				return { value: v, label: px ? px.n : v, px: px ? Number( px.n ) : 0, heading: `${ name } · ${ figureFor( DEFAULTS[ group ][ slug ] ) }` };
			} ) ].sort( ( a, b ) => a.px - b.px )
			: steps;
		const toCell = ( p ) => {
			if ( 'custom' === ctx.ui.mode && ! p.custom && undefined !== p.v ) {
				return allSteps.find( ( st ) => st.value === p.v )?.px ?? p.v;
			}
			return p.v;
		};
		const value = { linked: ctx.ui.linked, mode: ctx.ui.mode };
		Object.entries( shown ).forEach( ( [ part, p ] ) => ( value[ BOX_KEYS[ part ] ] = toCell( p ) ) );
		const first = value[ BOX_KEYS[ Object.keys( map )[ 0 ] ] ];
		value.all = Object.keys( map ).every( ( part ) => JSON.stringify( value[ BOX_KEYS[ part ] ] ) === JSON.stringify( first ) ) ? first : undefined;
		// What the slider says where a cell's value is not a step: a custom value with its own unit,
		// or every side's value when a linked cell stands for different ones.
		const valueTexts = Object.fromEntries( Object.entries( shown ).map( ( [ part, p ] ) => [ BOX_KEYS[ part ], p.text ] ) );
		valueTexts.all = UI.sharedText( Object.values( shown ).map( ( p ) => p.text ?? ( undefined === p.v ? undefined : UI.stepReading( { steps: allSteps, value: p.v } ).heading ) ) );
		return (
			<UI.Box
				valueTexts={ valueTexts }
				label={ label }
				kind={ kind }
				steps={ allSteps }
				unit={ unit }
				state={ ctx.state }
				onReset={ ctx.reset }
				emptyLabel={ 'corners' === kind ? __( 'Shape', 'jumpblocks' ) : undefined }
				only={ Object.keys( map ).map( ( part ) => BOX_KEYS[ part ] ) }
				value={ value }
				onChange={ ( next ) => {
					/*
					 * Switching Linked/Separate is a view change: nothing is written until a value
					 * is. Steps/Custom converts. Otherwise only the parts whose cell changed are
					 * written, so an untouched side keeps its stored form exactly.
					 */
					if ( next.mode !== value.mode ) {
						switchBoxMode( ctx, Object.values( map ), next.mode, steps, read, write );
						return;
					}
					if ( next.linked !== value.linked ) {
						ctx.setUi( { linked: next.linked } );
						return;
					}
					const w = write( ctx.setAttributes, ctx.attributes );
					Object.entries( map ).forEach( ( [ part, name ] ) => {
						const cell = next.linked ? next.all : next[ BOX_KEYS[ part ] ];
						if ( JSON.stringify( cell ) === JSON.stringify( value[ BOX_KEYS[ part ] ] ) ) {
							return;
						}
						let out = cell;
						if ( undefined === cell || '' === cell ) {
							out = undefined;
						} else if ( 'number' === typeof cell ) {
							out = setCustom( ctx.at( stored[ part ] ), `${ cell }${ unit }` );
						}
						w( name, ctx.put( stored[ part ], out ) );
					} );
				} }
			/>
		);
	},
} );

/* ---------------------------------------------------------------- Gradient */

/** Where CSS puts each stop when the block stores no position. */
const STOP_DEFAULT = { from: 0, via: 50, to: 100 };

/**
 * A gradient stored as separate parts (`…GradientFrom`, `…Via`, `…To`, positions, type, angle) →
 * the library Gradient's `{ type, angle, stops }`.
 *
 * @param {Object}   attributes Block attributes.
 * @param {Object}   names      Part → attribute (`type`, `from`, `via`, `to`, `angle`, `fromPosition` …).
 * @param {Function} read       Color accessor.
 * @param {string}   breakpoint Screen size.
 * @return {Object|null} Gradient value, or null when no stop is stored.
 */
export function gradientToUi( attributes, names, read, breakpoint ) {
	const keys = [ 'from', 'via', 'to' ].filter( ( k ) => names[ k ] && undefined !== read( attributes, names[ k ] ) && null !== read( attributes, names[ k ] ) );
	if ( ! keys.length ) {
		return null;
	}
	const pos = ( k ) => {
		const v = parseFloat( names[ `${ k }Position` ] ? attributes[ names[ `${ k }Position` ] ] : NaN );
		return Number.isFinite( v ) ? v : STOP_DEFAULT[ k ];
	};
	const angle = parseFloat( names.angle ? attributes[ names.angle ] : NaN );
	return {
		type: ( names.type && attributes[ names.type ] ) || 'linear',
		angle: Number.isFinite( angle ) ? angle : 180,
		stops: keys.map( ( k ) => ( { key: k, color: colorToUi( resolve( read( attributes, names[ k ] ), breakpoint ) ) ?? '#000000', position: pos( k ) } ) ),
	};
}

/** The built-in gradient, last in every fallback chain: Primary to Secondary. */
const SYSTEM_GRADIENT = { type: 'linear', angle: 135, from: 'color.primary', to: 'color.secondary' };

/**
 * What an unset gradient draws: the site's gradient for this use (Gradients › Where they're used),
 * then the given fallback uses, then the built-in one. The same chain as the stylesheet's.
 *
 * @param {string[]} roles Uses to try, in order (`highlight`, `text`).
 * @param {Object}   first A block-specific gradient to try before them (a Button's preset), as
 *                         `{ type, angle, from, to, fromPosition, toPosition }`.
 * @return {Object} Gradient value.
 */
export function fallbackGradient( roles = [], first = null ) {
	const stored = window.jumpBlocksDesign?.gradientRoles ?? {};
	const g = ( first?.from && first?.to ? first : null ) ?? roles.map( ( r ) => stored[ r ] ).find( Boolean ) ?? SYSTEM_GRADIENT;
	const angle = parseFloat( g.angle );
	return {
		type: g.type ?? 'linear',
		angle: Number.isFinite( angle ) ? angle : 135,
		stops: [
			{ key: 'from', color: colorToUi( g.from ) ?? '#000000', position: stopAt( g.fromPosition, 0 ) },
			{ key: 'to', color: colorToUi( g.to ) ?? '#000000', position: stopAt( g.toPosition, 100 ) },
		],
	};
}

/**
 * A stored position ("30%") as a number, or the default.
 *
 * @param {*}      value    Stored position.
 * @param {number} fallback Default.
 * @return {number} Position, 0–100.
 */
const stopAt = ( value, fallback ) => {
	const n = parseFloat( value );
	return Number.isFinite( n ) ? n : fallback;
};

/** Each use's fallback chain (Michael, 2026-11-19: highlight → text → built-in). */
const ROLE_CHAINS = { highlight: [ 'highlight', 'text' ], text: [ 'text' ], button: [ 'button' ], background: [ 'background' ], overlay: [ 'overlay' ] };

/**
 * A gradient setting: the library Gradient compound over the block's stored parts. Writes only
 * the parts that changed (positions as "55%", angle as "90deg", colors as the color row stores
 * them). Two stops are From and To; a third is the Middle, where the block stores one.
 *
 * @param {Object}   options             Options.
 * @param {string}   options.id          Descriptor id.
 * @param {string}   options.label       Label.
 * @param {Object}   options.names       Part → attribute.
 * @param {Object}   options.themeColors Our palette.
 * @param {string}   options.keywords    Search words.
 * @param {string}   options.role        The site use an unset gradient falls back to.
 * @param {Function} options.fallback    `( attributes ) => { type, angle, from, to, fromPosition, toPosition }`:
 *                                       tried first.
 * @param {Function} options.when        Show only when.
 * @param {Function} options.read        Color accessor.
 * @param {Function} options.write       Color accessor.
 * @return {Object} Descriptor.
 */
export const gradientSetting = ( { id, label = __( 'Gradient', 'jumpblocks' ), names, themeColors, keywords = '', role, fallback, when, read = plainRead, write = plainWrite } ) => ( {
	id,
	attributes: [ 'from', 'via', 'to', 'angle', 'fromPosition', 'viaPosition', 'toPosition' ].map( ( k ) => names[ k ] ).filter( Boolean ),
	library: true,
	label,
	keywords: `gradient fade linear radial blend angle stop ${ keywords }`,
	when,
	render: ( ctx ) => <GradientRow { ...{ ctx, names, role, fallback, themeColors, read, write } } />,
} );

/**
 * A block's own stops, at the positions the page draws them: where the block stores no position, the
 * stylesheet falls back to the site's (a Button's preset), so the handle has to sit there too.
 *
 * @param {Object|null} value      From `gradientToUi`.
 * @param {Object}      names      Part → attribute.
 * @param {Object}      attributes Block attributes.
 * @param {Object|null} inherited  The block-specific fallback, with `fromPosition` / `toPosition`.
 * @return {Object|null} The value.
 */
function withInheritedPositions( value, names, attributes, inherited ) {
	if ( ! value || ! inherited ) {
		return value;
	}
	return {
		...value,
		stops: value.stops.map( ( stop ) => {
			const name = names[ `${ stop.key }Position` ];
			const fromSite = inherited[ `${ stop.key }Position` ];
			const stored = name ? parseFloat( attributes[ name ] ) : NaN;
			return Number.isFinite( stored ) || undefined === fromSite ? stop : { ...stop, position: stopAt( fromSite, stop.position ) };
		} ),
	};
}

/**
 * The gradient row (a component, so it can use the palette hook).
 *
 * @param {Object}   props             Props.
 * @param {Object}   props.ctx         Row context.
 * @param {Object}   props.names       Part → attribute.
 * @param {string}   props.role        The site use an unset gradient falls back to.
 * @param {Function} props.fallback    Block-specific fallback, tried first.
 * @param {Object}   props.themeColors Our palette.
 * @param {Function} props.read        Color accessor.
 * @param {Function} props.write       Color accessor.
 * @return {Element} The compound.
 */
function GradientRow( { ctx, names, role, fallback, themeColors, read, write } ) {
	const { site, theme } = useColorLists( themeColors );
	const { attributes, setAttributes } = ctx;
	const inherited = fallback?.( attributes );
	const own = withInheritedPositions( gradientToUi( attributes, names, read, ctx.breakpoint ), names, attributes, inherited );
	// Nothing stored: show what the page draws (the site's gradient for this use), as site-wide.
	const value = own ?? fallbackGradient( ROLE_CHAINS[ role ] ?? [], inherited );
	const state = own || 'default' !== ctx.state ? ctx.state : 'site';
	const hex = ( c ) => ( String( c ).startsWith( 'color.' ) ? site.find( ( x ) => `color.${ x.slug }` === c )?.color ?? '#000000' : c );
	return (
		// One box around the gradient's settings, so they read as one thing (Michael, 2026-11-19).
		<div className="jb-ui-group-box">
			<UI.Gradient
				value={ value }
				state={ state }
				onReset={ ctx.reset }
				siteColors={ site }
				themeColors={ theme }
				resolveColor={ hex }
				onChange={ ( next ) => {
					const plain = {};
					if ( names.type && next.type !== value.type ) {
						plain[ names.type ] = next.type;
					}
					if ( names.angle && next.angle !== value.angle ) {
						plain[ names.angle ] = `${ next.angle }deg`;
					}
					const stops = [ ...next.stops ];
					const keys = 3 === stops.length && names.via ? [ 'from', 'via', 'to' ] : [ 'from', 'to' ];
					if ( 3 === stops.length && ! names.via ) {
						stops.splice( 1, 1 );
					}
					const w = write( setAttributes, attributes );
					keys.forEach( ( k, i ) => {
						const was = value.stops.find( ( s ) => s.key === k );
						const now = stops[ i ];
						if ( ! was || was.color !== now.color ) {
							w( names[ k ], colorFromUi( read( attributes, names[ k ] ), now.color ) );
						}
						const posName = names[ `${ k }Position` ];
						if ( posName && ( ! was || was.position !== now.position ) ) {
							plain[ posName ] = `${ Math.round( now.position ) }%`;
						}
					} );
					// The middle stop was removed.
					if ( names.via && 2 === stops.length && value.stops.some( ( s ) => 'via' === s.key ) ) {
						w( names.via, undefined );
						if ( names.viaPosition ) {
							plain[ names.viaPosition ] = undefined;
						}
					}
					if ( Object.keys( plain ).length ) {
						setAttributes( plain );
					}
				} }
			/>
		</div>
	);
}

/**
 * The fill track for text and highlight: Color · Gradient (grammar §4's Fill track; "None" is not
 * offered where the block stores no "no fill" value). Gradient sets the stored type to linear; Color
 * clears it, keeping the stops (ADR-096).
 *
 * @param {Object}   options          Options.
 * @param {string}   options.id       Descriptor id.
 * @param {string}   options.typeName The `…GradientType` attribute.
 * @param {string}   options.label    Label.
 * @param {string}   options.keywords Search words.
 * @param {Function} [options.when]   Show only when.
 * @return {Object} Descriptor.
 */
export const fillSetting = ( { id, typeName, label, keywords = '', when } ) => ( {
	id,
	when,
	attributes: [ typeName ],
	library: true,
	label,
	keywords: `fill gradient color fade linear radial blend angle stop from middle via to position ${ keywords }`,
	render: ( ctx ) => (
		<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset }>
			<UI.Track
				label={ label }
				state={ ctx.state }
				value={ ctx.attributes[ typeName ] ? 'gradient' : undefined }
				defaultValue="color"
				options={ [
					{ value: 'color', label: __( 'Color', 'jumpblocks' ), icon: 'bgColor' },
					{ value: 'gradient', label: __( 'Gradient', 'jumpblocks' ), icon: 'bgGradient' },
				] }
				onChange={ ( next ) => ctx.setAttributes( { [ typeName ]: 'gradient' === next ? ctx.attributes[ typeName ] || 'linear' : undefined } ) }
			/>
		</UI.Row>
	),
} );

/* ---------------------------------------------------------------- Border */

/**
 * A stored width at a screen size as the Border compound's px number.
 *
 * @param {*} v Stored width.
 * @return {number|undefined} Pixels.
 */
const widthNum = ( v ) => {
	const px = asPx( v );
	return undefined === px ? undefined : parseFloat( px );
};

/**
 * Border compound over the per-side storage (ADR-108): Linked writes `…Color`, `…Style`, `…Width`;
 * Separate writes each side's. The Linked · Separate switch keeps today's behavior (it copies the
 * linked values to unset sides). Widths are px per screen size; colors as the color row stores them.
 *
 * @param {Object}   options             Options.
 * @param {string}   options.prefix      Attribute prefix ('' or 'highlight').
 * @param {string}   options.label       Label.
 * @param {string}   options.keywords    Search words.
 * @param {Object}   options.themeColors Our palette.
 * @param {boolean}  options.sides       Offer per-side (Linked · Separate).
 * @param {Function} options.when        Show only when.
 * @param {Function} options.read        Color/style accessor.
 * @param {Function} options.write       Color/style accessor.
 * @param {boolean}  options.pickSolid   A width typed with no style stored picks Solid (off in the Styles hub).
 * @return {Object} Descriptor.
 */
export const borderSetting = ( { prefix = '', label = __( 'Border', 'jumpblocks' ), keywords = '', themeColors, sides = true, when, read = plainRead, write = plainWrite, pickSolid = true } ) => {
	const n = borderNames( prefix );
	const keys = Object.keys( BORDER_SIDES );
	return {
		id: prefix ? `${ prefix }Border` : 'border',
		attributes: [ n.color, n.style, n.width, n.sides, ...keys.flatMap( ( k ) => [ 'Width', 'Color', 'Style' ].map( ( part ) => n.side( k, part ) ) ) ],
		library: true,
		label,
		keywords: `${ keywords } border stroke outline width thickness rule side style solid dashed dotted double none color`,
		responsive: true,
		// Only the widths are per screen size. Linked or Separate shows only its own colors and styles.
		everyScreen: ( attributes ) => ( isSeparate( attributes, prefix ) ? keys.flatMap( ( k ) => [ n.side( k, 'Color' ), n.side( k, 'Style' ) ] ) : [ n.color, n.style ] ),
		when,
		render: ( ctx ) => <BorderRow { ...{ ctx, prefix, n, keys, label, themeColors, sides, read, write, pickSolid } } />,
	};
};

/**
 * The border row.
 *
 * @param {Object}   props             Props.
 * @param {Object}   props.ctx         Row context.
 * @param {string}   props.prefix      Attribute prefix.
 * @param {Object}   props.n           Attribute names (`borderNames`).
 * @param {string[]} props.keys        Side keys.
 * @param {string}   props.label       Label.
 * @param {Object}   props.themeColors Our palette.
 * @param {boolean}  props.sides       Offer per-side.
 * @param {Function} props.read        Accessor.
 * @param {Function} props.write       Accessor.
 * @param {boolean}  props.pickSolid   Pick Solid for a width typed with no style stored.
 * @return {Element} The compound.
 */
function BorderRow( { ctx, prefix, n, keys, label, themeColors, sides, read, write, pickSolid } ) {
	const { site, theme } = useColorLists( themeColors );
	const { attributes, setAttributes, breakpoint } = ctx;
	const separate = isSeparate( attributes, prefix );
	const part = ( color, style, width ) => ( {
		color: colorToUi( read( attributes, color ) ),
		style: read( attributes, style ),
		width: widthNum( resolve( attributes[ width ], breakpoint ) ),
	} );
	const value = { linked: ! separate };
	if ( separate ) {
		keys.forEach( ( k ) => ( value[ k ] = part( n.side( k, 'Color' ), n.side( k, 'Style' ), n.side( k, 'Width' ) ) ) );
		// A side with no color of its own draws the linked one (borderSides.js): its tooltip names it.
		value.color = colorToUi( read( attributes, n.color ) );
	} else {
		Object.assign( value, part( n.color, n.style, n.width ) );
		if ( undefined === value.width ) {
			value.width = widthNum( resolve( attributes[ n.side( 'top', 'Width' ) ], breakpoint ) );
		}
	}
	const hex = ( c ) => ( String( c ).startsWith( 'color.' ) ? site.find( ( x ) => `color.${ x.slug }` === c )?.color ?? '' : c );
	const w = write( setAttributes, attributes );
	const writePart = ( was, now, names ) => {
		if ( was.color !== now.color ) {
			w( names.color, colorFromUi( read( attributes, names.color ), now.color ) );
		}
		if ( was.style !== now.style ) {
			w( names.style, now.style );
		}
		if ( was.width !== now.width ) {
			const current = attributes[ names.width ];
			setAttributes( { [ names.width ]: setAt( current, breakpoint, undefined === now.width ? undefined : setCustom( resolve( current, breakpoint ), `${ now.width }px` ) ) } );
			// A width with style left at Inherit drew nothing (border-style: none). Pick Solid, as core's
			// border control does, but only when no style is stored anywhere, so a state or side still
			// inherits a style chosen elsewhere (disco blk-10).
			if ( pickSolid && now.width > 0 && ! ( was.width > 0 ) && undefined === now.style && undefined === attributes[ names.style ] && undefined === attributes[ n.style ] ) {
				w( names.style, 'solid' );
			}
		}
	};
	return (
		<UI.Border
			label={ label }
			sides={ sides }
			value={ value }
			state={ ctx.state }
			onReset={ ctx.reset }
			siteColors={ site }
			themeColors={ theme }
			resolveColor={ hex }
			onChange={ ( next ) => {
				if ( next.linked === separate ) {
					// The switch: as before (ADR-108), copying linked values to unset sides.
					const patch = { [ n.sides ]: next.linked ? 'linked' : 'separate' };
					if ( ! next.linked ) {
						keys.forEach( ( k ) => [ [ 'Width', n.width ], [ 'Color', n.color ], [ 'Style', n.style ] ].forEach( ( [ p, from ] ) => {
							if ( undefined === attributes[ n.side( k, p ) ] && undefined !== attributes[ from ] ) {
								patch[ n.side( k, p ) ] = attributes[ from ];
							}
						} ) );
					} else if ( undefined === attributes[ n.width ] ) {
						patch[ n.width ] = attributes[ n.side( 'top', 'Width' ) ];
					}
					setAttributes( patch );
					return;
				}
				if ( next.linked ) {
					writePart( value, next, { color: n.color, style: n.style, width: n.width } );
				} else {
					keys.forEach( ( k ) => writePart( value[ k ] ?? {}, next[ k ] ?? {}, { color: n.side( k, 'Color' ), style: n.side( k, 'Style' ), width: n.side( k, 'Width' ) } ) );
				}
			} }
		/>
	);
}

/* ---------------------------------------------------------------- Shadow and text shadow */

/** Text shadow presets as the Nov 19 board names them (None · Soft · Strong · Glow). */
export const TEXT_SHADOW_PRESETS = [
	{ name: 'none', label: __( 'None', 'jumpblocks' ), x: '0', y: '0', blur: '0' },
	{ name: 'soft', label: __( 'Soft', 'jumpblocks' ), x: '0', y: '1px', blur: '2px' },
	{ name: 'strong', label: __( 'Strong', 'jumpblocks' ), x: '0', y: '2px', blur: '4px' },
	{ name: 'glow', label: __( 'Glow', 'jumpblocks' ), x: '0', y: '0', blur: '8px' },
];

/**
 * A shadow setting: the Shadow compound (grammar §4) over the block's stored parts. No preset is
 * stored, so a preset shows as chosen when the numbers match it; a preset writes its numbers; a
 * typed number is Custom. The None tile is the off switch: it clears `enabled` where the block has
 * one (Text+), and otherwise clears the parts, or zeroes them in a state other than Initial so
 * the state really has none rather than falling back to Initial's.
 *
 * @param {Object}   options             Options.
 * @param {string}   options.id          Descriptor id.
 * @param {string}   options.label       Label.
 * @param {Object}   options.names       `{ enabled?, color, x, y, blur, spread? }` → attribute.
 * @param {Array}    options.presets     Tiles, None first.
 * @param {boolean}  options.text        Text shadow (no Spread).
 * @param {Object}   options.themeColors Our palette.
 * @param {string}   options.scope       Interaction state the reads/writes are bound to, if any.
 * @param {boolean}  options.responsive  The numbers are per screen size.
 * @param {string}   options.seedColor   Written with a preset when no color is stored, for a block
 *                                       whose stylesheet paints an unset shadow color transparent.
 * @param {Function} options.read        Accessor.
 * @param {Function} options.write       Accessor.
 * @return {Object} Descriptor.
 */
export const shadowSetting = ( { id, label, names, presets, text = false, themeColors, scope, responsive = true, seedColor, read = plainRead, write = plainWrite } ) => ( {
	id,
	attributes: Object.values( names ),
	library: true,
	label,
	keywords: 'shadow glow drop depth offset blur spread elevation preset',
	responsive,
	// Only the numbers are per screen size. None shows nothing else.
	everyScreen: ( attributes, breakpoint ) =>
		shadowNumbers( { attributes, names, text, read, breakpoint } ).on ? [ names.enabled, names.preset, names.color ].filter( Boolean ) : [],
	render: ( ctx ) => <ShadowRow { ...{ ctx, label, names, presets, text, themeColors, scope, seedColor, read, write } } />,
} );

/**
 * Text shadow, as Text+ stores it (an `…Enabled` flag, color, and per-screen X, Y, Blur).
 *
 * @param {Object} options             Options.
 * @param {string} options.prefix      Attribute prefix.
 * @param {string} options.label       Label.
 * @param {Object} options.themeColors Our palette.
 * @return {Object} Descriptor.
 */
export const textShadowSetting = ( { prefix = 'textShadow', label = __( 'Text shadow', 'jumpblocks' ), themeColors } ) =>
	shadowSetting( {
		id: `${ prefix }Enabled`,
		label,
		text: true,
		presets: TEXT_SHADOW_PRESETS,
		themeColors,
		names: { enabled: `${ prefix }Enabled`, color: `${ prefix }Color`, x: `${ prefix }X`, y: `${ prefix }Y`, blur: `${ prefix }Blur` },
	} );

/**
 * A shadow's stored numbers at a screen size, and whether it draws there.
 *
 * @param {Object}   o            Options.
 * @param {Object}   o.attributes Block attributes.
 * @param {Object}   o.names      Part → attribute.
 * @param {boolean}  o.text       Text shadow (no Spread).
 * @param {Function} o.read       Accessor.
 * @param {string}   o.breakpoint Screen size.
 * @return {{parts: string[], numbers: Object, on: boolean}} The parts, their lengths, and whether it is on.
 */
function shadowNumbers( { attributes, names, text, read, breakpoint } ) {
	const parts = [ 'x', 'y', 'blur', ...( text ? [] : [ 'spread' ] ) ];
	const len = ( part ) => {
		const r = resolveValue( resolve( read( attributes, names[ part ] ), breakpoint ) );
		return r ? String( r.value ) : '0';
	};
	const numbers = Object.fromEntries( parts.map( ( p ) => [ p, len( p ) ] ) );
	const zero = parts.every( ( p ) => 0 === parseFloat( numbers[ p ] ) || Number.isNaN( parseFloat( numbers[ p ] ) ) );
	return { parts, numbers, on: names.enabled ? true === attributes[ names.enabled ] : ! zero };
}

/**
 * The shadow row.
 *
 * @param {Object}   props             Props.
 * @param {Object}   props.ctx         Row context.
 * @param {string}   props.label       Label.
 * @param {Object}   props.names       Part → attribute.
 * @param {Array}    props.presets     Presets.
 * @param {boolean}  props.text        Text shadow.
 * @param {Object}   props.themeColors Our palette.
 * @param {string}   props.scope       Interaction state, if any.
 * @param {string}   props.seedColor   Color written with a preset when none is stored.
 * @param {Function} props.read        Accessor.
 * @param {Function} props.write       Accessor.
 * @return {Element} The compound.
 */
function ShadowRow( { ctx, label, names, presets, text, themeColors, scope, seedColor, read, write } ) {
	const { site, theme } = useColorLists( themeColors );
	const { attributes, setAttributes, breakpoint } = ctx;
	const { parts, numbers, on } = shadowNumbers( { attributes, names, text, read, breakpoint } );
	const same = ( p ) => parts.every( ( k ) => parseFloat( p[ k ] ?? 0 ) === ( parseFloat( numbers[ k ] ) || 0 ) );
	// A stored preset name (Row) wins; otherwise a preset is recognized by its numbers.
	const named = names.preset ? presets.find( ( p ) => p.name === read( attributes, names.preset ) ) : null;
	const match = on ? named ?? presets.find( ( p ) => 'none' !== p.name && same( p ) ) : presets[ 0 ];
	const value = on ? { preset: match?.name, ...numbers, color: colorToUi( read( attributes, names.color ) ) } : {};
	const hex = ( c ) => ( String( c ).startsWith( 'color.' ) ? site.find( ( x ) => `color.${ x.slug }` === c )?.color ?? '' : c );
	const asLength = ( v ) => {
		if ( '' === v || undefined === v ) {
			return undefined;
		}
		if ( ! /^-?[\d.]+$/.test( String( v ) ) ) {
			return v;
		}
		return 0 === parseFloat( v ) ? '0' : `${ v }px`;
	};
	const w = write( setAttributes, attributes );
	const putPart = ( part, next ) => w( names[ part ], ctx.put( read( attributes, names[ part ] ), next ) );
	return (
		<UI.Shadow
			text={ text }
			label={ label }
			presets={ presets }
			value={ value }
			state={ ctx.state }
			onReset={ ctx.reset }
			siteColors={ site }
			themeColors={ theme }
			resolveColor={ hex }
			onChange={ ( next ) => {
				if ( next.color !== value.color ) {
					w( names.color, colorFromUi( read( attributes, names.color ), next.color ) );
					if ( names.enabled ) {
						setAttributes( { [ names.enabled ]: true } );
					}
					return;
				}
				if ( 'none' === next.preset ) {
					if ( names.enabled ) {
						setAttributes( { [ names.enabled ]: undefined } );
					} else {
						// Initial: no shadow is no value. Hover or Focus: zeroes, so the state has none.
						const off = scope && 'default' !== scope ? '0' : undefined;
						parts.forEach( ( p ) => putPart( p, off ) );
					}
					return;
				}
				const source = presets.find( ( p ) => p.name === next.preset ) ?? next;
				if ( names.preset ) {
					// The tile stays lit for a preset; a typed number makes it Custom.
					w( names.preset, presets.some( ( p ) => p.name === next.preset ) ? next.preset : undefined );
				}
				if ( seedColor && ! read( attributes, names.color ) ) {
					w( names.color, seedColor );
				}
				parts.forEach( ( p ) => {
					if ( parseFloat( source[ p ] ?? 0 ) !== ( parseFloat( numbers[ p ] ) || 0 ) || ! on ) {
						putPart( p, asLength( source[ p ] ?? '0' ) );
					}
				} );
				if ( names.enabled ) {
					setAttributes( { [ names.enabled ]: true } );
				}
			} }
		/>
	);
}

/* ---------------------------------------------------------------- menus and times */

/**
 * A pick-one dropdown (7+ options, or long names): stacked unless `inline`.
 *
 * @param {Object}   options             Options.
 * @param {string}   options.id          Attribute.
 * @param {string}   options.label       Label.
 * @param {string}   options.keywords    Search words.
 * @param {Array}    options.items       `{ value, label }`; '' or undefined value means unset.
 * @param {string}   options.placeholder Shown when unset (the default's name).
 * @param {boolean}  options.inline      Inline (≤120px fits the longest option).
 * @param {boolean}  options.responsive  Per screen size.
 * @param {Function} options.when        Show only when.
 * @param {Function} options.write       Accessor (`( setAttributes, attributes ) => ( name, value ) => void`).
 * @return {Object} Descriptor.
 */
export const dropdownSetting = ( { id, label, keywords = '', items, placeholder, inline = false, responsive = false, when, write = plainWrite } ) => ( {
	id,
	library: true,
	label,
	keywords,
	responsive,
	when,
	render: ( ctx ) => (
		<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset } layout={ inline ? 'inline' : 'stacked' }>
			<UI.Dropdown
				label={ label }
				state={ ctx.state }
				items={ items }
				value={ ctx.at( ctx.attributes[ id ] ) }
				placeholder={ placeholder }
				onChange={ ( next ) => write( ctx.setAttributes, ctx.attributes )( id, ctx.put( ctx.attributes[ id ], '' === next ? undefined : next ) ) }
			/>
		</UI.Row>
	),
} );

/**
 * A time, as the Duration control (BRIEF §2). `text` keeps an attribute that stores "600ms" as text
 * storing text (only the migrations BRIEF §2 lists change a stored form).
 *
 * @param {Object}   options              Options.
 * @param {string}   options.id           Attribute.
 * @param {string}   options.label        Label (no unit).
 * @param {string}   options.keywords     Search words.
 * @param {number}   options.defaultValue Default ms.
 * @param {boolean}  options.none         Offer None (0).
 * @param {boolean}  options.text         Stored as "Nms" text rather than a number.
 * @param {boolean}  options.seconds      The seconds steps (3, 5, 7, 10 s), still stored as ms.
 * @param {number}   options.max          Longest allowed, in ms.
 * @param {Function} options.when         Show only when.
 * @return {Object} Descriptor.
 */
export const durationSetting = ( { id, label, keywords = '', defaultValue = 300, none = false, text = false, seconds = false, max, when } ) => ( {
	id,
	library: true,
	label,
	keywords: `time speed ms ${ keywords }`,
	when,
	render: ( ctx ) => {
		// Stored text can be in seconds ("1.6s").
		const ms = UI.parseMs( ctx.attributes[ id ] );
		return (
			<UI.Duration
				label={ label }
				value={ ms ?? undefined }
				defaultValue={ defaultValue }
				none={ none }
				seconds={ seconds }
				max={ max }
				state={ ctx.state }
				onReset={ ctx.reset }
				onChange={ ( next ) => ctx.setAttributes( { [ id ]: text && undefined !== next ? `${ next }ms` : next } ) }
			/>
		);
	},
} );

/**
 * Easing: the inline dropdown under Duration. `items` maps the shared names onto the values this
 * attribute already stores (its sanitizer's list), so nothing stored changes.
 *
 * @param {Object}   options          Options.
 * @param {string}   options.id       Attribute.
 * @param {Array}    options.items    `{ value, label }` in the shared order.
 * @param {string}   options.keywords Search words.
 * @param {Function} options.when     Show only when.
 * @return {Object} Descriptor.
 */
export const easingSetting = ( { id, items, keywords = '', when } ) => ( {
	id,
	library: true,
	label: __( 'Easing', 'jumpblocks' ),
	keywords: `easing curve timing ${ keywords }`,
	when,
	render: ( ctx ) => (
		<UI.Easing items={ items } value={ ctx.attributes[ id ] } state={ ctx.state } onReset={ ctx.reset } onChange={ ( next ) => ctx.setAttributes( { [ id ]: next || undefined } ) } />
	),
} );

/**
 * A count: the Stepper, inline (grammar §6). Min, max and step come from the block.
 *
 * @param {Object}   options              Options.
 * @param {string}   options.id           Attribute.
 * @param {string}   options.label        Label.
 * @param {string}   options.keywords     Search words.
 * @param {number}   options.min          Minimum.
 * @param {number}   options.max          Maximum.
 * @param {number}   options.step         Step.
 * @param {number}   options.defaultValue What applies when unset.
 * @param {boolean}  options.responsive   Per screen size.
 * @param {Function} options.when         Show only when.
 * @param {Function} options.read         Accessor.
 * @param {Function} options.write        Accessor.
 * @return {Object} Descriptor.
 */
export const countSetting = ( { id, label, keywords = '', min, max, step, defaultValue, responsive = false, when, read = plainRead, write = plainWrite } ) => ( {
	id,
	library: true,
	label,
	keywords: `count number ${ keywords }`,
	responsive,
	when,
	render: ( ctx ) => {
		const stored = read( ctx.attributes, id );
		return (
			<UI.Count
				label={ label }
				value={ ctx.at( stored ) }
				defaultValue={ defaultValue }
				min={ min }
				max={ max }
				step={ step }
				state={ ctx.state }
				onReset={ ctx.reset }
				onChange={ ( next ) => write( ctx.setAttributes, ctx.attributes )( id, ctx.put( stored, next ) ) }
			/>
		);
	},
} );

/**
 * One border row, no sides: color · style · width, stored in three attributes (Table's lines, a
 * list's dividers). The Border compound with `sides={ false }`.
 *
 * @param {Object}   options             Options.
 * @param {string}   options.id          Descriptor id.
 * @param {string}   options.label       Label.
 * @param {Object}   options.names       `{ width, style, color }` → attribute.
 * @param {string}   options.keywords    Search words.
 * @param {Object}   options.themeColors Our palette.
 * @param {boolean}  options.responsive  The width is per screen size.
 * @param {Function} options.when        Show only when.
 * @param {Function} options.read        Accessor.
 * @param {Function} options.write       Accessor.
 * @return {Object} Descriptor.
 */
export const lineSetting = ( { id, label = __( 'Border', 'jumpblocks' ), names, keywords = '', themeColors, responsive = false, when, read = plainRead, write = plainWrite } ) => ( {
	id,
	attributes: [ names.width, names.style, names.color ].filter( Boolean ),
	library: true,
	label,
	keywords: `border line stroke width style color ${ keywords }`,
	responsive,
	when,
	render: ( ctx ) => <LineRow { ...{ ctx, label, names, themeColors, read, write } } />,
} );

/**
 * The single border row. Without `names.style` the block stores no style (always solid), so the
 * style dropdown is not offered.
 *
 * @param {Object}   props             Props.
 * @param {Object}   props.ctx         Row context.
 * @param {string}   props.label       Label.
 * @param {Object}   props.names       Part → attribute.
 * @param {Object}   props.themeColors Our palette.
 * @param {Function} props.read        Accessor.
 * @param {Function} props.write       Accessor.
 * @return {Element} The compound.
 */
function LineRow( { ctx, label, names, themeColors, read, write } ) {
	const { site, theme } = useColorLists( themeColors );
	const { attributes, setAttributes } = ctx;
	const px = asPx( ctx.at( read( attributes, names.width ) ) );
	const value = { linked: true, color: colorToUi( read( attributes, names.color ) ), style: names.style ? read( attributes, names.style ) : 'solid', width: undefined === px ? undefined : parseFloat( px ) };
	const hex = ( c ) => ( String( c ).startsWith( 'color.' ) ? site.find( ( x ) => `color.${ x.slug }` === c )?.color ?? '' : c );
	return (
		<UI.Border
			label={ label }
			sides={ false }
			styles={ Boolean( names.style ) }
			value={ value }
			state={ ctx.state }
			onReset={ ctx.reset }
			siteColors={ site }
			themeColors={ theme }
			resolveColor={ hex }
			onChange={ ( next ) => {
				// One attribute per write, so a state envelope (read/write accessors) nests each.
				let current = attributes;
				const put = ( name, v ) => {
					const set = ( patch ) => {
						current = { ...current, ...patch };
						setAttributes( patch );
					};
					write( set, current )( name, v );
				};
				if ( next.color !== value.color ) {
					put( names.color, colorFromUi( read( attributes, names.color ), next.color ) );
				}
				if ( names.style && next.style !== value.style ) {
					put( names.style, next.style );
				}
				if ( next.width !== value.width ) {
					put( names.width, ctx.put( read( attributes, names.width ), undefined === next.width ? undefined : `${ next.width }px` ) );
				}
			} }
		/>
	);
}

/**
 * Bind a Styles-tab descriptor to the appearance or interaction state being edited (ADR-023,
 * ADR-060): its row reads as set in this state, inherited from the default, or default, and its reset
 * clears only this state's value (on the default state, everything the row owns). Descriptors that
 * own no state-scoped attribute pass through.
 *
 * @param {Object}   descriptor Descriptor.
 * @param {string}   state      Active state.
 * @param {string[]} stateful   The block's state-scoped attribute names.
 * @return {Object} Descriptor.
 */
export const stateScoped = ( descriptor, state, stateful ) => {
	const ownsAll = descriptor.attributes ?? [ descriptor.id ];
	const owned = ownsAll.filter( ( name ) => stateful.includes( name ) );
	if ( ! descriptor.library || ! owned.length ) {
		return descriptor;
	}
	return {
		...descriptor,
		stateOf: ( attributes ) => {
			if ( owned.some( ( name ) => isSetAtState( attributes[ name ], state ) ) ) {
				return 'set';
			}
			return 'default' !== state && owned.some( ( name ) => isSetAtState( attributes[ name ], 'default' ) ) ? 'inherited' : 'default';
		},
		resetOf: ( attributes ) =>
			Object.fromEntries(
				ownsAll.map( ( name ) => {
					if ( stateful.includes( name ) ) {
						return [ name, setAtState( attributes[ name ], state, undefined ) ];
					}
					return [ name, 'default' === state ? undefined : attributes[ name ] ];
				} ),
			),
	};
};

/** "None" as a track option (icons over words, grammar §4). */
export const NONE = { value: 'none', label: __( 'None', 'jumpblocks' ), icon: 'dash' };

/**
 * A "set elsewhere" note (PHASE2-EXCEPTIONS §1, decision 1): one sentence and a link that selects
 * the block the setting lives on, an ancestor or a descendant of the selected block. Without it a
 * missing setting reads as a bug.
 *
 * @param {Object} props            Props.
 * @param {string} props.text       The sentence.
 * @param {string} props.block      Block name to select.
 * @param {string} props.link       Link text ("Select the Header").
 * @param {string} [props.clientId] The exact block to select, when the caller has already found it.
 * @return {Element} The note.
 */
export function ElsewhereNote( { text, block, link, clientId } ) {
	const target = useSelect(
		( select ) => {
			if ( clientId ) {
				return clientId;
			}
			const editor = select( 'core/block-editor' );
			const id = editor.getSelectedBlockClientId();
			if ( ! id ) {
				return null;
			}
			const up = editor.getBlockParentsByBlockName( id, block, true );
			if ( up.length ) {
				return up[ 0 ];
			}
			return editor.getClientIdsOfDescendants( [ id ] ).find( ( c ) => editor.getBlockName( c ) === block ) ?? null;
		},
		[ block, clientId ],
	);
	const { selectBlock } = useDispatch( 'core/block-editor' );
	return (
		<p className="jb-panel-hint">
			{ text }{ ' ' }
			{ target && (
				<button type="button" className="jb-ui-link" onClick={ () => selectBlock( target ) }>
					{ link }
				</button>
			) }
		</p>
	);
}

/**
 * The "set elsewhere" note as a descriptor.
 *
 * @param {Object}   options          Options.
 * @param {string}   options.id       Descriptor id.
 * @param {string}   options.text     The sentence.
 * @param {string}   options.block    Block name the link selects.
 * @param {string}   options.link     Link text.
 * @param {string}   options.keywords Search words.
 * @param {Function} options.when     Show only when.
 * @return {Object} Descriptor.
 */
export const elsewhereNote = ( { id, text, block, link, keywords = '', when } ) => ( {
	id,
	attributes: [],
	library: true,
	label: text,
	keywords,
	when,
	render: () => <ElsewhereNote text={ text } block={ block } link={ link } />,
} );
