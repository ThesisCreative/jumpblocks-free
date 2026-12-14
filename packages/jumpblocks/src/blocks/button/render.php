<?php
/**
 * Button render callback.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Unused.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Settings\Design;
use JumpBlocks\Styles\Value;
use JumpBlocks\Icons\Library as Icons;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order here is the emission order, which is what makes
 * generated CSS deterministic regardless of how the editor serialized the attributes.
 *
 * Every attribute here maps to exactly one CSS longhand. Until schema v2 two of them did not:
 * `paddingBlockStart` emitted both block sides and `borderStartStartRadius` emitted all four
 * corners, so the names promised one thing and the renderer did another. Symmetric padding and a
 * single radius are still the *default* a designer meets — that is now the link toggle's job in
 * `BoxSpacingControl`, which is a UI affordance rather than a lie baked into the stored schema.
 * The names are a public API for the AI generator (Locked Decision 4); they have to be literal.
 */
$jumpblocks_style_map = array(
	'backgroundColor'                => '--jb-button-bg',
	'textColor'                      => '--jb-button-color',
	/*
	 * Where the button and its label sit. One value, two declarations with **different defaults** —
	 * `align-self` falls back to `start` and `text-align` to `center`, which is what a button that
	 * sets nothing should do in each case. See the note in `style.css`.
	 */
	'alignment'                      => '--jb-button-align',
	'fontSize'                       => '--jb-button-font-size',
	'fontFamily'                     => '--jb-button-font-family',
	'fontWeight'                     => '--jb-button-font-weight',
	'lineHeight'                     => '--jb-button-line-height',
	'letterSpacing'                  => '--jb-button-letter-spacing',
	'textTransform'                  => '--jb-button-text-transform',
	'fontStyle'                      => '--jb-button-font-style',
	'textDecoration'                 => '--jb-button-text-decoration',
	'paddingBlockStart'              => '--jb-button-padding-block-start',
	'paddingBlockEnd'                => '--jb-button-padding-block-end',
	'paddingInlineStart'             => '--jb-button-padding-inline-start',
	'paddingInlineEnd'               => '--jb-button-padding-inline-end',
	'borderStartStartRadius'         => '--jb-button-radius-ss',
	'borderStartEndRadius'           => '--jb-button-radius-se',
	'borderEndStartRadius'           => '--jb-button-radius-es',
	'borderEndEndRadius'             => '--jb-button-radius-ee',
	'borderColor'                    => '--jb-button-border-color',
	'borderStyle'                    => '--jb-button-border-style',
	'borderWidth'                    => '--jb-button-border-width',
	// Gradient stops travel as properties so they can vary by state; the *type* is a gate below,
	// because it decides which layer paints the button and CSS cannot rewrite an attribute.
	'backgroundGradientFrom'         => '--jb-button-grad-from',
	'backgroundGradientVia'          => '--jb-button-grad-via',
	'backgroundGradientTo'           => '--jb-button-grad-to',
	'backgroundGradientAngle'        => '--jb-button-grad-angle',
	'backgroundGradientFromPosition' => '--jb-button-grad-from-pos',
	'backgroundGradientViaPosition'  => '--jb-button-grad-via-pos',
	'backgroundGradientToPosition'   => '--jb-button-grad-to-pos',
	// The icon's style values. Named `--jb-icon-*` rather than `--jb-button-icon-*` because they are
	// consumed by the same declarations Text+'s icon uses — one icon, one set of property names,
	// scoped by the rule that reads them rather than by a longer name.
	'iconSize'                       => '--jb-icon-size',
	'iconColor'                      => '--jb-icon-color',
	'iconGap'                        => '--jb-icon-gap',
	// A fixed width is responsive, so it travels as a value rather than as a class.
	'fixedWidth'                     => '--jb-button-width',

	/*
	 * The focus ring (ADR-026 §1). `outline` rather than `border` because it does not participate in
	 * layout — a ring appearing on focus cannot reflow the page — and because modern browsers follow
	 * `border-radius` with it, so a ring on a pill button is a pill.
	 *
	 * Read only by the `:focus-visible` rule, so a mouse click leaves no ring behind and keyboard
	 * navigation does.
	 */
	'outlineColor'                   => '--jb-button-outline-color',
	'outlineWidth'                   => '--jb-button-outline-width',
	'outlineStyle'                   => '--jb-button-outline-style',
	'outlineOffset'                  => '--jb-button-outline-offset',

	// Assembled into one `box-shadow` by the stylesheet, because `Styles\Value` allow-lists by shape
	// and refuses a composite it cannot judge. Same names as Image+, deliberately (ADR-026 §2).
	'shadowX'                        => '--jb-button-shadow-x',
	'shadowY'                        => '--jb-button-shadow-y',
	'shadowBlur'                     => '--jb-button-shadow-blur',
	'shadowSpread'                   => '--jb-button-shadow-spread',
	'shadowColor'                    => '--jb-button-shadow-color',

	// What the Motion group was always animating, and until now animated nothing (ADR-026 §3).
	'translateY'                     => '--jb-button-translate-y',
	'scale'                          => '--jb-button-scale',

	'minHeight'                      => '--jb-button-min-height',
	'transition'                     => '--jb-button-transition',
	'easing'                         => '--jb-button-easing',
);

