/**
 * The Styles page's easy-editor parts (STYLES-PAGE-SPEC §2.1, §7).
 *
 * - **TabStrip:** the decided tab strip from Widths. Bold active tab with an accent underline, and an
 *   orange dot on a tab holding changes. A section can carry two, each with a small label (Buttons:
 *   TYPE and STATE).
 * - **PresetGroup:** the settings UI library's track, each preset's value under its name.
 * - **MeaningTag:** what the value means in plain words, green for good, amber for a warning, blue for
 *   information.
 * - **EasyRow:** the library row (label · dot · reset slot · trailing), with the badge and the
 *   Steps · Custom track in the trailing slot. Custom swaps the presets for the exact field and tags
 *   the row. **EasyColorRow** is the block's color row; **Switch** is the library switch.
 *
 * Moved onto the settings UI library 2026-11-20 (Phase 3). TabStrip (TYPE/STATE strips) and
 * MeaningTag have no library equivalent and are kept as they were, flagged for review.
 */

import { __, sprintf } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import { UI } from '@jumpblocks/controls';

import { ColorRow } from '../../shared/ui.js';

/**
 * @param {Object}   props          Component props.
 * @param {string}   [props.label]  Small label above the strip (TYPE, STATE).
 * @param {Object[]} props.tabs     `{ id, label, dot, pro }`.
 * @param {string}   props.value    Selected tab id.
 * @param {Function} props.onChange Receives a tab id.
 * @param {boolean}  [props.dense]  Nine-tab strips (Typography).
 * @return {Element} The strip.
 */
export function TabStrip( { label, tabs, value, onChange, dense = false } ) {
	return (
		<div className={ dense ? 'jb-tabstrip is-dense' : 'jb-tabstrip' }>
			{ label && <span className="jb-tabstrip__label">{ label }</span> }
			<div className="jb-tabstrip__tabs" role="tablist" aria-label={ label }>
				{ tabs.map( ( tab ) => (
					<button
						key={ tab.id }
						type="button"
						role="tab"
						aria-selected={ tab.id === value }
						className={ tab.id === value ? 'jb-tabstrip__tab is-active' : 'jb-tabstrip__tab' }
						onClick={ () => onChange( tab.id ) }
					>
						{ tab.label }
						{ tab.pro && <span className="jb-pro-badge">{ __( 'PRO', 'jumpblocks' ) }</span> }
						{ tab.dot && <span className="jb-tabstrip__dot" aria-label={ __( 'Changed', 'jumpblocks' ) } /> }
					</button>
				) ) }
			</div>
		</div>
	);
}

/**
 * @param {Object}   props          Component props.
 * @param {string}   props.label    Accessible name.
 * @param {Object[]} props.options  `{ value, name, sub, icon }`. `sub` is the value in the current unit.
 * @param {*}        props.value    Selected value.
 * @param {Function} props.onChange Receives an option's value.
 * @param {string}   [props.state]  Track state.
 * @param {boolean}  [props.twoRow] Two rows of three (the library's approved two-row track).
 * @return {Element} The group.
 */
export function PresetGroup( { label, options, value, onChange, state = 'set', twoRow = false } ) {
	// The library track, each preset's value under its name (`sub`). Values may be objects (a fluid
	// size), so the track is keyed by position and mapped back.
	const at = options.findIndex( ( option ) => JSON.stringify( option.value ) === JSON.stringify( value ) );
	return (
		<UI.Track
			label={ label }
			state={ state }
			twoRow={ twoRow }
			value={ at < 0 ? undefined : String( at ) }
			onChange={ ( i ) => onChange( options[ Number( i ) ].value ) }
			options={ options.map( ( option, i ) => ( {
				value: String( i ),
				label: option.name,
				glyph: option.icon,
				// Two rows: three across (`wide` is a third of the row).
				wide: twoRow || undefined,
				sub: undefined === option.sub || null === option.sub || '' === option.sub ? undefined : option.sub,
			} ) ) }
		/>
	);
}

/**
 * @param {Object} props          Component props.
 * @param {string} props.children What the value means.
 * @param {string} [props.tone]   `ok` (green), `warn` (amber) or `info` (blue).
 * @param {string} [props.other]  The value in the other unit, right-aligned and grey.
 * @return {Element} The tag.
 */
export function MeaningTag( { children, tone = 'info', other } ) {
	return (
		<div className="jb-meaning">
			<span className={ `jb-meaning__tag is-${ tone }` }>{ children }</span>
			{ other && <span className="jb-meaning__other">{ other }</span> }
		</div>
	);
}

