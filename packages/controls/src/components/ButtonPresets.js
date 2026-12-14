/**
 * Button presets — the site's four, selected as a mode. ADR-024.
 *
 * ## What this replaces
 *
 * Kadence offers `FILL · OUTLINE · THEME BASE · THEME SECONDARY` as one exclusive choice. The first
 * two describe a *treatment*, the last two a *color source*, so "outline in the secondary color" —
 * a completely ordinary request — cannot be said at all.
 *
 * ADR-023 split those axes and made a preset a *starting point*: picking one wrote real values that
 * stayed editable, and editing any of them deselected the tile.
 *
 * ## Why that changed
 *
 * The Styles hub now defines each preset site-wide, and a button holding a copy of today's values is
 * frozen at the moment it was inserted — a later change to the site's Primary button would reach
 * none of them. So **picking a tile writes the name and nothing else**, and the button follows the
 * site for everything it has not overridden.
 *
 * Editing a value no longer deselects the tile. "This Primary button, with a different background"
 * is a sentence the model can now say, and the old one could not.
 *
 * ## The tiles draw from the site
 *
 * A sample is only worth showing if it is a promise the page keeps, so the swatches resolve the
 * site's own preset values rather than a table in this file.
 */

import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

/**
 * The five presets, by name.
 *
 * **No values.** They used to carry a table of what each one wrote, which was honest while a preset
 * seeded a block. The site now defines what Primary means and a button follows it, so a table here
 * would be a second answer to a question the registry already answers (ADR-024).
 *
 * @return {Object[]} Presets.
 */
export function buttonPresets() {
	return [
		{ name: 'primary', label: __( 'Primary', 'jumpblocks' ) },
		{ name: 'secondary', label: __( 'Secondary', 'jumpblocks' ) },
		{ name: 'outline', label: __( 'Outline', 'jumpblocks' ) },
		// Light outline for dark panels (disco-adv site-11); its sample sits on a dark swatch.
		{ name: 'ghost', label: __( 'Ghost', 'jumpblocks' ), dark: true },
		// Link stays last (disco feedback JB-12).
		{ name: 'link', label: __( 'Link', 'jumpblocks' ) },
	];
}

/**
 * The swatch a light-on-dark preset's sample sits on, so it is not white on white.
 */
export const DARK_SWATCH = { display: 'inline-block', padding: '6px', borderRadius: '4px', background: '#1e1e1e' };

/**
 * Read a value that may carry a state envelope, at rest.
 *
 * The site stores `{ default, hover, focus }` for anything that varies by state. A tile shows the
 * resting appearance, so it takes `default` — and tolerates a bare value, which is what a document
 * written before the state axis existed looks like.
 *
 * @param {*} value Stored value.
 * @return {*} The resting value.
 */
const atRest = ( value ) =>
	value && 'object' === typeof value && ! Array.isArray( value ) ? value.default : value;

/**
 * How a tile draws itself — from **the site's own definition** of the preset. ADR-024.
 *
 * It used to draw from a table in this file, which was honest while a preset was a local value
 * seed. Now the site defines what Primary means, so a tile drawn from a hardcoded table would
 * promise an appearance the page would not keep.
 *
 * @param {string} name    Preset id.
 * @param {Object} presets Resolved preset values, keyed by id.
 * @param {Object} palette Slug => hex.
 * @return {Object} Inline style.
 */
export function sampleStyle( name, presets, palette ) {
	/*
	 * A token id resolves through the palette; anything else is already a CSS color and passes
	 * through. A preset value can be either — the Styles hub accepts a slot *or* a hex — and a
	 * sample that silently rendered nothing for the second would be a blank tile.
	 */
	const hex = ( token ) => {
		if ( 'string' !== typeof token ) {
			return undefined;
		}
		return token.startsWith( 'color.' ) ? palette?.[ token.slice( 'color.'.length ) ] : token;
	};

	const values = presets?.[ name ] ?? {};
	const at = ( key ) => atRest( values[ key ] );

	return {
		backgroundColor: hex( at( 'backgroundColor' ) ) ?? 'transparent',
		color: hex( at( 'textColor' ) ),
		borderStyle: at( 'borderStyle' ) ?? 'none',
		borderWidth: at( 'borderWidth' ) ?? 0,
		borderColor: hex( at( 'borderColor' ) ),
		// The one appearance not stored per preset: a Link button is underlined by convention, and
		// the site's shared `textDecoration` governs every preset rather than this one.
		textDecoration: 'link' === name ? 'underline' : 'none',
	};
}

/**
 * @param {Object}   props          Component props.
 * @param {string}   [props.value]  Selected preset name.
 * @param {Object}   props.presets  The site's resolved preset values, keyed by id.
 * @param {Object}   props.palette  Resolved palette, slug => hex.
 * @param {Function} props.onChange Receives the chosen preset descriptor.
 * @return {Element} The grid.
 */
export function ButtonPresets( { value, presets, palette, onChange } ) {
	return (
		<div
			className="jb-button-presets"
			role="radiogroup"
			aria-label={ __( 'Button preset', 'jumpblocks' ) }
		>
			{ buttonPresets().map( ( preset ) => (
				<Button
					key={ preset.name }
					role="radio"
					aria-checked={ preset.name === value }
					className={
						preset.name === value ? 'jb-button-preset is-on' : 'jb-button-preset'
					}
					data-preset={ preset.name }
					onClick={ () => onChange( preset ) }
				>
					<span style={ preset.dark ? DARK_SWATCH : undefined }>
						<span
							className="jb-button-preset__sample"
							style={ sampleStyle( preset.name, presets, palette ) }
						>
							{ __( 'Button', 'jumpblocks' ) }
						</span>
					</span>
					<span className="jb-button-preset__label">{ preset.label }</span>
				</Button>
			) ) }
		</div>
	);
}

export default ButtonPresets;
