/**
 * Shared settings (Settings UI grammar §6): one definition each, every block. A block lists a
 * shared setting by name and gets the same control, layout, options and order everywhere; it passes
 * only what genuinely differs (min and max, which states apply).
 *
 * Steps keep the stored values blocks already write, so nothing a block saves changes (Michael,
 * 2026-11-19): spacing steps are ADR-103's `spacing.<slug>` with its px labels; font sizes are the
 * type scale's `font-size.<slug>`; line height and letter spacing steps are fixed values stored as
 * the plain value they stand for, so a stored value that matches a step shows as that step and
 * anything else shows as Custom.
 */

import { __ } from '@wordpress/i18n';
import { dispatch } from '@wordpress/data';
import { useState } from '@wordpress/element';

import { measureStepPx } from '../components/BoxSpacingControl.js';
import { convertForMode } from '../schema/modes.js';
import { resolveValue } from '../schema/values.js';
import { SCALES, tokenValues } from '../schema/tokens.js';
import { Row } from './structure.js';
import { ColorChip, Dropdown, ModeTracks, Stepper, Switch, ToggleButtons, Track, UnitField, valueTypeTrack } from './inputs.js';
import { StepSlider, fontFamilyItems, fontWeightItems } from './popovers.js';
import { BackgroundType, Border, Box, Duration, Shadow } from './compounds.js';

/* ---------------------------------------------------------------- the scales */

/** ADR-103 spacing: none, then nine fixed steps on a 4px grid, labeled in px. */
const SPACING_PX = { none: 0, xxxs: 4, xxs: 8, xs: 16, s: 24, m: 32, l: 48, xl: 64, xxl: 96, xxxl: 128 };
export const SPACING_STEPS = SCALES.spacing.map( ( slug ) => ( { value: `spacing.${ slug }`, label: String( SPACING_PX[ slug ] ), px: SPACING_PX[ slug ] } ) );

/** The type scale's six sizes, S through 3XL. */
const SIZE_LABELS = { small: 'S', medium: 'M', large: 'L', 'x-large': 'XL', 'xx-large': '2XL', 'xxx-large': '3XL' };
export const FONT_SIZE_STEPS = SCALES[ 'font-size' ].map( ( slug ) => ( { value: `font-size.${ slug }`, label: SIZE_LABELS[ slug ] } ) );

/** Line height: fixed names, plain values (grammar §6, decided Nov 19). */
export const LINE_HEIGHT_STEPS = [
	{ value: '1.1', label: __( 'Tight', 'jumpblocks' ) },
	{ value: '1.25', label: __( 'Snug', 'jumpblocks' ) },
	{ value: '1.5', label: __( 'Normal', 'jumpblocks' ) },
	{ value: '1.75', label: __( 'Relaxed', 'jumpblocks' ) },
];

/** Letter spacing: fixed names, plain em values. */
export const LETTER_SPACING_STEPS = [
	{ value: '-0.05em', label: __( 'Tighter', 'jumpblocks' ) },
	{ value: '-0.025em', label: __( 'Tight', 'jumpblocks' ) },
	{ value: '0em', label: __( 'Normal', 'jumpblocks' ) },
	{ value: '0.025em', label: __( 'Wide', 'jumpblocks' ) },
	{ value: '0.05em', label: __( 'Wider', 'jumpblocks' ) },
];

/** Radius: the corner scale (default follows Shape). */
const RADIUS_PX = { none: 0, small: 4, medium: 8, large: 16, 'x-large': 24, full: 9999 };
export const RADIUS_STEPS = SCALES.radius.map( ( slug ) => ( { value: `radius.${ slug }`, label: 'full' === slug ? __( 'Full', 'jumpblocks' ) : String( RADIUS_PX[ slug ] ), px: RADIUS_PX[ slug ] } ) );

/* ---------------------------------------------------------------- Size: preset steps + Steps · Custom */

/**
 * Split a CSS length into number and unit.
 *
 * @param {string} v Length.
 * @return {{n:string,u:string}} Parts.
 */
const splitLength = ( v ) => {
	const m = /^(-?[\d.]+)([a-z%]*)$/i.exec( String( v ?? '' ) );
	return m ? { n: m[ 1 ], u: m[ 2 ] } : { n: '', u: '' };
};

