/**
 * The cascade indicator — a 6px dot that answers "did someone set this, or is it inherited?"
 *
 * Spec §B.6.4. This is the smallest component in the panel and the one that does the most work:
 * every control in Kadence's inspector renders identically whether it carries a value or inherits
 * one, so answering "what did someone change on this block?" means opening eleven panels and
 * reading every field. The dot makes that readable at a glance, and the In Use tab and the section
 * counts are both just aggregations of it.
 *
 * **It never names a layer that does not exist.** `sourceOf()` reports only real sources
 * (ADR-013), so there is no dot state for the deferred block-type defaults layer. A dot reading
 * "inherited from Text defaults" before §B.14 ships would be the editor lying about a cascade we
 * never built — Principle 5 broken by the very affordance meant to serve it.
 *
 * **Accessibility.** Only the `block` state is interactive, because only it does something: click
 * to reset. The other states are decorative and marked `aria-hidden`, deliberately — a tooltip on
 * a non-focusable element is not keyboard-reachable, and making every row's dot focusable would
 * add ~60 tab stops to the panel to convey information the control itself already carries (the
 * field renders its inherited value dimmed, with the source named). Hover is an enhancement here,
 * not the only route to the fact.
 *
 * The visual is 6px but the hit target is 24×24 with a negative margin, so it neither disturbs row
 * spacing nor becomes a pointer-hostile speck.
 */

import { __, sprintf } from '@wordpress/i18n';
import { Button, Tooltip } from '@wordpress/components';

import { SOURCES } from '../schema/cascade.js';
import { BREAKPOINT_LABELS } from './BreakpointSwitcher.js';

/**
 * Human-readable source, for the tooltip.
 *
 * @param {{source: string, from: string|null}} reading Result of `sourceOf()`.
 * @return {string} Translated description.
 */
export function describeSource( reading ) {
	const { source, from } = reading;

	if ( SOURCES.BLOCK === source ) {
		return __( 'In use on this block — click to reset', 'jumpblocks' );
	}
	if ( SOURCES.BREAKPOINT === source ) {
		return sprintf(
			/* translators: %s: breakpoint name, e.g. Desktop. */
			__( 'Inherited from %s', 'jumpblocks' ),
			BREAKPOINT_LABELS[ from ] ?? from,
		);
	}
	if ( SOURCES.SITE === source ) {
		return __( 'Inherited from your site-wide settings', 'jumpblocks' );
	}
	return '';
}

/**
 * @param {Object}   props           Component props.
 * @param {Object}   props.reading   Result of `sourceOf()` / `combinedSourceOf()`.
 * @param {Function} [props.onReset] Called when a set dot is clicked.
 * @param {string}   [props.label]   Control label, folded into the accessible name.
 * @return {Element} The dot.
 */
export function CascadeDot( { reading, onReset, label = '' } ) {
	const { source } = reading;
	const description = describeSource( reading );

	if ( SOURCES.BLOCK === source ) {
		return (
			<Tooltip text={ description }>
				<Button
					className="jb-dot jb-dot--set"
					onClick={ onReset }
					label={
						label
							? sprintf(
								/* translators: %s: control label, e.g. Font size. */
								__( 'Reset %s to inherited', 'jumpblocks' ),
								label,
							)
							: description
					}
				/>
			</Tooltip>
		);
	}

	/*
	 * Decorative from here down — see the accessibility note above.
	 *
	 * `none` draws the same hollow ring as `inherited` but carries no tooltip. An invisible dot
	 * left a ragged left edge wherever a row happened to have no cascade source, and "unset" is a
	 * real state a designer should be able to see at a glance. It still names no layer, which is
	 * the ADR-013 guarantee — the ring says *not set here*, and only the tooltip claims a source.
	 */
	/*
	 * Three readings, three marks (ADR-104, R3): from a bigger screen is half-filled, from Styles
	 * (site-wide) is an accent ring, nothing at all is a grey ring.
	 */
	let className = 'jb-dot jb-dot--inherited';
	if ( SOURCES.NONE === source ) {
		className = 'jb-dot jb-dot--inherited is-empty';
	} else if ( SOURCES.BREAKPOINT === source ) {
		className = 'jb-dot jb-dot--inherited is-breakpoint';
	}

	if ( ! description ) {
		return <span className={ className } aria-hidden="true" />;
	}

	return (
		<Tooltip text={ description }>
			<span className={ className } aria-hidden="true" />
		</Tooltip>
	);
}

export default CascadeDot;
