/**
 * The Custom CSS section — the escape hatch, on every block.
 *
 * ADR-056, widened to every block by ADR-094. The rationale for having one at all, and the sanitizing it goes through, are in
 * `Styles\CustomCss`; this is the field.
 *
 * ## Why the section can be absent entirely
 *
 * Writing CSS is `unfiltered_html`, the same bar core sets for the HTML block. The answer comes
 * from PHP — `window.jumpBlocksDesign.customCss`, computed by the *same function* that gates
 * rendering — rather than from a second capability check here. A control that offers something the
 * page will drop is the lie Principle 5 names, and computing the answer twice is how that lie gets
 * written by accident.
 *
 * When the answer is no there is no section, not a disabled one. A disabled field says "you could
 * have this"; the honest message is that this block has no CSS field for you.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

export const canWriteCustomCss = () =>
	Boolean( window.jumpBlocksDesign?.customCss );

/**
 * The Custom CSS section, or null when this session may not write CSS.
 *
 * @return {Object|null} A panel section, or null to omit it.
 */
export function customCssSection() {
	if ( ! canWriteCustomCss() ) {
		return null;
	}

	return {
		id: 'customCss',
		tab: 'advanced',
		title: __( 'Custom CSS', 'jumpblocks' ),
		controls: [
			{
				id: 'customCss',
				library: true,
				label: __( 'CSS', 'jumpblocks' ),
				keywords: 'css custom code style escape hatch selector sticky scope',
				// The approved code field (Phase 2, 2026-11-19). The scoping rule lives in the
				// placeholder; the old help and warning notes moved to the docs.
				render: ( ctx ) => (
					<UI.Row label={ __( 'CSS', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
						<UI.CodeField
							label={ __( 'CSS', 'jumpblocks' ) }
							state={ ctx.state }
							value={ ctx.attributes.customCss ?? '' }
							placeholder={ `position: sticky;\n\nselector .child { … }\n${ __( '“selector” is this block.', 'jumpblocks' ) }` }
							onChange={ ( next ) => ctx.setAttributes( { customCss: next.trim() ? next : undefined } ) }
						/>
					</UI.Row>
				),
			},
		],
	};
}

export default customCssSection;
