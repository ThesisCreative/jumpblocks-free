/**
 * The interaction-state scope — Normal, Hover, Focus. ADR-023.
 *
 * ## Why this is a scope and not a nested tab
 *
 * Kadence puts Normal/Hover as tabs inside a section inside a tab: three levels in a 290px panel,
 * with no indicator on the Hover tab. So you cannot tell whether a hover style exists without
 * clicking into it, and seven controls hide behind a tab that looks identical whether it holds
 * everything or nothing.
 *
 * State answers the same question breakpoint does — *which version of this value am I editing* — so
 * it gets the same treatment: a segmented track with a per-segment override dot.
 *
 * ## Why it is not placed beside the breakpoint switcher
 *
 * **A scope sits at the level it actually governs.** Screen size is above the tabs because it
 * governs the whole block: padding on the Layout tab is per-breakpoint too. State governs only the
 * Styles tab, so it lives inside it. Putting state above the tabs would imply an HTML anchor has a
 * hover value.
 *
 * There is a fit argument too, and it is real: two segmented groups on one line measured 270px of a
 * 290px panel, and a leading label pushed it past 320px and clipped the segments mid-word.
 *
 * ## What the dot means
 *
 * Exactly what it means on a breakpoint badge: **a value is set at this scope**. That is the
 * question Kadence's tab cannot answer — is there a hover style? — and answering it costs one dot.
 */

import { __ } from '@wordpress/i18n';

import { STATES } from '../schema/states.js';
import { StateTrack } from '../library/compounds.js';

const LABELS = {
	default: __( 'Initial', 'jumpblocks' ),
	hover: __( 'Hover', 'jumpblocks' ),
	focus: __( 'Focus', 'jumpblocks' ),
	active: __( 'Active', 'jumpblocks' ),
	sticky: __( 'Stuck', 'jumpblocks' ),
	transparent: __( 'Transparent', 'jumpblocks' ),
};

const STATE_ICONS = { default: 'initial', hover: 'hover', focus: 'focus', active: 'cursor' };

/**
 * The state switcher, drawn as the settings UI State track (grammar §5): a soft grey track, icon
 * and label, a 5px dot on states holding values. No hint text: the dot says it.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.value    Active state.
 * @param {Function} props.onChange `( state ) => void`.
 * @param {Function} props.isSet    `( state ) => boolean`: the state holds values.
 * @param {string[]} props.states   States offered, in order.
 * @param {Object}   props.labels   A block's own name for a state (Accordion's `active` is Opened).
 * @return {Element} The track.
 */
export function StateSwitcher( { value, onChange, isSet, states = STATES, labels = {} } ) {
	return (
		<div className="jb-state-switcher jb-ui">
			<StateTrack
				states={ states.map( ( s ) => ( { value: s, label: labels[ s ] ?? LABELS[ s ] ?? s, icon: STATE_ICONS[ s ] } ) ) }
				value={ value }
				onChange={ onChange }
				withValues={ states.filter( ( s ) => isSet?.( s ) ) }
			/>
		</div>
	);
}

export default StateSwitcher;
