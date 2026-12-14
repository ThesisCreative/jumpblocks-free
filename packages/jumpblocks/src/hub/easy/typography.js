/**
 * Typography, easy editor (STYLES-PAGE-SPEC §4.3, ADR-109). Tabs: Scale · H1–H6 · Body · Mono.
 *
 * **Scale** is the optional heading-scale tool. Today's sizes stay until someone uses it: picking a
 * ratio or a body size writes sizes into H1–H6 and Body (fluid on phones when "Shrink headings" is
 * on). The two line-wrap switches are site-wide.
 *
 * **Each role:** Font (the hub's own font picker) · Size (the type scale's steps, or Custom px) ·
 * Weight · Line height · Letter spacing · Case · Color. Size, line height and letter spacing have
 * Steps | Custom.
 */

import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { HubSetting, hubDescriptor } from '../HubSetting.js';
import { TabStrip, EasyRow, EasyColorRow, PresetGroup, MeaningTag, Switch } from './parts.js';
import { has, shown, pxOf, phonePxOf } from './helpers.js';

const ROLES = [ 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'body', 'mono' ];
const ROLE_LABELS = { h1: 'H1', h2: 'H2', h3: 'H3', h4: 'H4', h5: 'H5', h6: 'H6', body: __( 'Body', 'jumpblocks' ), mono: __( 'Mono', 'jumpblocks' ) };

const SIZE_STEPS = [
	[ 'S', 'font-size.small' ],
	[ 'M', 'font-size.medium' ],
	[ 'L', 'font-size.large' ],
	[ 'XL', 'font-size.x-large' ],
	[ '2XL', 'font-size.xx-large' ],
	[ '3XL', 'font-size.xxx-large' ],
];
const WEIGHTS = [
	[ __( 'Regular', 'jumpblocks' ), '400' ],
	[ __( 'Med', 'jumpblocks' ), '500' ],
	[ __( 'Semi', 'jumpblocks' ), '600' ],
	[ __( 'Bold', 'jumpblocks' ), '700' ],
	[ __( 'Black', 'jumpblocks' ), '800' ],
];
const LINE_HEIGHTS = [
	[ __( 'Tight', 'jumpblocks' ), 1.1 ],
	[ __( 'Snug', 'jumpblocks' ), 1.3 ],
	[ __( 'Normal', 'jumpblocks' ), 1.5 ],
	[ __( 'Relaxed', 'jumpblocks' ), 1.6 ],
	[ __( 'Loose', 'jumpblocks' ), 1.8 ],
];
const SPACINGS = [
	[ __( 'Tight', 'jumpblocks' ), '-0.02em', '−2%' ],
	[ __( 'None', 'jumpblocks' ), '0em', '0' ],
	[ __( 'Wide', 'jumpblocks' ), '0.05em', '5%' ],
	[ __( 'Wider', 'jumpblocks' ), '0.12em', '12%' ],
];
const CASES = [
	[ 'Aa', 'none' ],
	[ 'AB', 'uppercase' ],
	[ 'ab', 'lowercase' ],
	[ 'Ab', 'capitalize' ],
];
const RATIOS = [
	[ __( 'Gentle', 'jumpblocks' ), 1.2 ],
	[ __( 'Balanced', 'jumpblocks' ), 1.25 ],
	[ __( 'Bold', 'jumpblocks' ), 1.3 ],
	[ __( 'Dramatic', 'jumpblocks' ), 1.333 ],
];
const BASES = [
	[ __( 'Small', 'jumpblocks' ), 16 ],
	[ __( 'Normal', 'jumpblocks' ), 17 ],
	[ __( 'Large', 'jumpblocks' ), 18 ],
	[ 'XL', 20 ],
];

/** The heading scale: Body = base, H5 = base × r, … H1 = base × r⁵; H6 = base × 0.8. */
const POWERS = { h1: 5, h2: 4, h3: 3, h4: 2, h5: 1 };
const scaled = ( role, base, ratio ) => {
	if ( POWERS[ role ] ) {
		return Math.round( base * Math.pow( ratio, POWERS[ role ] ) );
	}
	return 'h6' === role ? Math.round( base * 0.8 ) : base;
};
/**
 * On a phone a scaled heading shrinks to about 0.68×, never below 24px.
 *
 * @param {number} px Desktop size.
 * @return {number} Phone size.
 */
