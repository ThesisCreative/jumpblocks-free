/**
 * The type controls, shared by every block that has typography. ADR-023.
 *
 * ## Why this exists
 *
 * The Buttons direction says "port from Text+ — same controls, same order, same section names",
 * and then says the thing that matters: **they must be the same components, not copies.** Two
 * implementations of one control set is the failure mode, and this codebase has already paid for it
 * three times in other guises.
 *
 * The *field components* were always shared, from `@jumpblocks/controls`. What was not shared is the
 * **arrangement** — which controls, in what order, with which labels and search keywords. That is
 * what a designer actually learns, and it is what would have drifted.
 *
 * ## What is shared, and what is not
 *
 * Only the eight type controls. Text+'s typography section also holds `textColor`,
 * `backgroundColor` and the text-gradient toggle; those are text-specific and stay there. Pretending
 * the whole section is shared when a third of it is not would be a worse lie than two copies, because
 * it would invite the button to grow a text-gradient it has no use for.
 *
 * ## Why accessors rather than attribute names
 *
 * The Button+'s Styles tab is **state-scoped** — every value reads and writes through the active
 * interaction state. Text+ has no states. Rather than teach this module about either, it takes a
 * `read`/`write` pair and stays ignorant of both, which is what lets one arrangement serve a block
 * with a state axis and a block without one.
 *
 * Typography rarely varies by state, and it is deliberately **not** special-cased: one rule for the
 * whole Styles tab, because an exception is a thing to remember (ADR-023).
 */

import { __ } from '@wordpress/i18n';
import {
	formatUppercase,
	formatLowercase,
	formatCapitalize,
	formatItalic,
	formatUnderline,
	formatStrikethrough,
} from '@wordpress/icons';

import { useState } from '@wordpress/element';
import {
	UI,
	FontPicker,
	fluidClamp,
	isFluid,
	resetToToken,
	setCustom,
	tokenOrigin,
	useInstalledFonts,
	ToggleGroupControlOption,
	ToggleGroupControlOptionIcon,
} from '@jumpblocks/controls';

import { isOwn } from '../ui.js';

export const LETTER_CASES = [
	{ value: 'uppercase', label: __( 'Uppercase', 'jumpblocks' ), icon: formatUppercase },
	{ value: 'lowercase', label: __( 'Lowercase', 'jumpblocks' ), icon: formatLowercase },
	{ value: 'capitalize', label: __( 'Capitalize', 'jumpblocks' ), icon: formatCapitalize },
];

export const FONT_STYLES = [
	{ value: 'normal', label: __( 'Normal', 'jumpblocks' ), icon: null, text: 'A' },
	{ value: 'italic', label: __( 'Italic', 'jumpblocks' ), icon: formatItalic },
];

export const DECORATIONS = [
	{ value: 'none', label: __( 'None', 'jumpblocks' ), icon: null, text: '⊘' },
	{ value: 'underline', label: __( 'Underline', 'jumpblocks' ), icon: formatUnderline },
	{ value: 'line-through', label: __( 'Line through', 'jumpblocks' ), icon: formatStrikethrough },
];

/**
 * Render one segmented option, as an icon where a clear glyph exists and as text where it does not.
 *
 * @param {Object} option Option descriptor.
 * @return {Element} The option.
 */
export const segmentedOption = ( option ) =>
	option.icon ? (
		<ToggleGroupControlOptionIcon
			key={ option.value }
			value={ option.value }
			icon={ option.icon }
			label={ option.label }
		/>
	) : (
		<ToggleGroupControlOption
			key={ option.value }
			value={ option.value }
			label={ option.text ?? option.label }
			aria-label={ option.label }
		/>
	);

/**
 * Plain attribute access — what a block without a state axis wants.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} name       Attribute name.
 * @return {*} The value.
 */
const plainRead = ( attributes, name ) => attributes[ name ];

/**
 * Plain attribute writing.
 *
 * @param {Function} setAttributes Block attribute setter.
 * @return {Function} `( name, value ) => void`.
 */
const plainWrite = ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: value } );

/* ---------------------------------------------------------------- settings UI adapters */

/** The weights offered when the font is a role or unknown: what the old menu offered. */
const DEFAULT_WEIGHTS = [ '300', '400', '500', '600', '650', '700', '800' ];

/** Font family roles: library menu value ↔ stored token. */
const ROLE_TOKENS = { heading: 'font-family.heading', body: 'font-family.body', mono: 'font-family.mono' };

