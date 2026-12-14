/**
 * Wraps any control so it can hold a value per breakpoint.
 *
 * This is the component the whole suite's coherence rests on: every design control in
 * JumpBlocks becomes responsive by being wrapped here, rather than by each control growing its
 * own breakpoint handling.
 *
 * The interesting part is the inheritance indicator. When a breakpoint has no value of its own
 * it shows the inherited value and says where it came from, rather than showing an empty field.
 * An empty field would imply "nothing here", which is wrong and is how designers ship a phone
 * layout they never looked at.
 *
 * The breakpoint itself is **shared editor state, not per-control state** — clicking Tablet on
 * any control switches every control and resizes the canvas, because it is core's own device
 * preview underneath. See `useBreakpoint.js` for why that is the right backing store.
 *
 * Pass `hideBreakpoints` when a panel shows one `BreakpointSwitcher` above a group of fields,
 * which is the preferred layout: four margin inputs do not each need their own copy of the same
 * three buttons.
 *
 * See docs/schema/breakpoints.md.
 */

import { useInstanceId } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { BaseControl, Button } from '@wordpress/components';

import { NEXT_CONTROL_PROPS } from './wp.js';

import { inheritedFrom, isSetAt, resolve, setAt } from '../schema/breakpoints.js';
import { useBreakpoint } from './useBreakpoint.js';
import { BREAKPOINT_LABELS, BreakpointSwitcher } from './BreakpointSwitcher.js';

/**
 * @param {Object}   props                   Component props.
 * @param {string}   props.label             Control label.
 * @param {*}        props.value             Responsive value, or a bare value applying everywhere.
 * @param {Function} props.onChange          Receives the new normalized responsive value.
 * @param {string}   [props.help]            Help text.
 * @param {boolean}  [props.hideBreakpoints] Suppress this control's own switcher.
 * @param {boolean}  [props.hideLabel]       Suppress the visible label — for the inspector shell,
 *                                           whose `ControlRow` already draws one.
 * @param {Function} props.children          Render prop: receives the per-breakpoint state.
 * @return {Element} The wrapped control.
 */
export function ResponsiveControl( {
	label,
	value,
	onChange,
	help,
	hideBreakpoints,
	hideLabel,
	children,
} ) {
	const [ breakpoint ] = useBreakpoint();
	// BaseControl needs an id to associate its label with the control it wraps. Without it the
	// label is decorative to a screen reader.
	const instanceId = useInstanceId( ResponsiveControl, 'jb-responsive-control' );

	const current = resolve( value, breakpoint );
	const explicit = isSetAt( value, breakpoint );
	const source = inheritedFrom( value, breakpoint );
	const isInherited = ! explicit && source !== null;

	const setValue = ( next ) => onChange( setAt( value, breakpoint, next ) );
	const clearValue = () => onChange( setAt( value, breakpoint, undefined ) );

	return (
		<BaseControl
			className="jb-responsive-control"
			id={ instanceId }
			label={ label }
			hideLabelFromVision={ hideLabel }
			help={ help }
			{ ...NEXT_CONTROL_PROPS }
		>
			{ ! hideBreakpoints && (
				<BreakpointSwitcher isSet={ ( name ) => isSetAt( value, name ) } label={ label } />
			) }

			<div className="jb-responsive-control__body" id={ instanceId }>
				{ children( {
					value: current,
					onChange: setValue,
					breakpoint,
					isInherited,
				} ) }
			</div>

			{ isInherited && (
				<p className="jb-responsive-control__inherited">
					{ sprintf(
						/* translators: %s: breakpoint name, e.g. Desktop. */
						__( 'Inherited from %s', 'jumpblocks' ),
						BREAKPOINT_LABELS[ source ],
					) }
				</p>
			) }

			{ explicit && breakpoint !== 'desktop' && (
				<Button size="small" variant="tertiary" onClick={ clearValue }>
					{ sprintf(
						/* translators: %s: breakpoint name to inherit from. */
						__( 'Clear, inherit from %s', 'jumpblocks' ),
						BREAKPOINT_LABELS[ breakpoint === 'mobile' ? 'tablet' : 'desktop' ],
					) }
				</Button>
			) }
		</BaseControl>
	);
}

export default ResponsiveControl;