/**
 * What a step measures, as a number and unit for the Custom field, so switching Steps → Custom
 * starts from the step that was chosen rather than from an empty field. A plain step ("1.75",
 * "0.05em", "24px") is itself; a token step reads the site's value for it (Styles may have changed
 * it), rem as px. A fluid step (`clamp()`) gives its largest size, which is what a desktop shows.
 *
 * @param {Object} step The step.
 * @return {{n:string,u:string}|null} The equivalent, or null when it has no single measure.
 */
export function stepMeasure( step ) {
	if ( ! step ) {
		return null;
	}
	const own = splitLength( step.value );
	if ( '' !== own.n ) {
		return own;
	}
	if ( undefined !== step.px ) {
		return { n: String( step.px ), u: 'px' };
	}
	let raw = String( tokenValues()[ step.value ] ?? '' ).trim();
	const fluid = /^clamp\(.*,\s*([\d.]+(?:rem|px))\s*\)$/.exec( raw );
	if ( fluid ) {
		raw = fluid[ 1 ];
	}
	const rem = /^([\d.]+)rem$/.exec( raw );
	if ( rem ) {
		return { n: String( Math.round( parseFloat( rem[ 1 ] ) * 16 ) ), u: 'px' };
	}
	const parts = splitLength( raw );
	return '' === parts.n ? null : parts;
}

/**
 * Make one change its own undo step. The editor merges updates to the same attribute, so without
 * this a switch joins the typing before or after it.
 *
 * @param {Function} change Makes the change.
 */
export function asUndoStep( change ) {
	const mark = () => dispatch( 'core/block-editor' )?.__unstableMarkLastChangeAsPersistent?.();
	mark();
	change();
	mark();
}

/**
 * The Custom field's placeholder for an unset value: the default step as the number it measures
 * ("16"), not its step label ("M"), which read as a value typed into the field (QA 2026-12-04).
 *
 * @param {Array}  steps        `{ value, label }`.
 * @param {string} defaultValue Default step.
 * @param {string} unit         The field's unit.
 * @return {string|undefined} Placeholder.
 */
function defaultPlaceholder( steps, defaultValue, unit ) {
	const step = steps.find( ( s ) => s.value === defaultValue );
	const measure = stepMeasure( step );
	return measure && ( measure.u === unit || ( '' === unit && '' === measure.u ) ) ? measure.n : step?.label;
}

/**
 * Size: a length (or unitless number) on a scale. Preset steps on a track, with Steps · Custom on
 * the label row; Custom is a number with its unit inside the field. A stored value that is not a
 * step opens in Custom. Switching converts a value set here (UI-RULES §1); an unset or inherited
 * value, or one that can't be converted, stays as it is.
 *
 * @param {Object}   props              Props.
 * @param {string}   props.label        Setting label.
 * @param {Array}    props.steps        `{ value, label }`.
 * @param {string}   props.value        Stored value.
 * @param {Function} props.onChange     `( value ) => void`.
 * @param {Function} props.onReset      Reset.
 * @param {string}   props.defaultValue Default step (outlined when unset).
 * @param {string[]} props.units        Custom units; `['']` for unitless.
 * @param {string}   props.state        Source state.
 * @param {string}   props.mode         Forced mode (specimen page).
 * @param {*}        props.focusValue   Forced focus on a step.
 * @param {boolean}  props.own          The value is set at this screen size and state (the row's
 *                                      state can't say: it also counts a value set on Desktop only).
 * @return {Element} The setting.
 */
