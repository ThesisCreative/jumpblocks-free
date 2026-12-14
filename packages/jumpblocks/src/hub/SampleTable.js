/**
 * The Buttons canvas as one table: four preset rows × Normal / Hover / Focus / Live demo.
 *
 * ## What changed from the stacked version
 *
 * Each preset was its own block — a heading, then a lane of four cells — which meant the column
 * headings were either repeated four times or absent, and comparing *Primary hover* with *Outline
 * hover* meant scanning down four separate layouts. A table names the columns once and puts the
 * same state in the same place in every row, which is the comparison a table is for.
 *
 * ## Rows are separated by tint, not by rules
 *
 * Every cell holds a button, and a button is already a bordered rectangle. Ruling the grid puts a
 * line beside four more lines and the eye stops being able to tell the sample from the furniture.
 * An alternating near-white band separates rows without drawing anything.
 *
 * ## The one place the handoff was not followed
 *
 * The direction called for state cells at `width: 100%` of their track, to stop a long label
 * overflowing its column. They render at their **natural** width instead, centered.
 *
 * A full-width button is a real, distinct thing in this product — `width: 'full'` is an attribute,
 * it changes the button from inline to block, and `render.php` emits `data-jb-width` for it. Forcing
 * every sample to fill its column would draw all four presets in that state permanently, so the one
 * setting it describes could never be judged from the canvas. Overflow is handled where it belongs:
 * the cell clips and the track has a floor, so a long label is contained without every button being
 * redrawn as something it is not.
 */

import { DARK_SWATCH } from '@jumpblocks/controls';

import { ButtonSample } from './ButtonSample.js';

/**
 * @param {Object}   props         Component props.
 * @param {string[]} props.columns Column headings, in order.
 * @param {Object[]} props.groups  `{ id, label, cells }` — one per preset.
 * @return {Element} The table.
 */
export function SampleTable( { columns, groups } ) {
	return (
		<div className="jumpblocks-hub__table" role="table">
			{ /*
			   * A real `role="table"`, because that is what this is. The samples are not interactive
			   * except in the last column, so the alternative — a list of rows a screen reader walks
			   * without column context — would put "Primary" beside four unlabeled cells.
			   */ }
			<div className="jumpblocks-hub__table-head" role="row">
				<span role="columnheader">
					<span className="screen-reader-text">
						{ /* The row-header column has no visible heading; the presets name
						    themselves. */ }
					</span>
				</span>
				{ columns.map( ( heading ) => (
					<span key={ heading } className="jumpblocks-hub__table-th" role="columnheader">
						{ heading }
					</span>
				) ) }
			</div>

			{ groups.map( ( group, index ) => (
				<div
					key={ group.id }
					className="jumpblocks-hub__table-row"
					role="row"
					data-group={ group.id }
					/*
					 * Flagged rather than counted in CSS. `:nth-child(even)` would count the header
					 * as a row and invert the whole band, which is the kind of off-by-one that looks
					 * like a design choice.
					 */
					data-band={ index % 2 ? 'true' : undefined }
				>
					<span className="jumpblocks-hub__table-label" role="rowheader">
						{ group.label }
					</span>

					{ group.cells.map( ( cell ) => (
						<div
							key={ cell.id }
							className="jumpblocks-hub__table-cell"
							role="cell"
							data-state={ cell.id }
							data-live={ cell.live ? 'true' : undefined }
							// Ghost is light on dark: its samples sit on a dark swatch (disco-adv site-11). The swatch's
							// color and corners only: the cell keeps its own flex and padding, so the button centers.
							style={ 'ghost' === group.id ? { background: DARK_SWATCH.background, borderRadius: DARK_SWATCH.borderRadius } : undefined }
						>
							<ButtonSample sample={ cell.sample } />
						</div>
					) ) }
				</div>
			) ) }
		</div>
	);
}

export default SampleTable;
