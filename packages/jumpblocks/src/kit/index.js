/**
 * The UI kit page: every settings UI library component, in every state, drawn with the real
 * components (Settings UI grammar, Nov 19 2026; ADR-104 for the page itself).
 *
 * Laid out as the four specimen boards in `docs/settings-ui-handoff/screens/01-04`, so the two can
 * be compared side by side. Nothing here writes anywhere: every value is local state. Reached at
 * JumpBlocks › UI kit, registered only with `WP_DEBUG` or the `jumpblocks_show_ui_kit` filter.
 */

import { Fragment, createRoot, useState } from '@wordpress/element';

import { UI, SHADOW_PRESETS } from '@jumpblocks/controls';

import { ICON_CATEGORIES, ICON_SET } from '../shared/icon-index.js';
import { pickerCategories, pickerIcons } from '../shared/IconMark.js';
import './style.css';

const {
	Section,
	GroupHeading,
	Nest,
	Row,
	Field,
	UnitField,
	Dropdown,
	Track,
	ModeTracks,
	valueTypeTrack,
	Tiles,
	Switch,
	OpenMenu,
	ColorPicker,
	StepSlider,
	Slider,
	Border,
	Shadow,
	Angle,
	Gradient,
	FillTrack,
	Duration,
	Easing,
	TimeLength,
	Media,
	BackgroundType,
	Slides,
	StateTrack,
	FontFamily,
	FontSize,
	FontWeight,
	LineHeight,
	LetterSpacing,
	LetterCase,
	PageChecklist,
	ProTeaser,
	TextStyle,
	HtmlTag,
	Alignment,
	ColorSetting,
	Count,
	Spacing,
	Corners,
	SPACING_STEPS,
	fontFamilyItems,
	fontWeightItems,
	CodeField,
	TagField,
	IconField,
	DateField,
} = UI;

/* ---------------------------------------------------------------- sample data */

const SITE_COLORS = [
	{ slug: 'primary', name: 'Primary', color: '#1d4d3a' },
	{ slug: 'secondary', name: 'Secondary', color: '#2f6b4f' },
	{ slug: 'accent', name: 'Accent', color: '#c2491d' },
	{ slug: 'highlight', name: 'Highlight', color: '#e2b04a' },
	{ slug: 'link', name: 'Link', color: '#3858e9' },
	{ slug: 'contrast', name: 'Contrast', color: '#1b1f1a' },
	{ slug: 'neutral-700', name: 'Neutral 700', color: '#50575e' },
	{ slug: 'neutral-300', name: 'Neutral 300', color: '#c9ced6' },
	{ slug: 'neutral-100', name: 'Neutral 100', color: '#f5f0e8' },
	{ slug: 'base', name: 'Base', color: '#ffffff' },
];
const THEME_COLORS = [
	{ slug: 't1', name: 'Theme blue', color: '#0b5c99' },
	{ slug: 't2', name: 'Theme sky', color: '#3db8e9' },
	{ slug: 't3', name: 'Theme ink', color: '#1a1f27' },
	{ slug: 't4', name: 'Theme mist', color: '#eef2f7' },
	{ slug: 't5', name: 'Theme orange', color: '#e0763c' },
];
const resolve = ( v ) => SITE_COLORS.find( ( c ) => `color.${ c.slug }` === v )?.color ?? v;
const FONTS = [
	{ slug: 'inter', name: 'Inter', stack: 'Inter, sans-serif' },
	{ slug: 'newsreader', name: 'Newsreader', stack: 'Newsreader, Georgia, serif' },
	{ slug: 'space-grotesk', name: 'Space Grotesk', stack: '"Space Grotesk", sans-serif' },
];
const ROLES = { heading: 'Space Grotesk', body: 'Inter' };
const GRADIENTS = [
	{ slug: 'g1', name: 'Brand', value: { type: 'linear', angle: 90, stops: [ { color: '#1d4d3a', position: 0 }, { color: '#3858e9', position: 45 }, { color: '#e2b04a', position: 100 } ] } },
	{ slug: 'g2', name: 'Sunset', value: { type: 'linear', angle: 90, stops: [ { color: '#c2491d', position: 0 }, { color: '#e2b04a', position: 100 } ] } },
	{ slug: 'g3', name: 'Deep', value: { type: 'linear', angle: 90, stops: [ { color: '#1b1f1a', position: 0 }, { color: '#50575e', position: 100 } ] } },
	{ slug: 'g4', name: 'Glow', value: { type: 'linear', angle: 90, stops: [ { color: '#3858e9', position: 0 }, { color: '#3db8e9', position: 100 } ] } },
	{ slug: 'g5', name: 'Mist', value: { type: 'linear', angle: 90, stops: [ { color: '#c9ced6', position: 0 }, { color: '#f5f0e8', position: 100 } ] } },
];
const IMAGE = 'data:image/svg+xml;utf8,' + encodeURIComponent( '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="140"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="#5e6e7c"/><stop offset="1" stop-color="#a7b4bf"/></linearGradient></defs><rect width="300" height="140" fill="url(#g)"/></svg>' );

const STATES = [
	{ id: 'default', title: 'Default', note: 'nothing set' },
	{ id: 'set', title: 'Set', note: 'set here' },
	{ id: 'inherited', title: 'Inherited', note: 'from a bigger screen' },
	{ id: 'site', title: 'Site-wide', note: 'from Styles' },
	{ id: 'locked', title: 'Locked', note: 'theme file' },
	{ id: 'focus', title: 'Focus', note: 'keyboard or typing' },
	{ id: 'error', title: 'Error', note: 'invalid value' },
];

