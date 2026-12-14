/**
 * Easy-editor configs for the sections ADR-109 added (STYLES-PAGE-SPEC §4.2, 4.4, 4.6, 4.9–4.11).
 *
 * Spacing stores picks from the spacing scale as tokens (16 = `spacing.xs`, 24 = `s`, 32 = `m`,
 * 48 = `l`, 64 = `xl`, 96 = `xxl`), so a later change to the scale reaches them. Custom values are
 * stored as px.
 */

import { __, sprintf } from '@wordpress/i18n';
import { UI, contrastRatio } from '@jumpblocks/controls';

import { IconLibraryField } from '../IconLibraryField.js';
import { gradientSetting } from '../../shared/ui.js';
import { HubSetting } from '../HubSetting.js';
import { CORNER_SIZES, cornerSizes, has, pxOf, ratioText, shown, slugOf } from './helpers.js';

const TOKEN_PX = { 0: 'spacing.none', 4: 'spacing.xxxs', 8: 'spacing.xxs', 16: 'spacing.xs', 24: 'spacing.s', 32: 'spacing.m', 48: 'spacing.l', 64: 'spacing.xl', 96: 'spacing.xxl' };
const asToken = ( n ) => TOKEN_PX[ n ] ?? `${ n }px`;
const toPx = ( value ) => pxOf( value ) ?? ( 'spacing.none' === value ? 0 : 0 );

/**
 * A spacing row: presets from the scale, with Steps | Custom.
 *
 * @param {Object} api     Editor api.
 * @param {string} key     Field key.
 * @param {string} label   Row name.
 * @param {Array}  presets `[ name, px ]`.
 * @param {Object} [extra] More row props.
 * @return {Object} Row.
 */
function spaceRow( api, key, label, presets, extra = {} ) {
	return {
		type: 'presets',
		key,
		label,
		options: presets.map( ( [ name, px ] ) => ( { name, value: asToken( px ), sub: shown( px, api.units ) } ) ),
		custom: { unit: 'px', min: 0, max: 160, step: 1, toNumber: toPx, fromNumber: ( n ) => `${ Math.round( n ) }px` },
		tag: ( value ) => ( has( value ) ? null : { text: __( 'Following the theme', 'jumpblocks' ) } ),
		...extra,
	};
}

export const SPACING = {
	initialTabs: { tab: 'layout' },
	tabForFocus: ( key ) => ( { tab: [ 'paragraphs', 'beforeHeadings', 'listItems', 'aroundMedia' ].includes( key ) ? 'text' : 'layout' } ),
	config: ( api ) => {
		const tab = api.tab( 'tab' );
		const strips = [
			{
				id: 'tab',
				tabs: [
					{ id: 'layout', label: __( 'Layout', 'jumpblocks' ), dot: [ 'sectionPadding', 'columnSpacing', 'rowSpacing', 'cardPadding' ].some( ( key ) => has( api.get( key ) ) ) },
					{ id: 'text', label: __( 'In text', 'jumpblocks' ), dot: [ 'paragraphs', 'beforeHeadings', 'listItems', 'aroundMedia' ].some( ( key ) => has( api.get( key ) ) ) },
				],
			},
		];
		if ( 'text' === tab ) {
			return {
				strips,
				rows: [
					spaceRow( api, 'paragraphs', __( 'Between paragraphs', 'jumpblocks' ), [ [ __( 'Tight', 'jumpblocks' ), 8 ], [ __( 'Normal', 'jumpblocks' ), 16 ], [ __( 'Roomy', 'jumpblocks' ), 24 ], [ __( 'Airy', 'jumpblocks' ), 32 ] ] ),
					spaceRow( api, 'beforeHeadings', __( 'Before headings', 'jumpblocks' ), [ [ 'S', 16 ], [ 'M', 24 ], [ 'L', 32 ], [ 'XL', 48 ] ] ),
					spaceRow( api, 'listItems', __( 'Between list items', 'jumpblocks' ), [ [ __( 'None', 'jumpblocks' ), 0 ], [ 'S', 4 ], [ 'M', 8 ], [ 'L', 12 ] ] ),
					spaceRow( api, 'aroundMedia', __( 'Around images & quotes', 'jumpblocks' ), [ [ 'S', 16 ], [ 'M', 24 ], [ 'L', 32 ], [ 'XL', 48 ] ] ),
					{ type: 'note', key: '__note', text: __( 'These apply inside posts and pages only, so the gaps between blocks elsewhere don’t change.', 'jumpblocks' ) },
				],
			};
		}
		return {
			strips,
			rows: [
				spaceRow( api, 'sectionPadding', __( 'Vertical spacing', 'jumpblocks' ), [ [ 'S', 32 ], [ 'M', 48 ], [ 'L', 64 ], [ 'XL', 96 ] ], { badge: __( 'Row default', 'jumpblocks' ), tag: ( value ) => ( { text: has( value ) ? __( 'Space above and below each section: new Rows, and Rows with none of their own', 'jumpblocks' ) : __( 'Following the theme', 'jumpblocks' ) } ) } ),
				spaceRow( api, 'columnSpacing', __( 'Column spacing', 'jumpblocks' ), [ [ 'S', 16 ], [ 'M', 24 ], [ 'L', 32 ], [ 'XL', 48 ] ], { tag: ( value ) => ( { text: has( value ) ? __( 'Between columns in the same section, for new Rows', 'jumpblocks' ) : __( 'Following the theme', 'jumpblocks' ) } ) } ),
				spaceRow( api, 'rowSpacing', __( 'Row spacing', 'jumpblocks' ), [ [ 'S', 16 ], [ 'M', 24 ], [ 'L', 32 ], [ 'XL', 48 ] ], { tag: ( value ) => ( { text: has( value ) ? __( 'Between a Row and the blocks around it in a Column, and the gap new Rows start with. Text keeps its own spacing.', 'jumpblocks' ) : __( 'Following the theme', 'jumpblocks' ) } ) } ),
				spaceRow( api, 'cardPadding', __( 'Inside cards', 'jumpblocks' ), [ [ 'S', 16 ], [ 'M', 24 ], [ 'L', 32 ] ] ),
			],
		};
	},
};

