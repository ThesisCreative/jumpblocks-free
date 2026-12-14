/**
 * Panel structure and the label row (Settings UI grammar §1–§3).
 *
 * A panel has five levels and each has one look: header, tabs (the existing shell), Section, Group
 * heading, Row. Every setting is a Row: a label row (label · status dot · reset slot · trailing
 * slot), then, when the control is stacked, the control under it. Nothing else may act as a heading.
 */

import { __ } from '@wordpress/i18n';
import { useId, useLayoutEffect, useRef, useState } from '@wordpress/element';

import { KitIcon } from '../components/kitIcons.js';

/**
 * Where a value comes from (grammar §5). `focus` and `error` are carried separately, because a
 * focused or invalid control still has a source.
 */
export const STATES = [ 'default', 'set', 'inherited', 'site', 'locked' ];

/** What the dot's tooltip says, so the row never needs a provenance word. */
const DOT_TITLES = {
	default: __( 'Default: nothing set', 'jumpblocks' ),
	set: __( 'Set here', 'jumpblocks' ),
	inherited: __( 'Inherited from a bigger screen', 'jumpblocks' ),
	site: __( 'Site-wide, from Styles', 'jumpblocks' ),
	locked: __( 'Locked by the theme', 'jumpblocks' ),
};

/**
 * The state as a class (`is-set` …). `default` adds none: it is the unmarked case.
 *
 * @param {string}  state One of STATES.
 * @param {boolean} focus Forced focus (the specimen page draws it without a keyboard).
 * @param {string}  error Error message, if any.
 * @return {string} Class names.
 */
export function stateClass( state = 'default', focus = false, error = '' ) {
	return [
		STATES.includes( state ) ? `is-${ state }` : 'is-default',
		focus ? 'is-focus' : '',
		error ? 'is-error' : '',
	]
		.filter( Boolean )
		.join( ' ' );
}

/**
 * The status dot: filled set, half inherited, ring site-wide, lock locked, grey ring default.
 *
 * @param {Object} props       Props.
 * @param {string} props.state One of STATES.
 * @return {Element} The dot.
 */
export function StatusDot( { state = 'default' } ) {
	if ( 'locked' === state ) {
		return (
			<span className="jb-ui-dot is-locked" title={ DOT_TITLES.locked }>
				<KitIcon name="lock" size={ 12 } />
				<span className="jb-ui-sr">{ DOT_TITLES.locked }</span>
			</span>
		);
	}
	return (
		<span className={ `jb-ui-dot ${ 'default' === state ? '' : `is-${ state }` }` } title={ DOT_TITLES[ state ] }>
			<span className="jb-ui-sr">{ DOT_TITLES[ state ] }</span>
		</span>
	);
}

/**
 * The reset slot: always 24px reserved, so nothing moves when reset appears (replaces R4).
 *
 * @param {Object}   props         Props.
 * @param {boolean}  props.shown   A value is set at this layer.
 * @param {Function} props.onReset Clears every sub-value at this layer.
 * @param {string}   props.label   The setting's label, for "Reset <label>".
 * @return {Element} The slot.
 */
export function ResetSlot( { shown, onReset, label } ) {
	const name = `${ __( 'Reset', 'jumpblocks' ) } ${ String( label ?? '' ).toLowerCase() }`;
	return (
		<span className="jb-ui-reset-slot">
			{ shown && onReset && (
				<button type="button" className="jb-ui-reset" onClick={ onReset } aria-label={ name } title={ name }>
					<KitIcon name="reset" />
				</button>
			) }
		</span>
	);
}

/**
 * One setting: the label row, then the control.
 *
 * Layout is the control's, never the block's (§2): `inline` puts the control in the trailing slot
 * (120px, 32px tall); `stacked` puts mode tracks or toggles in the trailing slot and the control
 * full width under it, 6px below. A long label that does not fit beside its trailing tracks drops
 * the tracks to their own line, right-aligned, instead of wrapping or truncating.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.label    Sentence case, no units.
 * @param {string}   props.state    Where the value comes from.
 * @param {Function} props.onReset  Reset handler; the button shows only when state is `set`.
 * @param {string}   props.layout   `inline` or `stacked`.
 * @param {Element}  props.trailing Mode tracks or toggle buttons (stacked rows).
 * @param {string}   props.error    Error message under the control.
 * @param {string}   props.htmlFor  Id of the control the label names.
 * @param {Element}  props.children The control.
 * @return {Element} The row.
 */
