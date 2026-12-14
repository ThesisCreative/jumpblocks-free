/**
 * The gradient control, shared by every block that can paint one (ADR-106).
 *
 * One combined control in place of a row per part:
 *
 * 1. **The live bar:** the gradient itself, with a handle per stop. Click a handle to pick its color;
 *    drag it to move its stop. Click the bar to add the middle stop.
 * 2. **A row per stop:** the color's name (palette slot or hex), then "From", "Middle · 55%" or
 *    "To", and the stop's own reset. No chip: the handle on the bar is the stop's swatch. The Middle row exists only while there is a middle stop, and
 *    its reset removes the stop.
 * 3. **Angle:** a dial and eight direction presets.
 *
 * Linear only, by decision (2026-11-15). A block already storing `radial` still shows the Linear /
 * Radial track, so that value is visible and can be switched back. The editor must not hide what
 * ships (Principle 5).
 *
 * ## Why the attribute names are a parameter
 *
 * The Row, the Button, the header drawer and both of Text's gradients store their parts under
 * different prefixes, and not all store all parts:
 *
 * - The Button and the drawer have no middle stop.
 * - The Row's middle stop has no position (CSS puts it at 50%).
 *
 * The control offers exactly what the block stores and never invents an attribute (a schema change).
 *
 * Colors are read and written through `read` / `write`, so the Button's stops stay state-scoped.
 * Type, angle and positions are structural and are always plain.
 */

import { __, sprintf } from '@wordpress/i18n';

import {
	AnglePicker,
	ColorPickerFor,
	GradientBar,
	ToggleGroupControl,
	ToggleGroupControlOption,
	NEXT_CONTROL_PROPS,
	resolve,
	resolveValue,
	toCss,
	tokenOrigin,
} from '@jumpblocks/controls';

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

/** Where CSS puts each stop when the block stores no position. */
const DEFAULT_POSITION = { from: 0, via: 50, to: 100 };

/**
 * A stored color as CSS the admin page can paint. A palette slot is looked up in the resolved
 * palette, because the token's custom property lives in the canvas, not in the sidebar.
 *
 * @param {*}      value       Stored value, possibly per screen size.
 * @param {string} breakpoint  Screen size showing.
 * @param {Object} themeColors Slug → hex.
 * @return {string|null} CSS color, or null when unset.
 */
function paint( value, breakpoint, themeColors ) {
	const resolved = resolveValue( resolve( value, breakpoint ) );
	if ( ! resolved ) {
		return null;
	}
	if ( 'token' === resolved.type ) {
		const slug = String( resolved.value ).replace( /^color\./, '' );
		return themeColors?.[ slug ] ?? toCss( resolved.value );
	}
	return resolved.value;
}

/**
 * @param {Object}   options             Options.
 * @param {Object}   options.names       Attribute names: `from`, `to`, and where the block stores
 *                                       them, `type`, `angle`, `via`, `fromPosition`, `viaPosition`,
 *                                       `toPosition`. `typeId` keeps an older control id.
 * @param {Object}   options.themeColors Resolved palette.
 * @param {Function} [options.when]      `( attributes ) => boolean` — is the gradient on?
 * @param {Function} [options.read]      `( attributes, name ) => value`, for the colors.
 * @param {Function} [options.write]     `( setAttributes, attributes ) => ( name, value ) => void`.
 * @param {Object}   [options.labels]    Control labels to override (`from`, `via`, `to`, `angle`,
 *                                       `type`, `bar`), for a block whose section holds two
 *                                       gradients.
 * @param {string}   [options.keywords]  Extra search words for every control.
 * @return {Object[]} Control descriptors.
 */
