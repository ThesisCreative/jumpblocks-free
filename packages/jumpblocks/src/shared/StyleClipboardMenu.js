/**
 * The Copy/Paste styles toolbar control.
 *
 * In the block toolbar rather than the inspector: it is an action on the block, not a setting,
 * and it is reached mid-flow while arranging sections — the same place Kadence puts it, for the
 * same reason.
 */

import { Button, Dropdown, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { __, sprintf } from '@wordpress/i18n';
import { copy as copyIcon } from '@wordpress/icons';

import { KitIcon } from '@jumpblocks/controls';

import { copyStyles, pasteStyles, readStyles, resetStyles, styleAttributes } from './styleTransfer.js';
import { toolbarIcon } from './toolbar/icons.js';
import './toolbar/toolbar.css';

/**
 * @param {Object}   props               Component props.
 * @param {string}   props.blockName     Full block name.
 * @param {string}   props.blockTitle    Human-readable block title, for messages.
 * @param {Object}   props.attributes    Current attributes.
 * @param {Function} props.setAttributes Attribute setter.
 * @return {Element} Toolbar control.
 */
export function StyleClipboardMenu( { blockName, blockTitle, attributes, setAttributes } ) {
	const { createNotice } = useDispatch( noticesStore );

	const stored = readStyles();
	const pasteable = stored?.blockName === blockName;

	const notify = ( message, type = 'info' ) =>
		createNotice( type, message, { type: 'snackbar', isDismissible: true } );

	const onCopy = () => {
		const count = Object.keys( styleAttributes( attributes ) ).length;
		if ( ! copyStyles( blockName, attributes ) ) {
			notify( __( 'Could not copy styles — browser storage is unavailable.', 'jumpblocks' ), 'error' );
			return;
		}
		notify(
			sprintf(
				/* translators: %d: number of style settings copied. */
				__( 'Copied %d style settings.', 'jumpblocks' ),
				count,
			),
		);
	};

	/**
	 * @param {boolean} replace Clear this block's styles first, so nothing of its own survives.
	 */
	const onPaste = ( replace = false ) => {
		const next = pasteStyles( blockName );
		if ( ! next ) {
			// Says *what* is on the clipboard rather than silently doing nothing. A disabled item
			// with no explanation reads as a broken feature.
			notify(
				stored
					? sprintf(
						/* translators: %s: block title the copied styles came from. */
						__( 'Those styles came from a %s block and can only be pasted onto another one.', 'jumpblocks' ),
						stored.blockName.replace( 'jumpblocks/', '' ),
					)
					: __( 'No styles copied yet.', 'jumpblocks' ),
				'warning',
			);
			return;
		}
		// One setAttributes call, so one undo step reverts the whole paste.
		setAttributes( replace ? { ...resetStyles( attributes ), ...next } : next );
		notify(
			sprintf(
				/* translators: %s: block title. */
				__( 'Pasted styles onto this %s block.', 'jumpblocks' ),
				blockTitle,
			),
		);
	};

	const onReset = () => {
		setAttributes( resetStyles( attributes ) );
		notify(
			sprintf(
				/* translators: %s: block title. */
				__( 'Reset this %s block’s styles. Undo brings them back.', 'jumpblocks' ),
				blockTitle,
			),
		);
	};

	// One row of icons, like every other toolbar menu (ADR-157).
	const actions = [
		{ key: 'copy', label: __( 'Copy styles', 'jumpblocks' ), icon: copyIcon, run: onCopy },
		{
			key: 'paste',
			label: pasteable ? __( 'Paste styles', 'jumpblocks' ) : __( 'Paste styles (nothing to paste)', 'jumpblocks' ),
			icon: toolbarIcon( 'paste' ),
			run: () => onPaste( false ),
		},
		{
			key: 'replace',
			label: __( 'Paste and replace (clears this block’s styles first)', 'jumpblocks' ),
			icon: toolbarIcon( 'pasteReplace' ),
			run: () => onPaste( true ),
		},
		{ key: 'reset', label: __( 'Reset styles', 'jumpblocks' ), icon: <KitIcon name="reset" size={ 24 } />, run: onReset },
	];

	return (
		<ToolbarGroup>
			<Dropdown
				popoverProps={ { placement: 'bottom-start' } }
				contentClassName="jb-tb-pop"
				renderToggle={ ( { isOpen, onToggle } ) => (
					<ToolbarButton
						className="jb-toolbar-button jb-tb-button"
						icon={ copyIcon }
						label={ __( 'Copy or paste styles', 'jumpblocks' ) }
						showTooltip
						onClick={ onToggle }
						aria-expanded={ isOpen }
						aria-haspopup="true"
					/>
				) }
				renderContent={ ( { onClose } ) => (
					<div className="jb-tb-choices" role="menu" aria-label={ __( 'Copy or paste styles', 'jumpblocks' ) }>
						{ actions.map( ( action ) => (
							<Button
								key={ action.key }
								className="jb-tb-choice"
								role="menuitem"
								icon={ action.icon }
								label={ action.label }
								showTooltip
								onClick={ () => {
									action.run();
									onClose();
								} }
							/>
						) ) }
					</div>
				) }
			/>
		</ToolbarGroup>
	);
}

export default StyleClipboardMenu;
