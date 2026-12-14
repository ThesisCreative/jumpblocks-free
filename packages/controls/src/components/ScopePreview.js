/**
 * The sticky preview — the block being styled, in the scope being edited. ADR-023.
 *
 * ## The problem it solves
 *
 * A button is roughly 40px tall on a canvas 1,300px from the panel, and the Styles tab is long
 * enough to scroll it out of view. Worse, the two states you most need to judge are the two you
 * *cannot trigger* while your pointer is in the sidebar. Kadence's answer is to let you guess.
 *
 * This is the small-block inverse of the Row's canvas annotations: bring the block to the panel
 * rather than annotate the canvas.
 *
 * ## Why the caption is not optional
 *
 * `HOVER · TABLET` in mono. A preview with no label is a trap the moment either scope is not the
 * default — you would be looking at a hover state believing it was normal, which is worse than not
 * having the preview at all.
 *
 * ## Why the switcher is not inside this component
 *
 * It sits directly below and stays visible when this collapses. **Never hide a control with the
 * thing it drives** — collapsing the preview must not take the state switcher with it, or a
 * collapsed preview would strand someone in Hover with no way back.
 */

import { Button } from '@wordpress/components';
import { chevronUp, chevronDown } from '@wordpress/icons';
import { useCallback } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';

/**
 * The preference key. Collapsed state persists **per user, not per block** — someone who does not
 * want the preview should never see it again, and re-collapsing it on every button would be a chore
 * disguised as a feature.
 */
const SCOPE = 'jumpblocks';
const KEY = 'previewCollapsed';

/**
 * Read and set the persisted collapsed preference.
 *
 * Backed by core's own preferences store, so it survives reloads and syncs across the editor the way
 * every other editor preference does. Falls back to expanded wherever that store is unavailable — a
 * controls demo or a test should render the preview, not silently hide it.
 *
 * @return {[boolean, Function]} Collapsed flag and a toggle.
 */
export function usePreviewCollapsed() {
	const collapsed = useSelect(
		( select ) => Boolean( select( 'core/preferences' )?.get?.( SCOPE, KEY ) ),
		[],
	);

	const { set } = useDispatch( 'core/preferences' ) ?? {};

	const toggle = useCallback( () => {
		if ( typeof set === 'function' ) {
			set( SCOPE, KEY, ! collapsed );
		}
	}, [ set, collapsed ] );

	return [ collapsed, toggle ];
}

/**
 * @param {Object}   props            Component props.
 * @param {string}   props.state      Active state key.
 * @param {string}   props.breakpoint Active breakpoint.
 * @param {Object}   props.labels     `{ states, breakpoints }` — display names for the caption.
 * @param {Function} props.children   Renders the sample.
 * @return {Element|null} The preview.
 */
export function ScopePreview( { state, breakpoint, labels, children } ) {
	const [ collapsed, toggle ] = usePreviewCollapsed();

	const caption = sprintf(
		/* translators: 1: interaction state, 2: screen size. Both already uppercase. */
		__( '%1$s · %2$s', 'jumpblocks' ),
		labels?.states?.[ state ] ?? state,
		labels?.breakpoints?.[ breakpoint ] ?? breakpoint,
	).toUpperCase();

	return (
		<div className={ collapsed ? 'jb-scope-preview is-collapsed' : 'jb-scope-preview' }>
			<Button
				size="small"
				className="jb-scope-preview__toggle"
				icon={ collapsed ? chevronDown : chevronUp }
				label={ collapsed ? __( 'Show preview', 'jumpblocks' ) : __( 'Hide preview', 'jumpblocks' ) }
				onClick={ toggle }
			/>

			{ ! collapsed && (
				<>
					{ /* The real block at its real size. Most of what makes a button wrong is its
					     proportions, and a fixed-size sample hides exactly that. */ }
					<div className="jb-scope-preview__sample">{ children }</div>
					<span className="jb-scope-preview__caption">{ caption }</span>
				</>
			) }
		</div>
	);
}

export default ScopePreview;
