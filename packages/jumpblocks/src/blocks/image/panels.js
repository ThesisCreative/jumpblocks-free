/**
 * The Image+ inspector, as data. ADR-025.
 *
 * Kadence's `General · Style · Advanced` splits along the line this plugin already draws: source,
 * size and ratio are visual, so they are **Styles**; alt, title and link are not, so they are
 * **Advanced**. The same rule that gave Button Group a Layout-only panel.
 *
 * **No state scope.** A button earned Normal/Hover/Focus because it is an interactive control. An
 * image is not, and a panel-wide scope would put a Hover tab on alt text.
 */

import { __, sprintf } from '@wordpress/i18n';

import { FocalPointPicker } from '@wordpress/components';

import { UI, SHADOW_PRESETS, NEXT_CONTROL_PROPS } from '@jumpblocks/controls';

import { MARGIN_SIDES, PADDING_SIDES, RADIUS_CORNERS } from '../../shared/boxAttributes.js';
import { marginBox } from '../../shared/sections/margin.js';
import { typeControls } from '../../shared/sections/typography.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { borderSetting, boxSetting, colorSetting, countSetting, dropdownSetting, lengthSetting, shadowSetting, switchSetting, textSetting, trackSetting } from '../../shared/ui.js';

/** Ratios, drawn as their real proportion — a ratio is a shape, so the tile shows the shape. */
export const RATIOS = [ '16/9', '4/3', '1/1', '3/4', '9/16' ];

/** Masks. The same set the Row's edge shapes draw from, cutting the picture instead of the section. */
export const MASKS = [ 'circle', 'diamond', 'hexagon', 'star', 'ellipse', 'blob', 'slant' ];

/**
 * The registered sizes an attachment actually has, largest first.
 *
 * Read from the attachment rather than from a fixed list: a site may register its own sizes, and a
 * given upload may be too small to have generated the large ones. Offering a size the file does not
 * have is a control that silently serves something else.
 *
 * @param {Object} media Attachment record.
 * @return {Object[]} `{ slug, width, height }`.
 */
export function sizesOf( media ) {
	const sizes = media?.media_details?.sizes ?? {};

	return Object.entries( sizes )
		.map( ( [ slug, size ] ) => ( {
			slug,
			width: size.width,
			height: size.height,
		} ) )
		.sort( ( a, b ) => b.width - a.width );
}

/**
 * Is the served file much larger than the space it draws in?
 *
 * Fires at **twice** the display width, not at any excess: a file needs headroom for high-density
 * screens, and warning about a 500px file in a 420px slot would be noise that teaches people to
 * ignore the notice.
 *
 * Returns the smallest size that would still cover the slot, so the fix is one click rather than a
 * lecture about picking a different one.
 *
 * @param {Object} media   Attachment record.
 * @param {string} slug    Size currently served.
 * @param {number} display Display width in pixels.
 * @return {Object|null} `{ served, suggestion }`, or null when there is nothing to say.
 */
export function oversize( media, slug, display ) {
	if ( ! media || ! Number.isFinite( display ) || display <= 0 ) {
		return null;
	}

	const sizes = sizesOf( media );
	const served = sizes.find( ( size ) => size.slug === ( slug ?? 'large' ) );
	if ( ! served || served.width <= display * 2 ) {
		return null;
	}

	// Smallest that still covers the slot at 2× — the same bar the warning is judged against, so
	// taking the suggestion cannot immediately re-trigger it.
	const suggestion = [ ...sizes ]
		.reverse()
		.find( ( size ) => size.width >= display && size.width <= display * 2 );

	return { served, suggestion: suggestion ?? null };
}

/**
 * A plain pixel number from a stored length, or NaN.
 *
 * Only `px` counts. A percentage or a viewport unit means the slot is elastic and its rendered width
 * is unknowable from here — the same limit `render.php` applies before computing `sizes`.
 *
 * @param {*} value Stored value.
 * @return {number} Pixels, or NaN.
 */
export function pixelsOf( value ) {
	const raw = 'object' === typeof value && null !== value ? value.desktop ?? value.custom : value;
	const match = 'string' === typeof raw ? raw.match( /^(\d+(?:\.\d+)?)px$/ ) : null;

	return match ? parseFloat( match[ 1 ] ) : NaN;
}

/**
 * @param {Object} options             Options.
 * @param {Object} options.themeColors Resolved palette.
 * @param {Object} [options.media]     Attachment record, for sizes and the oversize warning.
 * @return {Object[]} Sections.
 */