export function Size( { label, steps, value, onChange, onReset, defaultValue, units = [ 'px', 'rem', 'em' ], state = 'default', mode: forcedMode, focusValue, own = 'set' === state } ) {
	const isStep = undefined === value || steps.some( ( s ) => s.value === value );
	const [ mode, setMode ] = useState( isStep ? 'steps' : 'custom' );
	const shown = forcedMode ?? ( isStep ? mode : 'custom' );
	const unitless = 1 === units.length && '' === units[ 0 ];
	// In Custom, a step that wasn't converted (inherited, say) still shows as what it measures.
	const shownStep = isStep && 'custom' === ( forcedMode ?? mode ) ? stepMeasure( steps.find( ( s ) => s.value === value ) ) : null;
	const parts = shownStep ?? splitLength( isStep ? '' : value );
	const n = parts.n;
	const u = shownStep && ! unitless && ! units.includes( parts.u ) ? units[ 0 ] : parts.u;
	const unit = unitless ? '' : u || units[ 0 ];
	// A value the number field can't hold (`calc()`) still shows, as its placeholder.
	const current = resolveValue( value );
	const unreadable = '' === n && 'custom' === current?.type ? current.value : '';
	const switchMode = ( next ) => {
		const converted = own ? convertForMode( value, next, steps, measureStepPx ) : value;
		if ( converted !== value ) {
			asUndoStep( () => onChange?.( resolveValue( converted ).value ) );
		}
		setMode( next );
	};
	return (
		<Row
			label={ label }
			state={ state }
			onReset={ onReset }
			trailing={ <ModeTracks state={ state } tracks={ [ valueTypeTrack( shown, switchMode ) ] } /> }
		>
			{ /* More steps than a track holds (the spacing scale's ten): the step slider, inline. */ }
			{ 'steps' === shown && steps.length > 6 && (
				<StepSlider inline title={ label } state={ state } steps={ steps } value={ isStep ? value : undefined } defaultValue={ defaultValue } onChange={ onChange } />
			) }
			{ 'steps' === shown && steps.length <= 6 && (
				<Track label={ label } state={ state } value={ isStep ? value : undefined } defaultValue={ defaultValue } focusValue={ focusValue } onChange={ onChange } options={ steps } />
			) }
			{ 'custom' === shown && (
				<UnitField
					label={ label }
					state={ state }
					value={ n }
					unit={ unit || '—' }
					units={ unitless ? [] : units }
					placeholder={ unreadable || defaultPlaceholder( steps, defaultValue, unit ) }
					onChange={ ( next ) => onChange?.( '' === next ? undefined : `${ next }${ unit }` ) }
					onUnitChange={ ( nextUnit ) => n && onChange?.( `${ n }${ nextUnit }` ) }
				/>
			) }
		</Row>
	);
}

/* ---------------------------------------------------------------- the typography set */

/**
 * Font family: stacked dropdown, Inherit · Heading font · Body font · divider · loaded fonts A–Z in
 * their own face, searchable.
 *
 * @param {Object} props             Props: value, onChange, onReset, state, fonts, roles, inheritNote, forceOpen.
 * @param {*}      props.value
 * @param {*}      props.onChange
 * @param {*}      props.onReset
 * @param {*}      props.state
 * @param {*}      props.fonts
 * @param {*}      props.roles
 * @param {*}      props.inheritNote
 * @param {*}      props.focus
 * @param {*}      props.forceOpen
 * @return {Element} The setting.
 */
export const FontFamily = ( { value, onChange, onReset, state = 'default', fonts = [], roles, inheritNote, focus, forceOpen } ) => (
	<Row label={ __( 'Font family', 'jumpblocks' ) } state={ state } onReset={ onReset }>
		<Dropdown
			label={ __( 'Font family', 'jumpblocks' ) }
			items={ fontFamilyItems( fonts, roles, inheritNote ) }
			value={ value }
			placeholder={ __( 'Inherit', 'jumpblocks' ) }
			state={ state }
			focus={ focus }
			forceOpen={ forceOpen }
			search
			searchLabel={ __( 'Search fonts', 'jumpblocks' ) }
			onChange={ onChange }
		/>
	</Row>
);

/**
 * Font size: preset steps S–3XL + Custom, with the Fluid switch row under it.
 *
 * @param {Object} props              Props: value, onChange, onReset, state, fluid, onFluid, fluidState.
 * @param {*}      props.value
 * @param {*}      props.onChange
 * @param {*}      props.onReset
 * @param {*}      props.state
 * @param {*}      props.defaultValue
 * @param {*}      props.fluid
 * @param {*}      props.onFluid
 * @param {*}      props.fluidState
 * @param {*}      props.onFluidReset
 * @param {*}      props.focusValue
 * @param {*}      props.mode
 * @return {Element} The rows.
 */