// `transition` is a number of ms since v5 (BRIEF-ROUND-DECISIONS §2); CSS wants a time. The editor
// writes the same in `buttonStyle()`.
// Migrated first (prepare() migrates too, idempotently), so stored "200ms" text arrives here as 200.
$jumpblocks_input = \JumpBlocks\Migrations\Migrator::apply( 'jumpblocks/button', $attributes );

// The fixed width applies only at Fixed. Switching to Auto or Full keeps the stored value (so the
// choice stays reversible) and stops emitting it; the editor's `buttonStyle()` does the same.
// Width per screen (disco button-02, client review JB-9): an envelope like `{ desktop: "auto", mobile:
// "full" }` becomes a per-screen `--jb-button-width` (Full = 100%, Fixed = that screen's fixed width,
// Auto = auto). A plain string keeps the exact output it always had.
$jumpblocks_width = $jumpblocks_input['width'] ?? '';
if ( Value::is_responsive( $jumpblocks_width ) ) {
	$jumpblocks_fixed = $jumpblocks_input['fixedWidth'] ?? null;
	$jumpblocks_sizes = array();
	foreach ( Value::BREAKPOINTS as $jumpblocks_bp ) {
		$jumpblocks_mode = Value::at( $jumpblocks_width, $jumpblocks_bp );
		// Emit where the mode changes, or where a Fixed screen has its own length.
		if ( ! Value::is_set_at( $jumpblocks_width, $jumpblocks_bp )
			&& ! ( 'fixed' === $jumpblocks_mode && Value::is_set_at( $jumpblocks_fixed, $jumpblocks_bp ) ) ) {
			continue;
		}
		$jumpblocks_sizes[ $jumpblocks_bp ] = match ( $jumpblocks_mode ) {
			'full'  => '100%',
			'fixed' => Value::at( $jumpblocks_fixed, $jumpblocks_bp ) ?? 'auto',
			default => 'auto',
		};
	}
	$jumpblocks_input['fixedWidth'] = $jumpblocks_sizes;
} elseif ( 'fixed' !== $jumpblocks_width ) {
	unset( $jumpblocks_input['fixedWidth'] );
}
if ( isset( $jumpblocks_input['transition'] ) && is_numeric( $jumpblocks_input['transition'] ) ) {
	$jumpblocks_input['transition'] = ( (int) $jumpblocks_input['transition'] ) . 'ms';
}

// One interaction state: keyboard focus looks like hover, plus the ring (Michael, 2026-11-19). Focus
// values were moved to Hover by the v6 migration.
$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/button',
	$jumpblocks_input,
	$jumpblocks_style_map,
	array(),
	null,
	array( 'hover' => ':is(:hover, :focus-visible)' )
);
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

$jumpblocks_target = '_blank' === ( $jumpblocks_attrs['linkTarget'] ?? '_self' ) ? '_blank' : '_self';

