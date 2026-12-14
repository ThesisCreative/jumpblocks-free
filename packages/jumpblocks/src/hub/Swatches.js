/**
 * The Colors canvas: grouped swatch cards, hex inside the chip.
 *
 * ## Why the palette draws no blocks
 *
 * Every other preview hands blocks to `BlockPreview`, because a width or a link color is only
 * legible as a constraint on something. A color is not: the swatch **is** the subject. This canvas
 * used to build a stack of Text blocks with their backgrounds set, which put ten colors through a
 * block, an iframe and a layout engine to arrive at ten rectangles.
 *
 * ## Why three groups
 *
 * The flat ten-row list mixed three different kinds of thing and distinguished none of them, so
 * `neutral-100 … neutral-900` read as five unrelated colors instead of one scale — and nothing said
 * that editing Base moves five other tokens. `Tokens::color_groups()` owns the split, because which
 * colors are chosen and which are generated is token architecture (ADR-011), not presentation.
 *
 * ## Why the hex sits inside the chip
 *
 * One line saved per tile, and a label drawn *on* the color it names can never drift from it. The
 * cost is that the label has to stay legible on any color a user picks, which is what `readableOn`
 * is for.
 */

import { contrastRatio } from '@jumpblocks/controls';

/**
 * White or ink, whichever actually reads on this color.
 *
 * Measured rather than guessed at a brightness threshold. A threshold is one number that has to be
 * right for every hue at once, and it is wrong at the edges — mid-tone yellows and cyans sit near
 * any cutoff you pick and flip to the less readable of the two. Asking which candidate has the
 * higher contrast ratio is the same question WCAG asks and costs one more comparison.
 *
 * `contrastRatio()` comes from the controls package, which already owns this math for the
 * inspector's contrast warning. A second implementation here would be a second opinion about
 * legibility, and they would disagree eventually.
 *
 * @param {string} background Swatch color.
 * @return {string} A hex that reads on it.
 */
export function readableOn( background ) {
	const light = '#ffffff';
	const dark = '#14161a';

	// An unparseable color returns null rather than a ratio; ink on an unknown ground is the safer
	// of the two guesses, since the card sits on a white panel.
	return ( contrastRatio( light, background ) ?? 0 ) > ( contrastRatio( dark, background ) ?? 0 )
		? light
		: dark;
}

/**
 * @param {Object}   props        Component props.
 * @param {Object[]} props.groups `{ id, label, cells }`.
 * @return {Element} The canvas.
 */
export function Swatches( { groups } ) {
	return (
		<div className="jumpblocks-hub__swatches">
			{ groups.map( ( group ) => (
				<section
					key={ group.id }
					className="jumpblocks-hub__preview-group"
					data-group={ group.id }
				>
					<h3 className="jumpblocks-hub__preview-heading">{ group.label }</h3>

					<div className="jumpblocks-hub__swatch-grid">
						{ group.cells.map( ( cell ) => (
							<figure
								key={ cell.id }
								className="jumpblocks-hub__swatch"
								data-color={ cell.id }
							>
								<div
									className="jumpblocks-hub__swatch-chip"
									style={ {
										background: cell.value,
										color: readableOn( cell.value ),
									} }
								>
									{ cell.value }
								</div>

								<figcaption className="jumpblocks-hub__swatch-caption">
									<span className="jumpblocks-hub__swatch-name">
										{ cell.label }
									</span>
									{ cell.usedFor && (
										/*
										 * One clause here, all of them in the tooltip. `primary`
										 * alone has four true clauses and they would run to five
										 * lines in this column; truncating would leave a sentence
										 * that reads as the whole story and is not.
										 */
										<span
											className="jumpblocks-hub__swatch-use"
											title={ cell.usedForFull }
										>
											{ cell.usedFor }
										</span>
									) }
								</figcaption>
							</figure>
						) ) }
					</div>
				</section>
			) ) }
		</div>
	);
}

export default Swatches;
