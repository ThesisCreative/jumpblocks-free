/**
 * Easy-editor configs for the sections drawn by `RowsEditor` (STYLES-PAGE-SPEC §4).
 *
 * Each config is `( api ) => { strips, rows }`. Values are stored exactly as the registry declares
 * them: lengths in rem (Widths) or px, durations as `150ms`, colors as palette references.
 */

import { __, sprintf } from '@wordpress/i18n';
import { UI } from '@jumpblocks/controls';

import { RowsEditor } from './rows.js';
import { HubSetting, hubDescriptor } from '../HubSetting.js';
import { gradientSetting } from '../../shared/ui.js';
import { PresetGroup } from './parts.js';
import { ROOT_PX, followsThemeCorners, has, pxOf, shown } from './helpers.js';

const rem = ( px ) => `${ Math.round( ( px / ROOT_PX ) * 10000 ) / 10000 }rem`;
const px = ( value ) => pxOf( value ) ?? 0;
const ms = ( value ) => parseFloat( value ) * ( /ms$/.test( String( value ) ) ? 1 : 1000 );

/**
 * A width or padding row: presets and the exact field together (UI-RULES-widths §3).
 *
 * @param {Object}   api      Editor api.
 * @param {string}   key      Field key.
 * @param {string}   label    Row name.
 * @param {Array}    presets  `[ name, px ]`.
 * @param {Array}    range    `[ min, max, step ]` in px.
 * @param {*}        fallback The value shown when unset.
 * @param {Function} tagFor   `( px ) => { text, tone }`.
 * @param {string}   [badge]  Badge.
 * @return {Object} Row.
 */
function widthRow( api, key, label, presets, range, fallback, tagFor, badge ) {
	return {
		type: 'presets',
		key,
		label,
		badge,
		field: true,
		placeholder: fallback,
		options: presets.map( ( [ name, value ] ) => ( { name, value: rem( value ), sub: shown( value, api.units ) } ) ),
		custom: { unit: api.units, min: range[ 0 ], max: range[ 1 ], step: range[ 2 ], toNumber: px, fromNumber: rem },
		tag: ( value ) => {
			const current = px( has( value ) ? value : fallback );
			const tag = tagFor( current );
			return {
				...tag,
				other: 'rem' === api.units ? `= ${ Math.round( current ) } px` : `= ${ Math.round( ( current / ROOT_PX ) * 1000 ) / 1000 } rem`,
			};
		},
	};
}

/**
 * The width of one column, at a 24px gap.
 *
 * @param {number} width Container width in px.
 * @param {number} count Columns.
 * @return {number} Column width in px.
 */
const columnsOf = ( width, count ) => Math.round( ( width - ( 24 * ( count - 1 ) ) ) / count );