export function gradientControls( {
	names,
	themeColors,
	when = () => true,
	read = plainRead,
	write = plainWrite,
	labels = {},
	keywords = '',
} ) {
	const text = {
		type: __( 'Gradient type', 'jumpblocks' ),
		bar: __( 'Gradient', 'jumpblocks' ),
		from: __( 'From', 'jumpblocks' ),
		via: __( 'Middle', 'jumpblocks' ),
		to: __( 'To', 'jumpblocks' ),
		angle: __( 'Angle', 'jumpblocks' ),
		...labels,
	};
	const words = ( more ) => `${ keywords } gradient ${ more }`.trim();

	const STOPS = [ 'from', 'via', 'to' ].filter( ( key ) => names[ key ] );
	const posName = ( key ) => names[ `${ key }Position` ];

	const positionOf = ( attributes, key ) => {
		const stored = posName( key ) ? parseFloat( plainRead( attributes, posName( key ) ) ) : NaN;
		return Number.isFinite( stored ) ? stored : DEFAULT_POSITION[ key ];
	};

	const hasVia = ( attributes ) =>
		!! names.via && undefined !== read( attributes, names.via ) && null !== read( attributes, names.via );

	/**
	 * One stop's chip row: chip and color name, then its label (with the position once one is
	 * stored), reset last.
	 *
	 * @param {string} key `from`, `via` or `to`.
	 * @return {Object} Control descriptor.
	 */
	const stopRow = ( key ) => ( {
		id: names[ key ],
		// The Middle row's reset removes the stop: its color and its position together.
		attributes: [ names[ key ], ...( 'via' === key && posName( 'via' ) ? [ posName( 'via' ) ] : [] ) ],
		label: text[ key ],
		keywords: words( `${ key } stop color` ),
		inline: true,
		labelInBody: true,
		when: ( attributes ) => when( attributes ) && ( 'via' !== key || hasVia( attributes ) ),
		// No chip: the stop's handle on the bar is its swatch and opens its picker (ADR-106). The row
		// keeps what the bar cannot say — palette slot or one-off hex — plus the dot and the reset.
		render: ( { attributes, breakpoint } ) => {
			const position = posName( key ) ? plainRead( attributes, posName( key ) ) : undefined;
			const value = resolve( read( attributes, names[ key ] ), breakpoint );
			const origin = tokenOrigin( value );
			const resolved = resolveValue( value );
			const name =
				( 'custom' === resolved?.type ? resolved.value : null ) ??
				( origin ? String( origin ).replace( /^color\./, '' ) : null ) ??
				__( 'Not set', 'jumpblocks' );

			return (
				<span className="jb-gradient__stop-row">
					<span className={ resolved ? 'jb-gradient__stop-name' : 'jb-gradient__stop-name is-unset' }>
						{ name }
					</span>
					<span className="jb-gradient__stop-label">
						{ position
							? sprintf(
								/* translators: 1: stop name (From, Middle, To), 2: position, e.g. 55%. */
								__( '%1$s · %2$s', 'jumpblocks' ),
								text[ key ],
								position,
							)
							: text[ key ] }
					</span>
				</span>
			);
		},
	} );

	return [
		// No type control where the block stores none (overlays are linear only).
		...( names.type ? [ {
			// Radial is not offered (2026-11-15); this shows only to switch a stored radial back.
			id: names.typeId ?? names.type,
			attributes: [ names.type ],
			label: text.type,
			keywords: words( 'linear radial shape' ),
			when: ( attributes ) => when( attributes ) && 'radial' === plainRead( attributes, names.type ),
			render: ( { attributes, setAttributes } ) => (
				<ToggleGroupControl
					label={ text.type }
					hideLabelFromVision
					isBlock
					value={ plainRead( attributes, names.type ) ?? 'linear' }
					onChange={ ( next ) => plainWrite( setAttributes )( names.type, next ) }
					{ ...NEXT_CONTROL_PROPS }
				>
					<ToggleGroupControlOption value="linear" label={ __( 'Linear', 'jumpblocks' ) } />
					<ToggleGroupControlOption value="radial" label={ __( 'Radial', 'jumpblocks' ) } />
				</ToggleGroupControl>
			),
		} ] : [] ),
		{
			id: `${ names.from }Bar`,
			// The bar owns the positions: its reset is each handle's own move back, so it carries no
			// dot of its own and no In Use entry (the stop rows and their positions do).
			attributes: [],
			label: text.bar,
			keywords: words( 'bar stops position drag add middle' ),
			header: false,
			when,
			render: ( { attributes, setAttributes, breakpoint } ) => {
				const stops = STOPS.filter( ( key ) => 'via' !== key || hasVia( attributes ) ).map( ( key ) => ( {
					key,
					label: text[ key ],
					color: paint( read( attributes, names[ key ] ), breakpoint, themeColors ),
					position: positionOf( attributes, key ),
					movable: !! posName( key ),
				} ) );

				return (
					<GradientBar
						stops={ stops }
						onMove={ ( key, position ) =>
							plainWrite( setAttributes )( posName( key ), `${ position }%` )
						}
						onAdd={
							names.via && ! hasVia( attributes )
								? ( position ) => {
									// The new stop starts as the From color; its chip is right below.
									write( setAttributes, attributes )(
										names.via,
										read( attributes, names.from ) ?? read( attributes, names.to ),
									);
									if ( posName( 'via' ) ) {
										plainWrite( setAttributes )( posName( 'via' ), `${ position }%` );
									}
								}
								: undefined
						}
						renderPicker={ ( key, onClose ) => (
							<ColorPickerFor
								value={ read( attributes, names[ key ] ) }
								onChange={ ( next ) => write( setAttributes, attributes )( names[ key ], next ) }
								themeColors={ themeColors }
								onDone={ onClose }
							/>
						) }
						onRemove={
							names.via
								? () =>
									setAttributes( {
										[ names.via ]: undefined,
										...( posName( 'via' ) ? { [ posName( 'via' ) ]: undefined } : {} ),
									} )
								: undefined
						}
					/>
				);
			},
		},
		...STOPS.map( stopRow ),
		// No angle control where the block stores none (a hover set keeps the resting angle, §4).
		...( names.angle ? [ {
			id: names.angle,
			label: text.angle,
			keywords: words( 'angle direction rotation degrees dial' ),
			// A radial gradient has no angle.
			when: ( attributes ) => when( attributes ) && 'radial' !== plainRead( attributes, names.type ),
			// A dial and eight directions (ADR-106), not a number field. Stored with its unit:
			// `180` alone is not a CSS angle and would be dropped by the sanitizer.
			render: ( { attributes, setAttributes } ) => {
				const stored = parseFloat( plainRead( attributes, names.angle ) );
				return (
					<AnglePicker
						label={ text.angle }
						value={ Number.isFinite( stored ) ? stored : undefined }
						onChange={ ( next ) => plainWrite( setAttributes )( names.angle, `${ next }deg` ) }
					/>
				);
			},
		} ] : [] ),
	];
}
