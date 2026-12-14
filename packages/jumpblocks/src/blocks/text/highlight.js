/**
 * The Highlight+ format — the one place this block styles something *inside* itself.
 *
 * **Named "Highlight+" on purpose.** WordPress core registers `core/text-color` under the
 * title *"Highlight"* (`wp-includes/js/dist/format-library.js`), which is the popover with Text
 * and Background tabs. Two toolbar entries both called "Highlight", behaving differently, is a
 * trap — and the difference matters:
 *
 * - **Core's** writes an inline color into the user's content. It is frozen there: a re-theme
 *   or a palette change can never reach it.
 * - **Ours** writes only `<mark class="jb-highlight">` and takes its colors from block
 *   attributes, so a palette change updates every highlight on the site.
 *
 * Core's is left registered and untouched — Principle 2 — but ours is named so a user can tell
 * them apart before they pick one. The `Pro` suffix is the project-wide convention for exactly
 * this situation; see ADR-014 for when it applies and when a plain name is correct.
 *
 * The colors live in the block inspector, not in this toolbar button. The button answers
 * *which words*; the sidebar answers *how they look*. That split is what keeps the color out of
 * the markup, and it is why there is no popover here.
 */

import { registerFormatType, toggleFormat } from '@wordpress/rich-text';
import { RichTextToolbarButton } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';

import { highlightIcon } from '../../shared/icons.js';

export const HIGHLIGHT_FORMAT = 'jumpblocks/highlight';

export function registerHighlightFormat() {
	registerFormatType( HIGHLIGHT_FORMAT, {
		title: __( 'Highlight+', 'jumpblocks' ),
		tagName: 'mark',
		className: 'jb-highlight',
		edit( { isActive, value, onChange, onFocus } ) {
			const onToggle = () => {
				onChange( toggleFormat( value, { type: HIGHLIGHT_FORMAT } ) );
				onFocus();
			};

			return (
				<RichTextToolbarButton
					// The icon itself, not the block-icon descriptor: `{ src, foreground }` is fine for a
					// block's icon but crashed the block the moment the ▾ format menu drew this item.
					icon={ highlightIcon?.src ?? highlightIcon }
					title={ __( 'Highlight+', 'jumpblocks' ) }
					onClick={ onToggle }
					isActive={ isActive }
				/>
			);
		},
	} );
}