export const WIDTHS = {
	initialTabs: { tab: 'text' },
	tabForFocus: ( key ) => {
		if ( 'content' === key ) {
			return { tab: 'text' };
		}
		return { tab: 'sidePadding' === key ? 'page' : 'sections' };
	},
	config: ( api ) => {
		const tab = api.tab( 'tab' );
		const strips = [
			{
				id: 'tab',
				tabs: [
					{ id: 'text', label: __( 'Reading', 'jumpblocks' ), dot: has( api.get( 'content' ) ) },
					{ id: 'sections', label: __( 'Layout and Wide', 'jumpblocks' ), dot: [ 'medium', 'wide', 'rowDefault' ].some( ( key ) => has( api.get( key ) ) ) },
					{ id: 'page', label: __( 'Page', 'jumpblocks' ), dot: has( api.get( 'sidePadding' ) ) },
				],
			},
		];

		if ( 'page' === tab ) {
			return {
				strips,
				rows: [
					widthRow( api, 'sidePadding', __( 'Side padding', 'jumpblocks' ), [ [ __( 'Tight', 'jumpblocks' ), 16 ], [ __( 'Normal', 'jumpblocks' ), 24 ], [ __( 'Roomy', 'jumpblocks' ), 32 ], [ __( 'Extra', 'jumpblocks' ), 48 ] ], [ 0, 80, 4 ], '30px', ( current ) => ( {
						/* translators: %d: width of the text area on a 390px phone. */
						text: sprintf( __( 'Phone text area · %d px', 'jumpblocks' ), 390 - ( 2 * current ) ),
					} ) ),
				],
			};
		}

		if ( 'sections' === tab ) {
			const rowDefault = api.get( 'rowDefault' );
			return {
				strips,
				rows: [
					{
						type: 'presets',
						key: 'rowDefault',
						label: __( 'Row default', 'jumpblocks' ),
						options: [
							{ name: __( 'Layout', 'jumpblocks' ), value: 'medium' },
							{ name: __( 'Wide', 'jumpblocks' ), value: 'wide' },
							{ name: __( 'Full', 'jumpblocks' ), value: 'full' },
						],
						// Rows left on Default follow this, existing ones included (ADR-123).
						tag: () => ( { text: has( rowDefault ) ? __( 'Every Row set to Default follows this', 'jumpblocks' ) : __( 'Unset: Rows on Default are Layout width', 'jumpblocks' ) } ),
					},
					widthRow( api, 'medium', __( 'Layout', 'jumpblocks' ), [ [ __( 'Small', 'jumpblocks' ), 896 ], [ __( 'Standard', 'jumpblocks' ), 1024 ], [ __( 'Large', 'jumpblocks' ), 1152 ] ], [ 640, 1440, 16 ], '64rem', ( current ) => ( {
						/* translators: %d: column width in px. */
						text: sprintf( __( '3 columns · %d px each', 'jumpblocks' ), columnsOf( current, 3 ) ),
					} ), 'medium' === ( rowDefault ?? 'medium' ) ? __( 'Row default', 'jumpblocks' ) : undefined ),
					// A client review (2026-12-07): full-width Rows all measured the Layout width, and nothing here said why (disco styles-06).
					{ type: 'note', key: '__layoutNote', text: __( 'Every Row’s columns sit in the Layout width, whatever the Row’s own width, unless the Row sets Content width (Row › Layout › Sizing).', 'jumpblocks' ) },
					widthRow( api, 'wide', __( 'Wide', 'jumpblocks' ), [ [ __( 'Standard', 'jumpblocks' ), 1200 ], [ __( 'Large', 'jumpblocks' ), 1280 ], [ __( 'Extra', 'jumpblocks' ), 1440 ] ], [ 768, 1920, 16 ], '80rem', ( current ) => ( {
						/* translators: %d: column width in px. */
						text: sprintf( __( '4 columns · %d px each', 'jumpblocks' ), columnsOf( current, 4 ) ),
					} ), 'wide' === rowDefault ? __( 'Row default', 'jumpblocks' ) : undefined ),
				],
			};
		}

		return {
			strips,
			rows: [
				widthRow( api, 'content', __( 'Reading width', 'jumpblocks' ), [ [ __( 'Compact', 'jumpblocks' ), 600 ], [ __( 'Comfortable', 'jumpblocks' ), 672 ], [ __( 'Roomy', 'jumpblocks' ), 768 ] ], [ 480, 1040, 8 ], '42rem', ( current ) => {
					// Characters per line ≈ width ÷ (body size × 0.5), at an 18px body.
					const chars = Math.round( current / 9 );
					let text = __( 'Easy to read', 'jumpblocks' );
					if ( chars > 85 ) {
						text = __( 'Long lines', 'jumpblocks' );
					} else if ( chars < 45 ) {
						text = __( 'Short lines', 'jumpblocks' );
					}
					return {
						/* translators: 1: readability verdict, 2: characters per line. */
						text: sprintf( __( '%1$s · %2$d characters', 'jumpblocks' ), text, chars ),
						tone: chars > 85 || chars < 45 ? 'warn' : 'ok',
					};
				} ),
				// "Content width" here widened only text; every Row stays in Layout (disco site-10, client review 5).
				{ type: 'note', key: '__note', text: __( 'For text set to Reading. Sections (Rows) use Layout width, on the Layout and Wide tab, which is usually what people mean by content width. Saved in rem, so widths follow the visitor’s text size. WordPress calls the text width “Content”.', 'jumpblocks' ) },
			],
		};
	},
};