const FILTERS = [
	[ 'none', __( 'None', 'jumpblocks' ), 'none' ],
	[ 'mono', __( 'Mono', 'jumpblocks' ), 'grayscale(1)' ],
	[ 'warm', __( 'Warm', 'jumpblocks' ), 'sepia(0.75)' ],
	[ 'vivid', __( 'Vivid', 'jumpblocks' ), 'saturate(1.8) contrast(1.15)' ],
];

const BLENDS = [ 'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'soft-light', 'luminosity' ];

const hasShadow = ( attributes ) => 'none' !== ( attributes.shadowType ?? 'none' );

/** The shadow's stored parts; `shadowType` says whether there is one, and which edge it follows. */
const SHADOW_PARTS = [ 'shadowType', 'shadowColor', 'shadowX', 'shadowY', 'shadowBlur', 'shadowSpread' ];

/** What `style.css` draws for a part left unset, per kind, so the control shows the shadow in force. */
const SHADOW_DRAWN = {
	box: { shadowX: '0', shadowY: '4px', shadowBlur: '12px', shadowSpread: '0' },
	shape: { shadowX: '0', shadowY: '4px', shadowBlur: '8px' },
};

/**
 * Image shadow on the library's Shadow compound (QA 2026-11-20), replacing five plain rows.
 *
 * The compound switches on and off with a boolean; the Image stores `shadowType` (none, box,
 * shape). So the compound sees a `shadowOn` that is never stored: on writes `box` (or keeps the
 * kind already chosen), off writes none. Its parts read as drawn, defaults included. A Shape shadow
 * is `drop-shadow()`, which has no spread, so it is the compound without that cell. Below it, once
 * there is a shadow, Box or Shape: whether it follows the frame or the picture's own edge.
 *
 * @param {Array} themeColors Our palette.
 * @return {Object[]} Descriptors.
 */
function imageShadow( themeColors ) {
	const kind = ( attributes ) => ( hasShadow( attributes ) ? attributes.shadowType : null );
	const read = ( attributes, name ) => attributes[ name ] ?? ( kind( attributes ) ? SHADOW_DRAWN[ kind( attributes ) ]?.[ name ] : undefined );
	const compound = ( shape ) => {
		const inner = shadowSetting( {
			id: 'shadow',
			label: __( 'Shadow', 'jumpblocks' ),
			names: { enabled: 'shadowOn', color: 'shadowColor', x: 'shadowX', y: 'shadowY', blur: 'shadowBlur', ...( shape ? {} : { spread: 'shadowSpread' } ) },
			presets: shape ? SHADOW_PRESETS.map( ( { spread, ...rest } ) => rest ).filter( ( p ) => ! [ 'ring' ].includes( p.name ) ) : SHADOW_PRESETS,
			text: shape,
			responsive: false,
			themeColors,
			read,
		} );
		return {
			...inner,
			id: shape ? 'shadowShape' : 'shadow',
			attributes: SHADOW_PARTS,
			when: ( attributes ) => shape === ( 'shape' === attributes.shadowType ),
			render: ( ctx ) =>
				inner.render( {
					...ctx,
					attributes: { ...ctx.attributes, shadowOn: hasShadow( ctx.attributes ) },
					setAttributes: ( incoming ) => {
						const { shadowOn, ...patch } = incoming;
						if ( true === shadowOn ) {
							patch.shadowType = kind( ctx.attributes ) ?? 'box';
						} else if ( 'shadowOn' in incoming ) {
							patch.shadowType = undefined;
						}
						ctx.setAttributes( patch );
					},
				} ),
		};
	};
	return [
		compound( false ),
		compound( true ),
		// Reset is back to Box, never off: the Shadow row above is the off switch.
		{
			...trackSetting( {
				id: 'shadowType',
				label: __( 'Shadow follows', 'jumpblocks' ),
				keywords: 'shadow box shape cut out mask drop edge',
				defaultValue: 'box',
				options: [
					{ value: 'box', label: __( 'Box', 'jumpblocks' ) },
					{ value: 'shape', label: __( 'Shape', 'jumpblocks' ) },
				],
				when: hasShadow,
			} ),
			stateOf: ( attributes ) => ( 'shape' === attributes.shadowType ? 'set' : 'default' ),
			resetOf: () => ( { shadowType: 'box' } ),
		},
	];
}

/**
 * A picture-tiles row (BRIEF §3): the library Tiles with a drawn picture per option.
 *
 * @param {Object}   options              Options.
 * @param {string}   options.id           Attribute.
 * @param {string}   options.label        Label.
 * @param {string}   options.keywords     Search words.
 * @param {Array}    options.options      `{ value, label, picture }`; '' is "unset".
 * @param {number}   options.columns      Tiles across.
 * @param {string}   options.defaultValue The option that applies when unset.
 * @param {boolean}  options.responsive   Per screen size.
 * @param {Function} options.when         Show only when.
 * @return {Object} Descriptor.
 */
const tilesSetting = ( { id, label, keywords, options, columns = 3, defaultValue = '', responsive = false, when } ) => ( {
	id,
	library: true,
	label,
	keywords,
	responsive,
	when,
	render: ( ctx ) => (
		<UI.Row label={ label } state={ ctx.state } onReset={ ctx.reset }>
			<UI.Tiles
				label={ label }
				columns={ columns }
				state={ ctx.state }
				value={ ctx.at( ctx.attributes[ id ] ) }
				defaultValue={ defaultValue }
				options={ options }
				onChange={ ( next ) => ctx.setAttributes( { [ id ]: ctx.put( ctx.attributes[ id ], '' === next ? undefined : next ) } ) }
			/>
		</UI.Row>
	),
} );

/**
 * The Image panel on the settings UI library (Phase 3). Help lines and the caption and alt-text
 * notes moved to the docs; the oversize warning stays, with its one-click fix.
 *
 * @param {Object} options             Options.
 * @param {Array}  options.themeColors The host theme's palette.
 * @param {Object} options.media       The attachment, for its sizes.
 * @return {Object[]} Panels.
 */
export function imagePanels( { themeColors, media } ) {
	const sizes = sizesOf( media );
	const sample = ( attributes ) => ( attributes.imageUrl ? { backgroundImage: `url(${ attributes.imageUrl })` } : {} );

	return [
		{
			id: 'source',
			tab: 'styles',
			title: __( 'Source and size', 'jumpblocks' ),
			controls: [
				dropdownSetting( {
					id: 'sizeSlug',
					label: __( 'File served', 'jumpblocks' ),
					keywords: 'size resolution file source srcset large medium',
					placeholder: 'large',
					items: sizes.map( ( size ) => ( { value: size.slug, label: `${ size.slug } — ${ size.width }×${ size.height }` } ) ),
				} ),
				lengthSetting( { id: 'displayWidth', label: __( 'Display width', 'jumpblocks' ), keywords: 'width size display layout max', units: [ 'px', '%', 'rem', 'vw' ], placeholder: __( 'Auto', 'jumpblocks' ) } ),
				{
					// Kept: a 2048px file in a 400px slot is invisible in the editor, and this block is
					// the one thing that knows both numbers. One sentence and the fix.
					id: 'oversizeNotice',
					attributes: [],
					library: true,
					label: __( 'About the file size', 'jumpblocks' ),
					keywords: 'performance oversize large file weight',
					when: ( attributes ) => Boolean( oversize( media, attributes.sizeSlug, pixelsOf( attributes.displayWidth ) ) ),
					render: ( ctx ) => {
						const report = oversize( media, ctx.attributes.sizeSlug, pixelsOf( ctx.attributes.displayWidth ) );
						return (
							<p className="jb-panel-hint">
								{ sprintf(
									/* translators: 1: file width, 2: display width. */
									__( 'A %1$dpx file in a %2$dpx slot.', 'jumpblocks' ),
									report.served.width,
									pixelsOf( ctx.attributes.displayWidth ),
								) }{ ' ' }
								{ report.suggestion && (
									<button type="button" className="jb-ui-link" onClick={ () => ctx.setAttributes( { sizeSlug: report.suggestion.slug } ) }>
										{ sprintf( /* translators: %s: image size name, e.g. medium. */ __( 'Use %s', 'jumpblocks' ), report.suggestion.slug ) }
									</button>
								) }
							</p>
						);
					},
				},
			],
		},
		{
			id: 'crop',
			tab: 'styles',
			title: __( 'Ratio and crop', 'jumpblocks' ),
			controls: [
				// The tile draws the real proportion: a ratio is a shape.
				tilesSetting( {
					id: 'aspectRatio',
					label: __( 'Ratio', 'jumpblocks' ),
					keywords: 'ratio aspect crop shape square portrait landscape',
					responsive: true,
					options: [ '', ...RATIOS ].map( ( ratio ) => ( {
						value: ratio,
						label: ratio || __( 'Natural', 'jumpblocks' ),
						picture: <span className={ ratio ? 'jb-ui-tile__ratio' : 'jb-ui-tile__ratio is-natural' } style={ ratio ? { aspectRatio: ratio } : undefined } />,
					} ) ),
				} ),
				trackSetting( {
					id: 'objectFit',
					label: __( 'Fit', 'jumpblocks' ),
					keywords: 'fit fill contain stretch cover crop',
					defaultValue: 'cover',
					responsive: true,
					options: [
						{ value: 'cover', label: __( 'Fill', 'jumpblocks' ) },
						{ value: 'contain', label: __( 'Contain', 'jumpblocks' ) },
						{ value: 'fill', label: __( 'Stretch', 'jumpblocks' ) },
					],
					when: ( attributes ) => Boolean( attributes.aspectRatio ),
				} ),
				/*
				 * Focal point (disco-adv image-02 / blkai-04): `focalX`/`focalY` were rendered and AI-only.
				 * Core's FocalPointPicker, as Row's background (shared/MediaField.js) uses: the point is set
				 * on the picture. Shown once a ratio crops the image; search still finds it otherwise.
				 */
				{
					id: 'focal',
					attributes: [ 'focalX', 'focalY' ],
					library: true,
					label: __( 'Focal point', 'jumpblocks' ),
					keywords: 'focal point focus crop position center subject face object-position',
					when: ( attributes ) => Boolean( attributes.aspectRatio ) && Boolean( attributes.imageUrl ),
					render: ( ctx ) => {
						const pct = ( v ) => ( Number.isFinite( parseFloat( v ) ) ? parseFloat( v ) : 50 ) / 100;
						return (
							<UI.Row label={ __( 'Focal point', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
								<FocalPointPicker
									url={ ctx.attributes.imageUrl }
									value={ { x: pct( ctx.attributes.focalX ), y: pct( ctx.attributes.focalY ) } }
									onChange={ ( next ) => ctx.setAttributes( { focalX: `${ Math.round( next.x * 100 ) }%`, focalY: `${ Math.round( next.y * 100 ) }%` } ) }
									label={ __( 'Focal point', 'jumpblocks' ) }
									hideLabelFromVision
									{ ...NEXT_CONTROL_PROPS }
								/>
							</UI.Row>
						);
					},
				},
			],
		},
		{
			id: 'frame',
			tab: 'styles',
			title: __( 'Frame', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'backgroundColor', label: __( 'Background', 'jumpblocks' ), keywords: 'background color fill', themeColors } ),
				borderSetting( { keywords: 'image frame', themeColors } ),
				boxSetting( { id: 'radius', label: __( 'Corners', 'jumpblocks' ), keywords: 'radius corner round rounded', map: RADIUS_CORNERS, kind: 'corners', steps: UI.RADIUS_STEPS } ),
				// The library's Shadow (QA 2026-11-20), then which edge it follows once there is one.
				...imageShadow( themeColors ),
			],
		},
		{
			id: 'filter',
			tab: 'styles',
			title: __( 'Filter and overlay', 'jumpblocks' ),
			controls: [
				// The block's own image with the real filter applied, not a stock swatch.
				{
					...tilesSetting( { id: 'filterPreset', label: __( 'Filter', 'jumpblocks' ), keywords: 'filter mono grayscale sepia warm vivid saturate tint', columns: 4, options: [] } ),
					render: ( ctx ) =>
						tilesSetting( {
							id: 'filterPreset',
							label: __( 'Filter', 'jumpblocks' ),
							columns: 4,
							defaultValue: 'none',
							options: FILTERS.map( ( [ value, label, filter ] ) => ( {
								value,
								label,
								picture: <span className="jb-filter__sample" style={ { ...sample( ctx.attributes ), filter } } />,
							} ) ),
						} ).render( ctx ),
				},
				countSetting( { id: 'filterStrength', label: __( 'Strength (%)', 'jumpblocks' ), keywords: 'strength amount intensity filter', min: 0, max: 100, step: 5, defaultValue: 100, when: ( attributes ) => 'none' !== ( attributes.filterPreset ?? 'none' ) } ),
				colorSetting( { id: 'overlayColor', label: __( 'Overlay', 'jumpblocks' ), keywords: 'overlay tint color wash', themeColors } ),
				dropdownSetting( {
					id: 'overlayBlend',
					label: __( 'Blend', 'jumpblocks' ),
					keywords: 'blend mode multiply screen overlay',
					placeholder: 'normal',
					inline: true,
					items: BLENDS.map( ( mode ) => ( { value: mode, label: mode } ) ),
					when: ( attributes ) => Boolean( attributes.overlayColor ),
				} ),
			],
		},
		{
			id: 'mask',
			tab: 'styles',
			title: __( 'Mask', 'jumpblocks' ),
			controls: [
				{
					...tilesSetting( { id: 'maskShape', label: __( 'Shape', 'jumpblocks' ), keywords: 'mask shape circle diamond hexagon star clip slant parallelogram', columns: 4, options: [] } ),
					render: ( ctx ) =>
						tilesSetting( {
							id: 'maskShape',
							label: __( 'Shape', 'jumpblocks' ),
							columns: 4,
							options: [ '', ...MASKS ].map( ( shape ) => ( {
								value: shape,
								label: shape || __( 'None', 'jumpblocks' ),
								picture: <span className="jb-mask__sample" data-shape={ shape || 'none' } style={ sample( ctx.attributes ) } />,
							} ) ),
						} ).render( ctx ),
				},
				countSetting( { id: 'maskSlant', label: __( 'Slant (%)', 'jumpblocks' ), keywords: 'slant lean angle parallelogram skew', min: 0, max: 40, defaultValue: 16, when: ( attributes ) => 'slant' === attributes.maskShape } ),
				switchSetting( { id: 'maskSlantFlip', label: __( 'Lean left', 'jumpblocks' ), keywords: 'flip mirror direction slant', when: ( attributes ) => 'slant' === attributes.maskShape } ),
			],
		},
		{
			id: 'caption',
			tab: 'styles',
			title: __( 'Caption', 'jumpblocks' ),
			controls: [
				colorSetting( { id: 'captionColor', label: __( 'Color', 'jumpblocks' ), keywords: 'caption color text', themeColors } ),
				...typeControls( { prefix: 'caption', only: [ 'fontSize' ], keywords: 'caption' } ),
				trackSetting( {
					id: 'captionAlign',
					label: __( 'Alignment', 'jumpblocks' ),
					keywords: 'caption align left center right',
					responsive: true,
					iconOnly: true,
					options: [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
					],
				} ),
			],
		},
		{
			id: 'placement',
			tab: 'layout',
			title: __( 'Alignment', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'alignment',
					label: __( 'Alignment', 'jumpblocks' ),
					keywords: 'align left center right placement',
					defaultValue: 'start',
					iconOnly: true,
					options: [
						{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: 'alignRight' },
					],
				} ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'padding', label: __( 'Padding', 'jumpblocks' ), keywords: 'padding inner space', map: PADDING_SIDES, steps: UI.SPACING_STEPS } ),
				marginBox( MARGIN_SIDES, 'margin outer space' ),
			],
		},
		{
			id: 'accessibility',
			tab: 'advanced',
			title: __( 'Accessibility', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'alt', label: __( 'Alt text', 'jumpblocks' ), keywords: 'alt alternative text screen reader accessible describe decorative', long: true, when: ( attributes ) => ! attributes.altFollowsLibrary } ),
				switchSetting( { id: 'altFollowsLibrary', label: __( 'Follow the media library', 'jumpblocks' ), keywords: 'alt dynamic library sync follow' } ),
			],
		},
		{
			id: 'link',
			tab: 'advanced',
			title: __( 'Link', 'jumpblocks' ),
			controls: [
				textSetting( { id: 'linkUrl', label: __( 'Link', 'jumpblocks' ), keywords: 'link url href anchor', long: true, type: 'url', placeholder: 'https://' } ),
				switchSetting( { id: 'lightbox', label: __( 'Open in a lightbox', 'jumpblocks' ), keywords: 'lightbox enlarge zoom popup full size', when: ( attributes ) => ! attributes.linkUrl } ),
				switchSetting( { id: 'linkTarget', label: __( 'Open in a new tab', 'jumpblocks' ), keywords: 'target blank new tab window', on: '_blank', when: ( attributes ) => Boolean( attributes.linkUrl ) } ),
				textSetting( { id: 'rel', label: __( 'Link relationship', 'jumpblocks' ), keywords: 'rel nofollow sponsored noopener', placeholder: 'nofollow', when: ( attributes ) => Boolean( attributes.linkUrl ) } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}

export default imagePanels;
