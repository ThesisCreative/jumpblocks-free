<?php
/**
 * Finding a header's drawer, so the header can draw a button the drawer configures.
 *
 * ## The one place in the plugin where a parent reads its child
 *
 * The toggle has to stay in the bar while the thing it controls slides away, so `jumpblocks/header`
 * renders it. Its settings belong to `jumpblocks/header-drawer`, because that is where a designer
 * looks for anything about the drawer — the whole argument of
 * `docs/schema/proposal-drawer-settings-2026-09-24.md`, which moved four settings there a day before
 * this file existed.
 *
 * Those two facts point in opposite directions, and block context only travels one of them: it exists
 * to get a *parent's* value to a *child*. Here the parent kept the job of drawing, so it does the
 * reading instead — the drawer's value, then its own, then the default.
 *
 * ## Attributes, not rendering
 *
 * This reads `$block->parsed_block['innerBlocks']`, which is the *parsed* tree: block names and their
 * stored attributes, before any of them render. So nothing here depends on render order, nothing is
 * rendered twice, and a drawer that is conditionally hidden still supplies the button's design —
 * which is right, because the button is in the bar and the visibility setting is about the tray.
 *
 * `shared/useDrawerSettings.js` is the same walk over the editor's block tree.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Blocks;

use JumpBlocks\Styles\Value;

defined( 'ABSPATH' ) || exit;

/**
 * Locates the drawer inside a parsed header.
 */
final class Drawer {

	/**
	 * How deep to look.
	 *
	 * Four covers a drawer inside a Row inside a Row inside the bar. Deeper than that is not a header
	 * with a drawer in it, and an unbounded walk over a parsed tree is an unbounded walk over
	 * whatever somebody pasted into the editor.
	 */
	private const DEPTH = 4;

	/**
	 * Designs that were values of their own and are now a value plus a weight or a cap.
	 *
	 * Mirrors `LEGACY_TRIGGERS` in `shared/triggers.js`. Read at render as well as migrated, and the
	 * two do different amounts of work on purpose: a migration can write three attributes, a gate can
	 * only answer one question. So `thin` renders as a hamburger today and becomes a hamburger at
	 * thickness 1 the moment the page is re-saved.
	 *
	 * @var array<string, string>
	 */
	private const LEGACY_TRIGGERS = array(
		'lines'        => 'hamburger',
		'thin'         => 'hamburger',
		'thick'        => 'hamburger',
		'rounded'      => 'hamburger',
		'ragged-right' => 'stepped-right',
		'ragged-left'  => 'stepped-left',
		'dots'         => 'ellipses-vertical',
		'dots-row'     => 'ellipses',
	);

	/**
	 * Close shapes that were values and are now one of a pair.
	 *
	 * `arrow` pointed back toward the side the tray came from, so it has no single successor — the
	 * migration resolves it from that side, and at render it becomes the right-pointing one, which is
	 * what a drawer opening from the right wants and what the default is.
	 *
	 * @var array<string, string>
	 */
	private const LEGACY_CLOSE = array(
		'arrow'      => 'arrow-right',
		'arrow-up'   => 'arrow-up-right',
		'arrow-down' => 'arrow-right',
	);

	/**
	 * The ten designs of the button at rest. Mirrors `TRIGGER_STYLES`; first is the default.
	 *
	 * @var array<int, string>
	 */
	private const TRIGGERS = array(
		'hamburger',
		'hamburger-vertical',
		'ellipses',
		'ellipses-vertical',
		'diagonal',
		'arrow-down-left',
		'arrow-down-right',
		'plus',
		'stepped-right',
		'stepped-left',
	);

	/**
	 * What it becomes while the drawer is open. Mirrors `CLOSE_ICONS`; first is the default.
	 *
	 * @var array<int, string>
	 */
	private const CLOSES = array(
		'x',
		'minus',
		'arrow-right',
		'arrow-left',
		'arrow-up-right',
		'arrow-up-left',
		'none',
	);

	/**
	 * How heavy a stroke may be. One pixel reads as a hairline; past four it stops being a line.
	 */
	private const THICKNESS_MIN = 1;
	private const THICKNESS_MAX = 4;

