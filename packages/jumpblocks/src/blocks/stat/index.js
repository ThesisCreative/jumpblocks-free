/**
 * Stat+ (2026-11-17, ADR-112): a number that stands on its own.
 *
 * The canvas draws what `render.php` prints, part for part: the same formatter (`numberFormat.mjs`, the
 * twin of `NumberFormat.php`), the same ring and bar from `--jb-stat-pct`, the same icon. The
 * label and description are inner blocks, so they are ordinary Text blocks with every setting Text has.
 *
 * The canvas shows the finished state. The count is JumpBlocks Pro's, on the page, on scroll.
 */

import { registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { row, stack } from '@wordpress/icons';

import { InspectorShell, resolve, setAt, toCss, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import './style.css';
import { statPanels } from './panels.js';
import { formatValue, parseNumber } from '../../shared/numberFormat.mjs';
import { findIcon, iconSvgProps } from '../../shared/IconMark.js';
import { statIcon } from '../../shared/icons.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, toolbarIcon } from '../../shared/toolbar/index.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import deprecated from './deprecated/index.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { gradientGates, gradientMap, gradientNumber } from '../../shared/gradientParts.js';

const SCHEMA_VERSION = 2;

/** Attribute => custom property. The same map as `render.php`. */
export const STAT_STYLE_MAP = {
	valueFontSize: '--jb-stat-value-size',
	valueFontFamily: '--jb-stat-value-family',
	valueFontWeight: '--jb-stat-value-weight',
	valueColor: '--jb-stat-value-color',
	ringSize: '--jb-stat-ring',
	barHeight: '--jb-stat-bar-height',
	barRadius: '--jb-stat-bar-radius',
	trackColor: '--jb-stat-track',
	fillColor: '--jb-stat-fill',
	iconSize: '--jb-stat-icon-size',
	iconColor: '--jb-stat-icon-color',
	textAlign: '--jb-stat-align',
	marginBlockStart: '--jb-stat-margin-bs',
	marginBlockEnd: '--jb-stat-margin-be',
	...gradientMap( 'value', 'jb-stat-value-grad' ),
	...gradientMap( 'fill', 'jb-stat-fill-grad' ),
};

/**
 * The ring's SVG gradient, as `render.php` writes it: stops read the same custom properties as the
 * bar's; angle and offsets are the widest screen size's.
 *
 * @param {Object} props            Props.
 * @param {Object} props.attributes Block attributes.
 * @param {Object} props.gates      `gradientGates()` for the fill.
 * @return {?Element} Defs, or null with no fill gradient.
 */
function RingGradient( { attributes, gates } ) {
	const type = gates[ 'data-fill-gradient' ];
	if ( ! type ) {
		return null;
	}
	const stops = [
		[ 'from', gradientNumber( attributes.fillGradientFromPosition, 0 ) ],
		...( gates[ 'data-fill-gradient-via' ] ? [ [ 'via', gradientNumber( attributes.fillGradientViaPosition, 50 ) ] ] : [] ),
		[ 'to', gradientNumber( attributes.fillGradientToPosition, 100 ) ],
	].map( ( [ part, at ] ) => <stop key={ part } className={ `jb-stat__stop jb-stat__stop--${ part }` } offset={ `${ at }%` } /> );
	const id = `jb-stat-grad-${ attributes.uniqueId }`;
	return (
		<defs>
			{ 'radial' === type ? (
				<radialGradient id={ id } cx="0.5" cy="0.5" r="0.5">{ stops }</radialGradient>
			) : (
				<linearGradient id={ id } gradientTransform={ `rotate(${ gradientNumber( attributes.fillGradientAngle, 135 ) } 0.5 0.5)` }>{ stops }</linearGradient>
			) }
		</defs>
	);
}

/** The label a new Stat starts with: a Text, so it has every setting Text has. */
const TEMPLATE = [ [ 'jumpblocks/text', { content: __( 'Projects delivered', 'jumpblocks' ), tagName: 'p' } ] ];

/**
 * The number options, with the site's separators (`NumberFormat::separators()`).
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Options for `formatValue()`.
 */
export function numberOptions( attributes ) {
	const separators = window.jumpBlocksDesign?.numbers ?? {};
	return {
		thousands: separators.thousands ?? ',',
		decimal: separators.decimal ?? '.',
		decimals: attributes.decimals ?? null,
		abbreviate: attributes.abbreviate ?? 'none',
		grouping: false !== attributes.grouping,
		prefix: attributes.prefix ?? '',
		suffix: attributes.suffix ?? '',
	};
}

/**
 * The block's custom properties at a breakpoint, plus the fill.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Current breakpoint.
 * @return {Object} Inline style.
 */
function statStyle( attributes, breakpoint ) {
	const style = {};
	for ( const [ name, property ] of Object.entries( STAT_STYLE_MAP ) ) {
		const value = toCss( resolve( attributes[ name ], breakpoint ) );
		// An unset attribute emits nothing: an empty string would define the property as empty.
		if ( undefined !== value && null !== value && '' !== value ) {
			style[ property ] = value;
		}
	}

	const value = parseNumber( attributes.value ?? 75 );
	const goal = parseNumber( attributes.goal ?? 100 ) ?? 0;
	const pct = null !== value && goal > 0 ? Math.max( 0, Math.min( 100, ( value / goal ) * 100 ) ) : 0;
	style[ '--jb-stat-pct' ] = String( Math.round( pct * 100 ) / 100 );
	style[ '--jb-stat-thickness' ] = String( Math.max( 1, Math.min( 50, attributes.ringThickness ?? 10 ) ) );

	return style;
}

function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();

	const visual = [ 'ring', 'bar' ].includes( attributes.visual ) ? attributes.visual : 'none';
	const icon = 'ring' === visual ? null : findIcon( attributes.iconName );
	let iconPosition = 'none';
	if ( icon ) {
		iconPosition = 'start' === attributes.iconPosition ? 'start' : 'above';
	}

	const blockProps = useBlockProps( {
		className: 'jb-stat-block',
		style: statStyle( attributes, breakpoint ),
		'data-visual': visual,
		'data-layout': 'beside' === attributes.layout ? 'beside' : 'stacked',
		...gradientGates( attributes, 'value', 'value-gradient' ),
		...gradientGates( attributes, 'fill', 'fill-gradient' ),
	} );
	const ringGradient = 'ring' === visual ? gradientGates( attributes, 'fill', 'fill-gradient' ) : {};
	const contentProps = useInnerBlocksProps( { className: 'jb-stat__content' }, { template: TEMPLATE } );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Visual', 'jumpblocks' ) }
						value={ visual }
						onChange={ ( next ) => setAttributes( { visual: next } ) }
						options={ [
							{ value: 'none', label: __( 'Number only', 'jumpblocks' ), icon: toolbarIcon( 'kit:none' ) },
							{ value: 'ring', label: __( 'Ring', 'jumpblocks' ), icon: toolbarIcon( 'ring' ) },
							{ value: 'bar', label: __( 'Bar', 'jumpblocks' ), icon: toolbarIcon( 'bar' ) },
						] }
					/>
					<ToolbarChoice
						label={ __( 'Layout', 'jumpblocks' ) }
						value={ attributes.layout }
						fallback="stacked"
						onChange={ ( next ) => setAttributes( { layout: next } ) }
						options={ [
							{ value: 'stacked', label: __( 'Stacked', 'jumpblocks' ), icon: stack },
							{ value: 'beside', label: __( 'Beside', 'jumpblocks' ), icon: row },
						] }
					/>
				</ToolbarGroup>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Align', 'jumpblocks' ) }
						responsive
						value={ resolve( attributes.textAlign, breakpoint ) }
						fallback="start"
						onChange={ ( next ) => setAttributes( { textAlign: setAt( attributes.textAlign, breakpoint, next ) } ) }
						options={ [
							{ value: 'start', label: __( 'Align left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
							{ value: 'center', label: __( 'Align center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
							{ value: 'end', label: __( 'Align right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
						] }
					/>
				</ToolbarGroup>
				<StyleClipboardMenu
					blockName={ metadata.name }
					blockTitle={ metadata.title }
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</BlockControls>

			<InspectorControls>
				<InspectorShell
					panels={ statPanels( { themeColors } ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<div { ...blockProps }>
				<div className="jb-stat__head" data-icon={ iconPosition }>
					{ icon && (
						<span className="jb-stat__icon" aria-hidden="true">
							<svg
								xmlns="http://www.w3.org/2000/svg"
								{ ...iconSvgProps( icon ) }
								focusable="false"
								dangerouslySetInnerHTML={ { __html: icon.body } }
							/>
						</span>
					) }
					<div className="jb-stat__main">
						<div className="jb-stat__figure">
							{ 'ring' === visual && (
								<svg
									className="jb-stat__ring"
									viewBox="0 0 100 100"
									aria-hidden="true"
									focusable="false"
									style={ ringGradient[ 'data-fill-gradient' ] ? { '--jb-stat-ring-paint': `url(#jb-stat-grad-${ attributes.uniqueId })` } : undefined }
								>
									<RingGradient attributes={ attributes } gates={ ringGradient } />
									<circle className="jb-stat__track" cx="50" cy="50" r="45" pathLength="100" />
									<circle className="jb-stat__fill" cx="50" cy="50" r="45" pathLength="100" />
								</svg>
							) }
							<span className="jb-stat__value" title={ __( 'Change the number in the sidebar: Layout › Numbers › Value', 'jumpblocks' ) }>{ formatValue( attributes.value ?? 75, numberOptions( attributes ) ) }</span>
						</div>
						{ 'bar' === visual && (
							<div className="jb-stat__bar" aria-hidden="true">
								<div className="jb-stat__fill" />
							</div>
						) }
					</div>
				</div>
				<div { ...contentProps } />
			</div>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: statIcon,
	edit: Edit,
	// Dynamic: the inner blocks are saved, everything else is drawn by `render.php`.
	save: () => <InnerBlocks.Content />,
	deprecated,
} );