export function Row( { label, state = 'default', onReset, layout = 'stacked', trailing, error, htmlFor, children } ) {
	const rowRef = useRef();
	const [ wrapped, setWrapped ] = useState( false );
	const inline = 'inline' === layout;
	const slot = inline ? children : trailing;
	const hasSlot = Boolean( slot );

	/*
	 * The long-label fallback, measured: the label row's parts at their natural widths against the
	 * row. A class rather than CSS wrapping, because wrapping would leave the tracks left-aligned on
	 * the second line, and the rule is right-aligned and above the control.
	 */
	useLayoutEffect( () => {
		const row = rowRef.current;
		if ( ! row || ! hasSlot || 'undefined' === typeof window.ResizeObserver ) {
			return undefined;
		}
		const measure = () => {
			const parts = [ ...row.children ];
			const gap = ( 6 * ( parts.length - 1 ) ) + 2;
			const need = parts.reduce( ( sum, el ) => sum + el.scrollWidth, 0 ) + gap;
			setWrapped( need > row.clientWidth + 0.5 );
		};
		const observer = new window.ResizeObserver( measure );
		observer.observe( row );
		measure();
		return () => observer.disconnect();
	}, [ hasSlot, label ] );

	return (
		<div className={ `jb-ui-row ${ inline ? 'is-inline' : 'is-stacked' }` }>
			<div ref={ rowRef } className={ `jb-ui-label-row${ wrapped ? ' is-wrapped' : '' }` }>
				{ htmlFor ? (
					<label className="jb-ui-label" htmlFor={ htmlFor }>
						{ label }
					</label>
				) : (
					<span className="jb-ui-label">{ label }</span>
				) }
				<StatusDot state={ state } />
				<ResetSlot shown={ 'set' === state } onReset={ onReset } label={ label } />
				{ slot && <span className="jb-ui-trailing">{ slot }</span> }
			</div>
			{ ! inline && children }
			{ error && <div className="jb-ui-error-text">{ error }</div> }
		</div>
	);
}

/**
 * A section: a 48px header with the "N in use" count and a chevron; open, a 3px accent rail on
 * header and body. Sections do not nest (use Nest, which is flagged and approved per panel).
 *
 * @param {Object}   props            Props.
 * @param {string}   props.title      Section name.
 * @param {number}   props.inUse      How many settings are set here.
 * @param {string}   props.countLabel Overrides "N in use" ("6 on hover").
 * @param {boolean}  props.open       Open.
 * @param {Function} props.onToggle   Toggle handler.
 * @param {Element}  props.children   Rows.
 * @return {Element} The section.
 */
export function Section( { title, inUse = 0, countLabel, open = true, onToggle, children } ) {
	const count = countLabel ?? ( inUse > 0 ? `${ inUse } ${ __( 'in use', 'jumpblocks' ) }` : '' );
	return (
		<div className={ `jb-ui-section${ open ? ' is-open' : '' }` }>
			<button type="button" className="jb-ui-section__header" aria-expanded={ open } onClick={ onToggle }>
				<span className="jb-ui-section__name">{ title }</span>
				{ count && (
					<span className="jb-ui-section__count">
						<StatusDot state="set" />
						{ count }
					</span>
				) }
				<span className="jb-ui-section__chevron">
					<KitIcon name="chevronDown" />
				</span>
			</button>
			{ open && <div className="jb-ui-section__body">{ children }</div> }
		</div>
	);
}

/**
 * A group heading: names one part inside a section that holds several. Not collapsible.
 *
 * @param {Object}  props          Props.
 * @param {Element} props.children Heading text.
 * @return {Element} The heading.
 */
export function GroupHeading( { children } ) {
	return (
		<div className="jb-ui-group" role="heading" aria-level={ 4 }>
			{ children }
		</div>
	);
}

/**
 * A collapsible group of questions (the setup surfaces, ADR-148): `h3 > button[aria-expanded]`. Closed,
 * the heading shows a one-line summary of the answers inside, and the changed dot when any of them
 * differs from the preset. The caller decides the open state: the first group of a step opens, the
 * rest start closed, and a group with an error or a question needing an answer opens itself.
 *
 * @param {Object}   props           Props.
 * @param {string}   props.title     Group name.
 * @param {string}   [props.summary] The answers inside, in one line (shown closed).
 * @param {boolean}  [props.changed] Something inside differs from the preset.
 * @param {boolean}  props.open      Open.
 * @param {Function} props.onToggle  Toggle handler.
 * @param {Element}  props.children  The questions.
 * @return {Element} The group.
 */
export function CollapsibleGroup( { title, summary, changed = false, open, onToggle, children } ) {
	const id = useId();
	return (
		<div className={ `jb-ui-cgroup${ open ? ' is-open' : '' }` }>
			<h3 className="jb-ui-cgroup__heading">
				<button type="button" aria-expanded={ open } aria-controls={ id } onClick={ onToggle }>
					<span className="jb-ui-cgroup__title">{ title }</span>
					{ changed && (
						<span className="jb-ui-cgroup__dot">
							<span className="jb-ui-sr">{ __( '(changed from the preset)', 'jumpblocks' ) }</span>
						</span>
					) }
					{ ! open && summary && <span className="jb-ui-cgroup__summary">{ summary }</span> }
					<span className="jb-ui-cgroup__chevron" aria-hidden="true">
						<KitIcon name="chevronDown" size={ 16 } />
					</span>
				</button>
			</h3>
			<div id={ id } className="jb-ui-cgroup__body" hidden={ ! open }>
				{ children }
			</div>
		</div>
	);
}

/**
 * The nesting exception (§1): one collapsible group inside a section, only where Michael has
 * approved it for that panel.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.title    Group name.
 * @param {boolean}  props.open     Open.
 * @param {Function} props.onToggle Toggle handler.
 * @param {Element}  props.children Rows.
 * @return {Element} The group.
 */
export function Nest( { title, open = true, onToggle, children } ) {
	return (
		<div className="jb-ui-nest">
			<button type="button" className="jb-ui-nest__header" aria-expanded={ open } onClick={ onToggle }>
				<span style={ { display: 'flex', transform: open ? 'none' : 'rotate(-90deg)' } }>
					<KitIcon name="chevronDown" size={ 14 } />
				</span>
				{ title }
			</button>
			{ open && <div className="jb-ui-nest__body">{ children }</div> }
		</div>
	);
}