// A new-tab link without noopener is a security footgun; core does the same for its own button.
$jumpblocks_rel = $jumpblocks_attrs['rel'] ?? '';
if ( '_blank' === $jumpblocks_target && ! str_contains( $jumpblocks_rel, 'noopener' ) ) {
	$jumpblocks_rel = trim( $jumpblocks_rel . ' noopener' );
}

$jumpblocks_url        = esc_url( $jumpblocks_attrs['url'] ?? '' );
$jumpblocks_link_attrs = '' === $jumpblocks_url
	// No link yet: no href, so it is not a link to this page that reloads it (disco blk-09).
	? ''
	: sprintf(
		'href="%s" target="%s"%s',
		$jumpblocks_url,
		esc_attr( $jumpblocks_target ),
		'' !== $jumpblocks_rel ? sprintf( ' rel="%s"', esc_attr( $jumpblocks_rel ) ) : ''
	);

$jumpblocks_extra = array( 'class' => 'jb-button' );

/*
 * The preset gate. ADR-024.
 *
 * A preset is the *site's* definition of what a Primary button looks like, and the cascade needs a
 * selector to hang those values on — so it reaches the page as an attribute rather than as a style.
 * Markup, not style: the same line that keeps `iconName` out of the state envelope.
 *
 * **A button with no preset renders as `primary`.** Every color and border default now lives on a
 * preset, so a button outside all of them would have no background at all — and "no preset chosen"
 * has always meant "an ordinary button", which is what Primary is.
 *
 * Allow-listed against the registry rather than interpolated: this reaches an HTML attribute, and
 * `block.json` enums are editor-side validation, which is not a security boundary.
 */
$jumpblocks_presets = array_keys( JumpBlocks\Settings\Registry::section( 'buttons' )['scopes']['presets'] ?? array() );
$jumpblocks_preset  = $jumpblocks_attrs['preset'] ?? '';

$jumpblocks_extra['data-preset'] = in_array( $jumpblocks_preset, $jumpblocks_presets, true )
	? $jumpblocks_preset
	: ( $jumpblocks_presets[0] ?? 'primary' );

/*
 * The background type gate.
 *
 * Nothing read this attribute server-side at all until now, so **both** non-default choices were
 * editor-only fictions: `Gradient` rendered as a flat color, and `None` rendered whatever color
 * had been set before it was chosen. The control offered three options and the page honored one.
 *
 * Allow-listed rather than interpolated — this reaches an HTML attribute, and `block.json` enums are
 * editor-side validation, which is not a security boundary.
 */
/*
 * Three settings resolve in code rather than through the cascade (`BaseLayer::BUTTON_NON_CSS`): a
 * background type is a gate CSS cannot rewrite, and an icon name and position are seeds rather than
 * styles. Preset first, then the shared value, then the shipped default — the same order the CSS
 * cascade resolves in, so both models are describable by one sentence.
 *
 * Mirrored by `src/shared/designDefault.js` for the editor, and held to it by a spec that renders
 * the same button in both contexts.
 */
$jumpblocks_globals = Design::values( 'buttons' );

/**
 * A site default for one non-CSS button setting.
 *
 * Keyed on the **resolved** preset from the gate above rather than on the raw attribute, because
 * that is the one the cascade actually applies — a button that never chose a preset still renders
 * as Primary, and reading its defaults from anywhere else would disagree with its own colors.
 *
 * @param string $key      Field key.
 * @param mixed  $fallback Shipped default.
 * @return mixed Resolved value.
 */
$jumpblocks_default = static function ( string $key, mixed $fallback ) use ( $jumpblocks_globals, $jumpblocks_extra ): mixed {
	return $jumpblocks_globals['presets'][ $jumpblocks_extra['data-preset'] ][ $key ]
		?? $jumpblocks_globals[ $key ]
		?? $fallback;
};

$jumpblocks_background = $jumpblocks_attrs['backgroundType'] ?? $jumpblocks_default( 'backgroundType', 'solid' );