/* ---------------------------------------------------------------- page parts */

const Board = ( { title, lead, children } ) => (
	<section className="jb-spec">
		<p className="jb-spec__eyebrow">Settings UI grammar · specimen · editor dialect · 280px</p>
		<h2 className="jb-spec__title">{ title }</h2>
		{ lead && <p className="jb-spec__lead">{ lead }</p> }
		{ children }
	</section>
);

const Cap = ( { title, note } ) => (
	<div className="jb-spec__cap">
		{ title }
		{ note && <span>{ note }</span> }
	</div>
);

const Card = ( { children, wide } ) => <div className={ `jb-spec__card jb-ui${ wide ? ' is-wide' : '' }` }>{ children }</div>;

const Panel = ( { children } ) => <div className="jb-spec__panel jb-ui">{ children }</div>;

/**
 * Hold local state for one live specimen.
 * @param {Object} root0
 * @param {*}      root0.initial
 * @param {*}      root0.children
 */
function Live( { initial, children } ) {
	const [ value, setValue ] = useState( initial );
	return children( value, setValue );
}

/* ---------------------------------------------------------------- Specimen 1 */

function Specimen1() {
	const [ open, setOpen ] = useState( { type: true, styles: true } );
	const [ nest, setNest ] = useState( true );
	return (
		<Board title="Specimen 1 · Structure, rows, label row" lead="Everything a panel is made of, before any control: the panel’s levels, the two row layouts, and the label row in each of its states.">
			<h3 className="jb-spec__h">Panel structure</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Sections" note="header, “N in use”, rail" />
					<Panel>
						<Section title="Text type" inUse={ 1 } open={ open.type } onToggle={ () => setOpen( { ...open, type: ! open.type } ) }>
							<Live initial="h1">{ ( v, set ) => <HtmlTag value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
							<Live initial={ undefined }>{ ( v, set ) => <Alignment kind="text" iconOnly value={ v } onChange={ set } state={ v ? 'set' : 'default' } onReset={ () => set( undefined ) } /> }</Live>
						</Section>
						<Section title="Font styles" inUse={ 4 } open={ open.styles } onToggle={ () => setOpen( { ...open, styles: ! open.styles } ) }>
							<Live initial={ undefined }>{ ( v, set ) => <FontFamily value={ v } onChange={ set } state={ v ? 'set' : 'default' } fonts={ FONTS } roles={ ROLES } inheritNote="Body font" onReset={ () => set( undefined ) } /> }</Live>
							<Live initial="font-size.x-large">{ ( v, set ) => <FontSize value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } onFluid={ () => {} } fluid={ false } /> }</Live>
							<Live initial="700">{ ( v, set ) => <FontWeight value={ v } onChange={ set } state="set" weights={ [ '300', '400', '500', '700' ] } onReset={ () => set( undefined ) } /> }</Live>
						</Section>
					</Panel>
				</div>
				<div>
					<Cap title="Rows and steps" note="line height, letter spacing, case, style" />
					<Panel>
						<Section title="Typography" inUse={ 3 } open>
							<Live initial="1.25">{ ( v, set ) => <LineHeight value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
							<Live initial={ undefined }>{ ( v, set ) => <LetterSpacing value={ v } onChange={ set } defaultValue="0em" state={ v ? 'set' : 'default' } onReset={ () => set( undefined ) } /> }</Live>
							<Live initial="uppercase">{ ( v, set ) => <LetterCase value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
							<Live initial={ [] }>{ ( v, set ) => <TextStyle value={ v } onChange={ set } state={ v.length ? 'set' : 'default' } onReset={ () => set( [] ) } /> }</Live>
						</Section>
						<Section title="Colors" inUse={ 2 } open={ false } />
						<Section title="Spacing" open={ false } />
						<Section title="Border" open={ false } />
					</Panel>
				</div>
				<div>
					<Cap title="Group headings" note="one section, several parts" />
					<Panel>
						<Section title="Typography" inUse={ 3 } open>
							<GroupHeading>Text</GroupHeading>
							<FontFamily state="default" fonts={ FONTS } roles={ ROLES } />
							<Live initial="font-size.medium">{ ( v, set ) => <FontSize value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
							<GroupHeading>Highlight</GroupHeading>
							<Live initial="newsreader">{ ( v, set ) => <FontFamily value={ v } onChange={ set } state="set" fonts={ FONTS } roles={ ROLES } onReset={ () => set( undefined ) } /> }</Live>
							<FontSize value="font-size.medium" state="inherited" />
							<Live initial={ [ 'italic' ] }>{ ( v, set ) => <TextStyle value={ v } onChange={ set } state="set" onReset={ () => set( [] ) } /> }</Live>
						</Section>
					</Panel>
				</div>
				<div>
					<Cap title="Nesting exception" note="flagged, approved per panel" />
					<Panel>
						<Section title="Menu" inUse={ 3 } open>
							<Live initial>{ ( v, set ) => (
								<Row label="Show submenu arrows" state="set" onReset={ () => set( false ) } layout="inline">
									<Switch label="Show submenu arrows" checked={ v } onChange={ set } state="set" />
								</Row>
							) }</Live>
							<Nest title="Submenu panel" open={ nest } onToggle={ () => setNest( ! nest ) }>
								<Live initial="240">{ ( v, set ) => (
									<Row label="Width" state="set" onReset={ () => set( '' ) } layout="inline">
										<UnitField label="Width" value={ v } onChange={ set } state="set" unit="px" units={ [ 'px', 'rem', '%' ] } />
									</Row>
								) }</Live>
								<ColorSetting label="Background" color="#ffffff" state="set" onReset={ () => {} } />
							</Nest>
						</Section>
					</Panel>
				</div>
			</div>

			<h3 className="jb-spec__h">Row layouts</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Inline" note="control fits 120px, one line" />
					<Card>
						<Live initial>{ ( v, set ) => (
							<Row label="Fluid size" state="set" onReset={ () => set( false ) } layout="inline">
								<Switch label="Fluid size" checked={ v } onChange={ set } state="set" />
							</Row>
						) }</Live>
						<ColorSetting label="Text color" color="#1d4d3a" state="set" onReset={ () => {} } />
						<Live initial={ 3 }>{ ( v, set ) => <Count value={ v } onChange={ set } state="set" min={ 1 } max={ 6 } onReset={ () => set( undefined ) } /> }</Live>
						<FontWeight value="700" state="set" onReset={ () => {} } />
						<Row label="Offset" layout="inline">
							<UnitField label="Offset" placeholder="0" unit="px" units={ [ 'px', 'rem' ] } />
						</Row>
						<TextStyle value={ [ 'italic' ] } state="set" onReset={ () => {} } />
					</Card>
				</div>
				<div>
					<Cap title="Stacked" note="wider than 120px or taller than one line" />
					<Card>
						<FontFamily value="space-grotesk" state="set" fonts={ FONTS } roles={ ROLES } onReset={ () => {} } />
						<FontSize value="font-size.large" state="set" onReset={ () => {} } />
						<Live initial={ { linked: true, mode: 'steps', all: 'spacing.m' } }>{ ( v, set ) => <Spacing value={ v } onChange={ set } state="set" onReset={ () => set( {} ) } /> }</Live>
						<Row label="Link URL">
							<Field label="Link URL" placeholder="https://" />
						</Row>
					</Card>
				</div>
			</div>

			<h3 className="jb-spec__h">Label row</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Every variant" />
					<Card>
						{ [
							[ 'Default: nothing set, slot reserved', 'default' ],
							[ 'Set: reset shows in its slot; the tracks don’t move', 'set' ],
							[ 'Inherited from desktop', 'inherited' ],
							[ 'Site-wide, from Styles', 'site' ],
							[ 'Locked by the theme', 'locked' ],
						].map( ( [ note, state ] ) => (
							<div key={ state }>
								<div className="jb-spec__vlab">{ note }</div>
								<Row label="Font size" state={ state } onReset={ () => {} } trailing={ <ModeTracks state={ state } tracks={ [ valueTypeTrack( 'steps', () => {} ) ] } /> } />
							</div>
						) ) }
						<div className="jb-spec__vlab">Long label: tracks drop to their own line</div>
						<Live initial={ { linked: true, mode: 'steps', all: 'spacing.s' } }>{ ( v, set ) => <Spacing label="Gap between buttons" value={ v } onChange={ set } state="set" onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
			</div>
		</Board>
	);
}

/* ---------------------------------------------------------------- Specimen 2 */

const stateProps = ( id ) => ( {
	state: { focus: 'set', error: 'set' }[ id ] ?? id,
	focus: 'focus' === id,
} );

const INPUT_ROWS = [
	{
		name: 'Field',
		note: 'text',
		draw: ( id, p ) => (
			<Row label="Button text" state={ p.state } onReset={ () => {} } error={ 'error' === id ? 'Add the button text.' : undefined }>
				<Field label="Button text" value={ { set: 'Shop the range', focus: 'Shop the ra', error: '' }[ id ] } placeholder={ 'error' === id ? 'Required' : 'Read more' } state={ p.state } focus={ p.focus } error={ 'error' === id ? 'Add the button text.' : undefined } />
			</Row>
		),
	},
	{
		name: 'Field + unit',
		note: 'number',
		draw: ( id, p ) => (
			<Row label="Offset" state={ p.state } onReset={ () => {} } layout="inline" error={ 'error' === id ? '0 to 400 px.' : undefined }>
				<UnitField label="Offset" value={ { set: '24', focus: '24', error: '-40', inherited: '16', site: '16', locked: '16' }[ id ] } placeholder="0" unit="px" units={ [ 'px', 'rem' ] } state={ p.state } focus={ p.focus } error={ 'error' === id ? 'x' : undefined } />
			</Row>
		),
	},
	{
		name: 'Dropdown',
		note: 'short list, inline',
		draw: ( id, p ) => ( 'error' === id ? null : <FontWeight value={ 'default' === id ? undefined : { set: '700', focus: '700' }[ id ] ?? '500' } state={ p.state } focus={ p.focus } weights={ [ '300', '400', '500', '700' ] } onReset={ () => {} } /> ),
	},
	{
		name: 'Font family',
		note: 'dropdown, stacked',
		draw: ( id, p ) => ( 'error' === id ? null : <FontFamily value={ { default: undefined, set: 'space-grotesk', focus: 'space-grotesk', inherited: 'body', site: 'heading', locked: 'heading' }[ id ] } state={ p.state } focus={ p.focus } fonts={ FONTS } roles={ ROLES } onReset={ () => {} } /> ),
	},
	{
		name: 'Track',
		note: 'text options',
		draw: ( id, p ) => ( 'error' === id ? null : <FontSize value={ 'default' === id ? undefined : { set: 'font-size.large', focus: 'font-size.large', locked: 'font-size.medium', site: 'font-size.medium' }[ id ] ?? 'font-size.large' } state={ p.state } focusValue={ p.focus ? 'font-size.large' : undefined } onReset={ () => {} } /> ),
	},
	{
		name: 'Track',
		note: 'icon + label',
		draw: ( id, p ) => ( 'error' === id ? null : <Alignment kind="text" value={ 'default' === id ? undefined : { locked: 'start', site: 'start' }[ id ] ?? 'center' } state={ p.state } focusValue={ p.focus ? 'center' : undefined } onReset={ () => {} } /> ),
	},
	{
		name: 'Toggle buttons',
		note: 'several on/off',
		draw: ( id, p ) => ( 'error' === id ? null : <TextStyle value={ 'default' === id ? [] : [ 'italic' ] } state={ p.state } focusValue={ p.focus ? 'italic' : undefined } onReset={ () => {} } /> ),
	},
	{
		name: 'Cells',
		note: 'four values',
		draw: ( id, p ) => ( 'error' === id ? null : <Spacing value={ 'default' === id ? { linked: false, mode: 'steps' } : { linked: false, mode: 'steps', top: 'spacing.m', right: 'spacing.l', bottom: 'spacing.m', left: 'spacing.l' } } state={ p.state } onReset={ () => {} } /> ),
	},
	{
		name: 'Tiles',
		note: 'pictures',
		draw: ( id, p ) => ( 'error' === id ? null : <Shadow label="Shadow" presets={ SHADOW_PRESETS.filter( ( s ) => [ 'none', 'soft', 'raised', 'glow' ].includes( s.name ) ) } value={ 'default' === id ? {} : { preset: 'raised' } } state={ p.state } focusValue={ p.focus ? 'raised' : undefined } onReset={ () => {} } /> ),
	},
	{
		name: 'Color chip',
		note: 'inline',
		draw: ( id, p ) => ( 'error' === id ? null : <ColorSetting label="Text color" color={ 'default' === id ? '' : '#1d4d3a' } state={ p.state } focus={ p.focus } onReset={ () => {} } /> ),
	},
	{
		name: 'Switch',
		note: 'inline',
		draw: ( id, p ) =>
			'error' === id ? null : (
				<Row label="Fluid size" state={ p.state } onReset={ () => {} } layout="inline">
					<Switch label="Fluid size" checked={ 'default' !== id } state={ p.state } focus={ p.focus } />
				</Row>
			),
	},
	{
		name: 'Stepper',
		note: 'inline',
		draw: ( id, p ) => ( 'error' === id ? null : <Count value={ 'default' === id ? undefined : 4 } defaultValue={ 3 } state={ p.state } focus={ p.focus } min={ 1 } max={ 6 } onReset={ () => {} } /> ),
	},
];

function Specimen2() {
	return (
		<Board title="Specimen 2 · Input styles in every state" lead="Nine input styles, plus the font dropdown and the stepper, in the seven states. One ground for every input. The dot shows where a value comes from; the control shows the value.">
			<div className="jb-spec__matrix">
				<div />
				{ STATES.map( ( s ) => (
					<div key={ s.id } className="jb-spec__colhead">
						<b>{ s.title }</b>
						<span>{ s.note }</span>
					</div>
				) ) }
				{ INPUT_ROWS.map( ( row, r ) => (
					<Fragment key={ r }>
						<div className="jb-spec__rowhead">
							<b>{ row.name }</b>
							<span>{ row.note }</span>
						</div>
						{ STATES.map( ( s ) => {
							const drawn = row.draw( s.id, stateProps( s.id ) );
							return (
								<div key={ `${ r }-${ s.id }` } className="jb-spec__cell jb-ui">
									{ drawn ?? <span className="jb-spec__na">Not applicable</span> }
								</div>
							);
						} ) }
					</Fragment>
				) ) }
			</div>

			<h3 className="jb-spec__h">Dropdown menus</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Font family, open" note="Inherit, Heading font, Body font, then every loaded font in its own face" />
					<Card>
						<FontFamily state="default" fonts={ FONTS } roles={ ROLES } focus />
						<OpenMenu items={ fontFamilyItems( FONTS, ROLES, 'Body font' ) } value="inherit" onSelect={ () => {} } search searchLabel="Search fonts" />
					</Card>
				</div>
				<div>
					<Cap title="Font weight, open" note="Inherit, then the weights the chosen font has, by name" />
					<Card>
						<FontWeight value="700" state="set" weights={ [ '300', '400', '500', '700' ] } focus onReset={ () => {} } />
						<OpenMenu items={ fontWeightItems( [ '300', '400', '500', '700' ], 'Regular' ) } value="700" onSelect={ () => {} } />
					</Card>
				</div>
			</div>
		</Board>
	);
}

/* ---------------------------------------------------------------- Specimen 3 */

function Specimen3() {
	return (
		<Board title="Specimen 3 · Compound inputs" lead="Controls that combine several values, built only from the input styles on Specimen 2.">
			<h3 className="jb-spec__h">Four values: padding, margin, corners</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Box, linked" note="one value, steps" />
					<Card>
						<Live initial={ { linked: true, mode: 'steps', all: 'spacing.m' } }>{ ( v, set ) => <Spacing value={ v } onChange={ set } state="set" onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Box, separate" note="each side, steps" />
					<Card>
						<Live initial={ { linked: false, mode: 'steps', top: 'spacing.l', right: 'spacing.m', bottom: 'spacing.l', left: 'spacing.m' } }>{ ( v, set ) => <Spacing value={ v } onChange={ set } state="set" onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Box, custom" note="exact px, unset sides grey" />
					<Card>
						<Live initial={ { linked: false, mode: 'custom', top: 24, bottom: 48 } }>{ ( v, set ) => <Spacing label="Margin" value={ v } onChange={ set } state="set" onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Step slider" note="opens from a cell; snaps to steps" />
					<Card>
						<Live initial={ { linked: false, mode: 'steps', top: 'spacing.l', right: 'spacing.m', bottom: 'spacing.l', left: 'spacing.m' } }>{ ( v, set ) => <Spacing value={ v } onChange={ set } state="set" openCell="top" onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Corners, linked" note="follows Shape (site-wide)" />
					<Card>
						<Corners value={ { linked: true, mode: 'steps' } } state="site" />
					</Card>
				</div>
				<div>
					<Cap title="Corners, separate" note="each corner" />
					<Card>
						<Live initial={ { linked: false, mode: 'steps', topLeft: 'radius.large', topRight: 'radius.large', bottomRight: 'radius.none', bottomLeft: 'radius.none' } }>{ ( v, set ) => <Corners value={ v } onChange={ set } state="set" onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
			</div>

			<h3 className="jb-spec__h">Border</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Border, linked" note="color · style · width" />
					<Card>
						<Live initial={ { linked: true, color: 'color.primary', style: 'solid', width: 1 } }>{ ( v, set ) => <Border value={ v } onChange={ set } state="set" resolveColor={ resolve } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Border, separate" note="each side its own color, style, width" />
					<Card>
						<Live
							initial={ {
								linked: false,
								top: { style: 'none', width: 0 },
								right: { style: 'none', width: 0 },
								bottom: { color: 'color.link', style: 'solid', width: 4 },
								left: { color: 'color.accent', style: 'dashed', width: 2 },
							} }
						>
							{ ( v, set ) => <Border value={ v } onChange={ set } state="set" resolveColor={ resolve } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onReset={ () => set( {} ) } /> }
						</Live>
					</Card>
				</div>
			</div>

			<h3 className="jb-spec__h">Shadow, gradient, angle</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Shadow" note="our presets, then one combined row" />
					<Card>
						<Live initial={ { preset: 'raised' } }>{ ( v, set ) => <Shadow label="Shadow" presets={ SHADOW_PRESETS } value={ v } onChange={ set } state="set" resolveColor={ resolve } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Text shadow" note="same control, no spread" />
					<Card>
						<Live initial={ { preset: 'soft' } }>{ ( v, set ) => <Shadow text label="Text shadow" presets={ SHADOW_PRESETS } value={ v } onChange={ set } state="set" resolveColor={ resolve } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onReset={ () => set( {} ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Gradient" note="click a stop to edit it (Specimen 4)" />
					<Card>
						<Live initial="gradient">{ ( v, set ) => (
							<Row label="Background" state="set" onReset={ () => set( undefined ) }>
								<FillTrack value={ v } onChange={ set } state="set" label="Background" />
							</Row>
						) }</Live>
						<Live initial={ GRADIENTS[ 0 ].value }>{ ( v, set ) => <Gradient value={ { ...v, angle: 135 } } onChange={ set } state="set" resolveColor={ resolve } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onReset={ () => {} } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Angle" note="dial, exact field, quick angles" />
					<Card>
						<Live initial={ 135 }>{ ( v, set ) => <Angle value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
						<Angle state="default" />
					</Card>
				</div>
			</div>

			<h3 className="jb-spec__h">Time, counts, sliders</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Duration" note="steps, or Custom for any value" />
					<Card>
						<Live initial={ 300 }>{ ( v, set ) => <Duration value={ v } onChange={ set } none state="set" onReset={ () => set( undefined ) } /> }</Live>
						<Live initial={ 1600 }>{ ( v, set ) => <Duration label="Animation duration" value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
						<Live initial="smooth">{ ( v, set ) => <Easing value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Duration variants" note="seconds, zero, minutes" />
					<Card>
						<Live initial={ 7000 }>{ ( v, set ) => <Duration label="Time per slide" seconds value={ v } onChange={ set } state="set" defaultValue={ 5000 } onReset={ () => set( undefined ) } /> }</Live>
						<Live initial={ 0 }>{ ( v, set ) => <Duration label="Drawer speed" none value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
						<Live initial={ 1440 }>{ ( v, set ) => <TimeLength label="Timer length" minutes={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
						<Duration label="Duration" value={ 12000 } max={ 10000 } maxMessage="Up to 10 s." mode="custom" state="set" onReset={ () => {} } />
					</Card>
				</div>
				<div>
					<Cap title="Stepper" note="inline counts" />
					<Card>
						<Live initial={ 3 }>{ ( v, set ) => <Count value={ v } onChange={ set } state="set" min={ 1 } max={ 6 } onReset={ () => set( undefined ) } /> }</Live>
						<Count label="Items to show" defaultValue={ 6 } min={ 1 } max={ 12 } />
						<Live initial={ 1 }>{ ( v, set ) => <Count value={ v } onChange={ set } state="set" min={ 1 } max={ 4 } onReset={ () => set( undefined ) } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Continuous slider" note="bounded values only, with its field" />
					<Card>
						<Live initial={ 60 }>{ ( v, set ) => (
							<Row label="Overlay opacity" state="set" onReset={ () => set( 0 ) }>
								<Slider label="Overlay opacity" value={ v } onChange={ set } />
							</Row>
						) }</Live>
						<Live initial={ { url: IMAGE, focal: { x: 62, y: 38 } } }>{ ( v, set ) => <Media label="Image" value={ v } onChange={ set } state="set" onReset={ () => set( undefined ) } /> }</Live>
					</Card>
				</div>
			</div>
		</Board>
	);
}

/* ---------------------------------------------------------------- Specimen 4 */

function Specimen4() {
	const [ bg, setBg ] = useState( { color: 'color', gradient: 'gradient', image: 'image', slider: 'slider', video: 'video' } );
	return (
		<Board title="Specimen 4 · Color and gradient" lead="One picker for every color. The gradient keeps its stops on the bar: each dot opens the same picker, with the stop’s position added.">
			<h3 className="jb-spec__h">Color picker</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Open" note="HEX, RGB or HSL, from the menu in the field" />
					<div className="jb-ui jb-ui-popover is-inline">
						<Live initial="color.link">{ ( v, set ) => <ColorPicker title="Background color" value={ v } onChange={ set } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onClose={ () => {} } /> }</Live>
					</div>
				</div>
				<div>
					<Cap title="No color" note="opacity waits for one" />
					<div className="jb-ui jb-ui-popover is-inline">
						<Live>{ ( v, set ) => <ColorPicker title="Background color" value={ v } onChange={ set } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onClose={ () => {} } /> }</Live>
					</div>
				</div>
				<div>
					<Cap title="A color that cannot be converted" note="shown as saved" />
					<div className="jb-ui jb-ui-popover is-inline">
						<Live initial="color-mix(in srgb, currentColor 20%, transparent)">{ ( v, set ) => <ColorPicker title="Background color" value={ v } onChange={ set } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onClose={ () => {} } /> }</Live>
					</div>
				</div>
				<div>
					<Cap title="Color rows" note="label left, chip right" />
					<Panel>
						<Section title="Colors" inUse={ 2 } open>
							<ColorSetting label="Text" color="#1b1f1a" state="set" onReset={ () => {} } />
							<ColorSetting label="Background" color="#3858e9" state="set" open onReset={ () => {} } />
							<ColorSetting label="Link" color="#3858e9" state="site" />
							<ColorSetting label="Link on hover" color="" state="default" />
						</Section>
					</Panel>
				</div>
			</div>

			<h3 className="jb-spec__h">Gradient</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="In the panel" note="stops are the dots on the bar" />
					<Panel>
						<Section title="Background" inUse={ 2 } open>
							<Row label="Background" state="set" onReset={ () => {} }>
								<FillTrack value="gradient" state="set" label="Background" />
							</Row>
							<Live initial={ GRADIENTS[ 0 ].value }>{ ( v, set ) => <Gradient value={ v } onChange={ set } siteGradients={ GRADIENTS } state="set" resolveColor={ resolve } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onReset={ () => {} } /> }</Live>
						</Section>
					</Panel>
				</div>
				<div>
					<Cap title="Stop popover" note="the same picker, plus Stop position" />
					<Panel>
						<Section title="Background" inUse={ 2 } open>
							<Live initial={ GRADIENTS[ 0 ].value }>{ ( v, set ) => <Gradient value={ v } onChange={ set } openStop={ 1 } state="set" resolveColor={ resolve } siteColors={ SITE_COLORS } themeColors={ THEME_COLORS } onReset={ () => {} } /> }</Live>
						</Section>
					</Panel>
				</div>
			</div>

			<h3 className="jb-spec__h">Row background: five types in one track</h3>
			<div className="jb-spec__grid">
				{ [ 'color', 'gradient', 'image', 'slider', 'video' ].map( ( type ) => (
					<div key={ type }>
						<Cap title={ type.toUpperCase() } />
						<Panel>
							<Section title="Background" inUse={ 2 } open>
								<BackgroundType value={ 'color' === type ? undefined : bg[ type ] } state={ 'color' === type ? 'default' : 'set' } onChange={ ( v ) => setBg( { ...bg, [ type ]: v } ) } onReset={ () => {} } />
								{ 'color' === type && <ColorSetting label="Background color" color="" state="default" /> }
								{ 'gradient' === type && <Gradient value={ GRADIENTS[ 0 ].value } siteGradients={ GRADIENTS } state="set" resolveColor={ resolve } onReset={ () => {} } /> }
								{ 'image' === type && (
									<>
										<Media label="Image" value={ { url: IMAGE, focal: { x: 62, y: 38 } } } state="set" onReset={ () => {} } />
										<Row label="Fit" layout="inline">
											<Dropdown label="Fit" items={ [ { value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' } ] } placeholder="Cover" />
										</Row>
										<Row label="Fixed while scrolling" layout="inline">
											<Switch label="Fixed while scrolling" />
										</Row>
									</>
								) }
								{ 'slider' === type && (
									<>
										<Live initial={ { slides: [ { id: 1, url: IMAGE }, { id: 2, url: IMAGE }, { id: 3, url: IMAGE } ], selected: 0 } }>
											{ ( v, set ) => (
												<Slides
													slides={ v.slides }
													selected={ v.selected }
													state="set"
													onSelect={ ( i ) => set( { ...v, selected: i } ) }
													onAdd={ () => set( { slides: [ ...v.slides, { id: Date.now(), url: IMAGE } ], selected: v.slides.length } ) }
													onRemove={ ( i ) => set( { slides: v.slides.filter( ( _, j ) => j !== i ), selected: 0 } ) }
													onReset={ () => {} }
												/>
											) }
										</Live>
										<Duration label="Time per slide" seconds value={ 7000 } state="set" defaultValue={ 5000 } onReset={ () => {} } />
										<Row label="Transition">
											<Track label="Transition" options={ [ { value: 'fade', label: 'Fade' }, { value: 'slide', label: 'Slide' } ] } defaultValue="fade" />
										</Row>
										<Row label="Pause on hover" layout="inline">
											<Switch label="Pause on hover" checked state="inherited" />
										</Row>
									</>
								) }
								{ 'video' === type && (
									<>
										<Media label="Video" kind="video" value={ { url: 'hero-loop.mp4', name: 'hero-loop.mp4', poster: IMAGE } } state="set" onReset={ () => {} } />
										<Row label="Loop" layout="inline">
											<Switch label="Loop" checked state="inherited" />
										</Row>
										<Row label="Play on phones" layout="inline">
											<Switch label="Play on phones" />
										</Row>
									</>
								) }
							</Section>
						</Panel>
					</div>
				) ) }
			</div>

			<h3 className="jb-spec__h">Also in the library</h3>
			<div className="jb-spec__grid">
				<div>
					<Cap title="State track" note="Initial · Hover, dot on states with values" />
					<Card>
						<Live initial="hover">{ ( v, set ) => <StateTrack states={ [ { value: 'initial', label: 'Initial', icon: 'dash' }, { value: 'hover', label: 'Hover', icon: 'cursor' } ] } value={ v } onChange={ set } withValues={ [ 'hover' ] } /> }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Picture tiles" note="first row + More, expands in place" />
					<Card>
						<Live initial="wave">{ ( v, set ) => (
							<Row label="Top edge" state="set" onReset={ () => set( undefined ) }>
								<Tiles label="Top edge" columns={ 4 } collapse value={ v } onChange={ set } state="set" options={ [ 'wave', 'tilt', 'arrow', 'curve', 'waves', 'curve-asym', 'tilt-reverse', 'mountains', 'split' ].map( ( s ) => ( { value: s, label: s.replace( '-', ' ' ) } ) ) } />
							</Row>
						) }</Live>
						<Live initial="4/3">{ ( v, set ) => (
							<Row label="Ratio" state="set" onReset={ () => set( undefined ) }>
								<Tiles label="Ratio" columns={ 3 } value={ v } onChange={ set } state="set" options={ [ '16/9', '4/3', '1/1', '3/4', '9/16' ].map( ( r ) => ( { value: r, label: r.replace( '/', ':' ) } ) ).concat( [ { value: 'blob', label: 'Blob', pro: true } ] ) } />
							</Row>
						) }</Live>
					</Card>
				</div>
				<div>
					<Cap title="Media, empty" note="a drop area and a Media Library link" />
					<Card>
						<Media label="Image" state="default" />
					</Card>
				</div>
				<div>
					<Cap title="Step slider" note="the ruler alone" />
					<div className="jb-ui jb-ui-popover is-inline">
						<Live initial="spacing.l">{ ( v, set ) => <StepSlider title="Top padding" steps={ SPACING_STEPS } value={ v } onChange={ set } /> }</Live>
					</div>
				</div>
			</div>
		</Board>
	);
}

const ROLES_OPTIONS = [
	{ value: 'logged-in', label: 'Logged in' },
	{ value: 'logged-out', label: 'Logged out' },
	{ value: 'administrator', label: 'Administrator' },
	{ value: 'editor', label: 'Editor' },
	{ value: 'author', label: 'Author' },
	{ value: 'subscriber', label: 'Subscriber' },
];

function Specimen5() {
	return (
		<Board title="Specimen 5 · Approved field variants" lead="The four Phase 2 exceptions approved Nov 19: the Field’s ground and states, one difference each.">
			<div className="jb-spec__grid">
				<div>
					<Cap title="Code field" note="custom CSS; rules in the placeholder" />
					<Panel>
						<Section title="Custom CSS" inUse={ 1 } open>
							<Live initial={ 'selector {\n  outline: 1px dashed red;\n}' }>
								{ ( v, set ) => (
									<Row label="CSS" state={ v ? 'set' : 'default' } onReset={ () => set( '' ) }>
										<CodeField value={ v } onChange={ set } label="CSS" placeholder={ 'selector { … }\nselector is this block' } state={ v ? 'set' : 'default' } />
									</Row>
								) }
							</Live>
							<Row label="Locked" state="locked">
								<CodeField value={ 'selector { color: red; }' } state="locked" label="Locked CSS" />
							</Row>
						</Section>
					</Panel>
				</div>
				<div>
					<Cap title="Tag field" note="audience roles, Post list terms" />
					<Panel>
						<Section title="Audience" inUse={ 1 } open>
							<Live initial={ [ 'logged-in', 'editor' ] }>
								{ ( v, set ) => (
									<Row label="Show to" state={ v.length ? 'set' : 'default' } onReset={ () => set( [] ) }>
										<TagField options={ ROLES_OPTIONS } value={ v } onChange={ set } label="Show to" placeholder="Everyone" state={ v.length ? 'set' : 'default' } />
									</Row>
								) }
							</Live>
							<Row label="Empty">
								<TagField options={ ROLES_OPTIONS } value={ [] } label="Empty" placeholder="Everyone" />
							</Row>
							<Row label="Locked" state="locked">
								<TagField options={ ROLES_OPTIONS } value={ [ 'subscriber' ] } label="Locked" state="locked" />
							</Row>
						</Section>
					</Panel>
				</div>
				<div>
					<Cap title="Icon field" note="screen 05: icon, name, Change" />
					<Panel>
						<Section title="Icon" inUse={ 1 } open>
							<Live initial="lucide/star">
								{ ( v, set ) => (
									<Row label="Icon" state={ v ? 'set' : 'default' } onReset={ () => set( undefined ) }>
										<IconField value={ v } onChange={ set } icons={ pickerIcons() } categories={ pickerCategories( ICON_CATEGORIES ) } set={ ICON_SET } state={ v ? 'set' : 'default' } />
									</Row>
								) }
							</Live>
							<Row label="None">
								<IconField icons={ pickerIcons() } categories={ pickerCategories( ICON_CATEGORIES ) } set={ ICON_SET } />
							</Row>
						</Section>
					</Panel>
				</div>
				<div>
					<Cap title="Date field" note="opens core’s date picker" />
					<Panel>
						<Section title="Countdown" inUse={ 1 } open>
							<Live initial="2026-12-31T09:00:00">
								{ ( v, set ) => (
									<Row label="Ends at" state={ v ? 'set' : 'default' } onReset={ () => set( '' ) }>
										<DateField value={ v } onChange={ set } label="Ends at" state={ v ? 'set' : 'default' } />
									</Row>
								) }
							</Live>
							<Row label="Counting from">
								<DateField label="Counting from" />
							</Row>
							<Row label="Invalid" state="set" error="Must be after the start">
								<DateField value="2020-01-01T09:00:00" label="Invalid" state="set" error="Must be after the start" />
							</Row>
						</Section>
					</Panel>
				</div>
			</div>
		</Board>
	);
}

/* ---------------------------------------------------------------- Specimen 6 */

const PAGES = [
	{ key: 'services', title: 'Services', checked: true, label: '' },
	{ key: 'industries', title: 'Who we work with', checked: true, label: 'Industries' },
	{ key: 'about', title: 'About', checked: true, label: '' },
	{ key: 'contact', title: 'Talk to a partner this week', checked: true, label: 'Contact' },
	{ key: 'careers', title: 'Careers', checked: false, label: '' },
	{ key: 'privacy', title: 'Privacy policy', checked: false, label: '' },
];

/**
 * The same answers in one dialect. Header Setup's controls (ADR-129 §7).
 *
 * @param {Object}  props      Props.
 * @param {boolean} props.safe The theme-safe dialect.
 * @return {Element} The panel.
 */
function HeaderSetupControls( { safe } ) {
	const [ logo, setLogo ] = useState( 'start' );
	const [ sticky, setSticky ] = useState( true );
	const [ label, setLabel ] = useState( 'Book a consultation' );
	const [ width, setWidth ] = useState( '400' );
	const [ unit, setUnit ] = useState( 'px' );
	const [ onPhone, setOnPhone ] = useState( 'menu' );
	const [ pages, setPages ] = useState( PAGES );

	return (
		<div className={ `jb-spec__card jb-ui is-wide${ safe ? ' jb-ui--safe' : '' }` }>
			<Row label="Logo position" layout="stacked" state="set">
				<Track
					label="Logo position"
					options={ [ { value: 'start', label: 'Left' }, { value: 'center', label: 'Center' } ] }
					value={ logo }
					onChange={ setLogo }
				/>
			</Row>
			<Row label="On a phone, the button…" layout="stacked" state="set">
				<Dropdown
					label="On a phone, the button…"
					items={ [
						{ value: 'hide', label: 'Hides' },
						{ value: 'top', label: 'Stays in the top bar' },
						{ value: 'menu', label: 'Moves into the menu panel, pinned at the bottom' },
					] }
					value={ onPhone }
					onChange={ setOnPhone }
					state="set"
				/>
			</Row>
			<Row label="Button label" state="set">
				<Field label="Button label" value={ label } onChange={ setLabel } />
			</Row>
			<Row label="Panel width" layout="inline" state="set">
				<UnitField label="Panel width" value={ width } onChange={ setWidth } unit={ unit } units={ [ 'px', '%' ] } onUnitChange={ setUnit } />
			</Row>
			<Row label="Keep the header at the top" layout="inline" state="set">
				<Switch label="Keep the header at the top" checked={ sticky } onChange={ setSticky } state="set" />
			</Row>
			<Row label="Pick from my pages" layout="stacked" state="set">
				<PageChecklist label="Pages" items={ pages } onChange={ setPages } />
			</Row>
			<ProTeaser
				title="Mega menus"
				description="Turn a dropdown into a panel of cards, link columns or a featured image."
				product="JumpBlocks Pro"
				url="https://jumpstarterlabs.com/jumpblocks/pro/"
			/>
		</div>
	);
}

function Specimen6() {
	return (
		<Board
			title="Specimen 6 · Header Setup additions (ADR-129)"
			lead="The page checklist, new: pick, drag or move with the buttons or arrow keys, and rename. Tracks take arrow keys now (one tab stop, arrows move the choice). The compact Pro teaser, moved from Jumpstarter. Left, the editor dialect; right, the theme-safe dialect Jumpstarter's screens use."
		>
			<div className="jb-spec__grid">
				<div>
					<Cap title="Editor dialect" note="block editor, JumpBlocks screens" />
					<HeaderSetupControls />
				</div>
				<div>
					<Cap title="Theme-safe dialect" note="jb-ui--safe: Jumpstarter's admin screens" />
					<HeaderSetupControls safe />
				</div>
			</div>
		</Board>
	);
}

function Kit() {
	return (
		<div className="jb-spec-page">
			<h1 className="jb-spec-page__title">Settings UI library</h1>
			<p className="jb-spec-page__lead">
				Every component in every state, drawn with the real components. Compare with docs/settings-ui-handoff/screens/01–04.
			</p>
			<Specimen1 />
			<Specimen2 />
			<Specimen3 />
			<Specimen4 />
			<Specimen5 />
			<Specimen6 />
		</div>
	);
}

const root = document.getElementById( 'jumpblocks-ui-kit' );
if ( root ) {
	createRoot( root ).render( <Kit /> );
}
