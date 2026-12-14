/**
 * Per-column width and alignment. ADR-039.
 *
 * Kadence spends nine attributes on alignment — header, body and caption, each times three
 * breakpoints — and still cannot right-align a single price column. Alignment is a property of a
 * *column*, because what decides it is what the column contains: numbers right, text left. So it is
 * asked once per column here, and the nine global attributes do not exist.
 *
 * Widths are not responsive, and that is a decision rather than an omission. A per-breakpoint width
 * would need `nth-child` rules inside media queries, and generated instance CSS reaches the page but
 * never the canvas (ADR-029). Below the width where the columns stop fitting, the table scrolls —
 * so a second set of widths would have very little left to do.
 */

import { __, sprintf } from '@wordpress/i18n';

import {
	SizeField,
	ToggleGroupControl,
	ToggleGroupControlOptionIcon,
	NEXT_CONTROL_PROPS,
} from '@jumpblocks/controls';

import { toolbarIcon } from '../../shared/toolbar/index.js';

import { columnCount, normalizeGrid } from './grid.js';

const ALIGN = [
	{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
	{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
	{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
];

/**
 * Write one entry of a column-parallel array without disturbing its neighbors.
 *
 * @param {Array}  list  Current array.
 * @param {number} index Column index.
 * @param {*}      value New value.
 * @return {Array|undefined} New array, or undefined when nothing is left in it.
 */
function writeAt( list, index, value ) {
	const next = [ ...( list ?? [] ) ];
	while ( next.length <= index ) {
		next.push( undefined );
	}
	next[ index ] = value;

	while ( next.length && ( undefined === next[ next.length - 1 ] || '' === next[ next.length - 1 ] ) ) {
		next.pop();
	}

	return next.length ? next : undefined;
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @return {Element} The control.
 */
export function ColumnList( { attributes, setAttributes } ) {
	const width = columnCount( normalizeGrid( attributes.rows ) );

	if ( ! width ) {
		return (
			<p className="jb-table__empty-note">
				{ __( 'Add a column and it will be listed here.', 'jumpblocks' ) }
			</p>
		);
	}

	return (
		<div className="jb-table__columns">
			{ Array.from( { length: width }, ( _, column ) => (
				<div className="jb-table__column-row" key={ column }>
					<span className="jb-table__column-label">
						{ sprintf(
							/* translators: %d: column number, one-based. */
							__( 'Column %d', 'jumpblocks' ),
							column + 1,
						) }
					</span>

					<SizeField
						label={ __( 'Width', 'jumpblocks' ) }
						hideLabel
						hideBreakpoints
						value={ attributes.columnWidths?.[ column ] }
						onChange={ ( next ) =>
							setAttributes( { columnWidths: writeAt( attributes.columnWidths, column, next ) } )
						}
					/>

					<ToggleGroupControl
						label={ sprintf(
							/* translators: %d: column number, one-based. */
							__( 'Alignment of column %d', 'jumpblocks' ),
							column + 1,
						) }
						hideLabelFromVision
						isBlock
						value={ attributes.columnAlign?.[ column ] ?? 'start' }
						onChange={ ( next ) =>
							setAttributes( { columnAlign: writeAt( attributes.columnAlign, column, next ) } )
						}
						{ ...NEXT_CONTROL_PROPS }
					>
						{ ALIGN.map( ( choice ) => (
							<ToggleGroupControlOptionIcon
								key={ choice.value }
								value={ choice.value }
								label={ choice.label }
								icon={ choice.icon }
							/>
						) ) }
					</ToggleGroupControl>
				</div>
			) ) }
		</div>
	);
}

export default ColumnList;