	/**
	 * Attribute on the Drawer → custom property on the header's button.
	 *
	 * Mirrors `BUTTON_STYLE_MAP` in `shared/triggers.js`. Every other block hands a map like this to
	 * `Renderer::prepare()`, which writes it onto that block's own wrapper; these belong on an element
	 * that is **neither** block's wrapper, so the map is read twice instead — here for the page, and
	 * there for the canvas.
	 *
	 * The two copies are held together by `drawer-button-styling.spec.js`, which sets every one of
	 * them and compares the rendered page against the canvas on *computed* values. Agreeing about
	 * names is not the same as agreeing about output, and a source-text comparison only checks the
	 * former.
	 *
	 * The open state is not a second rule: `closeColor` and friends become `--jb-burger-open-*`,
	 * written beside the resting ones, and `style.css` chooses with
	 * `var( --jb-burger-open-x, var( --jb-burger-x ) )`.
	 *
	 * @var array<string, string>
	 */
	/**
	 * Press effect => the custom property `style.css` reads under `:active`. Mirrors `PRESS` in
	 * `shared/triggers.js`.
	 *
	 * @var array<string, string>
	 */
	private const PRESS = array(
		'grow'   => '--jb-burger-press-scale:1.08;',
		'shrink' => '--jb-burger-press-scale:0.92;',
		'turn'   => '--jb-burger-press-rotate:90deg;',
	);

	private const BUTTON_STYLE_MAP = array(
		'buttonSize'                   => '--jb-burger-size',
		'buttonColor'                  => '--jb-burger-color',
		'buttonBackground'             => '--jb-burger-bg',
		'buttonColorHover'             => '--jb-burger-color-hover',
		'buttonBackgroundHover'        => '--jb-burger-bg-hover',
		'buttonColorActive'            => '--jb-burger-color-active',
		'buttonBackgroundActive'       => '--jb-burger-bg-active',

		'buttonPaddingBlockStart'      => '--jb-burger-pad-bs',
		'buttonPaddingInlineEnd'       => '--jb-burger-pad-ie',
		'buttonPaddingBlockEnd'        => '--jb-burger-pad-be',
		'buttonPaddingInlineStart'     => '--jb-burger-pad-is',

		'buttonMarginBlockStart'       => '--jb-burger-margin-bs',
		'buttonMarginInlineEnd'        => '--jb-burger-margin-ie',
		'buttonMarginBlockEnd'         => '--jb-burger-margin-be',
		'buttonMarginInlineStart'      => '--jb-burger-margin-is',

		'buttonRadiusStartStart'       => '--jb-burger-radius-ss',
		'buttonRadiusStartEnd'         => '--jb-burger-radius-se',
		'buttonRadiusEndEnd'           => '--jb-burger-radius-ee',
		'buttonRadiusEndStart'         => '--jb-burger-radius-es',

		'buttonBorderBlockStartWidth'  => '--jb-burger-border-bs',
		'buttonBorderInlineEndWidth'   => '--jb-burger-border-ie',
		'buttonBorderBlockEndWidth'    => '--jb-burger-border-be',
		'buttonBorderInlineStartWidth' => '--jb-burger-border-is',
		'buttonBorderStyle'            => '--jb-burger-border-style',
		'buttonBorderColor'            => '--jb-burger-border-color',
		'buttonBorderBlockStartColor'  => '--jb-burger-border-bs-color',
		'buttonBorderInlineEndColor'   => '--jb-burger-border-ie-color',
		'buttonBorderBlockEndColor'    => '--jb-burger-border-be-color',
		'buttonBorderInlineStartColor' => '--jb-burger-border-is-color',
		'buttonBorderBlockStartStyle'  => '--jb-burger-border-bs-style',
		'buttonBorderInlineEndStyle'   => '--jb-burger-border-ie-style',
		'buttonBorderBlockEndStyle'    => '--jb-burger-border-be-style',
		'buttonBorderInlineStartStyle' => '--jb-burger-border-is-style',

		'buttonDividerWidth'           => '--jb-burger-div-width',
		'buttonDividerColor'           => '--jb-burger-div-color',

		'closeColor'                   => '--jb-burger-open-color',
		'closeBackground'              => '--jb-burger-open-bg',
		'closeBorderBlockStartWidth'   => '--jb-burger-open-border-bs',
		'closeBorderInlineEndWidth'    => '--jb-burger-open-border-ie',
		'closeBorderBlockEndWidth'     => '--jb-burger-open-border-be',
		'closeBorderInlineStartWidth'  => '--jb-burger-open-border-is',
		'closeBorderStyle'             => '--jb-burger-open-border-style',
		'closeBorderColor'             => '--jb-burger-open-border-color',
		'closeBorderBlockStartColor'   => '--jb-burger-open-border-bs-color',
		'closeBorderInlineEndColor'    => '--jb-burger-open-border-ie-color',
		'closeBorderBlockEndColor'     => '--jb-burger-open-border-be-color',
		'closeBorderInlineStartColor'  => '--jb-burger-open-border-is-color',
		'closeBorderBlockStartStyle'   => '--jb-burger-open-border-bs-style',
		'closeBorderInlineEndStyle'    => '--jb-burger-open-border-ie-style',
		'closeBorderBlockEndStyle'     => '--jb-burger-open-border-be-style',
		'closeBorderInlineStartStyle'  => '--jb-burger-open-border-is-style',
	);

