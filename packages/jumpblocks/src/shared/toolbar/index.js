/**
 * The block toolbar kit (ADR-157).
 *
 * Every JumpBlocks block builds its toolbar from these, so the bar reads the same everywhere:
 *
 * - **ToolbarChoice** — a menu of choices shown as one row of icons (no captions, no hints), sized
 *   to its content. The toggle shows the current choice's icon, or a fixed icon where the meaning
 *   is the setting rather than the value (Width ↔).
 * - **ToolbarSwitch** — on/off. Off draws a 45° slash through the icon or word; on is the plain
 *   icon. Never the black "pressed" fill, which reads as a selected menu item (Michael, QA).
 * - **ToolbarAdd** — "+ Tab", "+ Step"… on a parent; `icon` variant for a child's "add after".
 * - **ToolbarLink** — core's LinkControl (with its new-tab switch) behind the link icon. Always the
 *   last control before copy/paste.
 * - **ToolbarStyles** — preset tiles with pictures.
 * - **BreakpointBadge** — the tablet/phone mark on controls that write at the active breakpoint.
 *
 * Order on every bar: style → layout → actions → alignment → link → copy/paste.
 */

import { Button, Dropdown, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown, link as linkIcon } from '@wordpress/icons';

import { KitIcon, LinkControl, useBreakpoint } from '@jumpblocks/controls';

import './toolbar.css';

export * from './icons.js';

const POPOVER = { placement: 'bottom-start' };

/**
 * The tablet/phone mark, shown only while editing those sizes.
 *
 * @param {Object}  props            Component props.
 * @param {boolean} props.responsive Whether the control writes per breakpoint.
 * @return {Element|null} The badge.
 */
export function BreakpointBadge( { responsive } ) {
	const [ breakpoint ] = useBreakpoint();
	if ( ! responsive || 'desktop' === breakpoint ) {
		return null;
	}
	return (
		<span className="jb-tb-badge" aria-hidden="true">
			<KitIcon name={ breakpoint } size={ 12 } />
		</span>
	);
}

/**
 * A menu of choices shown as one row of icons.
 *
 * @param {Object}   props              Component props.
 * @param {string}   props.label        Tooltip and accessible name of the toggle.
 * @param {Array}    props.options      `{ value, label, icon }`; `icon` may be omitted to show `label`.
 * @param {*}        props.value        Current value (`undefined` matches an option whose value is `undefined`).
 * @param {Function} props.onChange     Called with the chosen value.
 * @param {Element}  [props.icon]       Fixed toggle icon. Without it the toggle shows the current choice.
 * @param {boolean}  [props.showText]   Show the current choice's label as text, with a chevron.
 * @param {boolean}  [props.responsive] Writes at the active breakpoint: shows the badge.
 * @param {boolean}  [props.disabled]   Disable the toggle.
 * @param {*}        [props.fallback]   Value treated as current when `value` is unset.
 * @return {Element} The control.
 */
export function ToolbarChoice( { label, options, value, onChange, icon, showText, responsive, disabled, fallback } ) {
	// A stored value the menu doesn't list (set in the sidebar) marks nothing; the toggle still needs a face.
	const current = options.find( ( o ) => o.value === ( value ?? fallback ) );
	const toggleIcon = icon ?? ( showText ? undefined : ( current ?? options[ 0 ] )?.icon );

	return (
		<Dropdown
			popoverProps={ POPOVER }
			contentClassName="jb-tb-pop"
			renderToggle={ ( { isOpen, onToggle } ) => (
				<ToolbarButton
					className="jb-toolbar-button jb-tb-button"
					icon={ toggleIcon }
					label={ label }
					showTooltip
					onClick={ onToggle }
					aria-expanded={ isOpen }
					aria-haspopup="true"
					disabled={ disabled }
				>
					{ showText && <span className="jb-tb-text">{ current?.label ?? label }</span> }
					{ showText && <span className="jb-tb-chevron">{ chevronDown }</span> }
					<BreakpointBadge responsive={ responsive } />
				</ToolbarButton>
			) }
			renderContent={ ( { onClose } ) => (
				<div className="jb-tb-choices" role="menu" aria-label={ label }>
					{ options.map( ( option ) => {
						const selected = option === current;
						return (
							<Button
								key={ String( option.value ) }
								className={ `jb-tb-choice${ selected ? ' is-selected' : '' }` }
								role="menuitemradio"
								aria-checked={ selected }
								label={ option.label }
								showTooltip={ !! option.icon }
								icon={ option.icon }
								disabled={ option.disabled }
								onClick={ () => {
									onChange( option.value );
									onClose();
								} }
							>
								{ ! option.icon && <span className="jb-tb-text">{ option.label }</span> }
							</Button>
						);
					} ) }
				</div>
			) }
		/>
	);
}

/**
 * An on/off switch. Off is drawn with a 45° slash through the icon or word.
 *
 * @param {Object}   props              Component props.
 * @param {string}   props.label        Tooltip and accessible name.
 * @param {boolean}  props.checked      On or off.
 * @param {Function} props.onChange     Called with the next state.
 * @param {Element}  [props.icon]       The icon.
 * @param {string}   [props.text]       A word instead of an icon.
 * @param {boolean}  [props.responsive] Writes at the active breakpoint: shows the badge.
 * @return {Element} The control.
 */
