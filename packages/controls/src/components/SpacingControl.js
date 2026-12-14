/**
 * Spacing on the spacing scale, per breakpoint.
 *
 * The scale is split: `xx-small`–`medium` are fixed component spacing, `large`–`xxx-large` are
 * fluid layout spacing. The picker does not distinguish them — a designer picking "large" does
 * not need to know it is a clamp() — but the grouping is why the scale has the shape it does.
 */

import { __ } from '@wordpress/i18n';
import { ResponsiveControl } from './ResponsiveControl.js';
import { TokenControl } from './TokenControl.js';
import { toCss } from '../schema/values.js';

export function SpacingControl( { label = __( 'Spacing', 'jumpblocks' ), value, onChange, help, hideBreakpoints } ) {
	return (
		<ResponsiveControl
			label={ label }
			value={ value }
			onChange={ onChange }
			help={ help }
			hideBreakpoints={ hideBreakpoints }
		>
			{ ( { value: current, onChange: setValue } ) => (
				<TokenControl
					group="spacing"
					value={ current }
					onChange={ setValue }
					renderToken={ ( token ) => (
						<span
							className="jb-spacing-preview"
							style={ { blockSize: toCss( token ) } }
							aria-hidden="true"
						/>
					) }
				/>
			) }
		</ResponsiveControl>
	);
}

export default SpacingControl;
