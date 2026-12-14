/**
 * The look a tabs block starts from. ADR-038.
 *
 * Kadence opens a freshly inserted Tabs block on a full-height "Select Initial Style" screen with
 * four line-drawn previews and a Skip above them. The idea is right — a tabs block has no obvious
 * default look, and choosing one from a picture beats hunting a Style dropdown — and two details of
 * the execution are not:
 *
 * - **Skip sits above the options**, where it reads as the first choice rather than the way out.
 *   Here it is a quiet link after them.
 * - **The previews are drawings of tabs.** These are real tabs, drawn by the block's own stylesheet
 *   with the preset applied, so the picture cannot drift from what the preset does. It is the same
 *   argument as Principle 5, one level down: a preview that is a separate illustration is a preview
 *   that can lie.
 *
 * Choosing is not final. Every preset only supplies `--jb-tabs-preset-*` fallbacks, so it is
 * re-selectable from the inspector and anything set there wins over it.
 */

import { __ } from '@wordpress/i18n';
import { Button } from '@wordpress/components';

const CHOICES = [
	{
		preset: 'boxed',
		layout: 'horizontal',
		label: __( 'Boxed', 'jumpblocks' ),
		description: __( 'Outlined tabs joined to a bordered panel.', 'jumpblocks' ),
	},
	{
		preset: 'bar',
		layout: 'horizontal',
		label: __( 'Bar', 'jumpblocks' ),
		description: __( 'A filled tab on a colored rule.', 'jumpblocks' ),
	},
	{
		preset: 'underline',
		layout: 'horizontal',
		label: __( 'Underline', 'jumpblocks' ),
		description: __( 'Labels with a line under the selected one.', 'jumpblocks' ),
	},
	{
		preset: 'boxed',
		layout: 'vertical',
		label: __( 'Side tabs', 'jumpblocks' ),
		description: __( 'Tabs down the left, content beside them.', 'jumpblocks' ),
	},
];

/**
 * One preview: three tabs drawn by the block's own stylesheet.
 *
 * The markup mirrors the real structure — `.jb-tabs` wrapper, `.jb-tabs__pane` children flattened
 * by `display: contents`, `.jb-tabs__trigger` labels, an `open` attribute on the selected one — so
 * the grid placement, the preset variables and the selected-tab rule that paint it are the same
 * rules that paint the block. A preview drawn as its own illustration is a preview that can drift
 * from what the preset actually does, which is Principle 5 one level down.
 *
 * `aria-hidden`, because the button around it already carries the name and the description. A
 * screen reader stepping through three empty spans four times over would be reading the sample
 * rather than the choice.
 *
 * @param {Object} props        Component props.
 * @param {string} props.preset Preset name.
 * @param {string} props.layout Horizontal or vertical.
 * @return {Element} The preview.
 */
function Preview( { preset, layout } ) {
	return (
		<span
			className="jb-tabs jb-tabs__preview"
			data-preset={ preset }
			data-layout={ 'vertical' === layout ? 'vertical' : undefined }
			style={ { '--jb-tabs-count': 3 } }
			aria-hidden="true"
		>
			{ [ 0, 1, 2 ].map( ( index ) => (
				// `open` as a bare attribute: `[open]` is an attribute selector, not a `<details>`
				// feature, so the real selected-tab rule matches this without knowing it is a span.
				<span key={ index } className="jb-tabs__pane" open={ 0 === index ? '' : undefined }>
					<span className="jb-tabs__trigger" />
				</span>
			) ) }
			<span className="jb-tabs__content" />
		</span>
	);
}

/**
 * @param {Object}   props          Component props.
 * @param {Function} props.onChoose Receives `{ presetStyle, layout }`, or `{}` for Skip.
 * @return {Element} The chooser.
 */
export function StyleChooser( { onChoose } ) {
	return (
		<div className="jb-tabs__chooser">
			<span className="jb-tabs__chooser-title">
				{ __( 'Pick a starting style', 'jumpblocks' ) }
			</span>

			<div className="jb-tabs__chooser-grid">
				{ CHOICES.map( ( choice ) => (
					<Button
						key={ `${ choice.preset }-${ choice.layout }` }
						className="jb-tabs__chooser-option"
						// The visible name is the accessible name (WCAG 2.5.3): "Underline" can be spoken to a
						// voice-control tool. The sentence stays as the description and the tooltip.
						label={ choice.label }
						description={ choice.description }
						showTooltip
						onClick={ () =>
							onChoose( {
								presetStyle: choice.preset,
								layout: choice.layout,
								styleChosen: true,
							} )
						}
					>
						<Preview preset={ choice.preset } layout={ choice.layout } />
						<span className="jb-tabs__chooser-label">{ choice.label }</span>
					</Button>
				) ) }
			</div>

			{ /*
			   * After the options, not before them. Skip is the escape hatch, and putting it first —
			   * as Kadence does — presents the way out as the leading choice.
			   */ }
			<Button
				variant="link"
				className="jb-tabs__chooser-skip"
				onClick={ () => onChoose( { styleChosen: true } ) }
			>
				{ __( 'Skip, I’ll style it myself', 'jumpblocks' ) }
			</Button>
		</div>
	);
}

export default StyleChooser;
