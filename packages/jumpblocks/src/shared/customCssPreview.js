/**
 * Show every block's custom CSS in the canvas. ADR-094.
 *
 * Custom CSS is on every JumpBlocks block, and a rule the page applies but the canvas does not is
 * the lie Principle 5 names. Until this filter only the Column mirrored its CSS — Row, Header and
 * Navigation rendered theirs on the page and not in the editor.
 *
 * ## One filter, not one hook per block
 *
 * The same reason as `conditionalBadge.js`: `editor.BlockListBlock` wraps every block in the list,
 * so a block added later gets its preview without remembering to ask for it.
 */

import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';

import { useCustomCssPreview } from './customCss.js';

const withCustomCssPreview = createHigherOrderComponent(
	( BlockListBlock ) => ( props ) => {
		const ours = props.name?.startsWith( 'jumpblocks/' );
		useCustomCssPreview( props.clientId, ours ? props.attributes?.customCss : undefined );

		return <BlockListBlock { ...props } />;
	},
	'withCustomCssPreview',
);

addFilter( 'editor.BlockListBlock', 'jumpblocks/custom-css-preview', withCustomCssPreview );
