/**
 * Quarantine for unstable `@wordpress/components` APIs.
 *
 * Every `__experimental*` / `__next*` identifier the suite depends on is imported **here and
 * nowhere else**. When core graduates `__experimentalUnitControl` to `UnitControl`, or makes a
 * `__next*` prop the default and removes it, the fix is this one file rather than a hunt across
 * every control and block.
 *
 * The prefixes are core telling us the API will change. Treating that warning as a reason to
 * centralize — rather than as noise to sprinkle everywhere — is the whole point.
 *
 * Rule enforced by ESLint (`no-restricted-imports`): no other file in the repo may import an
 * identifier matching `__experimental` or `__next` from a WordPress package.
 */

import {
	__experimentalUnitControl,
	__experimentalNumberControl,
	__experimentalToggleGroupControl,
	__experimentalToggleGroupControlOption,
	__experimentalToggleGroupControlOptionIcon,
} from '@wordpress/components';
import { LinkControl as CoreLinkControl, __experimentalBlockPatternsList } from '@wordpress/block-editor';

/**
 * Number input with a unit selector.
 *
 * @since core 5.9 as __experimentalUnitControl
 */
export const UnitControl = __experimentalUnitControl;

/**
 * Numeric input without a unit.
 *
 * @since core 5.9 as __experimentalNumberControl
 */
export const NumberControl = __experimentalNumberControl;

/**
 * Segmented button group — the right shape for a small, closed set of choices.
 *
 * A dropdown hides its options behind a click and gives no sense of how many there are; a button
 * group shows the whole set and the current choice at once. For four-to-eight options that fit a
 * sidebar row, it is strictly better, which is why core, Kadence and Elementor all use one for
 * heading level and alignment.
 *
 * @since core 5.9 as __experimentalToggleGroupControl
 */
export const ToggleGroupControl = __experimentalToggleGroupControl;
export const ToggleGroupControlOption = __experimentalToggleGroupControlOption;
export const ToggleGroupControlOptionIcon = __experimentalToggleGroupControlOptionIcon;

/**
 * Link picker with search and new-tab handling.
 *
 * Stabilized in core 6.8. `wp.blockEditor.__experimentalLinkControl` still resolves but now logs a
 * deprecation naming this as its replacement — verified in `block-editor.min.js` on WordPress 7.1,
 * not assumed. This wrapper existing is what made that a one-line change rather than a hunt through
 * call sites, which is the whole reason it exists.
 *
 * @since core 5.9 as __experimentalLinkControl; stable since 6.8
 */
export const LinkControl = CoreLinkControl;

/**
 * Core's pattern grid, for Header Setup's "Choose a pattern" (ADR-129). Verified exported by
 * WordPress 7.1.5's block editor as `__experimentalBlockPatternsList`; props `blockPatterns`,
 * `shownPatterns`, `onClickPattern( pattern, blocks )`, `label`.
 */
export const BlockPatternsList = __experimentalBlockPatternsList;

/**
 * Opt-in props for component styling core has not yet defaulted.
 *
 * Spread these instead of writing the prop names inline. When core flips a default and drops
 * the prop, the object empties here and every call site keeps working.
 *
 * `__nextHasNoMarginBottom` removes legacy bottom margin from form controls.
 * `__next40pxDefaultSize` opts into the 40px control height.
 */
export const NEXT_CONTROL_PROPS = Object.freeze( { __nextHasNoMarginBottom: true } );
export const NEXT_SIZE_PROPS = Object.freeze( { __next40pxDefaultSize: true } );

/**
 * Renders a ColorPalette in sidebar layout.
 *
 * Kept separate because it applies only to ColorPalette.
 */
export const SIDEBAR_COLOR_PROPS = Object.freeze( { __experimentalIsRenderedInSidebar: true } );
