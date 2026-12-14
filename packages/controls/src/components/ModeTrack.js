/**
 * A choice between two modes, showing both (R2, as amended 2026-11-15): a mini track with the
 * selected option raised. Never a single icon that flips state, which reads two ways — "this mode is
 * on" or "click for this mode".
 *
 * Used for Linked | Separate and Steps | Custom. Two tracks on one row stay two groups, 6px apart,
 * so they never read as one four-way setting.
 */

import { Button } from '@wordpress/components';

import { KitIcon } from './kitIcons.js';

/**
 * @param {Object}   props          Component props.
 * @param {string}   props.label    The group's accessible name ("Link sides", "Value type").
 * @param {Object[]} props.options  `{ value, label, icon }`, two of them. `label` is the button's
 *                                  accessible name and tooltip, and says what the mode does.
 * @param {string}   props.value    The selected option's value.
 * @param {Function} props.onChange Receives the other option's value. Clicking the selected one does
 *                                  nothing.
 * @return {Element} The track.
 */
export function ModeTrack( { label, options, value, onChange } ) {
	return (
		<div className="jb-mode-track" role="group" aria-label={ label }>
			{ options.map( ( option ) => {
				const on = option.value === value;
				return (
					<Button
						key={ option.value }
						className={ on ? 'jb-mode-track__option is-on' : 'jb-mode-track__option' }
						aria-pressed={ on }
						label={ option.label }
						showTooltip
						onClick={ () => ! on && onChange( option.value ) }
					>
						<KitIcon name={ option.icon } />
					</Button>
				);
			} ) }
		</div>
	);
}

export default ModeTrack;