export const SHAPE = {
	initialTabs: {},
	config: ( api ) => {
		const sizes = cornerSizes( api.get );
		return {
			rows: [
				{
					type: 'presets',
					key: 'corners',
					label: __( 'Corners', 'jumpblocks' ),
					options: [ [ __( 'None', 'jumpblocks' ), 'none' ], [ __( 'Subtle', 'jumpblocks' ), 'subtle' ], [ __( 'Rounded', 'jumpblocks' ), 'rounded' ], [ __( 'Soft', 'jumpblocks' ), 'soft' ] ].map( ( [ name, value ] ) => ( { name, value, sub: CORNER_SIZES[ value ].join( ' · ' ) } ) ),
					tag: () => {
						/* translators: 1–3: small, medium and large corner sizes, with their units. */
						const text = __( 'Small %1$s · Medium %2$s · Large %3$s', 'jumpblocks' );
						return { text: sprintf( text, ...sizes ) };
					},
				},
				{
					type: 'presets',
					key: 'shadow',
					label: __( 'Shadow', 'jumpblocks' ),
					options: [ [ __( 'None', 'jumpblocks' ), 'none' ], [ __( 'Soft', 'jumpblocks' ), 'soft' ], [ __( 'Lifted', 'jumpblocks' ), 'lifted' ], [ __( 'Crisp', 'jumpblocks' ), 'crisp' ] ].map( ( [ name, value ] ) => ( { name, value } ) ),
				},
				{ type: 'note', key: '__note', text: __( 'Buttons, cards and images that follow Shape use these sizes: buttons and cards the medium and large steps, images the medium one. A block with its own corners keeps them, and so do buttons with corners set in Buttons.', 'jumpblocks' ) },
			],
		};
	},
};

