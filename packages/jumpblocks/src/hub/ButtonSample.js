/**
 * A button sample in the hub canvas: three states pinned, and one that is real.
 *
 * ## Why this canvas stopped using `BlockPreview`
 *
 * Every other section's preview renders real blocks in an iframe, and that is right for them. The
 * buttons canvas cannot, for two reasons that only became visible once the samples were drawn at
 * their true size beside each other.
 *
 * **1. An iframe cannot be hovered.** `BlockPreview` renders inside core's `<Disabled>`, which sets
 * `pointer-events: none` on its subtree, so a preview of a hover state can only ever be a
 * *simulation* — the hover values applied as resting ones. That is worth showing: it puts all three
 * states side by side, which no single interactive button can do. It also means the hub asserts what
 * the values **are** and never that `:hover` applies them, so one cell has to be the real thing.
 *
 * **2. An iframe has its own viewport, and our tokens are fluid.** `--jb--spacing--large` is
 * `clamp( 1.5rem, 1.357rem + 0.714vw, 2rem )`, and `vw` resolves against the *containing document*.
 * A preview iframe 168px wide therefore renders every fluid token at its **minimum** — the phone
 * value — on a 1500px screen. Measured: 24px of inline padding in the iframe against 32px on the
 * page, from one identical declaration.
 *
 * That is Principle 5's failure in its plainest form. The canvas is where a designer judges padding,
 * and it was quietly showing them the mobile end of every fluid value. Widening the iframe does not
 * fix it either — it only moves the sample somewhere else on the clamp, and shrinks the sample while
 * doing it.
 *
 * So all four cells are drawn in the page's own document. They share one viewport, one root font
 * size, and one rendering path, which is what lets them be compared at all.
 *
 * ## Why this is not a second rendering path
 *
 * Every declaration comes from `buttonStyle()` — the block's own style function, the same one its
 * `edit()` calls. A pinned cell calls it once. The live cell calls it three times and keys the
 * results to `:hover` and `:focus-visible`. The only thing this file adds is *where the declarations
 * go*: a stylesheet rather than an inline `style` attribute. No attribute-to-property mapping is
 * restated, so none can drift.
 *
 * The markup carries both classes a real button carries — `wp-block-jumpblocks-button` from
 * `get_block_wrapper_attributes()` on the page and from `useBlockProps()` in the editor, plus
 * `jb-button` — so the block's own `style.css` does all the structural work here exactly as it does
 * everywhere else. This file styles nothing itself.
 *
 * ## Why a `<span>` when the real thing is an `<a>`
 *
 * Because it is a **picture of a button**, not a button. It navigates nowhere, and a link that goes
 * nowhere is a worse thing to put in the tab order than a labeled image that is honest about being a
 * sample.
 *
 * It is also the closer visual match, which is the part that is easy to get backwards. A `<span>`
 * carries no user-agent styling at all, so every declaration on it comes from the block. The two
 * alternatives both bring baggage that has to be reset back out, and a reset is a place a sample can
 * silently stop matching the page:
 *
 * - `<a>` picks up `wp-admin/css/common.css:278` — `a:focus` sets its own `color`, `border-radius`
 *   and `box-shadow`, at one class *and* one type, which outranks the block's single-class rule.
 *   The live demo would change color and go square the moment it was clicked. Verified against the
 *   installed WordPress.
 * - `<button>` picks up the user agent's `appearance` and `text-align`, neither of which the block
 *   sets, plus `wp-admin/css/forms.css:5`.
 *
 * `display`, `cursor` and `box-sizing` are all declared by the block's own `style.css`, so the span
 * needs nothing added to look like the page's button.
 *
 * ## The specificity, stated rather than discovered
 *
 * The site's saved presets are emitted by `Styles\BaseLayer` as `[data-preset='primary']`, which is
 * one class-equal selector — the same weight a single class would be. A sample has to show the
 * **pending** edit, not the saved one, so its rules are written with the base class *and* the
 * per-cell class together. That is one step heavier, deliberately, rather than one step equal and
 * relying on which stylesheet the browser happened to see last.
 */