	/**
	 * Every stored value the menu button resolves, retired names included, for the schema manifest.
	 *
	 * @return array<string, array<int, string>> Attribute => accepted values.
	 */
	public static function accepted(): array {
		return array(
			'triggerStyle' => array( ...self::TRIGGERS, ...array_keys( self::LEGACY_TRIGGERS ) ),
			'closeIcon'    => array( ...self::CLOSES, ...array_keys( self::LEGACY_CLOSE ) ),
		);
	}

	/**
	 * Resolve a stored value against a list, through the retired names, falling back to the default.
	 *
	 * Unrecognized values resolve rather than render: a page written by a generator, or by a later
	 * version of this block, gets the default look instead of an attribute selector that matches
	 * nothing and a button with no strokes at all.
	 *
	 * @param array<int, string>    $allowed Allowed values; the first is the default.
	 * @param array<string, string> $legacy  Retired names.
	 * @param mixed                 $stored  The stored value.
	 * @return string A value from the allowed set.
	 */
	private static function resolve( array $allowed, array $legacy, mixed $stored ): string {
		$named = is_string( $stored ) ? ( $legacy[ $stored ] ?? $stored ) : '';
		return in_array( $named, $allowed, true ) ? $named : $allowed[0];
	}

	/**
	 * Everything the header needs to draw the button, resolved from both blocks.
	 *
	 * The drawer's value, then the header's own for content saved before the settings moved, then the
	 * default. The header is the block doing the reading because the header is the block doing the
	 * drawing — see the note at the top of this file.
	 *
	 * @param array<string, mixed> $drawer The drawer's attributes.
	 * @param array<string, mixed> $header The header's, as the fallback.
	 * @return array{trigger: string, close: string, style: string, label: string, icon: string} Gates,
	 *         inline style, and the text trigger's label and icon position (empty for an icon trigger).
	 */
	public static function button( array $drawer, array $header ): array {
		$trigger = self::resolve(
			self::TRIGGERS,
			self::LEGACY_TRIGGERS,
			$drawer['triggerStyle'] ?? $header['triggerStyle'] ?? null
		);

		$close = self::resolve(
			self::CLOSES,
			self::LEGACY_CLOSE,
			$drawer['closeIcon'] ?? $header['closeIcon'] ?? null
		);

		/*
		 * Everything the button is drawn from, as inline style on the button itself.
		 *
		 * Inline rather than a generated rule, and deliberately: the canvas writes the same properties
		 * the same way on the same element, so the two surfaces differ in nothing at all. A rule here
		 * and inline style there would be two mechanisms to keep in step, and this project's most
		 * frequent defect is a setting that reaches one surface and not the other.
		 *
		 * The cost is that these settings are not per-breakpoint — inline style has no media queries.
		 * A menu button is one size, so that is a fit rather than a compromise; if it ever stops being
		 * one, this becomes `Generator::build()` through the header's `$derived` hook.
		 */
		$style = '';

		// Per-side borders resolved to what each side draws (ADR-108).
		$drawer = \JumpBlocks\Styles\BorderSides::resolve( $drawer, array( 'button', 'close' ) );

		foreach ( self::BUTTON_STYLE_MAP as $attribute => $property ) {
			$value = Value::to_css( $drawer[ $attribute ] ?? null );

			if ( null !== $value && '' !== $value ) {
				$style .= $property . ':' . $value . ';';
			}
		}

		/*
		 * Two that are not stored values passed through.
		 *
		 * `lineThickness` is a bare number, because "how many pixels thick" is a slider rather than a
		 * length someone gives in `rem`; it gets its unit here. `--jb-burger-r` is derived: a stroke
		 * with round caps has a radius of half its thickness, and a dot is a square whose side *is*
		 * the thickness, so half of it is half the dot. One expression, a rounded line and a circle.
		 */
		$thickness = $drawer['lineThickness'] ?? null;
		if ( is_numeric( $thickness )
			&& (float) $thickness >= self::THICKNESS_MIN
			&& (float) $thickness <= self::THICKNESS_MAX
		) {
			$style .= '--jb-burger-h:' . (float) $thickness . 'px;';
		}

		if ( 'round' === ( $drawer['lineCaps'] ?? '' ) ) {
			$style .= '--jb-burger-r:calc( var( --jb-burger-h, 2px ) / 2 );';
		}

		$speed = $drawer['buttonTransitionSpeed'] ?? null;
		if ( is_numeric( $speed ) && (float) $speed >= 0 && (float) $speed <= 2000 ) {
			$style .= '--jb-burger-speed:' . (float) $speed . 'ms;';
		}

		// The press effect (QA 2026-11-20): grow, shrink or turn while the button is pressed.
		$style .= self::PRESS[ (string) ( $drawer['buttonPress'] ?? '' ) ] ?? '';

		/*
		 * A text trigger (2026-11-14): a visible label, with the icon before it, after it, or not at
		 * all. Drawer only: the setting is newer than the move of these settings off the header, so
		 * there is no header value to fall back to.
		 */
		$label = trim( (string) ( $drawer['triggerLabel'] ?? '' ) );
		$icon  = in_array( $drawer['triggerIcon'] ?? '', array( 'after', 'none' ), true ) ? $drawer['triggerIcon'] : 'before';

		return array(
			'trigger' => $trigger,
			'close'   => $close,
			'style'   => $style,
			'label'   => $label,
			'icon'    => '' === $label ? '' : $icon,
		);
	}

