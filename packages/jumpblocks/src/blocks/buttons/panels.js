/**
 * The Button Group inspector, as data. ADR-023.
 *
 * **Three tabs, not four.** `In Use · Layout · Advanced` — the Group has no Styles tab because
 * everything it holds is arrangement. That is honest rather than unfinished: background, border and
 * shadow on a group are deliberately held, and a group that needs a surface nests inside a Row. An
 * empty Styles tab would invite filling it, and the line between the two panels is what makes them
 * legible at a glance.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { PADDING_SIDES, MARGIN_SIDES } from '../../shared/boxAttributes.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { boxSetting, lengthSetting, switchSetting, trackSetting } from '../../shared/ui.js';

export function axisLabels( direction ) {
	return 'stack' === direction
		? {
			main: __( 'Down the stack', 'jumpblocks' ),
			cross: __( 'Across the stack', 'jumpblocks' ),
		}
		: {
			main: __( 'Along the row', 'jumpblocks' ),
			cross: __( 'Across the row', 'jumpblocks' ),
		};
}

/**
 * The Buttons group's panel on the settings UI library (Phase 3).
 *
 * @return {Object[]} Panels.
 */
export function buttonsPanels() {
	return [
		{
			id: 'arrangement',
			tab: 'layout',
			title: __( 'Arrangement', 'jumpblocks' ),
			controls: [
				trackSetting( {
					id: 'direction',
					label: __( 'Direction', 'jumpblocks' ),
					keywords: 'direction row stack orientation horizontal vertical flow',
					responsive: true,
					defaultValue: 'row',
					options: [
						{ value: 'row', label: __( 'Row', 'jumpblocks' ) },
						{ value: 'stack', label: __( 'Stack', 'jumpblocks' ) },
					],
				} ),
				switchSetting( { id: 'reverse', label: __( 'Reverse the order', 'jumpblocks' ), keywords: 'reverse order flip backwards' } ),
				trackSetting( {
					id: 'justifyContent',
					label: __( 'Main axis', 'jumpblocks' ),
					keywords: 'align justify distribute along main axis horizontal',
					responsive: true,
					options: [
						{ value: 'start', label: __( 'Start', 'jumpblocks' ), icon: 'alignLeft' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignCenter' },
						{ value: 'end', label: __( 'End', 'jumpblocks' ), icon: 'alignRight' },
						{ value: 'space-between', label: __( 'Spread', 'jumpblocks' ), icon: 'alignSpread' },
					],
				} ),
				trackSetting( {
					id: 'alignItems',
					label: __( 'Cross axis', 'jumpblocks' ),
					keywords: 'align vertical across cross axis',
					responsive: true,
					options: [
						{ value: 'start', label: __( 'Start', 'jumpblocks' ), icon: 'alignTop' },
						{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: 'alignMiddle' },
						{ value: 'end', label: __( 'End', 'jumpblocks' ), icon: 'alignBottom' },
						{ value: 'stretch', label: __( 'Stretch', 'jumpblocks' ), icon: 'alignStretch' },
					],
				} ),
				lengthSetting( { id: 'columnGap', label: __( 'Column gap', 'jumpblocks' ), keywords: 'gap space between buttons gutter across', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
				lengthSetting( { id: 'rowGap', label: __( 'Row gap', 'jumpblocks' ), keywords: 'gap space between buttons gutter down', steps: UI.SPACING_STEPS, units: [ 'px', 'rem', 'em' ] } ),
			],
		},
		{
			id: 'spacing',
			tab: 'layout',
			title: __( 'Spacing', 'jumpblocks' ),
			controls: [
				boxSetting( { id: 'padding', label: __( 'Padding', 'jumpblocks' ), keywords: 'padding inner space', map: PADDING_SIDES, steps: UI.SPACING_STEPS } ),
				boxSetting( { id: 'margin', label: __( 'Margin', 'jumpblocks' ), keywords: 'margin outer space', map: MARGIN_SIDES, steps: UI.SPACING_STEPS } ),
			],
		},
		visibilitySection(),
		customCssSection(),
	];
}