export const FOCUS = {
	initialTabs: {},
	config: ( api ) => {
		const slug = slugOf( api.get( 'color' ) );
		const hex = slug ? api.palette[ slug ] : null;
		const ratio = hex ? contrastRatio( hex, api.palette.base ) : null;
		return {
			rows: [
				{
					type: 'swatches',
					key: 'color',
					label: __( 'Ring color', 'jumpblocks' ),
					tag: () => {
						if ( ! ratio ) {
							return { text: __( 'Following the theme', 'jumpblocks' ) };
						}
						return {
							/* translators: %s: contrast ratio. */
							text: sprintf( __( '%s:1 on the page background · needs 3:1', 'jumpblocks' ), ratioText( ratio ) ),
							tone: ratio >= 3 ? 'ok' : 'warn',
						};
					},
				},
				// Custom px beside the steps, as Underline thickness has (disco-adv styles-13): the registry took any length.
				{ type: 'presets', key: 'thickness', label: __( 'Thickness', 'jumpblocks' ), options: [ 2, 3, 4 ].map( ( n ) => ( { name: `${ n } px`, value: `${ n }px` } ) ), custom: { unit: 'px', min: 1, max: 12, step: 1, toNumber: ( v ) => pxOf( v ) ?? 2, fromNumber: ( n ) => `${ Math.round( n ) }px` } },
				{ type: 'presets', key: 'gap', label: __( 'Gap', 'jumpblocks' ), options: [ 0, 2, 4 ].map( ( n ) => ( { name: `${ n } px`, value: `${ n }px` } ) ), custom: { unit: 'px', min: 0, max: 16, step: 1, toNumber: ( v ) => pxOf( v ) ?? 0, fromNumber: ( n ) => `${ Math.round( n ) }px` } },
				// Dotted: the registry offered it, the panel did not (disco-adv styles-13).
				{ type: 'presets', key: 'style', label: __( 'Style', 'jumpblocks' ), options: [ [ __( 'Solid', 'jumpblocks' ), 'solid' ], [ __( 'Dashed', 'jumpblocks' ), 'dashed' ], [ __( 'Dotted', 'jumpblocks' ), 'dotted' ], [ __( 'Double', 'jumpblocks' ), 'double' ], [ __( 'Glow', 'jumpblocks' ), 'glow' ] ].map( ( [ name, value ] ) => ( { name, value } ) ) },
				// Only Glow has a softness: the halo's blur (Michael, 2026-11-23).
				'glow' === api.get( 'style' ) && { type: 'presets', key: 'softness', label: __( 'Softness', 'jumpblocks' ), options: [ [ __( 'Tight', 'jumpblocks' ), 6 ], [ __( 'Soft', 'jumpblocks' ), 10 ], [ __( 'Wide', 'jumpblocks' ), 16 ] ].map( ( [ name, n ] ) => ( { name, value: `${ n }px` } ) ) },
				{ type: 'presets', key: 'corners', label: __( 'Corners', 'jumpblocks' ), options: [ [ __( 'Match element', 'jumpblocks' ), 'match' ], [ __( 'Square', 'jumpblocks' ), 'square' ] ].map( ( [ name, value ] ) => ( { name, value } ) ) },
				{ type: 'note', key: '__note', text: __( 'One ring for buttons and links, shown only for keyboard focus.', 'jumpblocks' ) },
			].filter( Boolean ),
		};
	},
};

const pxRow = ( key, label, sizes, extra = {} ) => ( {
	type: 'presets',
	key,
	label,
	options: sizes.map( ( n ) => ( { name: `${ n }`, value: `${ n }px` } ) ),
	custom: { unit: 'px', min: 0, max: 80, step: 1, toNumber: ( v ) => pxOf( v ) ?? 0, fromNumber: ( n ) => `${ Math.round( n ) }px` },
	...extra,
} );

/**
 * A note pointing at patterns, for the defaults a site wants more than one of. A default is one
 * look; a saved pattern is any number of them, and core already has the screen for it.
 *
 * @param {string} text Note.
 * @return {Object} Row.
 */
const PATTERN_NOTE = ( text ) => ( {
	type: 'note',
	key: '__pattern',
	text,
	link: { href: 'post-new.php?post_type=wp_block', text: __( 'Create a pattern ↗', 'jumpblocks' ) },
} );