export const LINKS = {
	initialTabs: {},
	config: ( api ) => ( {
		rows: [
			{ type: 'swatches', key: 'color', label: __( 'Link color', 'jumpblocks' ) },
			{ type: 'swatches', key: 'hoverColor', label: __( 'Hover color', 'jumpblocks' ) },
			{
				type: 'presets',
				key: 'style',
				label: __( 'Underline', 'jumpblocks' ),
				options: [
					{ name: __( 'Always', 'jumpblocks' ), value: 'underline' },
					{ name: __( 'On hover', 'jumpblocks' ), value: 'hover' },
					{ name: __( 'Never', 'jumpblocks' ), value: 'none' },
				],
			},
			// Thickness and distance were all that "Show all" added here, so they moved up and Links
			// lost its all-settings view (2026-11-16). Hidden when there is never an underline.
			...( 'none' === api.get( 'style' ) ? [] : [ 'thickness', 'offset' ].map( ( key ) => ( {
				type: 'presets',
				key,
				label: 'thickness' === key ? __( 'Underline thickness', 'jumpblocks' ) : __( 'Underline distance', 'jumpblocks' ),
				options: ( 'thickness' === key ? [ 1, 2, 3 ] : [ 2, 4, 6 ] ).map( ( n ) => ( { name: `${ n }`, value: `${ n }px`, sub: 'px' } ) ),
				custom: { unit: 'px', min: 0, max: 'thickness' === key ? 12 : 24, step: 1, toNumber: ( v ) => pxOf( v ) ?? 0, fromNumber: ( n ) => `${ Math.round( n ) }px` },
				tag: ( value ) => ( has( value ) ? null : { text: __( 'Browser default', 'jumpblocks' ) } ),
			} ) ) ),
		],
	} ),
};

// Six names don't fit one row: the Curve rows are two rows of three (Michael, 2026-12-10).
const CURVES = [
	[ __( 'Linear', 'jumpblocks' ), 'linear' ],
	[ __( 'Ease', 'jumpblocks' ), 'ease' ],
	// Ease in / Ease in out: the registry always accepted them; only the AI could set them (disco-adv styles-12).
	[ __( 'Ease in', 'jumpblocks' ), 'ease-in' ],
	[ __( 'Ease out', 'jumpblocks' ), 'ease-out' ],
	[ __( 'Ease in out', 'jumpblocks' ), 'ease-in-out' ],
	[ __( 'Spring', 'jumpblocks' ), 'spring' ],
];

/**
 * Scroll animation › Effect: what a block set to "Site default" plays (2026-11-16). The field and
 * its names are Pro's (`Motion::register_settings()`), so the row is drawn from the declaration and
 * is absent without Pro.
 *
 * @param {Object} api Editor api.
 * @return {Object|null} Row.
 */
function effectRow( api ) {
	const field = api.field( 'animationEffect' );
	if ( ! field ) {
		return null;
	}
	return {
		type: 'render',
		key: 'animationEffect',
		label: __( 'Effect', 'jumpblocks' ),
		render: ( { value, set } ) => (
			<UI.Dropdown
				label={ __( 'Effect', 'jumpblocks' ) }
				value={ value ?? 'fade-up' }
				state="set"
				items={ ( field.options ?? [] ).map( ( option ) => ( { value: option, label: field.labels?.[ option ] ?? option } ) ) }
				onChange={ set }
			/>
		),
		tag: () => ( { text: __( 'For blocks whose Animation is “Site default”. A block still chooses to animate.', 'jumpblocks' ) } ),
	};
}

