/**
 * The desktop / tablet / mobile switch.
 *
 * Extracted from `ResponsiveControl` so a panel can show it **once** instead of once per field.
 * Four margin inputs each carrying their own identical three-button row is noise: it triples the
 * height of the panel, and it implies the four toggles are independent when they have never been
 * — they all drive the same editor-wide breakpoint.
 *
 * Place one of these at the top of a panel and pass `hideBreakpoints` to the controls beneath it.
 */

import { __ } from '@wordpress/i18n';
import { Button, Tooltip } from '@wordpress/components';
import { KitIcon } from './kitIcons.js';

import { BREAKPOINTS } from '../schema/breakpoints.js';
import { useBreakpoint } from './useBreakpoint.js';

export const BREAKPOINT_LABELS = {
	desktop: __( 'Desktop', 'jumpblocks' ),
	tablet: __( 'Tablet', 'jumpblocks' ),
	mobile: __( 'Mobile', 'jumpblocks' ),
};

/**
 * **One device glyph set, used in the shell switcher and in every row badge.**
 *
 * They used to disagree: the switcher drew filled device shapes while each control row showed a
 * mono `D` / `T` / `M` letter — the same job in two vocabularies, with the heavier one sitting in
 * the panel header. An icon also survives translation, where `T` could be tablet or type.
 *
 * Stroked rather than filled, at 1.4px, so a 16px badge and a 20px header button read as the same
 * family. Inline rather than from `@wordpress/icons` so the package has one fewer dependency to
 * justify against the budget; they are decorative and the accessible name comes from the button.
 */
/**
 * The device glyphs come from `@wordpress/icons`, not from shapes drawn here.
 *
 * The originals were three hand-tuned rectangles with a stand path, sized in a 16px box that the
 * 24px button then squashed. They were also the only device icons in the product that were not
 * core's, so the switcher looked like a different toolkit from everything beside it. `desktop`,
 * `tablet` and `mobile` are the glyphs WordPress uses for exactly this control, in exactly this
 * order.
 *
 * @param {Object} props        Component props.
 * @param {string} props.name   Breakpoint id.
 * @param {number} [props.size] Pixel size.
 * @return {Element} Icon.
 */

export function BreakpointIcon( { name, size = 16 } ) {
	return <KitIcon name={ BREAKPOINTS.includes( name ) ? name : 'desktop' } size={ size } />;
}

/**
 * @param {Object}   props         Component props.
 * @param {Function} [props.isSet] Optional `( breakpoint ) => boolean`, used to dot a breakpoint
 *                                 that holds a value of its own.
 * @param {string}   [props.label] Accessible group label.
 * @return {Element} The switcher.
 */
export function BreakpointSwitcher( { isSet, label } ) {
	const [ breakpoint, setBreakpoint ] = useBreakpoint();

	return (
		<div
			className="jb-responsive-control__breakpoints"
			role="group"
			aria-label={ label ?? __( 'Breakpoint', 'jumpblocks' ) }
		>
			{ BREAKPOINTS.map( ( name ) => (
				<Tooltip key={ name } text={ BREAKPOINT_LABELS[ name ] }>
					<Button
						size="small"
						aria-pressed={ name === breakpoint }
						aria-label={ BREAKPOINT_LABELS[ name ] }
						className={
							isSet?.( name )
								? 'jb-responsive-control__breakpoint is-set'
								: 'jb-responsive-control__breakpoint'
						}
						onClick={ () => setBreakpoint( name ) }
					>
						<BreakpointIcon name={ name } />
					</Button>
				</Tooltip>
			) ) }
		</div>
	);
}

export default BreakpointSwitcher;