export const CONTENT = {
	initialTabs: { tab: 'captions' },
	tabForFocus: ( key ) => {
		const tabs = { caption: 'captions', quote: 'quotes', table: 'tables', list: 'lists' };
		const prefix = Object.keys( tabs ).find( ( entry ) => key.startsWith( entry ) );
		return prefix ? { tab: tabs[ prefix ] } : null;
	},
	config: ( api ) => {
		const tab = api.tab( 'tab' );
		const changed = ( prefix ) => [ 'Size', 'Color', 'Align', 'Style', 'Border', 'Italic', 'Stripe', 'Padding', 'Indent' ].some( ( part ) => has( api.get( `${ prefix }${ part }` ) ) );
		const strips = [
			{
				id: 'tab',
				tabs: [
					{ id: 'captions', label: __( 'Captions', 'jumpblocks' ), dot: changed( 'caption' ) },
					{ id: 'quotes', label: __( 'Quotes', 'jumpblocks' ), dot: changed( 'quote' ) },
					{ id: 'tables', label: __( 'Tables', 'jumpblocks' ), dot: changed( 'table' ) },
					{ id: 'lists', label: __( 'Lists', 'jumpblocks' ), dot: changed( 'list' ) },
				],
			},
		];
		const rows = {
			captions: [
				pxRow( 'captionSize', __( 'Size', 'jumpblocks' ), [ 12, 14, 16 ] ),
				{ type: 'swatches', key: 'captionColor', label: __( 'Color', 'jumpblocks' ) },
				{ type: 'presets', key: 'captionAlign', label: __( 'Alignment', 'jumpblocks' ), options: [ [ __( 'Left', 'jumpblocks' ), 'left' ], [ __( 'Center', 'jumpblocks' ), 'center' ] ].map( ( [ name, value ] ) => ( { name, value } ) ) },
				{ type: 'presets', key: 'captionStyle', label: __( 'Style', 'jumpblocks' ), options: [ [ __( 'Normal', 'jumpblocks' ), 'normal' ], [ __( 'Italic', 'jumpblocks' ), 'italic' ] ].map( ( [ name, value ] ) => ( { name, value } ) ) },
			],
			quotes: [
				{ type: 'presets', key: 'quoteStyle', label: __( 'Style', 'jumpblocks' ), options: [ [ __( 'Border', 'jumpblocks' ), 'border' ], [ __( 'Icon', 'jumpblocks' ), 'icon' ], [ __( 'Plain', 'jumpblocks' ), 'plain' ] ].map( ( [ name, value ] ) => ( { name, value } ) ) },
				{ type: 'swatches', key: 'quoteColor', label: __( 'Border or icon color', 'jumpblocks' ) },
				'border' === api.get( 'quoteStyle' ) ? pxRow( 'quoteBorder', __( 'Border width', 'jumpblocks' ), [ 2, 4, 6 ] ) : null,
				pxRow( 'quoteSize', __( 'Text size', 'jumpblocks' ), [ 18, 22, 28 ] ),
				{ type: 'switch', key: 'quoteItalic', label: __( 'Italic', 'jumpblocks' ) },
			],
			tables: [
				// None leaves striped rows unpainted (stored `transparent`), for tables that want the lines only.
				{ type: 'swatches', key: 'tableStripe', label: __( 'Stripe color', 'jumpblocks' ), none: true },
				pxRow( 'tablePadding', __( 'Cell padding', 'jumpblocks' ), [ 8, 12, 16 ] ),
				{ type: 'note', key: '__note', text: __( 'The defaults for Table+. Stripes, the header row and lines are set on each table.', 'jumpblocks' ) },
				PATTERN_NOTE( __( 'Need a table set up a particular way again and again? Save one as a pattern.', 'jumpblocks' ) ),
			],
			lists: [
				{
					type: 'presets',
					key: 'listMarker',
					label: __( 'Marker', 'jumpblocks' ),
					options: [ [ '●', 'disc', __( 'Disc', 'jumpblocks' ) ], [ '○', 'circle', __( 'Circle', 'jumpblocks' ) ], [ '■', 'square', __( 'Square', 'jumpblocks' ) ], [ '→', 'arrow', __( 'Arrow', 'jumpblocks' ) ], [ '—', 'dash', __( 'Dash', 'jumpblocks' ) ], [ '∅', 'none', __( 'None', 'jumpblocks' ) ] ].map( ( [ mark, value, name ] ) => ( { name: mark, value, sub: name } ) ),
					tag: ( value ) => ( { text: has( value ) ? __( 'New List+ blocks start with this marker', 'jumpblocks' ) : __( 'Disc, the List+ default', 'jumpblocks' ) } ),
				},
				{ type: 'swatches', key: 'listColor', label: __( 'Marker color', 'jumpblocks' ) },
				pxRow( 'listIndent', __( 'Indent', 'jumpblocks' ), [ 16, 24, 32 ] ),
				{ type: 'note', key: '__note', text: __( 'The defaults for List+. Space between items comes from Spacing › Between list items.', 'jumpblocks' ) },
				PATTERN_NOTE( __( 'Need a list styled a particular way again and again? Save one as a pattern.', 'jumpblocks' ) ),
			],
		};
		return { strips, rows: rows[ tab ] ?? [] };
	},
};

const GRADIENT_IDS = [ 'g1', 'g2', 'g3', 'g4' ];

/**
 * A gradient's name: the one someone gave it, or "Gradient N" (2026-11-16 — the fixed names
 * "Brand", "Sunset"… stopped describing a gradient the moment its colors changed).
 *
 * @param {Object} names Stored `gradients.names`.
 * @param {string} id    `g1` … `g4`.
 * @return {string} Name.
 */