export const FontSize = ( { value, onChange, onReset, state = 'default', defaultValue = 'font-size.medium', fluid, onFluid, fluidState = 'default', onFluidReset, focusValue, mode } ) => (
	<>
		<Size label={ __( 'Font size', 'jumpblocks' ) } steps={ FONT_SIZE_STEPS } value={ value } onChange={ onChange } onReset={ onReset } defaultValue={ defaultValue } state={ state } focusValue={ focusValue } mode={ mode } />
		{ onFluid && (
			<Row label={ __( 'Fluid size', 'jumpblocks' ) } state={ fluidState } onReset={ onFluidReset } layout="inline">
				<Switch label={ __( 'Fluid size', 'jumpblocks' ) } checked={ Boolean( fluid ) } state={ fluidState } onChange={ onFluid } />
			</Row>
		) }
	</>
);

/**
 * Font weight: inline dropdown, Inherit then the weights the chosen font has, by name.
 *
 * @param {Object} props             Props: value, onChange, onReset, state, weights, inheritNote.
 * @param {*}      props.value
 * @param {*}      props.onChange
 * @param {*}      props.onReset
 * @param {*}      props.state
 * @param {*}      props.weights
 * @param {*}      props.inheritNote
 * @param {*}      props.focus
 * @param {*}      props.forceOpen
 * @return {Element} The setting.
 */
export const FontWeight = ( { value, onChange, onReset, state = 'default', weights = [ '400', '700' ], inheritNote, focus, forceOpen } ) => (
	<Row label={ __( 'Font weight', 'jumpblocks' ) } state={ state } onReset={ onReset } layout="inline">
		<Dropdown label={ __( 'Font weight', 'jumpblocks' ) } items={ fontWeightItems( weights, inheritNote ) } value={ value } placeholder={ __( 'Inherit', 'jumpblocks' ) } state={ state } focus={ focus } forceOpen={ forceOpen } onChange={ onChange } />
	</Row>
);

/**
 * Line height: Tight · Snug · Normal · Relaxed + Custom (unitless).
 * @param {Object} props
 */
export const LineHeight = ( props ) => <Size label={ __( 'Line height', 'jumpblocks' ) } steps={ LINE_HEIGHT_STEPS } units={ [ '' ] } { ...props } />;

/**
 * Letter spacing: Tighter · Tight · Normal · Wide · Wider + Custom (em).
 * @param {Object} props
 */
export const LetterSpacing = ( props ) => <Size label={ __( 'Letter spacing', 'jumpblocks' ) } steps={ LETTER_SPACING_STEPS } units={ [ 'em', 'px' ] } { ...props } />;

/** Letter case: None · AB · ab · Ab, icons over labels; None first (decided Nov 19). */
export const LETTER_CASES = [
	{ value: 'none', label: __( 'None', 'jumpblocks' ), icon: 'dash' },
	{ value: 'uppercase', label: 'AB', glyph: 'AA' },
	{ value: 'lowercase', label: 'ab', glyph: 'ab' },
	{ value: 'capitalize', label: 'Ab', glyph: 'Ab' },
];

export const LetterCase = ( { value, onChange, onReset, state = 'default', focusValue } ) => (
	<Row label={ __( 'Letter case', 'jumpblocks' ) } state={ state } onReset={ onReset }>
		<Track label={ __( 'Letter case', 'jumpblocks' ) } state={ state } value={ value } defaultValue="none" focusValue={ focusValue } onChange={ onChange } options={ LETTER_CASES.map( ( c ) => ( { ...c, icon: c.icon ?? 'blank' } ) ) } />
	</Row>
);

/** Style: Italic · Underline · Strikethrough as toggle buttons in the label row's trailing slot. */
export const STYLE_TOGGLES = [
	{ value: 'italic', icon: 'italic', label: __( 'Italic', 'jumpblocks' ) },
	{ value: 'underline', icon: 'underline', label: __( 'Underline', 'jumpblocks' ) },
	{ value: 'line-through', icon: 'strikethrough', label: __( 'Strikethrough', 'jumpblocks' ) },
];

export const TextStyle = ( { value = [], onChange, onReset, state = 'default', focusValue } ) => (
	<Row label={ __( 'Style', 'jumpblocks' ) } state={ state } onReset={ onReset } layout="inline">
		<ToggleButtons label={ __( 'Style', 'jumpblocks' ) } options={ STYLE_TOGGLES } value={ value } state={ state } focusValue={ focusValue } onChange={ onChange } />
	</Row>
);