	/**
	 * Drawer settings that have to be written on the **header**, not on the drawer.
	 *
	 * The scrim is a pseudo-element on the header — it has to be, because the drawer is transformed
	 * while closed and a fixed pseudo-element inside a transformed ancestor positions against that
	 * ancestor rather than the viewport. So the scrim's own settings live on a block whose element is
	 * a *child* of the one that paints them, and custom properties only inherit downward.
	 *
	 * They did not travel. `scrimColor` shipped in the drawer's style map, was emitted on the drawer's
	 * instance class, and was read on the header's `::after`, where it was never in scope — so the
	 * color control did nothing at all and the scrim was always the hardcoded default. Same shape as
	 * the Alignment bug: a control, an attribute, a custom property, and no path between them.
	 *
	 * @var array<string, string>
	 */
	private const EFFECTS_STYLE_MAP = array(
		'scrimColor' => '--jb-drawer-scrim',
	);

	/**
	 * The page-effect properties, for the header to write on itself.
	 *
	 * @param array<string, mixed> $drawer The drawer's attributes.
	 * @return string Inline style, or ''.
	 */
	public static function effects( array $drawer ): string {
		$style = '';

		foreach ( self::EFFECTS_STYLE_MAP as $attribute => $property ) {
			$value = Value::to_css( $drawer[ $attribute ] ?? null );

			if ( null !== $value && '' !== $value ) {
				$style .= $property . ':' . $value . ';';
			}
		}

		/*
		 * A number rather than a length, because a blur is a strength on a slider and not something a
		 * designer gives in `rem`. It gets its unit here, the same way the stroke thickness does.
		 */
		$blur = $drawer['blurStrength'] ?? null;
		if ( is_numeric( $blur ) && (float) $blur > 0 && (float) $blur <= 40 ) {
			$style .= '--jb-drawer-blur:' . (float) $blur . 'px;';
		}

		return $style;
	}

	/**
	 * Whether the page behind the drawer is blurred.
	 *
	 * A gate rather than a property, because the scrim element has to *exist* for a blur to have
	 * anything to happen on — and a designer may want the blur without the dim, which is two
	 * independent reasons for one pseudo-element.
	 *
	 * @param array<string, mixed> $drawer The drawer's attributes.
	 * @return boolean True when a blur is set.
	 */
	public static function blurs( array $drawer ): bool {
		$blur = $drawer['blurStrength'] ?? null;
		return is_numeric( $blur ) && (float) $blur > 0;
	}

	/**
	 * The first drawer's attributes among a parsed tree.
	 *
	 * Shallow-first, then depth-first: a drawer sitting directly in the bar wins over one buried in a
	 * Row. The first one wins outright — two drawers in one header would mean two burgers, which is
	 * the arrangement ADR-060 exists to prevent, and picking one of them is better than drawing both.
	 *
	 * @param array<int, mixed> $blocks Parsed inner blocks.
	 * @param integer           $depth  Remaining depth.
	 * @return array<string, mixed> The drawer's attributes, or an empty array when there is none.
	 */
	public static function settings_in( array $blocks, int $depth = self::DEPTH ): array {
		if ( $depth < 1 ) {
			return array();
		}

		foreach ( $blocks as $block ) {
			if ( is_array( $block ) && 'jumpblocks/header-drawer' === ( $block['blockName'] ?? '' ) ) {
				$attrs = $block['attrs'] ?? array();
				return is_array( $attrs ) ? $attrs : array();
			}
		}

		foreach ( $blocks as $block ) {
			if ( ! is_array( $block ) ) {
				continue;
			}

			$inner = $block['innerBlocks'] ?? array();
			$found = is_array( $inner ) ? self::settings_in( $inner, $depth - 1 ) : array();

			if ( $found ) {
				return $found;
			}
		}

		return array();
	}
}