/**
 * The row shell.
 *
 * @param {Object}   props           Component props.
 * @param {string}   props.label     Row name.
 * @param {boolean}  [props.isSet]   The value is changed from the theme default.
 * @param {Function} [props.onReset] Clears it.
 * @param {string}   [props.badge]   A small badge after the name (`All states`, `Row default`).
 * @param {boolean}  [props.pro]     A PRO badge.
 * @param {Object}   [props.mode]    `{ value: 'steps'|'custom', onChange }` for a Steps | Custom track.
 * @param {string}   [props.editKey] `section:field`, so focusing the row outlines its canvas element.
 * @param {boolean}  [props.flash]   Highlight, when the canvas opened this row.
 * @param {Function} [props.onFocus] Told when the row gets focus.
 * @param {Element}  [props.control] A control that sits on the label row (a switch); the
 *                                   children (its tag) stay below.
 * @param {*}        props.children  The control and its tag.
 * @return {Element} The row.
 */
export function EasyRow( { label, isSet, onReset, badge, pro, mode, editKey, flash, onFocus, control, children } ) {
	// The badges, the Steps · Custom track and an on-row control (a switch) share the label row's
	// trailing slot.
	const badges = ( badge || pro ) && (
		<span className="jb-easy-row__badges">
			{ badge && <span className="jb-easy-row__badge">{ badge }</span> }
			{ pro && <span className="jb-pro-badge">{ __( 'PRO', 'jumpblocks' ) }</span> }
		</span>
	);
	const tracks = mode && <UI.ModeTracks tracks={ [ UI.valueTypeTrack( mode.value, mode.onChange ) ] } />;
	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions -- focus is delegated from the controls inside.
		<div
			className={ flash ? 'jb-easy-row jb-ui is-flash' : 'jb-easy-row jb-ui' }
			data-row={ editKey }
			onFocusCapture={ onFocus }
			onMouseDown={ onFocus }
		>
			<UI.Row
				label={ label }
				state={ isSet ? 'set' : 'default' }
				onReset={ onReset }
				trailing={ badges || tracks || control ? <>{ badges }{ tracks }{ control }</> : undefined }
			>
				{ children }
			</UI.Row>
		</div>
	);
}

/**
 * A color row in the easy editor: the block's color row (chip on the label row, the one picker),
 * inside the easy row's focus wrapper.
 *
 * @param {Object}   props            Component props.
 * @param {string}   props.label      Row name.
 * @param {*}        props.value      Stored value.
 * @param {*}        [props.fallback] The color in force when unset.
 * @param {boolean}  props.isSet      Stored here.
 * @param {Function} props.onReset    Clears it.
 * @param {Function} props.onChange   `( stored ) => void`.
 * @param {Object}   props.palette    Live palette, slug → hex.
 * @param {string}   [props.editKey]  Canvas link.
 * @param {boolean}  [props.flash]    Opened from the canvas.
 * @param {Function} [props.onFocus]  Told when the row gets focus.
 * @param {*}        [props.children] Its meaning tag, under the row.
 * @return {Element} The row.
 */
export function EasyColorRow( { label, value, fallback, isSet, onReset, onChange, palette, editKey, flash, onFocus, children } ) {
	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions -- focus is delegated from the controls inside.
		<div className={ flash ? 'jb-easy-row jb-ui is-flash' : 'jb-easy-row jb-ui' } data-row={ editKey } onFocusCapture={ onFocus } onMouseDown={ onFocus }>
			<ColorRow label={ label } value={ value ?? undefined } fallback={ fallback ?? undefined } state={ isSet ? 'set' : 'default' } onReset={ onReset } themeColors={ palette } onChange={ ( next ) => onChange( next ?? null ) } />
			{ children }
		</div>
	);
}

/**
 * A switch row's control: the library switch, on the label row (EasyRow `control`).
 *
 * @param {Object}   props          Component props.
 * @param {string}   props.label    Accessible name.
 * @param {boolean}  props.checked  On.
 * @param {Function} props.onChange Receives the next state.
 * @return {Element} The switch.
 */
export function Switch( { label, checked, onChange } ) {
	return <UI.Switch label={ label } checked={ !! checked } onChange={ onChange } />;
}

/**
 * "Show all <Section> settings" and "← Back to easy editor".
 *
 * @param {Object}   props          Component props.
 * @param {string}   props.title    Section name.
 * @param {boolean}  props.all      Showing all settings.
 * @param {Function} props.onToggle Switches view.
 * @return {Element} The button.
 */
export function ViewToggle( { title, all, onToggle } ) {
	return all ? (
		<Button className="jb-easy-back" variant="link" onClick={ onToggle }>
			{ __( '← Back to easy editor', 'jumpblocks' ) }
		</Button>
	) : (
		<Button className="jb-easy-all" onClick={ onToggle }>
			{ sprintf(
				/* translators: %s: section name, e.g. Typography. */
				__( 'Show all %s settings', 'jumpblocks' ),
				title,
			) }
		</Button>
	);
}