export function ToolbarSwitch( { label, checked, onChange, icon, text, responsive } ) {
	return (
		<ToolbarButton
			className={ `jb-toolbar-button jb-tb-button jb-tb-switch${ checked ? '' : ' is-off' }` }
			icon={ icon }
			label={ label }
			showTooltip
			role="switch"
			aria-checked={ !! checked }
			onClick={ () => onChange( ! checked ) }
		>
			{ text && <span className="jb-tb-text">{ text }</span> }
			<span className="jb-tb-slash" aria-hidden="true" />
			<BreakpointBadge responsive={ responsive } />
		</ToolbarButton>
	);
}

/**
 * "+ Tab" on a parent, or a plus icon for a child's "add after".
 *
 * @param {Object}   props            Component props.
 * @param {string}   props.label      Accessible name, e.g. "Add tab".
 * @param {Function} props.onClick    Adds the block.
 * @param {string}   [props.text]     Visible text, e.g. "+ Tab". Without it the plus icon shows.
 * @param {boolean}  [props.disabled] Disable.
 * @return {Element} The control.
 */
export function ToolbarAdd( { label, onClick, text, disabled } ) {
	return (
		<ToolbarButton
			className="jb-toolbar-button jb-tb-button"
			icon={ text ? undefined : <KitIcon name="plus" size={ 24 } /> }
			label={ label }
			showTooltip
			onClick={ onClick }
			disabled={ disabled }
		>
			{ text && <span className="jb-tb-text">{ text }</span> }
		</ToolbarButton>
	);
}

/**
 * Core's LinkControl behind the link icon, with its new-tab switch.
 *
 * @param {Object}   props                 Component props.
 * @param {string}   [props.url]           Current URL.
 * @param {boolean}  [props.opensInNewTab] Current new-tab state.
 * @param {Function} props.onChange        Called with `{ url, opensInNewTab }`.
 * @param {string}   [props.label]         Tooltip.
 * @return {Element} The control.
 */
export function ToolbarLink( { url, opensInNewTab, onChange, label } ) {
	return (
		<Dropdown
			popoverProps={ POPOVER }
			contentClassName="jb-tb-pop jb-tb-pop--link"
			renderToggle={ ( { isOpen, onToggle } ) => (
				<ToolbarButton
					className="jb-toolbar-button jb-tb-button"
					icon={ linkIcon }
					label={ label ?? __( 'Link', 'jumpblocks' ) }
					showTooltip
					onClick={ onToggle }
					aria-expanded={ isOpen }
					aria-haspopup="true"
				/>
			) }
			renderContent={ () => (
				<LinkControl
					value={ { url, opensInNewTab: !! opensInNewTab } }
					onChange={ ( next ) => onChange( { url: next.url, opensInNewTab: !! next.opensInNewTab } ) }
					onRemove={ () => onChange( { url: undefined, opensInNewTab: false } ) }
				/>
			) }
		/>
	);
}

/**
 * Preset tiles with pictures.
 *
 * @param {Object}   props            Component props.
 * @param {string}   props.label      Tooltip and accessible name.
 * @param {Array}    props.options    `{ value, label, sample }`; `sample` is an element drawn in the tile.
 * @param {*}        props.value      Current value.
 * @param {Function} props.onChange   Called with the chosen value.
 * @param {Element}  [props.icon]     Toggle icon. Without it the toggle shows the current label.
 * @param {*}        [props.fallback] Value treated as current when `value` is unset.
 * @return {Element} The control.
 */
export function ToolbarStyles( { label, options, value, onChange, icon, fallback } ) {
	const current = options.find( ( o ) => o.value === ( value ?? fallback ) );
	return (
		<Dropdown
			popoverProps={ POPOVER }
			contentClassName="jb-tb-pop"
			renderToggle={ ( { isOpen, onToggle } ) => (
				<ToolbarButton
					className="jb-toolbar-button jb-tb-button"
					icon={ icon }
					label={ label }
					showTooltip
					onClick={ onToggle }
					aria-expanded={ isOpen }
					aria-haspopup="true"
				>
					{ ! icon && <span className="jb-tb-text">{ current?.label ?? label }</span> }
					{ ! icon && <span className="jb-tb-chevron">{ chevronDown }</span> }
				</ToolbarButton>
			) }
			renderContent={ ( { onClose } ) => (
				<div className="jb-tb-tiles" role="menu" aria-label={ label }>
					{ options.map( ( option ) => (
						<Button
							key={ option.value }
							className={ `jb-tb-tile${ option === current ? ' is-selected' : '' }` }
							role="menuitemradio"
							aria-checked={ option === current }
							onClick={ () => {
								onChange( option.value );
								onClose();
							} }
						>
							<span className="jb-tb-tile__sample">{ option.sample }</span>
							<span className="jb-tb-tile__label">{ option.label }</span>
						</Button>
					) ) }
				</div>
			) }
		/>
	);
}

/**
 * A group, so callers don't import ToolbarGroup separately.
 */
export { ToolbarGroup };

/**
 * "+ %s" in one place, so every parent's add button reads the same.
 *
 * @param {string} noun Translated singular noun, e.g. "Tab".
 * @return {string} "+ Tab".
 */
export const addText = ( noun ) =>
	/* translators: %s: the thing being added, e.g. "Tab". */
	sprintf( __( '+ %s', 'jumpblocks' ), noun );