/**
 * The first family in a CSS stack, as a name ("'Space Grotesk', sans-serif" → "Space Grotesk").
 *
 * @param {string} stack Stack.
 * @return {string} Name.
 */
const firstFamily = ( stack ) => String( stack ).split( ',' )[ 0 ].trim().replace( /^['"]|['"]$/g, '' );

/**
 * Font family: stored value → the library menu's value, plus any item the menu needs to show a
 * stored value it would not otherwise list (the mono role; a stack from an uninstalled font).
 *
 * @param {string} stored Stored `font-family.*` token or CSS stack.
 * @param {Array}  fonts  Installed fonts.
 * @return {{value:string, extra:Array}} Menu value and extra items.
 */
export function fontFamilyToUi( stored, fonts ) {
	if ( ! stored || 'string' !== typeof stored ) {
		return { value: undefined, extra: [] };
	}
	const role = Object.keys( ROLE_TOKENS ).find( ( key ) => ROLE_TOKENS[ key ] === stored );
	if ( role ) {
		return { value: role, extra: 'mono' === role ? [ { value: 'mono', label: __( 'Mono font', 'jumpblocks' ) } ] : [] };
	}
	const font = fonts.find( ( f ) => f.stack === stored );
	if ( font ) {
		return { value: font.slug, extra: [] };
	}
	return { value: `stack:${ stored }`, extra: [ { value: `stack:${ stored }`, label: firstFamily( stored ), style: { fontFamily: stored } } ] };
}

/**
 * Font family: the library menu's value → what is stored (unchanged formats: a role token, or the
 * font's finished CSS stack, ADR-045).
 *
 * @param {string} value Menu value.
 * @param {Array}  fonts Installed fonts.
 * @return {string|undefined} Stored value.
 */
export function fontFamilyFromUi( value, fonts ) {
	if ( ! value || 'inherit' === value ) {
		return undefined;
	}
	if ( ROLE_TOKENS[ value ] ) {
		return ROLE_TOKENS[ value ];
	}
	if ( value.startsWith( 'stack:' ) ) {
		return value.slice( 6 );
	}
	return fonts.find( ( f ) => f.slug === value )?.stack;
}

/**
 * The weights a font has, from its faces ("400", or a variable "100 900" range), else the defaults.
 * A stored weight the list lacks is added, so the menu always shows what is set.
 *
 * @param {string} family Stored family.
 * @param {Array}  fonts  Installed fonts.
 * @param {string} stored Stored weight.
 * @return {string[]} Weights, ascending.
 */
export function weightsFor( family, fonts, stored ) {
	const font = fonts.find( ( f ) => f.stack === family );
	const out = new Set();
	( font?.weights?.length ? font.weights : DEFAULT_WEIGHTS ).forEach( ( w ) => {
		const [ lo, hi ] = String( w ).split( /\s+/ ).map( Number );
		if ( hi ) {
			for ( let n = Math.ceil( lo / 100 ) * 100; n <= hi; n += 100 ) {
				out.add( String( n ) );
			}
		} else if ( lo ) {
			out.add( String( lo ) );
		}
	} );
	if ( stored && 'inherit' !== stored ) {
		out.add( String( stored ) );
	}
	return [ ...out ].sort( ( a, b ) => Number( a ) - Number( b ) );
}

/**
 * Font size at one screen size → the library Size value: a step token, a custom length, or
 * nothing; fluid is reported separately.
 *
 * @param {*} value Stored value at this screen size.
 * @return {{step:(string|undefined), fluid:(Object|undefined)}} Parts.
 */
export function fontSizeToUi( value ) {
	if ( 'string' === typeof value ) {
		return { step: value, fluid: undefined };
	}
	if ( isFluid( value?.custom ) ) {
		return { step: value.token, fluid: value.custom };
	}
	if ( 'string' === typeof value?.custom ) {
		return { step: value.custom, fluid: undefined };
	}
	return { step: value?.token, fluid: undefined };
}

/**
 * The library Size's next value → the stored envelope at this screen size (Locked Decision 5: a
 * custom size keeps the token it came from).
 *
 * @param {*}      current Stored value at this screen size.
 * @param {string} next    Step token, custom length, or undefined.
 * @return {*} Stored value.
 */
export function fontSizeFromUi( current, next ) {
	if ( undefined === next ) {
		return 'string' === typeof current ? undefined : resetToToken( current );
	}
	return next.startsWith( 'font-size.' ) ? next : setCustom( current, next );
}

/**
 * Font size, the Fluid switch, and Min and Max when fluid (ADR-098 storage unchanged).
 *
 * @param {Object}   props          Props.
 * @param {*}        props.value    Stored value at this screen size.
 * @param {Function} props.onChange `( stored ) => void`.
 * @param {Function} props.onReset  Reset.
 * @param {string}   props.state    Row state.
 * @param {string}   props.label    Row label.
 * @param {boolean}  props.own      The size is set at this screen size and state (`isOwn()`).
 * @return {Element} Rows.
 */
export function FontSizeSetting( { value, onChange, onReset, state, own, label = __( 'Font size', 'jumpblocks' ) } ) {
	const { step, fluid } = fontSizeToUi( value );
	const [ fluidOn, setFluidOn ] = useState( Boolean( fluid ) );
	const [ draft, setDraft ] = useState( fluid ?? { min: '', max: '' } );
	const token = tokenOrigin( value ) ?? undefined;
	const split = ( length ) => {
		const m = /^(-?[\d.]+)(px|rem)?$/.exec( String( length ?? '' ) );
		return m ? { n: m[ 1 ], u: m[ 2 ] || 'px' } : { n: '', u: 'px' };
	};
	const writeFluid = ( patch ) => {
		const raw = { ...draft, ...patch };
		setDraft( raw );
		if ( fluidClamp( raw ) ) {
			onChange( token ? { token, custom: raw } : { custom: raw } );
		}
	};
	const end = ( key, endLabel ) => {
		const { n, u } = split( draft[ key ] );
		return (
			<UI.Row label={ endLabel } state={ state } layout="inline">
				<UI.UnitField
					label={ endLabel }
					state={ state }
					value={ n }
					unit={ u }
					units={ [ 'px', 'rem' ] }
					onChange={ ( next ) => writeFluid( { [ key ]: '' === next ? '' : `${ next }${ u }` } ) }
					onUnitChange={ ( nextUnit ) => n && writeFluid( { [ key ]: `${ n }${ nextUnit }` } ) }
				/>
			</UI.Row>
		);
	};
	return (
		<>
			{ ! fluidOn && (
				<UI.Size
					label={ label }
					steps={ UI.FONT_SIZE_STEPS }
					value={ step }
					defaultValue="font-size.medium"
					units={ [ 'px', 'rem', 'em' ] }
					state={ state }
					own={ own }
					onReset={ onReset }
					onChange={ ( next ) => onChange( fontSizeFromUi( value, next ) ) }
				/>
			) }
			<UI.Row label={ __( 'Fluid size', 'jumpblocks' ) } state={ fluid ? state : 'default' } layout="inline" onReset={ fluid ? onReset : undefined }>
				<UI.Switch
					label={ __( 'Fluid size', 'jumpblocks' ) }
					checked={ fluidOn }
					state={ fluid ? state : 'default' }
					onChange={ ( next ) => {
						setFluidOn( next );
						if ( ! next && fluid ) {
							onChange( token );
						}
					} }
				/>
			</UI.Row>
			{ fluidOn && end( 'min', __( 'Smallest', 'jumpblocks' ) ) }
			{ fluidOn && end( 'max', __( 'Largest', 'jumpblocks' ) ) }
		</>
	);
}

/**
 * Font family, as the library's shared setting, with the installed fonts.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.value    Stored family.
 * @param {Function} props.onChange `( stored ) => void`.
 * @param {Function} props.onReset  Reset.
 * @param {string}   props.state    Row state.
 * @return {Element} Row.
 */
function FontFamilySetting( { value, onChange, onReset, state } ) {
	const fonts = useInstalledFonts();
	const { value: shown, extra } = fontFamilyToUi( value, fonts );
	// "Add fonts" opens the Google Fonts catalog under the menu, as it does in the Styles hub
	// (Michael, QA 2026-12-04: the menu lists installed fonts only, with no way to find more).
	const [ adding, setAdding ] = useState( false );
	return (
		<UI.Row
			label={ __( 'Font family', 'jumpblocks' ) }
			state={ state }
			onReset={ onReset }
			trailing={
				<button type="button" className="jb-ui-link" aria-expanded={ adding } onClick={ () => setAdding( ! adding ) }>
					{ adding ? __( 'Done', 'jumpblocks' ) : __( 'Add fonts', 'jumpblocks' ) }
				</button>
			}
		>
			<UI.Dropdown
				label={ __( 'Font family', 'jumpblocks' ) }
				items={ [ ...UI.fontFamilyItems( fonts ).slice( 0, 3 ), ...extra, ...UI.fontFamilyItems( fonts ).slice( 3 ) ] }
				value={ shown }
				placeholder={ __( 'Inherit', 'jumpblocks' ) }
				state={ state }
				search
				searchLabel={ __( 'Search fonts', 'jumpblocks' ) }
				onChange={ ( next ) => onChange( fontFamilyFromUi( next, fonts ) ) }
			/>
			{ adding && (
				<div className="jb-hub-font-catalog">
					<FontPicker
						value={ value }
						label={ __( 'Find a font to add', 'jumpblocks' ) }
						onChange={ ( next ) => {
							if ( next?.stack ) {
								onChange( next.stack );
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
 * Font weight, by name, from the weights the chosen font has.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.value    Stored weight.
 * @param {string}   props.family   Stored family (its weights are offered).
 * @param {Function} props.onChange `( stored ) => void`.
 * @param {Function} props.onReset  Reset.
 * @param {string}   props.state    Row state.
 * @return {Element} Row.
 */
function FontWeightSetting( { value, family, onChange, onReset, state } ) {
	const fonts = useInstalledFonts();
	return (
		<UI.FontWeight
			value={ value ? String( value ) : undefined }
			weights={ weightsFor( family, fonts, value ) }
			state={ state }
			onReset={ onReset }
			onChange={ ( next ) => onChange( 'inherit' === next ? undefined : next ) }
		/>
	);
}

/**
 * Style: italic, underline, strikethrough as toggle buttons. Stores `fontStyle` and
 * `textDecoration` as before; underline and strikethrough stay one value, so choosing one drops
 * the other.
 *
 * @param {Object}   props            Props.
 * @param {string}   props.fontStyle  Stored font style.
 * @param {string}   props.decoration Stored decoration.
 * @param {Function} props.onChange   `( fontStyle, decoration ) => void`.
 * @param {Function} props.onReset    Reset.
 * @param {string}   props.state      Row state.
 * @return {Element} Row.
 */
function StyleSetting( { fontStyle, decoration, onChange, onReset, state } ) {
	const on = [ 'italic' === fontStyle && 'italic', [ 'underline', 'line-through' ].includes( decoration ) && decoration ].filter( Boolean );
	return (
		<UI.TextStyle
			value={ on }
			state={ state }
			onReset={ onReset }
			onChange={ ( next ) => {
				const added = next.find( ( v ) => ! on.includes( v ) );
				const italic = next.includes( 'italic' );
				let deco = next.includes( decoration ) ? decoration : undefined;
				if ( 'underline' === added || 'line-through' === added ) {
					deco = added;
				}
				onChange( italic ? 'italic' : undefined, deco );
			} }
		/>
	);
}

/**
 * The type controls, in the grammar's typography-set order (§6): Font family, Font size (+ Fluid),
 * Font weight, Line height, Letter spacing, Letter case, Style. Each is the library's shared
 * setting; stored attribute names and values are unchanged.
 *
 * @param {Object}   [options]            Options.
 * @param {Function} [options.read]       `( attributes, name ) => value`.
 * @param {Function} [options.write]      `( setAttributes, attributes ) => ( name, value ) => void`.
 * @param {string}   [options.prefix]     Attribute prefix (`highlight` → `highlightFontSize`); the
 *                                        rows, labels and order stay the shared set's.
 * @param {string[]} [options.only]       Unprefixed ids to include (a part that stores fewer).
 * @param {string}   [options.keywords]   Extra search words on every row.
 * @param {string[]} [options.responsive] Unprefixed ids stored per screen size besides font size
 *                                        (Highlight's letter spacing).
 * @return {Object[]} Control descriptors.
 */
export function typeControls( { read: readName = plainRead, write: writeName = plainWrite, prefix = '', only, keywords = '', responsive = [] } = {} ) {
	const named = ( name ) => ( prefix ? `${ prefix }${ name.charAt( 0 ).toUpperCase() }${ name.slice( 1 ) }` : name );
	const read = ( attributes, name ) => readName( attributes, named( name ) );
	const write = ( setAttributes, attributes ) => ( name, value ) => writeName( setAttributes, attributes )( named( name ), value );
	const own = ( ctx, name, perScreen = responsive.includes( name ) ) => isOwn( ctx, name, { responsive: perScreen, read, write } );
	const set = ( ctx, name, next ) => write( ctx.setAttributes, ctx.attributes )( name, next );
	const rows = [
		{
			id: 'fontFamily',
			library: true,
			label: __( 'Font family', 'jumpblocks' ),
			keywords: 'typeface font family',
			render: ( ctx ) => (
				<FontFamilySetting value={ ctx.at( read( ctx.attributes, 'fontFamily' ) ) } state={ ctx.state } onReset={ ctx.reset } onChange={ ( next ) => set( ctx, 'fontFamily', ctx.put( read( ctx.attributes, 'fontFamily' ), next ) ) } />
			),
		},
		{
			id: 'fontSize',
			library: true,
			label: __( 'Font size', 'jumpblocks' ),
			keywords: 'type scale big small size fluid',
			responsive: true,
			render: ( ctx ) => {
				const stored = read( ctx.attributes, 'fontSize' );
				return (
					<FontSizeSetting
						key={ ctx.breakpoint }
						value={ ctx.at( stored ) }
						own={ own( ctx, 'fontSize', true ) }
						state={ ctx.state }
						onReset={ ctx.reset }
						onChange={ ( next ) => set( ctx, 'fontSize', ctx.put( stored, next ) ) }
					/>
				);
			},
		},
		{
			id: 'fontWeight',
			library: true,
			label: __( 'Font weight', 'jumpblocks' ),
			keywords: 'bold light weight',
			render: ( ctx ) => (
				<FontWeightSetting
					value={ ctx.at( read( ctx.attributes, 'fontWeight' ) ) }
					family={ read( ctx.attributes, 'fontFamily' ) }
					state={ ctx.state }
					onReset={ ctx.reset }
					onChange={ ( next ) => set( ctx, 'fontWeight', ctx.put( read( ctx.attributes, 'fontWeight' ), next ) ) }
				/>
			),
		},
		{
			id: 'lineHeight',
			library: true,
			label: __( 'Line height', 'jumpblocks' ),
			keywords: 'leading space spacing',
			render: ( ctx ) => {
				const stored = read( ctx.attributes, 'lineHeight' );
				const shown = ctx.at( stored );
				return (
					<UI.LineHeight
						key={ ctx.breakpoint }
						value={ undefined === shown || null === shown ? undefined : String( shown ) }
						own={ own( ctx, 'lineHeight' ) }
						state={ ctx.state }
						onReset={ ctx.reset }
						// Stored as a number, as the old field stored it: a ratio, never a length.
						onChange={ ( next ) => set( ctx, 'lineHeight', ctx.put( stored, undefined === next || '' === next ? undefined : Number( next ) ) ) }
					/>
				);
			},
		},
		{
			id: 'letterSpacing',
			library: true,
			label: __( 'Letter spacing', 'jumpblocks' ),
			keywords: 'tracking kerning space spacing',
			render: ( ctx ) => {
				const stored = read( ctx.attributes, 'letterSpacing' );
				return <UI.LetterSpacing key={ ctx.breakpoint } own={ own( ctx, 'letterSpacing' ) } value={ ctx.at( stored ) } state={ ctx.state } onReset={ ctx.reset } onChange={ ( next ) => set( ctx, 'letterSpacing', ctx.put( stored, next ) ) } />;
			},
		},
		{
			id: 'textTransform',
			library: true,
			label: __( 'Letter case', 'jumpblocks' ),
			keywords: 'uppercase lowercase capitalize transform case',
			render: ( ctx ) => (
				<UI.LetterCase value={ ctx.at( read( ctx.attributes, 'textTransform' ) ) } state={ ctx.state } onReset={ ctx.reset } onChange={ ( next ) => set( ctx, 'textTransform', ctx.put( read( ctx.attributes, 'textTransform' ), next ) ) } />
			),
		},
		{
			id: 'fontStyle',
			attributes: [ 'fontStyle', 'textDecoration' ],
			library: true,
			label: __( 'Style', 'jumpblocks' ),
			keywords: 'italic oblique slant style underline strike line through decoration',
			render: ( ctx ) => (
				<StyleSetting
					fontStyle={ read( ctx.attributes, 'fontStyle' ) }
					decoration={ read( ctx.attributes, 'textDecoration' ) }
					state={ ctx.state }
					onReset={ ctx.reset }
					onChange={ ( fontStyle, decoration ) => {
						const w = write( ctx.setAttributes, ctx.attributes );
						w( 'fontStyle', fontStyle );
						w( 'textDecoration', decoration );
					} }
				/>
			),
		},
	];
	return rows
		.filter( ( row ) => ! only || only.includes( row.id ) )
		.map( ( row ) => ( {
			...row,
			id: named( row.id ),
			attributes: ( row.attributes ?? [ row.id ] ).map( named ),
			keywords: `${ row.keywords } ${ keywords }`.trim(),
			responsive: row.responsive || responsive.includes( row.id ),
		} ) );
}