import { useMemo } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { buttonStyle, backgroundGates, rule } from '../shared/buttonStyle.js';
import { IconMark, findIcon } from '../shared/IconMark.js';

/**
 * @param {Object} props            Component props.
 * @param {Object} props.sample     `{ id, preset, text, attributes, live }` from the preview.
 * @param {string} props.breakpoint Breakpoint to render at.
 * @return {Element} A button sample.
 */
export function ButtonSample( { sample, breakpoint = 'desktop' } ) {
	const { id, preset, text, attributes, live } = sample;
	const scope = `jumpblocks-hub__sample--${ id }`;

	const css = useMemo( () => {
		// Doubled class, per the specificity note above. The state pseudo-classes inherit that
		// weight and add their own, so each beats both the preset scale and the resting rule.
		const at = `.jumpblocks-hub__sample.${ scope }`;

		if ( ! live ) {
			/*
			 * A pinned cell. Its attributes were already flattened to one state by the preview, so
			 * this is that state drawn at rest — which is what makes three states visible at once,
			 * and what makes this a simulation rather than a demonstration.
			 */
			return rule( at, buttonStyle( attributes, 'default', breakpoint ) );
		}

		return [
			rule( at, buttonStyle( attributes, 'default', breakpoint ) ),
			/*
			 * Keyboard focus looks like hover, plus the ring (Michael, 2026-11-19). `:focus` here, not
			 * the page's `:focus-visible`: the demo replaced the Focus column (2026-11-23), so a click
			 * has to show the focus look too. The ring for a click is in `hub/style.css`.
			 */
			rule( `${ at }:is(:hover, :focus)`, buttonStyle( attributes, 'hover', breakpoint ) ),
		]
			.filter( Boolean )
			.join( '\n\n' );
	}, [ attributes, breakpoint, scope, live ] );

	const icon = findIcon( attributes.iconName );
	const gates = backgroundGates( attributes );

	return (
		<>
			<style>{ css }</style>
			<span
				className={ `wp-block-jumpblocks-button jb-button jumpblocks-hub__sample ${ scope }` }
				data-preset={ preset }
				data-jb-icon={ icon ? attributes.iconPosition ?? 'before' : undefined }
				{ ...gates }
				/*
				 * The live cell is focusable, and it has to be: the focus ring is the one state
				 * nobody can inspect by pointing at it, so a demo you cannot Tab to leaves the ring
				 * exactly as unverifiable as it was before this cell existed.
				 *
				 * The pinned cells are not. Three more stops in the tab order that do nothing would
				 * be noise, and they have their own captions to identify them.
				 */
				tabIndex={ live ? 0 : undefined }
				/*
				 * `role="img"` only on the live cell, and only because it is in the tab order and
				 * needs to announce as something. A pinned cell is a span containing the preset's
				 * name with a caption beneath it, which already reads correctly — giving it a role
				 * with no accessible name would be an image with no alt text, which is a defect
				 * rather than a courtesy.
				 */
				role={ live ? 'img' : undefined }
				aria-label={
					live
						? sprintf(
							/* translators: %s: preset name, e.g. "Primary". */
							__(
								'%s button, live demo. Hover it, or click or Tab to it to see focus.',
								'jumpblocks',
							),
							text,
						)
						: undefined
				}
			>
				{ icon && 'after' !== attributes.iconPosition && (
					<IconMark body={ icon.body }
						viewBox={ icon.viewBox }
						color={ icon.color } title={ attributes.iconTitle } />
				) }
				{ text }
				{ icon && 'after' === attributes.iconPosition && (
					<IconMark body={ icon.body }
						viewBox={ icon.viewBox }
						color={ icon.color } title={ attributes.iconTitle } />
				) }
			</span>
		</>
	);
}

export default ButtonSample;
