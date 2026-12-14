<?php
/**
 * Divider+ render callback. ADR-035.
 *
 * Two blocks that turned out to be one. A spacer is a measured gap; a divider is a line inside that
 * gap. Shipping them separately would mean a designer who wanted a rule with air around it stacking
 * three blocks to get it, and every "add a line here" decision starting with "which block?".
 *
 * The line is an `<hr>` rather than a styled `<div>`. A horizontal rule *is* a thematic break, and
 * saying so costs nothing — a screen reader announces the section change, and a page that turns the
 * line off is left with an empty box that announces nothing, which is also correct.
 *
 * **Nothing here is a fixed value.** Height, thickness, width and alignment are all responsive, and
 * every one of them travels as a custom property so the editor can mirror the whole block by setting
 * the same properties inline — the pattern ADR-029 settled after the canvas and the page disagreed
 * about `max-width`.
 *
 * @var array    $attributes Block attributes.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Runtime\Scrollbar;
use JumpBlocks\Settings\Design;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order, which is what makes the generated
 * CSS deterministic however the editor happened to serialize the attributes.
 */
$jumpblocks_style_map = array(
	'height'                      => '--jb-divider-height',
	'dividerThickness'            => '--jb-divider-thickness',
	'dividerWidth'                => '--jb-divider-width',
	'dividerPosition'             => '--jb-divider-position',
	'dividerColor'                => '--jb-divider-color',

	// A gradient line (proposals 2026-11-17, C2): its stops, positions and angle.
	'dividerGradientFrom'         => '--jb-divider-grad-from',
	'dividerGradientVia'          => '--jb-divider-grad-via',
	'dividerGradientTo'           => '--jb-divider-grad-to',
	'dividerGradientFromPosition' => '--jb-divider-grad-from-pos',
	'dividerGradientViaPosition'  => '--jb-divider-grad-via-pos',
	'dividerGradientToPosition'   => '--jb-divider-grad-to-pos',
	'dividerGradientAngle'        => '--jb-divider-grad-angle',

	/*
	 * Not `max-width` directly: a theme rule can out-specify an instance class, so the value travels
	 * as a property and `style.css` applies it from one `!important` the theme cannot reach
	 * (ADR-029).
	 */
	'maxWidth'                    => '--jb-divider-max-width',

	/*
	 * Margins as custom properties read with `!important` by `style.css`, for the reason ADR-030
	 * gives: a theme's `.entry-content > * { margin-bottom: … }` is a single class, ties with our
	 * instance class, and wins on source order when we emit nothing. A divider the designer left
	 * alone must have the gap they left, not the theme's.
	 */
	'marginBlockStart'            => '--jb-divider-margin-bs',
	'marginBlockEnd'              => '--jb-divider-margin-be',
);

/*
 * The container's width, resolved from **our** widths rather than from core's `align`.
 *
 * `alignWide` comes from `get_theme_support( 'align-wide' )`, which a classic theme may never have
 * declared — so a width that depended on it would render differently on every install (ADR-009,
 * ADR-021). The Row settled this; a divider that has to line up with the Row above it has to settle
 * it the same way, or the two disagree on any theme that never opted in.
 */
$jumpblocks_input  = $attributes;
$jumpblocks_widths = Design::values( 'widths' );
$jumpblocks_width  = $jumpblocks_input['width'] ?? 'content';

if ( 'wide' === $jumpblocks_width ) {
	$jumpblocks_input['maxWidth'] = $jumpblocks_widths['wide'] ?? null;
} elseif ( 'content' === $jumpblocks_width ) {
	$jumpblocks_input['maxWidth'] = $jumpblocks_widths['content'] ?? null;
}

if ( null === ( $jumpblocks_input['maxWidth'] ?? null ) ) {
	unset( $jumpblocks_input['maxWidth'] );
}

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/divider', $jumpblocks_input, $jumpblocks_style_map );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/*
 * `data-*` gates rather than classes, so the CSS reads the way every other block's does. Allow-listed
 * because these reach HTML attributes, and `block.json` enums are editor-side validation rather than
 * a security boundary.
 */
$jumpblocks_extra = array( 'class' => 'jb-divider-block' );

/*
 * Vertical (client pilot, 2026-11-19): a rule between items in a flex row, such as a header's
 * menu and its buttons. It takes the width of its line and no more, so a container width means
 * nothing to it and is not written.
 */
$jumpblocks_vertical = 'vertical' === ( $jumpblocks_attrs['orientation'] ?? '' );
if ( $jumpblocks_vertical ) {
	$jumpblocks_extra['data-orientation'] = 'vertical';

	// Placed across its container by Position, 0% at the start edge (QA 2026-11-20).
	if ( null !== ( $jumpblocks_attrs['dividerPosition'] ?? null ) && '' !== ( $jumpblocks_attrs['dividerPosition'] ?? '' ) ) {
		$jumpblocks_extra['data-position'] = '';
	}
}

// Only `full` needs markup; the other two are a max-width and nothing else.
if ( 'full' === $jumpblocks_width && ! $jumpblocks_vertical ) {
	$jumpblocks_extra['data-width'] = 'full';
	Scrollbar::need();
}

$jumpblocks_enabled = false !== ( $jumpblocks_attrs['dividerEnabled'] ?? true );

if ( $jumpblocks_enabled ) {
	$jumpblocks_extra['data-divider'] = 'on';
	// A gradient line: painted as a background, so it is a solid line whatever the style says.
	if ( 'linear' === ( $jumpblocks_attrs['dividerGradientType'] ?? '' ) ) {
		$jumpblocks_extra['data-gradient'] = 'linear';
		if ( ! empty( $jumpblocks_attrs['dividerGradientVia'] ) ) {
			$jumpblocks_extra['data-gradient-via'] = '1';
		}
	}

	$jumpblocks_style = $jumpblocks_attrs['dividerStyle'] ?? 'solid';
	if ( in_array( $jumpblocks_style, array( 'solid', 'dashed', 'dotted', 'double' ), true ) ) {
		$jumpblocks_extra['data-divider-style'] = $jumpblocks_style;
	}
}

/*
 * Alignment is a gate rather than a property because it is `justify-content` on the wrapper, and the
 * three values a designer picks are not the three CSS takes. Responsive values resolve per
 * breakpoint in the generated CSS, so only the base one becomes an attribute.
 */
$jumpblocks_align = $jumpblocks_attrs['dividerAlign'] ?? 'center';
if ( is_array( $jumpblocks_align ) ) {
	$jumpblocks_align = $jumpblocks_align['desktop'] ?? 'center';
}

if ( in_array( $jumpblocks_align, array( 'start', 'center', 'end' ), true ) ) {
	$jumpblocks_extra['data-align'] = $jumpblocks_align;
}

printf(
	'<div %1$s>%2$s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_enabled ? ( $jumpblocks_vertical ? '<hr class="jb-divider__line" aria-orientation="vertical" />' : '<hr class="jb-divider__line" />' ) : ''
);