const phoneOf = ( px ) => ( px <= 24 ? px : Math.max( 24, Math.round( px * 0.68 ) ) );

/**
 * A numeric field with a slider, for Custom.
 *
 * @param {Object}   props          Component props.
 * @param {string}   props.label    Accessible name.
 * @param {number}   props.value    Value.
 * @param {string}   props.unit     Unit shown.
 * @param {number}   props.min      Slider minimum.
 * @param {number}   props.max      Slider maximum.
 * @param {number}   props.step     Step.
 * @param {Function} props.onChange Receives a number.
 * @return {Element} The field.
 */
export function NumberSlider( { label, value, unit, min, max, step, onChange } ) {
	// The library's number field with its unit inside (grammar §4: Custom is a number + unit).
	return (
		<UI.UnitField
			type="number"
			label={ label }
			state="set"
			value={ Number.isFinite( value ) ? value : '' }
			unit={ unit }
			units={ [] }
			min={ min }
			max={ max }
			step={ step }
			onChange={ ( text ) => {
				const next = parseFloat( text );
				if ( Number.isFinite( next ) ) {
					onChange( next );
				}
			} }
		/>
	);
}

/** Highlight+'s site style: the four fields under the Highlight tab. */
const HIGHLIGHT_KEYS = [ 'highlightColor', 'highlightBackground', 'highlightFontWeight', 'highlightTextTransform' ];

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.section       The registry section.
 * @param {Function} props.getField      `( key, scope ) => value`.
 * @param {Function} props.setField      `( key, value, scope ) => void`.
 * @param {Object}   props.palette       Live palette.
 * @param {string}   props.units         `px` or `rem`.
 * @param {string}   [props.focusKey]    Row (role) opened from the canvas.
 * @param {Function} props.onFocusField  Told which row has focus.
 * @param {Function} props.onPreset      Told which role is selected, for the specimen.
 * @param {Object}   [props.viewScope]   `{ preset }` the other view was on.
 * @param {Function} [props.onViewScope] Told the role selected.
 * @return {Element} The editor.
 */
