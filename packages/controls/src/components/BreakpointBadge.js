/**
 * The breakpoint override badges — a small `T` or `M` on a control that does something different
 * at a narrower width.
 *
 * Spec §B.6.5, and the other half of the responsive model we already shipped. The panel-wide
 * switcher (`BreakpointSwitcher`, backed by core's device preview) answers *which breakpoint am I
 * editing*; these badges answer *which controls actually differ somewhere*. Without them the
 * switcher is a mode with no map: a designer would have to visit tablet and mobile and read every
 * field to discover that one of them was overridden.
 *
 * **Desktop is never badged.** Nearly every control that is set at all is set at desktop, so a `D`
 * badge would appear on almost every row and stop carrying information. The badge earns its place
 * by being unusual — which is enforced in `overriddenAt()`, not here.
 *
 * Clicking a badge switches the panel to that breakpoint, so the badge is both the notice and the
 * way to act on it. The 18px pill sits inside a transparent 24×24 hit target, the same
 * negative-margin pattern the cascade dot uses.
 */

import { __, sprintf } from '@wordpress/i18n';
import { Button } from '@wordpress/components';

import { BREAKPOINT_LABELS, BreakpointIcon } from './BreakpointSwitcher.js';
import { useBreakpoint } from './useBreakpoint.js';
import { overriddenAt } from '../schema/cascade.js';

/**
 * @param {Object} props         Component props.
 * @param {Array}  props.values  Responsive values this control owns.
 * @param {string} [props.label] Control label, folded into the accessible name.
 * @return {Element|null} The badges, or null when nothing is overridden.
 */
export function BreakpointBadges( { values, label = '' } ) {
	const [ active, setBreakpoint ] = useBreakpoint();

	// A control owning several attributes is overridden at a breakpoint if *any* of them is.
	const overridden = [
		...new Set( values.flatMap( ( value ) => overriddenAt( value ) ) ),
	];

	if ( ! overridden.length ) {
		return null;
	}

	return (
		<div className="jb-badges">
			{ overridden.map( ( breakpoint ) => {
				const name = BREAKPOINT_LABELS[ breakpoint ] ?? breakpoint;
				return (
					<Button
						key={ breakpoint }
						className={
							active === breakpoint
								? 'jb-badge is-active'
								: 'jb-badge'
						}
						onClick={ () => setBreakpoint( breakpoint ) }
						label={ sprintf(
							/* translators: 1: control label, 2: breakpoint name. */
							__( '%1$s has its own value at %2$s — edit it', 'jumpblocks' ),
							label,
							name,
						) }
						showTooltip
					>
						{ /*
						 * The same device glyph the shell switcher uses. A letter and an icon for
						 * one concept is two vocabularies, and the override dot still has a corner
						 * to sit in.
						 */ }
						<span className="jb-badge__pill">
							<BreakpointIcon name={ breakpoint } size={ 13 } />
						</span>
					</Button>
				);
			} ) }
		</div>
	);
}

export default BreakpointBadges;