export const MOTION = {
	initialTabs: { tab: 'transitions' },
	tabForFocus: ( key ) => ( { tab: /^animation/.test( key ) ? 'scroll' : 'transitions' } ),
	config: ( api ) => {
		/*
		 * Scroll animation is JumpBlocks Pro's (ADR-091): Pro registers its fields into this section.
		 * Without them there is nothing to set, no preview, and the server drops what is sent, so Free
		 * shows Transitions alone, with no tab strip (Michael, 2026-11-23: Free offered the tab and its
		 * controls, which changed nothing).
		 */
		const hasScroll = Boolean( api.field( 'animationDuration' ) );
		const tab = hasScroll ? api.tab( 'tab' ) : 'transitions';
		const msRow = ( key, label, presets, range, fallback, tagText ) => ( {
			type: 'presets',
			key,
			label,
			field: true,
			placeholder: fallback,
			options: presets.map( ( [ name, value ] ) => ( { name, value: `${ value }ms`, sub: `${ value }` } ) ),
			custom: { unit: 'ms', min: range[ 0 ], max: range[ 1 ], step: range[ 2 ], toNumber: ms, fromNumber: ( n ) => `${ Math.round( n ) }ms` },
			tag: tagText ? () => ( { text: tagText } ) : undefined,
		} );
		const strips = hasScroll
			? [
				{
					id: 'tab',
					tabs: [
						{ id: 'transitions', label: __( 'Transitions', 'jumpblocks' ), dot: [ 'transitionDuration', 'transitionEasing' ].some( ( key ) => has( api.get( key ) ) ) },
						{ id: 'scroll', label: __( 'Scroll animation', 'jumpblocks' ), dot: [ 'animationEffect', 'animationDuration', 'animationDelay', 'animationEasing', 'animationReplay' ].some( ( key ) => has( api.get( key ) ) ) },
					],
				},
			]
			: [];
		if ( 'scroll' === tab ) {
			return {
				strips,
				rows: [
					effectRow( api ),
					msRow( 'animationDuration', __( 'Duration', 'jumpblocks' ), [ [ __( 'Quick', 'jumpblocks' ), 300 ], [ __( 'Normal', 'jumpblocks' ), 600 ], [ __( 'Slow', 'jumpblocks' ), 900 ] ], [ 100, 2000, 50 ], '600ms' ),
					msRow( 'animationDelay', __( 'Delay', 'jumpblocks' ), [ [ __( 'None', 'jumpblocks' ), 0 ], [ __( 'Short', 'jumpblocks' ), 100 ], [ __( 'Medium', 'jumpblocks' ), 200 ], [ __( 'Long', 'jumpblocks' ), 400 ] ], [ 0, 2000, 50 ], '0ms' ),
					{ type: 'presets', key: 'animationEasing', label: __( 'Curve', 'jumpblocks' ), twoRow: true, options: CURVES.filter( ( [ , value ] ) => 'spring' !== value ).map( ( [ name, value ] ) => ( { name, value } ) ) },
					{
						type: 'switch',
						key: 'animationReplay',
						label: __( 'Replay each time it scrolls into view', 'jumpblocks' ),
						tag: ( value ) => ( { text: true === value ? __( 'Animates every time', 'jumpblocks' ) : __( 'Animates only the first time', 'jumpblocks' ) } ),
					},
				],
			};
		}
		return {
			strips,
			rows: [
				msRow( 'transitionDuration', __( 'Speed', 'jumpblocks' ), [ [ __( 'Quick', 'jumpblocks' ), 150 ], [ __( 'Normal', 'jumpblocks' ), 250 ], [ __( 'Slow', 'jumpblocks' ), 400 ] ], [ 0, 1000, 10 ], '150ms', __( 'Skipped for visitors who ask for reduced motion', 'jumpblocks' ) ),
				{ type: 'presets', key: 'transitionEasing', label: __( 'Curve', 'jumpblocks' ), twoRow: true, options: CURVES.map( ( [ name, value ] ) => ( { name, value } ) ) },
			],
		};
	},
};

