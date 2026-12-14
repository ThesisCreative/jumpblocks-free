/**
 * Chart (ADR-126): a bar chart from a table of numbers.
 *
 * The canvas draws the chart from `model.js`, which reads `rows` and the scale as `render.php` does,
 * and, while the block is selected, the Table's own grid under it to edit the numbers (paste from a
 * spreadsheet works). The first row names the series; the first column, the categories.
 */

import { registerBlockType } from '@wordpress/blocks';
import { BlockControls, InspectorControls, RichText, useBlockProps } from '@wordpress/block-editor';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { chartBar } from '@wordpress/icons';

import { InspectorShell, resolve, toCss, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import './style.css';
import { chartPanels } from './panels.js';
import { chartModel, formatTick, tickSteps, toNumber } from './model.js';
import { EditableGrid } from '../table/EditableGrid.js';
import { deleteColumn, deleteRow, insertColumn, insertRow, normalizeGrid } from '../table/grid.js';
import { chartIcon } from '../../shared/icons.js';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { ToolbarChoice, ToolbarGroup, ToolbarSwitch, toolbarIcon } from '../../shared/toolbar/index.js';
import { usePaletteColors } from '../../shared/usePaletteColors.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { gradientGates, gradientMap } from '../../shared/gradientParts.js';
import { formatValue, parseNumber } from '../../shared/numberFormat.mjs';

/** The chart types, for the toolbar's switcher. */
const TYPES = [
	[ 'bar', __( 'Bars', 'jumpblocks' ) ],
	[ 'dot', __( 'Dots', 'jumpblocks' ) ],
	[ 'line', __( 'Line', 'jumpblocks' ) ],
];

/** Attribute => custom property; `render.php` holds the same map. */
const STYLE_MAP = {
	height: '--jb-chart-height',
	barRadius: '--jb-chart-radius',
	textColor: '--jb-chart-text',
	gridColor: '--jb-chart-grid',
	marginBlockStart: '--jb-chart-margin-bs',
	marginBlockEnd: '--jb-chart-margin-be',
	barThickness: '--jb-chart-bar',
	...Object.fromEntries(
		[ [ 'title', 'title' ], [ 'label', 'cat' ], [ 'tick', 'tick' ], [ 'value', 'val' ] ].flatMap( ( [ part, stem ] ) => [
			[ `${ part }FontFamily`, `--jb-chart-${ stem }-family` ],
			[ `${ part }FontSize`, `--jb-chart-${ stem }-size` ],
			[ `${ part }FontWeight`, `--jb-chart-${ stem }-weight` ],
			[ `${ part }Color`, `--jb-chart-${ stem }-color` ],
		] ),
	),
	...gradientMap( 'value', 'jb-chart-value-grad' ),
	...gradientMap( 'bar', 'jb-chart-bar-grad' ),
};

/**
 * The number options, as `render.php` builds them: null on As typed, so values show as typed.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object|null} Options for `formatValue()`.
 */
function numberOptions( attributes ) {
	if ( ! attributes.formatNumbers ) {
		return null;
	}
	const separators = window.jumpBlocksDesign?.numbers ?? {};
	return {
		thousands: separators.thousands ?? ',',
		decimal: separators.decimal ?? '.',
		decimals: attributes.decimals ?? null,
		abbreviate: attributes.abbreviate ?? 'none',
		grouping: false !== attributes.grouping,
	};
}

/**
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Breakpoint being edited.
 * @return {Object} Inline style.
 */
function chartStyle( attributes, breakpoint ) {
	const style = {};
	for ( const [ name, property ] of Object.entries( STYLE_MAP ) ) {
		const value = toCss( resolve( attributes[ name ], breakpoint ) );
		if ( undefined !== value && null !== value && '' !== value ) {
			style[ property ] = value;
		}
	}
	return style;
}

/**
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @param {boolean}  props.isSelected    Whether the block is selected.
 * @return {Element} The edit view.
 */
function Edit( { attributes, setAttributes, clientId, isSelected } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: metadata.attributes.schemaVersion.default, attributes, setAttributes } );

	const themeColors = usePaletteColors();
	const [ breakpoint ] = useBreakpoint();
	const [ focus, setFocus ] = useState( { row: 1, column: 1 } );

	const model = chartModel( attributes, ( stored ) => toCss( stored ) );
	const prefix = attributes.valuePrefix ?? '';
	const suffix = attributes.valueSuffix ?? '';
	const type = [ 'dot', 'line' ].includes( attributes.chartType ) ? attributes.chartType : 'bar';
	const horizontal = 'line' !== type && 'horizontal' === attributes.orientation;
	const numbers = numberOptions( attributes );
	const tickText = ( n ) => ( numbers ? formatValue( n, { ...numbers, decimals: null } ) : formatTick( n ) );
	const valueText = ( text ) => ( numbers && null !== parseNumber( text ) ? formatValue( text, numbers ) : text );

	const blockProps = useBlockProps( {
		className: 'jb-chart',
		'data-orientation': horizontal ? 'horizontal' : 'vertical',
		'data-chart': 'bar' === type ? undefined : type,
		'data-stems': 'dot' === type && attributes.showStems ? '' : undefined,
		...gradientGates( attributes, 'value', 'value-gradient' ),
		...( 1 === ( model?.series ?? 1 ) ? gradientGates( attributes, 'bar', 'bar-gradient' ) : {} ),
		style: {
			...chartStyle( attributes, breakpoint ),
			// The gutters' sizes, counted as `render.php` counts them.
			'--jb-chart-tick-chars': model && ! attributes.hideGrid
				? Math.max( ...Array.from( { length: tickSteps( model.max ) + 1 }, ( unused, t ) => ( prefix + tickText( ( model.max * t ) / tickSteps( model.max ) ) + suffix ).length ) )
				: 0,
			'--jb-chart-label-chars': model ? Math.max( 1, ...model.rows.map( ( row ) => String( row[ 0 ] ?? '' ).length ) ) : 1,
		},
	} );

	const grid = normalizeGrid( attributes.rows );
	// The Table's grid helpers take `{ rows }` and return a patch; the chart keeps only `rows`.
	const setGrid = ( patch ) => setAttributes( { rows: patch.rows } );
	// The Table's grid, shown the chart's data: a header row and column, the title as its caption.
	// The title is edited on the chart itself, so the grid shows no caption row.
	const gridAttributes = { rows: attributes.rows, headerRow: true, headerColumn: true, noCaption: true };
	const gridSet = ( patch ) => setAttributes( 'rows' in patch ? { rows: patch.rows } : {} );

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Chart type', 'jumpblocks' ) }
						showText
						value={ type }
						onChange={ ( value ) => setAttributes( { chartType: 'bar' === value ? undefined : value } ) }
						options={ TYPES.map( ( [ value, label ] ) => ( { value, label } ) ) }
					/>
					{ 'line' !== type && (
						<ToolbarChoice
							label={ __( 'Orientation', 'jumpblocks' ) }
							value={ horizontal ? 'horizontal' : 'vertical' }
							onChange={ ( value ) => setAttributes( { orientation: 'horizontal' === value ? value : undefined } ) }
							options={ [
								{ value: 'vertical', label: __( 'Vertical bars', 'jumpblocks' ), icon: chartBar },
								{ value: 'horizontal', label: __( 'Horizontal bars', 'jumpblocks' ), icon: toolbarIcon( 'chartHorizontal' ) },
							] }
						/>
					) }
					<ToolbarSwitch
						label={ __( 'Show values', 'jumpblocks' ) }
						text={ __( '123', 'jumpblocks' ) }
						checked={ !! attributes.showValues }
						onChange={ ( showValues ) => setAttributes( { showValues } ) }
					/>
				</ToolbarGroup>
				<StyleClipboardMenu blockName={ metadata.name } blockTitle={ metadata.title } attributes={ attributes } setAttributes={ setAttributes } />
			</BlockControls>

			<InspectorControls>
				<InspectorShell
					panels={ chartPanels( { themeColors, series: model?.series ?? 1 } ) }
					defaultTab="layout"
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<figure { ...blockProps }>
				{ ( attributes.title || isSelected ) && (
					<RichText
						tagName="figcaption"
						className="jb-chart__title"
						value={ attributes.title ?? '' }
						onChange={ ( title ) => setAttributes( { title: title || undefined } ) }
						placeholder={ __( 'Chart title', 'jumpblocks' ) }
						allowedFormats={ [] }
						withoutInteractiveFormatting
					/>
				) }
				{ model && (
					<div className="jb-chart__plot" aria-hidden="true">
						{ ! attributes.hideGrid &&
							Array.from( { length: tickSteps( model.max ) + 1 }, ( unused, t ) => {
								const steps = tickSteps( model.max );
								return (
									<span key={ t } className="jb-chart__tick" style={ { '--t': String( Math.round( ( t / steps ) * 10000 ) / 10000 ) } }>
										<span className="jb-chart__tick-label">{ prefix + tickText( ( model.max * t ) / steps ) + suffix }</span>
									</span>
								);
							} ) }
						<div className="jb-chart__groups">
							{ 'line' === type && (
								<svg className="jb-chart__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
									{ Array.from( { length: model.series }, ( unused, s ) => (
										<polyline
											key={ s }
											style={ { '--c': model.color( s ) } }
											points={ model.rows
												.map( ( row, r ) => [ r, toNumber( row[ s + 1 ] ?? '' ) ] )
												.filter( ( [ , value ] ) => null !== value )
												.map( ( [ r, value ] ) => `${ ( ( r + 0.5 ) / model.rows.length ) * 100 },${ ( 1 - Math.min( 1, Math.max( 0, value / model.max ) ) ) * 100 }` )
												.join( ' ' ) }
										/>
									) ) }
								</svg>
							) }
							{ model.rows.map( ( row, r ) => (
								<div key={ r } className="jb-chart__group">
									<div className="jb-chart__bars">
										{ Array.from( { length: model.series }, ( unused, s ) => {
											const text = row[ s + 1 ] ?? '';
											const value = toNumber( text );
											const share = null === value ? 0 : Math.min( 1, Math.max( 0, value / model.max ) );
											return (
												<span key={ s } className="jb-chart__bar" data-empty={ null === value ? '' : undefined } style={ { '--v': String( Math.round( share * 10000 ) / 10000 ), '--c': model.color( s ) } }>
													{ attributes.showValues && null !== value && <span className="jb-chart__value">{ prefix + valueText( text ) + suffix }</span> }
												</span>
											);
										} ) }
									</div>
									<span className="jb-chart__label">{ row[ 0 ] }</span>
								</div>
							) ) }
						</div>
					</div>
				) }
				{ model && model.series > 1 && ! attributes.hideLegend && (
					<ul className="jb-chart__legend" aria-hidden="true">
						{ Array.from( { length: model.series }, ( unused, s ) => (
							<li key={ s } className="jb-chart__key" style={ { '--c': model.color( s ) } }>
								{ model.head[ s + 1 ] }
							</li>
						) ) }
					</ul>
				) }
				{ /* Inside the wrapper: a click on a cell outside it would deselect the block and unmount the grid. */ }
				{ isSelected && (
					<div className="jb-chart__editor jb-table" data-lines="outer rows columns">
						<EditableGrid
							attributes={ gridAttributes }
							setAttributes={ gridSet }
							focus={ focus }
							setFocus={ setFocus }
							edges={ {
								addRow: () => setGrid( insertRow( { rows: grid }, grid.length ) ),
								addColumn: () => setGrid( insertColumn( { rows: grid }, grid[ 0 ]?.length ?? 1 ) ),
								removeRow: ( index ) => setGrid( deleteRow( { rows: grid }, index ) ),
								removeColumn: ( index ) => setGrid( deleteColumn( { rows: grid }, index ) ),
								// One category and one series always stay: a chart with none draws nothing.
								canRemoveRow: grid.length > 2,
								canRemoveColumn: ( grid[ 0 ]?.length ?? 0 ) > 2,
								labels: {
									addRow: __( 'Add category', 'jumpblocks' ),
									addColumn: __( 'Add series', 'jumpblocks' ),
									removeRow: __( 'Remove category', 'jumpblocks' ),
									removeColumn: __( 'Remove series', 'jumpblocks' ),
								},
							} }
						/>
					</div>
				) }
			</figure>

		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: chartIcon,
	edit: Edit,
	save: () => null,
} );
