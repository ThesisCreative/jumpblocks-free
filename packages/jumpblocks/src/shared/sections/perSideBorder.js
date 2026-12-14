/**
 * A border, linked or set per side, with color, style and width on every side (ADR-108).
 *
 * ## Why this is shared rather than written into each panel
 *
 * Thirteen borders across eight blocks need the same control, and thirteen hand-written copies is
 * thirteen chances for one to drift. The prefix is the only thing that differs per border.
 *
 * ## The two layers
 *
 * - **Linked** (default): one row — color, style, width in px — written to `…Color`, `…Style` and
 *   `…Width`.
 * - **Separate**: four rows, Top, Right, Bottom, Left, each with its own color, style and width,
 *   written to `…BlockStartColor`, `…BlockStartStyle`, `…BlockStartWidth` and so on.
 *
 * `…Sides` records which one draws. Switching keeps the other layer, so Separate → Linked → Separate
 * brings the per-side values back. Going to Separate fills each side that has nothing of its own from
 * the linked values, so a bottom-only border is three sides set to None. `shared/borderSides.js`
 * (and `Styles\BorderSides` on the server) turn the layers into what each side draws.
 *
 * Width is always px (Michael, 2026-11-15): no steps. Older content may hold a spacing step; it is
 * shown as its px equivalent, and the first edit stores px.
 *
 * This replaces ADR-107's shared color and style, which could not draw a dashed left rule or a
 * colored bottom edge — parity with Kadence, which sets all three per side.
 */

import { __, sprintf } from '@wordpress/i18n';

import { BorderBar, ModeTrack, resolve, resolveValue, setAt, tokenValues } from '@jumpblocks/controls';

import { BORDER_SIDES, borderNames, isSeparate } from '../borderSides.js';

const SIDE_LABELS = {
	top: __( 'Top', 'jumpblocks' ),
	right: __( 'Right', 'jumpblocks' ),
	bottom: __( 'Bottom', 'jumpblocks' ),
	left: __( 'Left', 'jumpblocks' ),
};

/** Root size, to show an old spacing step as px. */
const ROOT_PX = 16;

/**
 * A stored width as the px string the field shows. A spacing step from older content is converted
 * from its rem value; a custom value is shown as stored.
 *
 * @param {*} value Width at the active breakpoint.
 * @return {string|undefined} e.g. `2px`.
 */
export function asPx( value ) {
	const resolved = resolveValue( value );
	if ( ! resolved ) {
		return undefined;
	}
	if ( 'custom' === resolved.type ) {
		return resolved.value;
	}
	const css = tokenValues()[ resolved.value ];
	const rem = /^([\d.]+)rem$/.exec( css ?? '' );
	if ( rem ) {
		return `${ parseFloat( rem[ 1 ] ) * ROOT_PX }px`;
	}
	return '0' === css ? '0px' : undefined;
}

/**
 * The side's icon: a dashed square with its own edge drawn solid, in the admin color when that side
 * shows a border.
 *
 * @param {Object}  props         Component props.
 * @param {string}  props.side    `top`, `right`, `bottom` or `left`.
 * @param {boolean} props.visible The side draws a border.
 * @return {Element} The icon and its label.
 */
function SideMark( { side, visible } ) {
	const edges = {
		top: 'M4 4h14',
		right: 'M18 4v14',
		bottom: 'M4 18h14',
		left: 'M4 4v14',
	};
	return (
		<span className={ visible ? 'jb-border-side__mark is-on' : 'jb-border-side__mark' } aria-hidden="true">
			<svg width="22" height="22" viewBox="0 0 22 22" fill="none">
				<rect x="4" y="4" width="14" height="14" stroke="#C3C4C7" strokeDasharray="2 2" />
				<path d={ edges[ side ] } stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
			</svg>
			<span className="jb-border-side__name">{ SIDE_LABELS[ side ] }</span>
		</span>
	);
}

/**
 * The border control.
 *
 * @param {Object}   options               Options.
 * @param {string}   [options.prefix]      Attribute prefix, or `''` for a block's own border.
 * @param {string}   options.label         What this border is called in the panel.
 * @param {string}   options.keywords      Search keywords.
 * @param {Array}    [options.themeColors] The host theme's palette, offered beside ours.
 * @param {Function} [options.read]        Reads a color or style — for a state-scoped block.
 * @param {Function} [options.write]       Writes a color or style — for a state-scoped block.
 * @return {Array} One control descriptor.
 */