const RADII = [
	[ __( 'Shape', 'jumpblocks' ), null ],
	[ __( 'None', 'jumpblocks' ), 'radius.none' ],
	[ 'S', 'radius.small' ],
	[ 'M', 'radius.medium' ],
	[ 'L', 'radius.large' ],
	[ __( 'Full', 'jumpblocks' ), 'radius.full' ],
];
const CORNERS = [ 'radiusStartStart', 'radiusStartEnd', 'radiusEndStart', 'radiusEndEnd' ];

/**
 * A button type's gradient: the block's gradient row over the hub's parts. The type (linear or
 * radial) is per type of button; the stops and the angle per state, as the registry scopes them.
 *
 * @param {Object} api  Editor api.
 * @param {string} type Button type (preset).
 * @param {Object} both `{ preset, state }`.
 * @param {string} edit Canvas link.
 * @return {Object} Row.
 */
function gradientRow( api, type, both, edit ) {
	const scopeOf = ( key ) => ( 'gradientType' === key ? { preset: type } : both );
	const keys = [ 'gradientType', 'gradientFrom', 'gradientTo', 'gradientAngle', 'gradientFromPosition', 'gradientToPosition' ];
	return {
		type: 'render',
		key: 'gradientFrom',
		scope: both,
		label: __( 'Gradient', 'jumpblocks' ),
		edit,
		bare: true,
		isSet: () => keys.some( ( key ) => has( api.get( key, scopeOf( key ) ) ) ),
		reset: () => keys.forEach( ( key ) => api.set( key, undefined, scopeOf( key ) ) ),
		render: () => (
			<HubSetting
				descriptor={ gradientSetting( { id: 'gradient', names: { type: 'gradientType', from: 'gradientFrom', to: 'gradientTo', angle: 'gradientAngle', fromPosition: 'gradientFromPosition', toPosition: 'gradientToPosition' }, themeColors: api.palette } ) }
				values={ Object.fromEntries( keys.map( ( key ) => [ key, api.get( key, scopeOf( key ) ) ?? null ] ) ) }
				state={ keys.some( ( key ) => has( api.get( key, scopeOf( key ) ) ) ) ? 'set' : 'default' }
				onReset={ () => keys.forEach( ( key ) => api.set( key, undefined, scopeOf( key ) ) ) }
				onChange={ ( key, value ) => api.set( key, value ?? undefined, scopeOf( key ) ) }
			/>
		),
	};
}

/**
 * A registry field drawn by the descriptor the block uses for it (HubSetting), as an easy row.
 *
 * @param {Object} api   Editor api.
 * @param {string} key   Field key.
 * @param {Object} scope Its scope.
 * @return {Object|null} Row, or null when the section lacks the field.
 */
function fieldRow( api, key, scope ) {
	const field = api.field( key );
	if ( ! field ) {
		return null;
	}
	return {
		type: 'render',
		key,
		scope,
		label: field.label,
		bare: true,
		render: () => (
			<HubSetting
				descriptor={ hubDescriptor( field, api.palette ) }
				values={ { [ key ]: api.get( key, scope ) ?? null } }
				state={ has( api.get( key, scope ) ) ? 'set' : 'default' }
				onReset={ () => api.set( key, undefined, scope ) }
				onChange={ ( k, value ) => api.set( k, value ?? undefined, scope ) }
			/>
		),
	};
}