/** HTML tag: the approved two-row visual track, H1–H6 · ¶ · SPAN · DIV. */
export const HTML_TAGS = [
	...[ 1, 2, 3, 4, 5, 6 ].map( ( n ) => ( { value: `h${ n }`, label: `H${ n }` } ) ),
	{ value: 'p', label: '¶', wide: true },
	{ value: 'span', label: 'SPAN', wide: true },
	{ value: 'div', label: 'DIV', wide: true },
];

export const HtmlTag = ( { value, onChange, onReset, state = 'default', tags = HTML_TAGS.map( ( t ) => t.value ), defaultValue = 'p' } ) => (
	<Row label={ __( 'HTML tag', 'jumpblocks' ) } state={ state } onReset={ onReset }>
		<Track twoRow label={ __( 'HTML tag', 'jumpblocks' ) } state={ state } value={ value } defaultValue={ defaultValue } onChange={ onChange } options={ HTML_TAGS.filter( ( t ) => tags.includes( t.value ) ) } />
	</Row>
);

/* ---------------------------------------------------------------- alignment */

/** The four alignment names and their sets (BRIEF-ROUND-DECISIONS §5). */
export const ALIGNMENTS = {
	text: {
		label: __( 'Text alignment', 'jumpblocks' ),
		options: [
			{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
			{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
			{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
			{ value: 'justify', label: __( 'Justify', 'jumpblocks' ), icon: 'alignJustify' },
		],
	},
	horizontal: {
		label: __( 'Horizontal', 'jumpblocks' ),
		options: [
			{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
			{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
			{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
			{ value: 'stretch', label: __( 'Stretch', 'jumpblocks' ), icon: 'alignJustify' },
		],
	},
	vertical: {
		label: __( 'Vertical', 'jumpblocks' ),
		options: [
			{ value: 'start', label: __( 'Top', 'jumpblocks' ), icon: 'alignTop' },
			{ value: 'center', label: __( 'Middle', 'jumpblocks' ), icon: 'alignMiddle' },
			{ value: 'end', label: __( 'Bottom', 'jumpblocks' ), icon: 'alignBottom' },
			{ value: 'stretch', label: __( 'Stretch', 'jumpblocks' ), icon: 'alignStretch' },
			{ value: 'space-between', label: __( 'Spread', 'jumpblocks' ), icon: 'alignSpread' },
		],
	},
	opensFrom: {
		label: __( 'Opens from', 'jumpblocks' ),
		options: [
			{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
			{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
		],
	},
};

/**
 * Alignment: an icon + label track under one of four fixed names. A block narrows the set (`values`)
 * and never renames it. Text alignment may run icon-only (Text+, as today).
 *
 * @param {Object} props              Props: kind, values, value, onChange, onReset, state, defaultValue, iconOnly, focusValue.
 * @param {*}      props.kind
 * @param {*}      props.values
 * @param {*}      props.value
 * @param {*}      props.onChange
 * @param {*}      props.onReset
 * @param {*}      props.state
 * @param {*}      props.defaultValue
 * @param {*}      props.iconOnly
 * @param {*}      props.focusValue
 * @return {Element} The setting.
 */
export const Alignment = ( { kind = 'text', values, value, onChange, onReset, state = 'default', defaultValue = 'start', iconOnly = false, focusValue } ) => {
	const set = ALIGNMENTS[ kind ];
	return (
		<Row label={ set.label } state={ state } onReset={ onReset }>
			<Track label={ set.label } iconOnly={ iconOnly } state={ state } value={ value } defaultValue={ defaultValue } focusValue={ focusValue } onChange={ onChange } options={ values ? set.options.filter( ( o ) => values.includes( o.value ) ) : set.options } />
		</Row>
	);
};

/* ---------------------------------------------------------------- colors, counts, spacing */

/**
 * A color: label left, chip at the far right, reset slot to its left (UI-RULES color rows).
 *
 * @param {Object} props         Props: label, color (resolved CSS), state, onReset, onOpen, open, focus, chipRef.
 * @param {*}      props.label
 * @param {*}      props.color
 * @param {*}      props.state
 * @param {*}      props.onReset
 * @param {*}      props.onOpen
 * @param {*}      props.open
 * @param {*}      props.focus
 * @param {*}      props.chipRef
 * @param {*}      props.title
 * @return {Element} The setting.
 */
export const ColorSetting = ( { label, color, state = 'default', onReset, onOpen, open, focus, chipRef, title } ) => (
	<Row label={ label } state={ state } onReset={ onReset } layout="inline">
		<ColorChip label={ label } title={ title } color={ color } state={ state } open={ open } focus={ focus } onClick={ onOpen } chipRef={ chipRef } />
	</Row>
);

/**
 * Columns and item counts: an inline stepper; min, max and step from the block.
 * @param {Object} root0
 * @param {*}      root0.label
 * @param {*}      root0.value
 * @param {*}      root0.onChange
 * @param {*}      root0.onReset
 * @param {*}      root0.state
 * @param {*}      root0.min
 * @param {*}      root0.max
 * @param {*}      root0.step
 * @param {*}      root0.defaultValue
 * @param {*}      root0.focus
 */
export const Count = ( { label = __( 'Columns', 'jumpblocks' ), value, onChange, onReset, state = 'default', min, max, step, defaultValue, focus } ) => (
	<Row label={ label } state={ undefined === value && 'set' === state ? 'default' : state } onReset={ onReset } layout="inline">
		<Stepper label={ label } value={ value } defaultValue={ defaultValue } onChange={ onChange } min={ min } max={ max } step={ step } state={ state } focus={ focus } />
	</Row>
);

/**
 * Padding and margin: the Box compound on ADR-103's scale.
 * @param {Object} root0
 * @param {*}      root0.label
 */
export const Spacing = ( { label = __( 'Padding', 'jumpblocks' ), ...props } ) => <Box label={ label } kind="sides" steps={ SPACING_STEPS } { ...props } />;

/**
 * Corners: the Box compound with corner icons; unset follows Shape.
 * @param {Object} props
 */
export const Corners = ( props ) => <Box label={ __( 'Corners', 'jumpblocks' ) } kind="corners" steps={ RADIUS_STEPS } emptyLabel={ __( 'Shape', 'jumpblocks' ) } { ...props } />;

/* ---------------------------------------------------------------- the registry */

/**
 * Every shared setting by name, with its control and layout (grammar §6). The renderer and the
 * Phase 4 lint read this; a block names a setting here instead of drawing a control.
 */
export const SHARED_SETTINGS = Object.freeze( {
	fontFamily: { component: FontFamily, control: 'dropdown', layout: 'stacked' },
	fontSize: { component: FontSize, control: 'steps', layout: 'stacked' },
	fontWeight: { component: FontWeight, control: 'dropdown', layout: 'inline' },
	lineHeight: { component: LineHeight, control: 'steps', layout: 'stacked' },
	letterSpacing: { component: LetterSpacing, control: 'steps', layout: 'stacked' },
	letterCase: { component: LetterCase, control: 'track', layout: 'stacked' },
	textStyle: { component: TextStyle, control: 'toggles', layout: 'inline' },
	htmlTag: { component: HtmlTag, control: 'two-row-track', layout: 'stacked' },
	alignment: { component: Alignment, control: 'track', layout: 'stacked' },
	color: { component: ColorSetting, control: 'chip', layout: 'inline' },
	padding: { component: Spacing, control: 'box', layout: 'stacked' },
	margin: { component: ( p ) => <Spacing label={ __( 'Margin', 'jumpblocks' ) } { ...p } />, control: 'box', layout: 'stacked' },
	corners: { component: Corners, control: 'box', layout: 'stacked' },
	border: { component: Border, control: 'border', layout: 'stacked' },
	shadow: { component: Shadow, control: 'shadow', layout: 'stacked' },
	textShadow: { component: ( p ) => <Shadow text { ...p } />, control: 'shadow', layout: 'stacked' },
	duration: { component: Duration, control: 'duration', layout: 'stacked' },
	count: { component: Count, control: 'stepper', layout: 'inline' },
	backgroundType: { component: BackgroundType, control: 'track', layout: 'stacked' },
} );