export const gradientName = ( names, id ) =>
	( 'string' === typeof names?.[ id ] && names[ id ].trim() ) ||
	/* translators: %d: gradient number, 1 to 4. */
	sprintf( __( 'Gradient %d', 'jumpblocks' ), Number( id.slice( 1 ) ) );

const presetsOf = ( api ) => GRADIENT_IDS.map( ( id ) => [ id, gradientName( api.get( 'names' ), id ) ] );
const ROLES = [ [ 'roleBackground', __( 'Backgrounds', 'jumpblocks' ), __( 'Rows and sections', 'jumpblocks' ) ], [ 'roleButton', __( 'Buttons', 'jumpblocks' ), __( 'Button+, gradient fill', 'jumpblocks' ) ], [ 'roleText', __( 'Text', 'jumpblocks' ), __( 'Text+, text gradient', 'jumpblocks' ) ], [ 'roleOverlay', __( 'Image overlays', 'jumpblocks' ), __( 'Row image overlays', 'jumpblocks' ) ], [ 'roleHighlight', __( 'Highlight+', 'jumpblocks' ), __( 'Text+, highlight gradient', 'jumpblocks' ) ] ];

/**
 * A preset's gradient as CSS, from the live palette, for a swatch.
 *
 * @param {Object} api Editor api.
 * @param {string} id  Preset id.
 * @return {string} CSS gradient.
 */
export function gradientCss( api, id ) {
	const color = ( value ) => {
		const slug = slugOf( value );
		return slug ? api.palette[ slug ] : value;
	};
	const stops = [ api.effective( `${ id }From` ), api.effective( `${ id }Via` ), api.effective( `${ id }To` ) ].filter( has ).map( color );
	if ( 'radial' === api.effective( `${ id }Type` ) ) {
		return `radial-gradient(circle, ${ stops.join( ', ' ) })`;
	}
	return `linear-gradient(${ api.effective( `${ id }Angle` ) ?? '180deg' }, ${ stops.join( ', ' ) })`;
}

const GRADIENT_KEYS = [ 'From', 'Via', 'To', 'Angle', 'Type', 'FromPosition', 'ViaPosition', 'ToPosition' ];

/**
 * One preset, edited with the block sidebar's own gradient controls (ADR-106): the bar with a
 * handle per stop (click for its color, drag to move, click the bar to add the middle stop), the
 * stop rows, and the angle dial. Same descriptors as every block's gradient, so the two cannot drift.
 *
 * @param {Object} props     Component props.
 * @param {Object} props.api Editor api.
 * @param {string} props.id  Preset id, `g1`…`g4`.
 * @return {Element} The editor.
 */
function GradientEditor( { api, id } ) {
	const name = ( suffix ) => `${ id }${ suffix }`;
	// Colors and angle read with their defaults in, so the bar shows what renders; positions and the
	// shape only as stored, the way a block's own attributes read.
	const attributes = Object.fromEntries(
		GRADIENT_KEYS.map( ( suffix ) => [
			name( suffix ),
			/Position|Type/.test( suffix ) ? api.get( name( suffix ) ) : api.effective( name( suffix ) ) ?? undefined,
		] ),
	);
	// The block's gradient row (library Gradient), over this preset's stored parts.
	const descriptor = gradientSetting( {
		id: `${ id }Gradient`,
		names: {
			type: name( 'Type' ),
			from: name( 'From' ),
			via: name( 'Via' ),
			to: name( 'To' ),
			angle: name( 'Angle' ),
			fromPosition: name( 'FromPosition' ),
			viaPosition: name( 'ViaPosition' ),
			toPosition: name( 'ToPosition' ),
		},
		themeColors: api.palette,
	} );

	return (
		<HubSetting
			descriptor={ descriptor }
			values={ attributes }
			state={ GRADIENT_KEYS.some( ( suffix ) => has( api.get( name( suffix ) ) ) ) ? 'set' : 'default' }
			onReset={ () => GRADIENT_KEYS.forEach( ( suffix ) => api.set( name( suffix ), undefined ) ) }
			onChange={ ( key, value ) => api.set( key, value ?? undefined ) }
		/>
	);
}

