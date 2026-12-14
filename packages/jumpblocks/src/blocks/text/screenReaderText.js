/**
 * The Screen Reader Text format (2026-11-16).
 *
 * Select words and they are heard but not seen: "(opens in a new tab)" after a link, a fuller name
 * for an abbreviation. A format rather than a block option, so it works in any rich text — Text+,
 * a heading, a core paragraph. The CSS is in the base layer, which every page and the editor canvas
 * load (`BaseLayer::format_rules()`); in the editor the words stay visible, dimmed and outlined.
 */

import { registerFormatType, toggleFormat } from '@wordpress/rich-text';
import { RichTextToolbarButton } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { unseen } from '@wordpress/icons';

export const SCREEN_READER_FORMAT = 'jumpblocks/screen-reader-text';

/**
 * Register the format once.
 */
export function registerScreenReaderFormat() {
	registerFormatType( SCREEN_READER_FORMAT, {
		title: __( 'Screen Reader Text', 'jumpblocks' ),
		tagName: 'span',
		className: 'jb-sr-only',
		edit( { isActive, value, onChange, onFocus } ) {
			return (
				<RichTextToolbarButton
					icon={ unseen }
					title={ __( 'Screen Reader Text', 'jumpblocks' ) }
					onClick={ () => {
						onChange( toggleFormat( value, { type: SCREEN_READER_FORMAT } ) );
						onFocus();
					} }
					isActive={ isActive }
				/>
			);
		},
	} );
}