export const BUTTONS = {
	initialTabs: { type: 'primary', state: 'default' },
	scopeTabs: { type: 'preset', state: 'state' },
	config: ( api ) => {
		const type = api.tab( 'type' );
		// A Focus tab carried over from before is read as Hover.
		const state = 'focus' === api.tab( 'state' ) ? 'hover' : api.tab( 'state' );
		const both = { preset: type, state };
		const fill = api.get( 'backgroundType', { preset: type } ) ?? api.field( 'backgroundType' )?.default;
		// Corner radius and case are the same in every state (§3): stored at the resting state.
		const allStates = { preset: type, state: 'default' };
		const typeSet = ( preset ) => [ 'backgroundColor', 'textColor', 'borderWidth', ...CORNERS, 'textTransform' ].some( ( key ) => [ 'default', 'hover', 'focus' ].some( ( st ) => has( api.get( key, { preset, state: st } ) ) ) );
		const radius = api.get( 'radiusStartStart', allStates );
		// Where the corners come from, in the cascade's order. Link is the type that ships none.
		const cornersSetAt = ( scope ) => CORNERS.some( ( key ) => has( api.get( key, scope ) ) );
		const ownCorners = cornersSetAt( allStates );
		const sharedCorners = ! ownCorners && cornersSetAt( { state: 'default' } );
		const followsDefault = ! ownCorners && ! sharedCorners && has( api.field( 'radiusStartStart' )?.presets?.[ type ] );
		const followsTheme = followsDefault && followsThemeCorners( api.other( 'shape' ) );
		const cornersTag = () => {
			if ( ownCorners ) {
				return { text: __( 'Own setting', 'jumpblocks' ), tone: 'warn' };
			}
			if ( sharedCorners ) {
				return { text: __( 'Following the corners set for all types', 'jumpblocks' ), tone: 'ok' };
			}
			if ( followsTheme ) {
				return { text: __( 'Following the theme’s buttons', 'jumpblocks' ), tone: 'ok' };
			}
			return { text: followsDefault ? __( 'Following Shape', 'jumpblocks' ) : __( 'Square unless you choose a size', 'jumpblocks' ), tone: 'ok' };
		};

		/*
		 * The color in force when this type and state set none (QA 2026-11-20): Hover follows
		 * Initial, and Initial follows the type's own default from the palette (Primary's fill is
		 * the primary color, its text the base). Shown, never stored, so the palette still leads.
		 */
		const inForce = ( key ) => {
			const initial = api.get( key, { preset: type, state: 'default' } );
			return has( initial ) && 'default' !== state ? initial : api.field( key )?.presets?.[ type ];
		};

		return {
			strips: [
				{
					id: 'type',
					label: __( 'Type', 'jumpblocks' ),
					tabs: [ [ 'primary', __( 'Primary', 'jumpblocks' ) ], [ 'secondary', __( 'Secondary', 'jumpblocks' ) ], [ 'outline', __( 'Outline', 'jumpblocks' ) ], [ 'ghost', __( 'Ghost', 'jumpblocks' ) ], [ 'link', __( 'Link', 'jumpblocks' ) ] ].map( ( [ id, label ] ) => ( { id, label, dot: typeSet( id ) } ) ),
				},
				{
					id: 'state',
					label: __( 'State', 'jumpblocks' ),
					// Initial · Hover, as on the Button block, on the library's state track (Michael,
					// 2026-11-20). Focus is Hover plus the ring (Phase 2).
					kind: 'state',
					tabs: [ [ 'default', __( 'Initial', 'jumpblocks' ), 'initial' ], [ 'hover', __( 'Hover', 'jumpblocks' ), 'hover' ] ].map( ( [ id, label, icon ] ) => ( { id, label, icon, dot: [ 'backgroundColor', 'textColor', 'borderWidth' ].some( ( key ) => has( api.get( key, { preset: type, state: id } ) ) ) } ) ),
				},
			],
			rows: [
				// The fill (all states, as Show all's Background track) and its color: the library
				// pair in place of the swatch row whose None turned the fill off.
				{
					type: 'presets',
					key: 'backgroundType',
					scope: { preset: type },
					label: __( 'Background', 'jumpblocks' ),
					badge: __( 'All states', 'jumpblocks' ),
					edit: `buttons:${ type }-${ state }`,
					options: [ [ __( 'Color', 'jumpblocks' ), 'solid' ], [ __( 'Gradient', 'jumpblocks' ), 'gradient' ], [ __( 'None', 'jumpblocks' ), 'none' ] ].map( ( [ name, value ] ) => ( { name, value } ) ),
				},
				'solid' === fill ? { type: 'swatches', key: 'backgroundColor', scope: both, fallback: inForce( 'backgroundColor' ), label: __( 'Background color', 'jumpblocks' ), edit: `buttons:${ type }-${ state }` } : null,
				'gradient' === fill ? gradientRow( api, type, both, `buttons:${ type }-${ state }` ) : null,
				{ type: 'swatches', key: 'textColor', scope: both, fallback: inForce( 'textColor' ), label: __( 'Text color', 'jumpblocks' ), edit: `buttons:${ type }-${ state }` },
				{
					type: 'render',
					key: 'borderWidth',
					scope: both,
					label: __( 'Border', 'jumpblocks' ),
					edit: `buttons:${ type }-${ state }`,
					render: ( { value } ) => (
						<PresetGroupProxy
							value={ value }
							options={ [ [ __( 'None', 'jumpblocks' ), '0px' ], [ '1 px', '1px' ], [ '2 px', '2px' ] ] }
							onChange={ ( next ) => {
								api.set( 'borderWidth', next, both );
								api.set( 'borderStyle', '0px' === next ? 'none' : 'solid', both );
							} }
						/>
					),
				},
				{
					type: 'render',
					key: 'radiusStartStart',
					scope: allStates,
					badge: __( 'All states', 'jumpblocks' ),
					label: __( 'Corner radius', 'jumpblocks' ),
					edit: `buttons:${ type }-${ state }`,
					render: () => (
						<PresetGroupProxy
							value={ followsDefault ? null : radius }
							// The unset choice, named for what it follows.
							options={ followsTheme ? [ [ __( 'Theme', 'jumpblocks' ), null ], ...RADII.slice( 1 ) ] : RADII }
							onChange={ ( next ) => CORNERS.forEach( ( key ) => api.set( key, next ?? undefined, allStates ) ) }
						/>
					),
					// All four corners, not only the one the row is keyed by.
					isSet: () => ownCorners,
					reset: () => CORNERS.forEach( ( key ) => api.set( key, undefined, allStates ) ),
					tag: cornersTag,
				},
				{
					type: 'presets',
					key: 'textTransform',
					scope: allStates,
					badge: __( 'All states', 'jumpblocks' ),
					label: __( 'Letter case', 'jumpblocks' ),
					options: [ [ 'Aa', 'none' ], [ 'AB', 'uppercase' ], [ 'ab', 'lowercase' ], [ 'Ab', 'capitalize' ] ].map( ( [ name, value ] ) => ( { name, value } ) ),
				},
				// The default hover motion every button of this type gets (the Button block's Lift
				// and Scale, at Hover).
				...( 'hover' === state ? [ fieldRow( api, 'translateY', both ), fieldRow( api, 'scale', both ) ] : [] ),
				// One focus setting, not two (Michael, 2026-11-20): a focused button is its Hover plus the ring.
				{ type: 'note', key: '__focusNote', text: __( 'Keyboard focus looks like Hover, plus the site’s focus ring. Set the ring once in Styles › Focus.', 'jumpblocks' ) },
			],
		};
	},
};

/**
 * A preset group from `[ name, value ]` pairs, for render rows.
 *
 * @param {Object}   props          Component props.
 * @param {*}        props.value    Selected value.
 * @param {Array}    props.options  `[ name, value ]`.
 * @param {Function} props.onChange Receives a value.
 * @return {Element} The group.
 */
function PresetGroupProxy( { value, options, onChange } ) {
	return (
		<PresetGroup
			label=""
			value={ value }
			options={ options.map( ( [ name, optionValue ] ) => ( { name, value: optionValue } ) ) }
			onChange={ onChange }
		/>
	);
}

/**
 * A config as an easy editor component.
 *
 * @param {Object} definition `{ config, initialTabs, tabForFocus }`.
 * @return {Function} Component.
 */
export const easyFrom = ( definition ) =>
	function ConfiguredEasy( props ) {
		return <RowsEditor { ...props } { ...definition } />;
	};