export const GRADIENTS = {
	initialTabs: { tab: 'presets', preset: 'g1' },
	tabForFocus: ( key ) => ( /^role/.test( key ) ? { tab: 'roles' } : { tab: 'presets', preset: key.slice( 0, 2 ) } ),
	config: ( api ) => {
		const tab = api.tab( 'tab' );
		const strips = [
			{
				id: 'tab',
				tabs: [
					{ id: 'presets', label: __( 'Presets', 'jumpblocks' ) },
					{ id: 'roles', label: __( 'Where they’re used', 'jumpblocks' ) },
				],
			},
		];
		if ( 'roles' === tab ) {
			return {
				strips,
				rows: ROLES.map( ( [ key, label, where ] ) => ( {
					type: 'render',
					key,
					label,
					render: ( { value, set } ) => (
						<div className="jb-easy-gradients" role="group" aria-label={ label }>
							{ /* Highlight+ has no default: unset, it follows Text (2026-11-19). */ }
							{ 'roleHighlight' === key && (
								<button type="button" className={ value ? 'jb-easy-gradient' : 'jb-easy-gradient is-on' } aria-pressed={ ! value } onClick={ () => set( undefined ) }>
									<span className="jb-easy-gradient__bar" style={ { background: gradientCss( api, api.effective( 'roleText' ) ?? 'g2' ) } } />
									<span>{ __( 'Same as Text', 'jumpblocks' ) }</span>
								</button>
							) }
							{ presetsOf( api ).map( ( [ preset, name ] ) => (
								<button key={ preset } type="button" className={ value === preset ? 'jb-easy-gradient is-on' : 'jb-easy-gradient' } aria-pressed={ value === preset } onClick={ () => set( preset ) }>
									<span className="jb-easy-gradient__bar" style={ { background: gradientCss( api, preset ) } } />
									<span>{ name }</span>
								</button>
							) ) }
						</div>
					),
					tag: () => ( { text: where } ),
				} ) ),
			};
		}
		const id = api.tab( 'preset' );
		return {
			strips: [
				...strips,
				{ id: 'preset', label: __( 'Preset', 'jumpblocks' ), tabs: presetsOf( api ).map( ( [ preset, name ] ) => ( { id: preset, label: name } ) ) },
			],
			rows: [
				{
					type: 'render',
					// The name, stored in the `names` map like a palette color's.
					key: `${ id }Name`,
					label: __( 'Name', 'jumpblocks' ),
					isSet: () => 'string' === typeof api.get( 'names' )?.[ id ],
					reset: () => {
						const next = { ...( api.get( 'names' ) ?? {} ) };
						delete next[ id ];
						api.set( 'names', Object.keys( next ).length ? next : undefined );
					},
					render: () => (
						<UI.Field
							label={ __( 'Gradient name', 'jumpblocks' ) }
							placeholder={ gradientName( {}, id ) }
							value={ api.get( 'names' )?.[ id ] ?? '' }
							state={ 'string' === typeof api.get( 'names' )?.[ id ] ? 'set' : 'default' }
							onChange={ ( text ) => {
								const next = { ...( api.get( 'names' ) ?? {} ), [ id ]: text };
								if ( '' === text ) {
									delete next[ id ];
								}
								api.set( 'names', Object.keys( next ).length ? next : undefined );
							} }
						/>
					),
				},
				{
					type: 'render',
					// Its own key: the row stands for every field of the preset, and sharing a key with
					// another row is what left a stale copy behind on every tab switch.
					key: `${ id }Gradient`,
					edit: `gradients:${ id }`,
					label: __( 'Gradient', 'jumpblocks' ),
					isSet: () => GRADIENT_KEYS.some( ( suffix ) => has( api.get( `${ id }${ suffix }` ) ) ),
					reset: () => GRADIENT_KEYS.forEach( ( suffix ) => api.set( `${ id }${ suffix }`, undefined ) ),
					bare: true,
					render: () => <GradientEditor api={ api } id={ id } />,
				},
			],
		};
	},
};

export const ICONS = {
	initialTabs: {},
	config: ( api ) => ( {
		rows: [
			{
				type: 'render',
				key: 'library',
				label: __( 'Your icons', 'jumpblocks' ),
				// The uploader and grid the all-settings view used; the generic Field has no icons control.
				render: ( { value, set } ) => (
					<IconLibraryField field={ api.field( 'library' ) ?? { key: 'library', type: 'icons', label: __( 'Your icons', 'jumpblocks' ) } } value={ value ?? {} } onChange={ set } />
				),
				tag: () => ( { text: __( 'Uploaded icons appear under Custom in every icon picker', 'jumpblocks' ) } ),
			},
		],
	} ),
};