export function perSideBorder( { prefix = '', label, keywords, themeColors, read, write } ) {
	const n = borderNames( prefix );
	const sides = Object.keys( BORDER_SIDES );

	/*
	 * Colors and styles go through the block's own pair where it has a state axis; widths and the
	 * link state are structural and plain, as they were before.
	 */
	const readOne = read ?? ( ( attributes, name ) => attributes[ name ] );
	const writeOne =
		write ?? ( ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: value } ) );

	const owned = [
		n.color,
		n.style,
		n.width,
		n.sides,
		...sides.flatMap( ( side ) => [
			n.side( side, 'Width' ),
			n.side( side, 'Color' ),
			n.side( side, 'Style' ),
		] ),
	];

	/**
	 * Switch layers. Separate fills each side that has nothing of its own from the linked values;
	 * Linked seeds its width from the top side when it has none (content made before ADR-108).
	 *
	 * @param {Object}   attributes    Block attributes.
	 * @param {Function} setAttributes Block attribute setter.
	 * @param {string}   next          `linked` or `separate`.
	 */
	const switchTo = ( attributes, setAttributes, next ) => {
		const patch = { [ n.sides ]: next };

		if ( 'separate' === next ) {
			for ( const side of sides ) {
				for ( const [ part, from ] of [
					[ 'Width', n.width ],
					[ 'Color', n.color ],
					[ 'Style', n.style ],
				] ) {
					const name = n.side( side, part );
					if ( undefined === attributes[ name ] && undefined !== attributes[ from ] ) {
						patch[ name ] = attributes[ from ];
					}
				}
			}
		} else if ( undefined === attributes[ n.width ] ) {
			patch[ n.width ] = attributes[ n.side( 'top', 'Width' ) ];
		}

		setAttributes( patch );
	};

	return [
		{
			id: prefix ? `${ prefix }Border` : 'border',
			attributes: owned,
			label,
			keywords: `${ keywords } width thickness rule side top right bottom left style solid dashed dotted double none color`,
			responsive: true,
			...( read ? { read, write } : {} ),
			tools: ( { attributes, setAttributes } ) => (
				<ModeTrack
					label={ __( 'Link sides', 'jumpblocks' ) }
					value={ isSeparate( attributes, prefix ) ? 'separate' : 'linked' }
					onChange={ ( next ) => switchTo( attributes, setAttributes, next ) }
					options={ [
						{
							value: 'linked',
							label: __( 'Linked: one value for all sides', 'jumpblocks' ),
							icon: 'sidesLinked',
						},
						{
							value: 'separate',
							label: __( 'Separate: each of the sides on its own', 'jumpblocks' ),
							icon: 'sidesSeparate',
						},
					] }
				/>
			),
			render: ( { attributes, setAttributes, breakpoint } ) => {
				// Widths are per breakpoint, as they always were.
				const writeWidth = ( name ) => ( next ) =>
					setAttributes( { [ name ]: setAt( attributes[ name ], breakpoint, next ) } );

				if ( ! isSeparate( attributes, prefix ) ) {
					return (
						<BorderBar
							label={ label }
							pxOnly
							values={ {
								width: asPx(
									resolve( attributes[ n.width ] ?? attributes[ n.side( 'top', 'Width' ) ], breakpoint ),
								),
								style: readOne( attributes, n.style ),
								color: readOne( attributes, n.color ),
							} }
							// `( part, next )`, two arguments — see `BorderControl.js`.
							onChange={ ( part, next ) => {
								if ( 'width' === part ) {
									writeWidth( n.width )( next );
									return;
								}
								writeOne( setAttributes, attributes )( 'style' === part ? n.style : n.color, next );
							} }
							themeColors={ themeColors }
						/>
					);
				}

				return (
					<div className="jb-border-sides" role="group" aria-label={ __( 'Border sides', 'jumpblocks' ) }>
						{ sides.map( ( side ) => {
							const style = readOne( attributes, n.side( side, 'Style' ) ) ?? readOne( attributes, n.style );
							return (
								<div key={ side } className="jb-border-side" data-side={ side }>
									<SideMark side={ side } visible={ !! style && 'none' !== style } />
									<BorderBar
										label={ sprintf(
											/* translators: %s: side of a box — Top, Right, Bottom or Left. */
											__( '%s border', 'jumpblocks' ),
											SIDE_LABELS[ side ],
										) }
										pxOnly
										values={ {
											width: asPx( resolve( attributes[ n.side( side, 'Width' ) ], breakpoint ) ),
											style: readOne( attributes, n.side( side, 'Style' ) ),
											color: readOne( attributes, n.side( side, 'Color' ) ),
										} }
										onChange={ ( part, next ) => {
											if ( 'width' === part ) {
												writeWidth( n.side( side, 'Width' ) )( next );
												return;
											}
											writeOne( setAttributes, attributes )(
												n.side( side, 'style' === part ? 'Style' : 'Color' ),
												next,
											);
										} }
										themeColors={ themeColors }
									/>
								</div>
							);
						} ) }
					</div>
				);
			},
		},
	];
}

