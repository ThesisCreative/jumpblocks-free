/**
 * The Typography canvas: one continuous page with a label gutter. ADR-046.
 *
 * ## Why a page rather than a list of rows
 *
 * It was a row per level, each ruled off with its own status line, which made eight specimens and no
 * page. Type is judged in company — a heading is too heavy *next to its body copy*, never on its own
 * — so the levels run together with real paragraphs between them and the tags move to a gutter.
 *
 * ## Why not `BlockPreview`
 *
 * The same reason the button samples left their iframes (ADR-043), and sharper here: our type scale
 * is fluid — `--jb--font-size--large` is `clamp( 1.5rem, 1.426rem + 0.37vw, 1.75rem )` — and `vw`
 * resolves against the containing document. An iframed specimen renders every size at its phone end,
 * on the one canvas whose whole job is judging how big the type is.
 *
 * ## What it cannot show, and says so
 *
 * A role nobody has set emits no CSS at all, deliberately, so the theme keeps it. The hub does not
 * know what the theme does — so an unset role here falls to the *browser's* default, not the site's.
 * The gutter says "theme" under those tags rather than letting the specimen read as authoritative.
 */

import { Fragment } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * @param {Object}   props            Component props.
 * @param {Object[]} props.rows       `{ id, tag, text, style, set, label }`, in reading order.
 * @param {string}   [props.selected] The role the panel is editing, marked in the gutter.
 * @return {Element} The specimen.
 */
export function Specimen( { rows, selected } ) {
	return (
		<div className="jumpblocks-hub__specimen">
			{ rows.map( ( row ) => {
				const Tag = row.tag;

				return (
					<Fragment key={ row.id }>
						{ /*
						   * Two cells per level in one grid, rather than a wrapper each. A wrapper
						   * per level would make the gutter column as wide as its own label instead
						   * of aligning every tag down a single edge.
						   *
						   * A continuation paragraph emits an empty gutter cell: it is more body
						   * copy, not a second Body role, and tagging it twice would say otherwise.
						   */ }
						<div
							className="jumpblocks-hub__specimen-gutter"
							data-role={ row.role }
							data-current={ row.role === selected ? 'true' : undefined }
							aria-hidden="true"
						>
							{ row.label && (
								<>
									<span className="jumpblocks-hub__specimen-tag">
										{ row.label }
									</span>
									{ ! row.set && (
										<span className="jumpblocks-hub__specimen-unset">
											{ __( 'theme', 'jumpblocks' ) }
										</span>
									) }
								</>
							) }
						</div>

						<Tag
							className="jumpblocks-hub__specimen-sample"
							data-role={ row.role }
							style={ row.style }
						>
							{ row.text }
						</Tag>
					</Fragment>
				);
			} ) }
		</div>
	);
}

export default Specimen;
