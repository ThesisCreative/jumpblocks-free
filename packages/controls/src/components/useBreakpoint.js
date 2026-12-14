/**
 * The editor's active breakpoint — one shared value, not one per control.
 *
 * Every responsive control used to carry its own desktop/tablet/mobile state. That meant setting
 * a phone layout was a per-field chore: switch this control to mobile, set it, switch the next
 * one, and hope you remembered which fields you had already visited. Worse, the canvas never
 * changed, so you were designing a phone layout while looking at a desktop-width page.
 *
 * This is backed by **core's own device preview** (`core/editor`'s `getDeviceType` /
 * `setDeviceType`) rather than by state of our own. Three things fall out of that, and the third
 * is the reason it is worth doing:
 *
 * 1. Switching breakpoint on any control switches every control, because they all read one value.
 * 2. **The canvas resizes**, because that is what core's device preview does — so you see the
 *    layout at the width you are editing. Core previews Tablet at 781px and Mobile narrower,
 *    which sit correctly inside our ≤1024 and ≤767 ranges.
 * 3. Core's own preview dropdown drives our controls, and ours drives the dropdown. A user who
 *    switches device the way WordPress already taught them gets the right controls, with no
 *    second concept to learn.
 *
 * The alternative — our own breakpoint state plus a separate canvas-resizing implementation —
 * would have meant two device concepts on screen at once that could disagree.
 *
 * See docs/schema/breakpoints.md.
 */

import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback } from '@wordpress/element';

/**
 * Core names its devices in title case; our schema uses lowercase breakpoint ids.
 */
const TO_BREAKPOINT = {
	Desktop: 'desktop',
	Tablet: 'tablet',
	Mobile: 'mobile',
};

const TO_DEVICE = {
	desktop: 'Desktop',
	tablet: 'Tablet',
	mobile: 'Mobile',
};

/**
 * Read and set the editor's active breakpoint.
 *
 * Falls back to `desktop` in any context where the editor store is unavailable — a controls
 * demo, a unit test, or a future surface that is not the post editor. A control that throws
 * outside the editor would make the package unusable anywhere else.
 *
 * @return {[string, Function]} The active breakpoint and a setter.
 */
export function useBreakpoint() {
	const breakpoint = useSelect( ( select ) => {
		const editor = select( 'core/editor' );
		const device = editor?.getDeviceType?.();
		return TO_BREAKPOINT[ device ] ?? 'desktop';
	}, [] );

	const { setDeviceType } = useDispatch( 'core/editor' ) ?? {};

	const setBreakpoint = useCallback(
		( next ) => {
			if ( typeof setDeviceType === 'function' && TO_DEVICE[ next ] ) {
				setDeviceType( TO_DEVICE[ next ] );
			}
		},
		[ setDeviceType ],
	);

	return [ breakpoint, setBreakpoint ];
}