export function TypographyEasy( { section, getField, setField, palette, units, focusKey, onFocusField, onPreset, viewScope, onViewScope } ) {
	// Opens on the role "Show all" was on, and reports its own so "Show all" opens there too.
	const [ tab, setTabState ] = useState( () => {
		if ( ROLES.includes( focusKey ) ) {
			return focusKey;
		}
		return ROLES.includes( viewScope?.preset ) ? viewScope.preset : 'scale';
	} );
	useEffect( () => {
		onViewScope?.( { preset: 'scale' === tab ? null : tab } );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ tab ] );
	const [ custom, setCustom ] = useState( {} );
	// A click on the canvas opens the right tab.
	useEffect( () => {
		if ( ROLES.includes( focusKey ) || 'scale' === focusKey ) {
			setTabState( focusKey );
		}
	}, [ focusKey ] );
	const setTab = ( next ) => {
		setTabState( next );
		onPreset?.( [ 'scale', 'highlight' ].includes( next ) ? null : next );
	};

	const roleSet = ( role ) =>
		section.fields.some( ( field ) => 'type' === field.group && has( getField( field.key, { preset: role } ) ) );
	const tabs = [
		{ id: 'scale', label: __( 'Scale', 'jumpblocks' ), dot: [ 'scaleRatio', 'scaleBase', 'scaleShrink', 'balanceHeadings', 'prettyParagraphs' ].some( ( key ) => has( getField( key ) ) ) },
		...ROLES.map( ( role ) => ( { id: role, label: ROLE_LABELS[ role ], dot: roleSet( role ) } ) ),
		{ id: 'highlight', label: __( 'Highlight+', 'jumpblocks' ), dot: HIGHLIGHT_KEYS.some( ( key ) => has( getField( key ) ) ) },
	];

	const field = ( key ) => section.fields.find( ( entry ) => entry.key === key );

	if ( 'scale' === tab ) {
		const ratio = getField( 'scaleRatio' ) ?? 1.25;
		const base = getField( 'scaleBase' ) ?? 18;
		const shrink = false !== getField( 'scaleShrink' );

		// The tool writes sizes: every role at once, so the whole scale moves together.
		const apply = ( nextRatio, nextBase, nextShrink ) => {
			setField( 'scaleRatio', nextRatio );
			setField( 'scaleBase', nextBase );
			[ 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'body' ].forEach( ( role ) => {
				const px = scaled( role, nextBase, nextRatio );
				const phone = phoneOf( px );
				setField( 'fontSize', nextShrink && phone < px ? { min: `${ phone }px`, max: `${ px }px` } : `${ px }px`, { preset: role } );
			} );
		};

		return (
			<div className="jb-easy">
				<TabStrip tabs={ tabs } value={ tab } onChange={ setTab } dense />
				<EasyRow label={ __( 'Heading scale', 'jumpblocks' ) } isSet={ has( getField( 'scaleRatio' ) ) } onReset={ () => setField( 'scaleRatio', undefined ) } editKey="typography:scale" flash={ 'scale' === focusKey } onFocus={ () => onFocusField( 'scale' ) }>
					<PresetGroup label={ __( 'Heading scale', 'jumpblocks' ) } value={ ! has( getField( 'scaleRatio' ) ) ? null : ratio } onChange={ ( next ) => apply( next, base, shrink ) } options={ RATIOS.map( ( [ name, value ] ) => ( { name, value, sub: String( value ) } ) ) } />
					<MeaningTag>
						{ ! has( getField( 'scaleRatio' ) )
							? __( 'Optional: picking a scale sets H1–H6 and Body sizes from it.', 'jumpblocks' )
							: sprintf( /* translators: 1: H1 size, 2: body size. */ __( 'H1 is %1$s px · Body %2$s px', 'jumpblocks' ), scaled( 'h1', base, ratio ), base ) }
					</MeaningTag>
				</EasyRow>
				<EasyRow label={ __( 'Body size', 'jumpblocks' ) } isSet={ has( getField( 'scaleBase' ) ) } onReset={ () => setField( 'scaleBase', undefined ) }>
					<PresetGroup label={ __( 'Body size', 'jumpblocks' ) } value={ ! has( getField( 'scaleBase' ) ) ? null : base } onChange={ ( next ) => apply( ratio, next, shrink ) } options={ BASES.map( ( [ name, value ] ) => ( { name, value, sub: shown( value, units ) } ) ) } />
				</EasyRow>
				<EasyRow label={ __( 'Shrink headings on small screens', 'jumpblocks' ) } isSet={ has( getField( 'scaleShrink' ) ) } onReset={ () => setField( 'scaleShrink', undefined ) } control={ <Switch label={ __( 'Shrink headings on small screens', 'jumpblocks' ) } checked={ shrink } onChange={ ( next ) => {
					setField( 'scaleShrink', next ); if ( has( getField( 'scaleRatio' ) ) ) {
						apply( ratio, base, next );
					}
				} } /> }>
					<MeaningTag>
						{ shrink
							? sprintf( /* translators: %s: H1 size on a phone. */ __( 'On a phone, H1 is %s px', 'jumpblocks' ), phoneOf( scaled( 'h1', base, ratio ) ) )
							: __( 'Headings stay the same size everywhere', 'jumpblocks' ) }
					</MeaningTag>
				</EasyRow>
				<EasyRow label={ __( 'Balance heading lines', 'jumpblocks' ) } isSet={ has( getField( 'balanceHeadings' ) ) } onReset={ () => setField( 'balanceHeadings', undefined ) } control={ <Switch label={ __( 'Balance heading lines', 'jumpblocks' ) } checked={ true === getField( 'balanceHeadings' ) } onChange={ ( next ) => setField( 'balanceHeadings', next ) } /> }>
					<MeaningTag>{ __( 'Wrapped headings get even line lengths', 'jumpblocks' ) }</MeaningTag>
				</EasyRow>
				<EasyRow label={ __( 'No lonely last words', 'jumpblocks' ) } isSet={ has( getField( 'prettyParagraphs' ) ) } onReset={ () => setField( 'prettyParagraphs', undefined ) } control={ <Switch label={ __( 'No lonely last words', 'jumpblocks' ) } checked={ true === getField( 'prettyParagraphs' ) } onChange={ ( next ) => setField( 'prettyParagraphs', next ) } /> }>
					<MeaningTag>{ __( 'Paragraphs avoid a single word on the last line', 'jumpblocks' ) }</MeaningTag>
				</EasyRow>
			</div>
		);
	}

	/*
	 * Highlight+'s one site style (Michael, 2026-11-20): what a highlight looks like when it sets
	 * none of these itself. One set, not one per role.
	 */
	if ( 'highlight' === tab ) {
		const plain = ( key ) => ( {
			isSet: has( getField( key ) ),
			onReset: () => setField( key, undefined ),
		} );
		return (
			<div className="jb-easy">
				<TabStrip tabs={ tabs } value={ tab } onChange={ setTab } dense />
				<EasyColorRow { ...plain( 'highlightColor' ) } label={ __( 'Text color', 'jumpblocks' ) } value={ getField( 'highlightColor' ) } palette={ palette } onChange={ ( next ) => setField( 'highlightColor', next ?? undefined ) } />
				<EasyColorRow { ...plain( 'highlightBackground' ) } label={ __( 'Background', 'jumpblocks' ) } value={ getField( 'highlightBackground' ) } palette={ palette } onChange={ ( next ) => setField( 'highlightBackground', next ?? undefined ) } />
				<EasyRow label={ __( 'Weight', 'jumpblocks' ) } { ...plain( 'highlightFontWeight' ) }>
					<PresetGroup label={ __( 'Weight', 'jumpblocks' ) } value={ getField( 'highlightFontWeight' ) ?? null } onChange={ ( next ) => setField( 'highlightFontWeight', next ) } options={ [ [ __( 'Regular', 'jumpblocks' ), '400' ], [ __( 'Semibold', 'jumpblocks' ), '600' ], [ __( 'Bold', 'jumpblocks' ), '700' ], [ __( 'Heavy', 'jumpblocks' ), '800' ] ].map( ( [ name, value ] ) => ( { name, value, sub: value } ) ) } />
				</EasyRow>
				<EasyRow label={ __( 'Letter case', 'jumpblocks' ) } { ...plain( 'highlightTextTransform' ) }>
					<PresetGroup label={ __( 'Letter case', 'jumpblocks' ) } value={ getField( 'highlightTextTransform' ) ?? null } onChange={ ( next ) => setField( 'highlightTextTransform', next ) } options={ [ [ 'Aa', 'none' ], [ 'AB', 'uppercase' ], [ 'ab', 'lowercase' ], [ 'Ab', 'capitalize' ] ].map( ( [ name, value ] ) => ( { name, value } ) ) } />
				</EasyRow>
				<p className="jb-easy-note jb-easy-row">{ __( 'Highlights that set their own colors or type keep them. The highlight gradient is under Gradients › Highlight+.', 'jumpblocks' ) }</p>
			</div>
		);
	}

	const scope = { preset: tab };
	const get = ( key ) => getField( key, scope );
	const set = ( key, value ) => setField( key, value, scope );
	const row = ( key, label ) => ( {
		label,
		isSet: has( get( key ) ),
		onReset: () => set( key, undefined ),
		editKey: `typography:${ tab }`,
		onFocus: () => onFocusField( tab ),
		flash: focusKey === tab,
	} );
	const modeOf = ( key, isPreset ) => {
		const value = get( key );
		const isCustom = custom[ key ] ?? ( has( value ) && ! isPreset( value ) );
		return {
			isCustom,
			track: {
				value: isCustom ? 'custom' : 'steps',
				onChange: ( next ) => setCustom( { ...custom, [ key ]: 'custom' === next } ),
			},
		};
	};

	const size = get( 'fontSize' );
	const sizeMode = modeOf( 'fontSize', ( value ) => 'string' === typeof value && value.startsWith( 'font-size.' ) );
	const sizePx = pxOf( size, 'font-size' ) ?? ( size?.max ? pxOf( size.max, 'font-size' ) : null );
	const phonePx = phonePxOf( size, 'font-size' );

	let sizeTag = __( 'Following the theme', 'jumpblocks' );
	if ( sizeMode.isCustom ) {
		sizeTag = __( 'Custom value · won’t follow changes to the scale', 'jumpblocks' );
	} else if ( has( size ) ) {
		/* translators: %s: size on a phone. */
		sizeTag = sprintf( __( 'On a phone: %s px', 'jumpblocks' ), phonePx ?? '—' );
	}

	const lh = get( 'lineHeight' );
	const lhMode = modeOf( 'lineHeight', ( value ) => LINE_HEIGHTS.some( ( [ , step ] ) => step === Number( value ) ) );
	const ls = get( 'letterSpacing' );
	const lsMode = modeOf( 'letterSpacing', ( value ) => SPACINGS.some( ( [ , step ] ) => step === value ) );

	return (
		<div className="jb-easy">
			<TabStrip tabs={ tabs } value={ tab } onChange={ setTab } dense />

			<div className="jb-easy-row jb-ui" data-row={ `typography:${ tab }` }>
				<HubSetting
					descriptor={ hubDescriptor( { ...field( 'fontFamily' ), label: __( 'Font', 'jumpblocks' ) }, palette, section ) }
					values={ { fontFamily: get( 'fontFamily' ) ?? null } }
					state={ has( get( 'fontFamily' ) ) ? 'set' : 'default' }
					onReset={ () => set( 'fontFamily', undefined ) }
					onChange={ ( key, next ) => set( key, next ) }
				/>
			</div>

			<EasyRow { ...row( 'fontSize', __( 'Size', 'jumpblocks' ) ) } mode={ sizeMode.track }>
				{ sizeMode.isCustom ? (
					<NumberSlider label={ __( 'Size', 'jumpblocks' ) } value={ sizePx } unit="px" min={ 10 } max={ 120 } step={ 1 } onChange={ ( next ) => set( 'fontSize', `${ next }px` ) } />
				) : (
					<PresetGroup label={ __( 'Size', 'jumpblocks' ) } value={ size } onChange={ ( next ) => set( 'fontSize', next ) } options={ SIZE_STEPS.map( ( [ name, value ] ) => ( { name, value, sub: shown( pxOf( value, 'font-size' ), units ) } ) ) } />
				) }
				<MeaningTag tone={ sizeMode.isCustom ? 'warn' : 'info' }>{ sizeTag }</MeaningTag>
			</EasyRow>

			<EasyRow { ...row( 'fontWeight', __( 'Weight', 'jumpblocks' ) ) }>
				<PresetGroup label={ __( 'Weight', 'jumpblocks' ) } value={ get( 'fontWeight' ) } onChange={ ( next ) => set( 'fontWeight', next ) } options={ WEIGHTS.map( ( [ name, value ] ) => ( { name, value, sub: value } ) ) } />
			</EasyRow>

			<EasyRow { ...row( 'lineHeight', __( 'Line height', 'jumpblocks' ) ) } mode={ lhMode.track }>
				{ lhMode.isCustom ? (
					<NumberSlider label={ __( 'Line height', 'jumpblocks' ) } value={ Number( lh ) } unit="×" min={ 0.8 } max={ 2.4 } step={ 0.05 } onChange={ ( next ) => set( 'lineHeight', next ) } />
				) : (
					<PresetGroup label={ __( 'Line height', 'jumpblocks' ) } value={ undefined === lh ? null : Number( lh ) } onChange={ ( next ) => set( 'lineHeight', next ) } options={ LINE_HEIGHTS.map( ( [ name, value ] ) => ( { name, value, sub: String( value ) } ) ) } />
				) }
			</EasyRow>

			<EasyRow { ...row( 'letterSpacing', __( 'Letter spacing', 'jumpblocks' ) ) } mode={ lsMode.track }>
				{ lsMode.isCustom ? (
					<NumberSlider label={ __( 'Letter spacing', 'jumpblocks' ) } value={ parseFloat( ls ) } unit="em" min={ -0.1 } max={ 0.3 } step={ 0.005 } onChange={ ( next ) => set( 'letterSpacing', `${ next }em` ) } />
				) : (
					<PresetGroup label={ __( 'Letter spacing', 'jumpblocks' ) } value={ ls } onChange={ ( next ) => set( 'letterSpacing', next ) } options={ SPACINGS.map( ( [ name, value, sub ] ) => ( { name, value, sub } ) ) } />
				) }
			</EasyRow>

			<EasyRow { ...row( 'textTransform', __( 'Letter case', 'jumpblocks' ) ) }>
				<PresetGroup label={ __( 'Letter case', 'jumpblocks' ) } value={ get( 'textTransform' ) } onChange={ ( next ) => set( 'textTransform', next ) } options={ CASES.map( ( [ name, value ] ) => ( { name, value } ) ) } />
			</EasyRow>

			<EasyColorRow { ...row( 'textColor', __( 'Color', 'jumpblocks' ) ) } value={ get( 'textColor' ) } palette={ palette } onChange={ ( next ) => set( 'textColor', next ) } />
		</div>
	);
}