if ( in_array( $jumpblocks_background, array( 'gradient', 'none' ), true ) ) {
	$jumpblocks_extra['data-background'] = $jumpblocks_background;

	if ( 'gradient' === $jumpblocks_background
		&& 'radial' === ( $jumpblocks_attrs['backgroundGradientType'] ?? $jumpblocks_default( 'gradientType', 'linear' ) ) ) {
		$jumpblocks_extra['data-gradient-type'] = 'radial';
	}

	// The middle stop (ADR-106) is a separate rule, gated here, because CSS cannot drop a stop
	// whose property is unset: a two-stop gradient emits exactly what it did before.
	if ( 'gradient' === $jumpblocks_background && ! empty( $jumpblocks_attrs['backgroundGradientVia'] ) ) {
		$jumpblocks_extra['data-gradient-via'] = '';
	}
}

/*
 * Width.
 *
 * `full` is a structural change — the button stops being inline — so it travels as an attribute the
 * stylesheet keys off, while a fixed width travels as a custom property because it is responsive.
 *
 * This was previously applied in the editor and nowhere else, so a designer saw a full-width button
 * that the front end never produced. The editor must not lie (Principle 5), and the direction of the
 * fix is always to make the server agree with the canvas rather than to stop showing it.
 */
if ( 'full' === ( $jumpblocks_attrs['width'] ?? '' ) ) {
	$jumpblocks_extra['data-jb-width'] = 'full';
}

/*
 * The icon. Same library, same markup and the same `--jb-icon-*` properties as Text+ (ADR-015).
 *
 * An unknown name renders nothing, silently: content outlives any particular icon set, so a name a
 * later Lucide release drops should cost an icon rather than fatal. `Icons::render()` returns an
 * empty string and this whole branch collapses.
 */
$jumpblocks_icon  = Icons::render(
	$jumpblocks_attrs['iconName'] ?? $jumpblocks_default( 'iconName', null ),
	(string) ( $jumpblocks_attrs['iconTitle'] ?? '' ),
	array( 'class' => 'jb-icon' )
);
$jumpblocks_label = wp_kses_post( $jumpblocks_attrs['text'] ?? '' );

if ( '' !== $jumpblocks_icon ) {
	$jumpblocks_position = $jumpblocks_attrs['iconPosition'] ?? $jumpblocks_default( 'iconPosition', 'before' );
	$jumpblocks_after    = 'after' === $jumpblocks_position;

	// Drives the gap in style.css. Present in the editor too, or the two disagree about spacing.
	// `top` stacks the icon above the label (disco-adv button-01); it comes first in the markup, like before.
	$jumpblocks_extra['data-jb-icon'] = $jumpblocks_after ? 'after' : ( 'top' === $jumpblocks_position ? 'top' : 'before' );

	$jumpblocks_label = $jumpblocks_after
		? $jumpblocks_label . $jumpblocks_icon
		: $jumpblocks_icon . $jumpblocks_label;
}

// The Accessible name setting (and a bound one): it replaces the visible text for screen readers.
$jumpblocks_aria = trim( wp_strip_all_tags( (string) ( $jumpblocks_attrs['ariaLabel'] ?? '' ) ) );
if ( '' !== $jumpblocks_aria ) {
	$jumpblocks_extra['aria-label'] = $jumpblocks_aria;
}

// Advanced › Accessibility › Role = Button (disco button-06): announced as a button, still an `<a>`.
// shortcut: no Space-key activation (Enter works, as on any link); add a view script if an audit asks.
if ( 'button' === ( $jumpblocks_attrs['buttonRole'] ?? '' ) ) {
	$jumpblocks_extra['role'] = 'button';
	// Without an href an <a> leaves the tab order; a role=button must stay reachable.
	if ( '' === $jumpblocks_url ) {
		$jumpblocks_extra['tabindex'] = '0';
	}
}

printf(
	'<a %1$s %2$s>%3$s</a>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_link_attrs, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Each component escaped above.
	/*
	 * `wp_kses_post()` strips `<svg>` outright, so the icon is merged into the allowed tags rather
	 * than the label going through unfiltered. The icon markup is ours — generated at build time
	 * from `lucide-static` — but the label around it is not.
	 */
	wp_kses( $jumpblocks_label, Icons::allowed_html() )
);
