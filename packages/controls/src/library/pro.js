/**
 * A Pro teaser, compact: a name, a PRO badge, one sentence and a link (R12, ADR-084). ADR-129 §7.
 *
 * Moved here from Jumpstarter's `ProTeaser` so JumpBlocks can show the same row on its own (Header
 * Setup in the block editor, tier 1) without the theme. The theme's teaser now draws its compact
 * size with this, and keeps its full card.
 *
 * A teaser ships no part of the feature: never a disabled copy of a working control. That is the
 * line WordPress.org draws, and it is the one held everywhere.
 */

import { __, sprintf } from '@wordpress/i18n';
import { ExternalLink } from '@wordpress/components';

import { JumpstarterMark } from './brand.js';

/*
 * Styles: `pro-style.css`, inlined into the library's `style.css` (the plugin's `jumpblocks-ui`), and
 * imported on its own by Jumpstarter's teaser, which must look right with JumpBlocks absent.
 */

/**
 * @param {Object} props             Props.
 * @param {string} props.title       The feature's name.
 * @param {string} props.description One sentence on what it does.
 * @param {string} props.product     The product that has it ("JumpBlocks Pro").
 * @param {string} props.url         Where to learn more.
 * @param {string} [props.linkLabel] The link's words; "Learn about {product}" by default.
 * @return {Element} The row.
 */
export function ProTeaser( { title, description, product, url, linkLabel } ) {
	const label =
		linkLabel ??
		sprintf(
			/* translators: %s: a product name, such as JumpBlocks Pro. */
			__( 'Learn about %s', 'jumpblocks' ),
			product,
		);

	return (
		<div className="jb-ui-pro-row">
			<span className="jb-ui-pro-row__tile" aria-hidden="true">
				<JumpstarterMark size={ 20 } />
			</span>
			<div className="jb-ui-pro-row__text">
				<span className="jb-ui-pro-row__name">
					{ title }
					<span className="jb-ui-pro-badge">{ __( 'Pro', 'jumpblocks' ) }</span>
				</span>
				<span className="jb-ui-pro-row__desc">{ description }</span>
			</div>
			<ExternalLink href={ url }>{ label }</ExternalLink>
		</div>
	);
}
