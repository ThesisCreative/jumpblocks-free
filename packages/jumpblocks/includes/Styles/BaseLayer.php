<?php
/**
 * The token base layer: every JumpBlocks custom property, declared once on `:root`.
 *
 * This is what makes ADR-007 real. Blocks emit `var(--jb--spacing--large)`, and this class is
 * what guarantees that property exists — on Twenty Twenty-Five, on Astra, on a classic theme with
 * no `theme.json` at all. Before it existed, blocks borrowed the active theme's
 * `--wp--preset--*` properties and silently collapsed to zero padding anywhere those slugs
 * differed. See docs/validation/theme-independence.md.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

use JumpBlocks\Fonts\Library;
use JumpBlocks\Settings\Design;
use JumpBlocks\Settings\Registry;

defined( 'ABSPATH' ) || exit;

/**
 * Generates and enqueues the custom-property base layer.
 */
final class BaseLayer {

	/**
	 * Style handle.
	 */
	public const HANDLE = 'jumpblocks-tokens';

	/**
	 * Build the `:root` rule.
	 *
	 * Deterministic ordering — scale order, group by group — so the output is stable, diffable,
	 * and safe to snapshot.
	 *
	 * @return string CSS.
	 */
	public static function css(): string {
		$declarations = '';

		$values = Tokens::token_values( Design::colors(), Design::fonts() );
		foreach ( array_diff_key( self::theme_fonts(), Design::fonts() ) as $role => $stack ) {
			$values[ 'font-family.' . $role ] = $stack;
		}
		foreach ( $values as $token_id => $value ) {
			$property = Tokens::to_css_property( $token_id );
			if ( null === $property ) {
				continue;
			}
			$declarations .= sprintf( '%s:%s;', $property, $value );
		}

		$declarations .= self::width_declarations();
		$declarations .= self::link_declarations();
		$declarations .= self::motion_declarations();
		$declarations .= self::button_declarations();

		// A Shape size someone chose beats the theme's button corners (ADR-142).
		if ( ! self::shape_sets_medium() ) {
			foreach ( self::theme_button_radius() as $suffix => $value ) {
				$declarations .= sprintf( '--jb--button-theme-%s:%s;', $suffix, $value );
			}
		}

		$root = '' === $declarations ? '' : ':root{' . $declarations . '}';

		/*
		 * Emission order is the cascade order, bottom up: shipped type defaults, then the user's
		 * all-types states, then the user's per-type values. Where two selectors tie on specificity
		 * the later one wins, so this order is load-bearing rather than tidy.
		 */
		return $root
			. self::text_rules()
			. self::preset_default_rules()
			. self::shared_state_rules()
			. self::preset_rules()
			. self::styles_page_rules()
			. self::format_rules();
	}

	/**
	 * Inline formats that work in any rich text, core's blocks included, so their CSS has to be on
	 * every page rather than in one block's stylesheet.
	 *
	 * **Screen Reader Text** (2026-11-16): words only assistive technology hears — "(opens in a new
	 * tab)", a fuller label for an icon-only phrase. Visually hidden the standard way, not with
	 * `display: none`, which would hide it from screen readers too. In the editor it stays visible,
	 * dimmed and outlined, or it could not be found or edited.
	 *
	 * @return string CSS.
	 */
	private static function format_rules(): string {
		return '.jb-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}'
			. '.editor-styles-wrapper .jb-sr-only{position:static;width:auto;height:auto;margin:0;overflow:visible;clip-path:none;white-space:normal;opacity:.6;outline:1px dashed currentColor;outline-offset:1px}';
	}

	/**
	 * A stored design value as CSS: a token reference becomes its custom property.
	 *
	 * @param mixed $value Stored value.
	 * @return string|null CSS, or null when unusable.
	 */
	private static function to_css( mixed $value ): ?string {
		if ( ! is_string( $value ) || '' === $value ) {
			return null;
		}
		return Tokens::is_token_id( $value ) ? Tokens::to_css_var( $value ) : $value;
	}

	/**
	 * The sections the one-canvas Styles page added (ADR-109): Gradients, Spacing, Shape, Content
	 * and Focus.
	 *
	 * **Only what someone stored is emitted** — the stored document, not the resolved values — so an
	 * update changes no site's look and the editor's "following the theme" is true.
	 *
	 * @return string CSS.
	 */
	private static function styles_page_rules(): string {
		$doc  = Design::get();
		$root = '';
		$out  = '';

		// Gradients: each preset as a whole, and each use's stops, which blocks fall back to.
		if ( ! empty( $doc['gradients'] ) ) {
			$gradients = Design::values( 'gradients' );
			$composed  = array();
			foreach ( \JumpBlocks\Settings\StylesSections::GRADIENTS as $id ) {
				$from = self::to_css( $gradients[ "{$id}From" ] ?? null );
				$to   = self::to_css( $gradients[ "{$id}To" ] ?? null );
				if ( null === $from || null === $to ) {
					continue;
				}
				$via   = self::to_css( $gradients[ "{$id}Via" ] ?? null );
				$stops = array( trim( $from . ' ' . ( $gradients[ "{$id}FromPosition" ] ?? '' ) ) );
				if ( null !== $via ) {
					$stops[] = trim( $via . ' ' . ( $gradients[ "{$id}ViaPosition" ] ?? '' ) );
				}
				$stops[] = trim( $to . ' ' . ( $gradients[ "{$id}ToPosition" ] ?? '' ) );
				$angle   = self::to_css( $gradients[ "{$id}Angle" ] ?? null ) ?? '180deg';

				$composed[ $id ] = array(
					'css'   => 'radial' === ( $gradients[ "{$id}Type" ] ?? null )
						? 'radial-gradient(circle, ' . implode( ', ', $stops ) . ')'
						: 'linear-gradient(' . $angle . ', ' . implode( ', ', $stops ) . ')',
					'from'  => $from,
					'via'   => $via,
					'to'    => $to,
					'angle' => $angle,
				);
				$root           .= sprintf( '--jb--gradient-%s:%s;', $id, $composed[ $id ]['css'] );
			}
			foreach ( array_keys( \JumpBlocks\Settings\StylesSections::roles() ) as $role ) {
				$preset = $composed[ $gradients[ 'role' . ucfirst( $role ) ] ?? '' ] ?? null;
				if ( null === $preset ) {
					continue;
				}
				foreach ( array( 'from', 'via', 'to', 'angle' ) as $part ) {
					if ( null !== $preset[ $part ] ) {
						$root .= sprintf( '--jb--grad-%s-%s:%s;', $role, $part, $preset[ $part ] );
					}
				}
			}
		}

		// Spacing: the layout values as custom properties, the in-text rules scoped to post content.
		$spacing = (array) ( $doc['spacing'] ?? array() );
		foreach ( array(
			'sectionPadding' => '--jb--section-padding',
			'columnSpacing'  => '--jb--column-spacing',
			'rowSpacing'     => '--jb--row-spacing',
			'cardPadding'    => '--jb--card-padding',
			// Also List+'s item gap when a list sets none (2026-11-16): one setting for list rhythm.
			'listItems'      => '--jb--list-item-gap',
		) as $key => $property ) {
			$value = self::to_css( $spacing[ $key ] ?? null );
			if ( null !== $value ) {
				$root .= sprintf( '%s:%s;', $property, $value );
			}
		}
		// In-text spacing is for the reading flow, not for layouts: inside a Row the Row's and Column's
		// gaps space things, and these would stack on top (2026-11-16).
		//
		// Weighed at exactly one class (`:root`, the rest in `:where()`), QA 2026-11-20: core's
		// `:root :where(.is-layout-constrained) > *` is one class too and sets every child's margins,
		// so at element weight these lost to it on any block theme — "Around images & quotes" did
		// nothing on the page. A tie goes to the later sheet: this layer prints after global styles
		// and before the instance sheet, so a block's own margin still wins, as it did before.
		$content_area = ':root :where( .wp-block-post-content, .entry-content )';
		foreach ( array(
			'paragraphs'     => '%1$s :where( p + p ):where( :not( .jb-row-block * ) ){margin-block-start:%2$s}',
			'beforeHeadings' => '%1$s :where( :is( p, ul, ol, figure, blockquote ) + :is( h2, h3, h4, h5, h6 ) ):where( :not( .jb-row-block * ) ){margin-block-start:%2$s}',
			// Core lists only: List+ takes the same value as its row gap, through the token above.
			'listItems'      => '%1$s :where( li + li ):where( :not( .wp-block-jumpblocks-list > * ) ){margin-block-start:%2$s}',
			'aroundMedia'    => '%1$s :where( figure, blockquote, hr ):where( :not( .jb-row-block * ) ){margin-block:%2$s}',
		) as $key => $rule ) {
			$value = self::to_css( $spacing[ $key ] ?? null );
			if ( null !== $value ) {
				$out .= sprintf( $rule, $content_area, $value );
			}
		}

		// Shape: the corner scale re-points the radius tokens; the shadow is a custom property.
		$shape   = (array) ( $doc['shape'] ?? array() );
		$corners = array(
			'none'    => array( '0', '0', '0' ),
			'subtle'  => array( '2px', '4px', '8px' ),
			'rounded' => array( '4px', '8px', '14px' ),
			'soft'    => array( '8px', '14px', '24px' ),
		);
		$scale   = $corners[ $shape['corners'] ?? '' ] ?? array( null, null, null );
		foreach ( array(
			'small'  => array( 'radiusSmall', 0 ),
			'medium' => array( 'radiusMedium', 1 ),
			'large'  => array( 'radiusLarge', 2 ),
		) as $slug => list( $key, $index ) ) {
			$value = self::to_css( $shape[ $key ] ?? null ) ?? $scale[ $index ];
			if ( null !== $value ) {
				$root .= sprintf( '--jb--radius--%s:%s;', $slug, $value );
			}
		}
		$shadow = self::shadow( $shape );
		if ( null !== $shadow ) {
			$root .= sprintf( '--jb--shadow:%s;', $shadow );
		}

		// Content: captions and quotes, and the defaults Table+ and List+ fall back to.
		$content = (array) ( $doc['content'] ?? array() );
		$caption = '';
		foreach ( array(
			'captionSize'  => 'font-size',
			'captionColor' => 'color',
			'captionAlign' => 'text-align',
			'captionStyle' => 'font-style',
		) as $key => $property ) {
			$value = self::to_css( $content[ $key ] ?? null );
			if ( null !== $value ) {
				$caption .= sprintf( '%s:%s;', $property, $value );
			}
		}
		if ( '' !== $caption ) {
			$out .= ':where( .wp-block-jumpblocks-image, .wp-block-jumpblocks-gallery, .wp-block-post-content, .entry-content ) figcaption{' . $caption . '}';
		}
		$quote_style = $content['quoteStyle'] ?? null;
		if ( null !== $quote_style || isset( $content['quoteColor'] ) || isset( $content['quoteSize'] ) || isset( $content['quoteItalic'] ) ) {
			$quote = ':where( .wp-block-post-content, .entry-content ) blockquote';
			$color = self::to_css( $content['quoteColor'] ?? null ) ?? 'currentColor';
			$rules = '';
			if ( 'border' === $quote_style ) {
				$rules .= sprintf( 'border-inline-start:%s solid %s;padding-inline-start:1em;', self::to_css( $content['quoteBorder'] ?? null ) ?? '4px', $color );
			} elseif ( 'plain' === $quote_style || 'icon' === $quote_style ) {
				$rules .= 'border-inline-start:0;padding-inline-start:0;';
			}
			if ( null !== self::to_css( $content['quoteSize'] ?? null ) ) {
				$rules .= sprintf( 'font-size:%s;', self::to_css( $content['quoteSize'] ) );
			}
			if ( isset( $content['quoteItalic'] ) ) {
				$rules .= sprintf( 'font-style:%s;', true === $content['quoteItalic'] ? 'italic' : 'normal' );
			}
			if ( '' !== $rules ) {
				$out .= $quote . '{' . $rules . '}';
			}
			if ( 'icon' === $quote_style ) {
				$out .= sprintf( '%s::before{content:"\201C";display:block;font-size:2.5em;line-height:1;color:%s}', $quote, $color );
			}
		}
		foreach ( array(
			'tableStripe'  => '--jb--table-stripe-color',
			'tablePadding' => '--jb--table-cell-padding',
			'listColor'    => '--jb--list-marker-color',
			'listIndent'   => '--jb--list-indent',
		) as $key => $property ) {
			$value = self::to_css( $content[ $key ] ?? null );
			if ( null !== $value ) {
				$root .= sprintf( '%s:%s;', $property, $value );
			}
		}

		// Focus: one ring, as custom properties every focusable JumpBlocks part reads, and a rule for
		// links in JumpBlocks text.
		$focus = (array) ( $doc['focus'] ?? array() );
		$style = $focus['style'] ?? null;
		foreach ( array(
			'color'     => '--jb--focus-color',
			'thickness' => '--jb--focus-width',
			'gap'       => '--jb--focus-offset',
			'style'     => '--jb--focus-style',
			'softness'  => '--jb--focus-softness',
		) as $key => $property ) {
			$value = self::to_css( $focus[ $key ] ?? null );
			// Glow is not an outline style: its ring is solid, and the halo is a shadow (below).
			if ( 'style' === $key && 'glow' === $style ) {
				$value = 'solid';
			}
			// A double outline needs 3px to draw two lines; thinner, it draws one.
			if ( 'thickness' === $key && 'double' === $style ) {
				$value = null === $value ? '3px' : 'max(3px,' . $value . ')';
			}
			if ( null !== $value ) {
				$root .= sprintf( '%s:%s;', $property, $value );
			}
		}
		if ( 'double' === $style && ! isset( $focus['thickness'] ) ) {
			$root .= '--jb--focus-width:3px;';
		}
		/*
		 * The glow: a soft halo in the ring's color, centered on the ring (spread to the ring's outer
		 * edge, then blurred). Read by the Button's `:focus-visible` rule, which stacks it on the
		 * button's own shadow, and by the link rule below.
		 */
		if ( 'glow' === $style ) {
			$root .= '--jb--focus-glow:0 0 var(--jb--focus-softness,10px) calc(var(--jb--focus-offset,2px) + var(--jb--focus-width,2px)) color-mix(in srgb,var(--jb--focus-color,currentColor) 60%,transparent);';
		}
		if ( array() !== array_intersect_key( $focus, array_flip( array( 'color', 'thickness', 'gap', 'style', 'softness', 'corners' ) ) ) ) {
			$out .= sprintf(
				':where( .wp-block-jumpblocks-text a, .wp-block-jumpblocks-nav-item a, .wp-block-jumpblocks-button ):focus-visible{outline:var(--jb--focus-width,2px) var(--jb--focus-style,solid) var(--jb--focus-color,currentColor);outline-offset:var(--jb--focus-offset,2px);%s}',
				'square' === ( $focus['corners'] ?? null ) ? 'border-radius:0;' : ''
			);
		}
		if ( 'glow' === $style ) {
			$out .= ':where( .wp-block-jumpblocks-text a, .wp-block-jumpblocks-nav-item a ):focus-visible{box-shadow:var(--jb--focus-glow);}';
		}

		return ( '' === $root ? '' : ':root{' . $root . '}' ) . $out;
	}

	/**
	 * The Shape shadow: a named preset, or its exact parts.
	 *
	 * @param array<string, mixed> $shape Stored Shape values.
	 * @return string|null CSS, or null when unset.
	 */
	public static function shadow( array $shape ): ?string {
		$presets = array(
			'none'   => array( '0', '0', '0', '0', 'transparent' ),
			'soft'   => array( '0', '6px', '20px', '0', 'rgba(0,0,0,0.08)' ),
			'lifted' => array( '0', '14px', '34px', '0', 'rgba(0,0,0,0.16)' ),
			'crisp'  => array( '0', '2px', '0', '0', 'rgba(0,0,0,0.18)' ),
		);
		$base    = $presets[ $shape['shadow'] ?? '' ] ?? null;
		$parts   = array( 'shadowX', 'shadowY', 'shadowBlur', 'shadowSpread', 'shadowColor' );
		$exact   = array_filter( array_intersect_key( $shape, array_flip( $parts ) ) );
		if ( null === $base && array() === $exact ) {
			return null;
		}
		$base = $base ?? $presets['soft'];
		if ( 'none' === ( $shape['shadow'] ?? null ) && array() === $exact ) {
			return 'none';
		}
		$values = array();
		foreach ( $parts as $index => $key ) {
			$values[] = self::to_css( $shape[ $key ] ?? null ) ?? $base[ $index ];
		}
		return implode( ' ', $values );
	}

	/**
	 * Site-wide button defaults, as custom properties.
	 *
	 * This is the whole of the button cascade, and it is CSS rather than code on purpose. The block
	 * consumes each one as `var( --jb-button-x, var( --jb--button-x, fallback ) )` — block value,
	 * then site global, then the shipped default. **Nothing asks "did the block set this?"**, because
	 * that question would be answered once in PHP and once in JavaScript and the two would eventually
	 * disagree.
	 *
	 * It is also the cheaper model by a wide margin. A styled button emits ~510 bytes of instance CSS;
	 * ten of them on a page is ~5,100 bytes of near-identical rules. Here the defaults land **once**,
	 * in ~200 bytes, and a button that accepts them emits no instance rule at all.
	 *
	 * @return string Declarations.
	 */
	/**
	 * Every registered button field, and the custom-property suffix it emits.
	 *
	 * Suffixes rather than whole names, because a preset-scoped field emits several: the shared form
	 * `--jb--button-bg`, and one per preset and state, `--jb--button-primary-bg-hover`.
	 *
	 * Public because it is half of a pair that must agree: a field registered in `Settings\Registry`
	 * but missing here is a control that saves a value nothing renders, and a suffix here with no
	 * field is dead CSS. `tools/verify-blocks.php` compares them and fails on either direction.
	 *
	 * @var array<string, string>
	 */
	/**
	 * Registered button fields that are **not** CSS.
	 *
	 * Three of them, and each is a *default* the block resolves rather than a declaration anything
	 * could emit: a background type is a gate CSS cannot rewrite, and an icon name and position
	 * decide what a newly inserted button starts with. They reach the block through
	 * `jumpBlocksDesign` and `Design::values()`, never through a custom property.
	 *
	 * Named here so `tools/verify-blocks.php` can tell "deliberately not CSS" apart from "someone
	 * registered a field and forgot to render it", which is the whole point of that gate.
	 *
	 * @var string[]
	 */
	public const BUTTON_NON_CSS = array( 'backgroundType', 'gradientType', 'iconName', 'iconPosition' );

	public const BUTTON_PROPERTIES = array(
		'backgroundColor'      => 'bg',
		'textColor'            => 'color',
		'gradientFrom'         => 'grad-from',
		'gradientTo'           => 'grad-to',
		'gradientFromPosition' => 'grad-from-pos',
		'gradientToPosition'   => 'grad-to-pos',
		'gradientAngle'        => 'grad-angle',
		'borderWidth'          => 'border-width',
		'borderStyle'          => 'border-style',
		'borderColor'          => 'border-color',
		'radiusStartStart'     => 'radius-ss',
		'radiusStartEnd'       => 'radius-se',
		'radiusEndStart'       => 'radius-es',
		'radiusEndEnd'         => 'radius-ee',
		'alignment'            => 'align',
		'fontFamily'           => 'font-family',
		'fontSize'             => 'font-size',
		'fontWeight'           => 'font-weight',
		'lineHeight'           => 'line-height',
		'letterSpacing'        => 'letter-spacing',
		'textTransform'        => 'text-transform',
		'fontStyle'            => 'font-style',
		'textDecoration'       => 'text-decoration',
		'paddingBlockStart'    => 'padding-block-start',
		'paddingBlockEnd'      => 'padding-block-end',
		'paddingInlineStart'   => 'padding-inline-start',
		'paddingInlineEnd'     => 'padding-inline-end',
		'shadowX'              => 'shadow-x',
		'shadowY'              => 'shadow-y',
		'shadowBlur'           => 'shadow-blur',
		'shadowSpread'         => 'shadow-spread',
		'shadowColor'          => 'shadow-color',
		'outlineColor'         => 'outline-color',
		'outlineWidth'         => 'outline-width',
		'outlineStyle'         => 'outline-style',
		'outlineOffset'        => 'outline-offset',
		'iconSize'             => 'icon-size',
		'iconGap'              => 'icon-gap',
		'iconColor'            => 'icon-color',
		'transition'           => 'transition',
		'easing'               => 'easing',
		'translateY'           => 'translate-y',
		'scale'                => 'scale',
	);

	/**
	 * One stored value as CSS, or null.
	 *
	 * A token id becomes the custom property it names; a raw value passes through the same allow-list
	 * every stored value does. A settings document is user data, not our data.
	 *
	 * @param mixed $value Stored value.
	 * @return string|null CSS.
	 */
	public static function css_value( mixed $value ): ?string {
		// A fluid font size is the one array a settings value may be (ADR-098); `Value::fluid()`
		// builds its `clamp()` from two parsed numbers, never from the stored strings.
		if ( Value::is_fluid( $value ) ) {
			return Value::fluid( $value );
		}
		if ( null === $value || is_array( $value ) ) {
			return null;
		}

		return Tokens::is_token_id( $value ) ? Tokens::to_css_var( $value ) : Value::to_css( $value );
	}

	/**
	 * The shared button defaults — the ones that do not vary by preset.
	 *
	 * @return string CSS declarations.
	 */
	private static function button_declarations(): string {
		$values  = Design::values( 'buttons' );
		$resting = self::resting_state();
		$out     = '';

		foreach ( self::BUTTON_PROPERTIES as $key => $suffix ) {
			$stored = $values[ $key ] ?? null;

			/*
			 * A shared field can carry a state envelope too, and this used to drop it on the floor:
			 * `css_value()` returns null for any array, so a state envelope stored fine, resolved
			 * fine, and emitted **nothing** — which is how the hover lift was broken from the day it
			 * was added until ADR-042 found it.
			 *
			 * Only the resting value belongs at `:root`. The other states are rules, below.
			 */
			if ( is_array( $stored ) ) {
				$stored = $stored[ $resting ] ?? null;
			}

			$resolved = self::design_value( $key, $stored );
			if ( null !== $resolved ) {
				$out .= sprintf( '--jb--button-%s:%s;', $suffix, $resolved );
			}
		}

		return $out;
	}

	/**
	 * The states of a **shared** button setting, as rules rather than `:root` declarations.
	 *
	 * The preset cascade has had this since ADR-024; the shared layer never did, because until the
	 * scope bug in `Registry::to_json()` was fixed no shared field could be state-scoped in the first
	 * place. Typography, spacing and motion all are, now that the audit made every button field vary
	 * by type and by state (ADR-044).
	 *
	 * Written on `.jb-button` rather than `:root`, because `:root` has no `:hover`. One class plus a
	 * pseudo-class, so `preset_rules()` — a class, an attribute and a pseudo-class — still outranks
	 * it, which is the order the cascade needs: a preset overrides the shared default.
	 *
	 * @return string CSS.
	 */
	private static function shared_state_rules(): string {
		$values  = Design::values( 'buttons' );
		$resting = self::resting_state();
		$out     = '';

		foreach ( self::STATE_SELECTORS as $state => $selector ) {
			if ( $state === $resting ) {
				continue;
			}

			$declarations = '';

			foreach ( self::BUTTON_PROPERTIES as $key => $suffix ) {
				$stored = $values[ $key ] ?? null;
				if ( ! is_array( $stored ) || ! array_key_exists( $state, $stored ) ) {
					continue;
				}

				$resolved = self::design_value( $key, $stored[ $state ] );
				if ( null !== $resolved ) {
					$declarations .= sprintf( '--jb--button-%s:%s;', $suffix, $resolved );
				}
			}

			if ( '' !== $declarations ) {
				$out .= sprintf( '.jb-button%s{%s}', $selector, $declarations );
			}
		}

		return $out;
	}

	/**
	 * The state a section calls "at rest" — its first declared one.
	 *
	 * Read rather than hardcoded to `default`, for the same reason `preset_rules()` reads it: the
	 * state list is registry data and a section is free to name its own.
	 *
	 * @return string State id.
	 */
	private static function resting_state(): string {
		$states = array_keys( Registry::section( 'buttons' )['scopes']['states'] ?? array() );

		return (string) ( $states[0] ?? 'default' );
	}

	/**
	 * The preset step of the cascade, as rules rather than `:root` declarations. ADR-024.
	 *
	 * CSS cannot interpolate a preset name into a property, so the preset is an **indirection**: each
	 * `[data-preset]` selector points one shared property at that preset's own. The button's
	 * stylesheet then reads a single name and never learns what presets exist:
	 *
	 *     .jb-button[data-preset='primary'] { --jb--button-preset-bg: var( --jb--button-primary-bg ); }
	 *
	 * A state's rule falls back to the preset's own resting value rather than to nothing, so a preset
	 * with no hover keeps its appearance instead of collapsing — the rule the block's state envelope
	 * already applies, expressed in CSS.
	 *
	 * Emitted once per page. Nothing lands on a block instance, which is the property that made this
	 * cascade worth building: a button that accepts its preset still emits no rule of its own.
	 *
	 * @return string CSS.
	 */
	private static function preset_rules(): string {
		$section = Registry::section( 'buttons' );
		$presets = array_keys( $section['scopes']['presets'] ?? array() );
		$states  = array_keys( $section['scopes']['states'] ?? array() );
		if ( array() === $presets || array() === $states ) {
			return '';
		}

		$resting = (string) ( $states[0] ?? 'default' );

		/*
		 * **Stored** preset values, not resolved ones.
		 *
		 * `Design::values()` merges each field's shipped preset default in where nothing is stored,
		 * which is right for a panel placeholder and wrong here. A shipped default landing in this
		 * layer puts it *above* a value the user set at Type: All — so "All cascades to every type"
		 * could never work for the nine fields that ship a preset default, and Secondary stayed its
		 * factory teal no matter what anyone chose. The defaults are emitted separately, below.
		 */
		$stored_doc = Design::get()['buttons']['presets'] ?? array();
		$out        = '';

		foreach ( $presets as $preset ) {
			$values = (array) ( $stored_doc[ $preset ] ?? array() );

			foreach ( $states as $state ) {
				$declarations = '';

				foreach ( self::BUTTON_PROPERTIES as $key => $suffix ) {
					$stored = $values[ $key ] ?? null;
					if ( null === $stored ) {
						continue;
					}

					// A state-scoped field stores `array( state => value )`; an unscoped one stores a
					// bare value and belongs only to the resting rule.
					if ( is_array( $stored ) ) {
						if ( ! array_key_exists( $state, $stored ) ) {
							continue;
						}
						$value = $stored[ $state ];
					} elseif ( $resting !== $state ) {
						continue;
					} else {
						$value = $stored;
					}

					$css = self::design_value( $key, $value );
					if ( null === $css ) {
						continue;
					}

					$declarations .= sprintf( '--jb--button-preset-%s:%s;', $suffix, $css );
				}

				if ( '' === $declarations ) {
					continue;
				}

				$out .= sprintf(
					'.jb-button[data-preset="%s"]%s{%s}',
					$preset,
					self::STATE_SELECTORS[ $state ] ?? '',
					$declarations
				);
			}
		}

		return $out;
	}

	/**
	 * What each type looks like out of the box, as the **bottom** layer of the cascade.
	 *
	 * Nine fields ship a per-type default: Primary is blue, Outline has a 1px edge, Link is bare.
	 * Those are the product's own opinion, not the user's, and the difference decides who wins.
	 *
	 * The chain a button reads is `instance → user's type → user's all-types → shipped type`. A
	 * shipped default emitted into the user's type layer would sit *above* an explicit all-types
	 * choice, which inverts it: someone setting one text color for every button would watch Primary
	 * and Secondary ignore them, because both ship a default nobody picked.
	 *
	 * Emitted at the resting state only. A shipped default has no hover — a preset that wanted one
	 * would be describing an interaction, which is the user's to choose.
	 *
	 * @return string CSS.
	 */
	private static function preset_default_rules(): string {
		$section = Registry::section( 'buttons' );
		$presets = array_keys( $section['scopes']['presets'] ?? array() );
		$out     = '';

		foreach ( $presets as $preset ) {
			$declarations = '';

			foreach ( self::BUTTON_PROPERTIES as $key => $suffix ) {
				$shipped = $section['fields'][ $key ]['presets'][ $preset ] ?? null;
				$css     = self::design_value( $key, $shipped );

				if ( null !== $css && str_starts_with( $suffix, 'radius-' ) ) {
					$css = sprintf( 'var(--jb--button-theme-%s,%s)', $suffix, $css );
				}

				if ( null !== $css ) {
					$declarations .= sprintf( '--jb--button-preset-default-%s:%s;', $suffix, $css );
				}
			}

			if ( '' !== $declarations ) {
				$out .= sprintf( '.jb-button[data-preset="%s"]{%s}', $preset, $declarations );
			}
		}

		return $out;
	}

	/**
	 * Does Shape set its medium size, the one buttons use? ADR-142.
	 *
	 * @return boolean True when Shape › Corners or Shape › Medium is set.
	 */
	public static function shape_sets_medium(): bool {
		$shape = (array) ( Design::get()['shape'] ?? array() );
		return null !== self::to_css( $shape['corners'] ?? null ) || null !== self::to_css( $shape['radiusMedium'] ?? null );
	}

	/**
	 * The button corners the theme and the Site Editor set, or none. ADR-142.
	 *
	 * Core gives one value for every corner, or an object of physical ones, and the **whole** styles
	 * array when nothing is set. A preset is resolved to its size, so what we print does not depend
	 * on a property the theme owns. A corner missing from the object is 0, as it is on a core button.
	 * Core's CSS filter allows `;`, quotes and `<` inside a value, so those are refused first.
	 *
	 * @return array<string, string> CSS values by `BUTTON_PROPERTIES` suffix.
	 */
	public static function theme_button_radius(): array {
		$radius  = wp_get_global_styles( array( 'elements', 'button', 'border', 'radius' ), array( 'transforms' => array( 'resolve-variables' ) ) );
		$corners = is_rtl()
			? array( 'topRight', 'topLeft', 'bottomRight', 'bottomLeft' )
			: array( 'topLeft', 'topRight', 'bottomLeft', 'bottomRight' );
		if ( is_array( $radius ) && array() === array_intersect( $corners, array_keys( $radius ) ) ) {
			return array();
		}

		$out = array();
		foreach ( array( 'radius-ss', 'radius-se', 'radius-es', 'radius-ee' ) as $i => $suffix ) {
			$value = is_array( $radius ) ? ( $radius[ $corners[ $i ] ] ?? '0' ) : $radius;
			$value = is_scalar( $value ) ? trim( (string) $value ) : '';
			if ( '' === $value || 1 === preg_match( '#[{};<>\\\\@"\']|/\*#', $value ) || safecss_filter_attr( 'border-radius:' . $value ) !== 'border-radius:' . $value ) {
				return array();
			}
			$out[ $suffix ] = $value;
		}
		return $out;
	}

	/**
	 * The theme's body and heading fonts, for the tokens JumpBlocks sets no font for. ADR-142.
	 *
	 * Only a plain list of font names. Anything else keeps our default: a value that reads one of our
	 * own tokens would make the token refer to itself. The one exception is Jumpstarter's body font,
	 * a JumpBlocks Body font with the theme's own behind it: this is read only when ours is not set.
	 * Mirrors `shared/themeFonts.mjs`.
	 *
	 * @return array<string, string> Font stacks by `body` and `heading`.
	 */
	public static function theme_fonts(): array {
		$read = static function ( array $path ): ?string {
			$value = wp_get_global_styles( $path, array( 'transforms' => array( 'resolve-variables' ) ) );
			if ( ! is_string( $value ) ) {
				return null;
			}
			$value = preg_replace( '/^var\(\s*--jb--body-font-family\s*,\s*(.+)\)$/', '$1', trim( $value ) );
			$name  = '(?:"[\p{L}\p{N}][\p{L}\p{N} ._-]*"|\'[\p{L}\p{N}][\p{L}\p{N} ._-]*\'|-?\p{L}[\p{L}\p{N}_-]*(?: [\p{L}\p{N}_-]+)*)';
			return 1 === preg_match( "/^(?!(?:inherit|initial|unset|revert|revert-layer)$){$name}(?:\\s*,\\s*{$name})*$/u", (string) $value ) ? $value : null;
		};

		$body = $read( array( 'typography', 'fontFamily' ) );
		return array_filter(
			array(
				'body'    => $body,
				// A theme that names no heading font shows its headings in the body's.
				'heading' => $read( array( 'elements', 'heading', 'typography', 'fontFamily' ) ) ?? $body,
			)
		);
	}

	/**
	 * The site's type: one rule per role, and **nothing at all for a role that sets nothing**.
	 *
	 * That last part is the whole design. The first attempt declared every property on every text
	 * block, ending each chain in `inherit` — which meant an `<h3>` nobody had configured stopped
	 * taking the theme's heading size and collapsed to body size. Measured: 18px, identical to a
	 * paragraph. A plugin that changes how a theme's headings look when the user set nothing is the
	 * defect ADR-009 exists to prevent, and no fallback keyword fixes it — `inherit` takes the
	 * parent, `revert` skips every author rule including the theme's. The only correct answer is to
	 * emit no declaration.
	 *
	 * So an unset heading level inherits from **Body** through the ordinary cascade — Body's rule
	 * matches every text block, a level's rule matches later and overrides it — and an unset property
	 * at both levels is never mentioned, so the theme keeps it.
	 *
	 * ## The specificity, which is deliberate rather than accidental
	 *
	 * `:where()` around the element keeps a level rule at exactly one class, the same weight as
	 * Body's and as a block's own instance rule. Order settles the rest, and the order is guaranteed:
	 * this prints in `wp_head`, `Styles\Registry` flushes instance CSS in `wp_footer`. Without
	 * `:where()`, `h1.wp-block-jumpblocks-text` would be one class *and* one element — and a heading
	 * whose block set its own size would ignore it.
	 *
	 * The Posts block's card title is a heading too, rendered as a bare `<h2>`–`<h6>` rather than a
	 * Text block, so the levels name it beside Text (F63, stress test 2026-11-18): it took the theme's
	 * heading font over the one set here. Its own size, weight, line-height and color are gated in
	 * `posts/style.css` at two classes, so a value set on the block still wins.
	 *
	 * @var array<string, string>
	 */
	private const TEXT_SELECTORS = array(
		'body' => '.wp-block-jumpblocks-text',
		'h1'   => ':where( h1 ).wp-block-jumpblocks-text, :where( h1 ).jb-posts__title',
		'h2'   => ':where( h2 ).wp-block-jumpblocks-text, :where( h2 ).jb-posts__title',
		'h3'   => ':where( h3 ).wp-block-jumpblocks-text, :where( h3 ).jb-posts__title',
		'h4'   => ':where( h4 ).wp-block-jumpblocks-text, :where( h4 ).jb-posts__title',
		'h5'   => ':where( h5 ).wp-block-jumpblocks-text, :where( h5 ).jb-posts__title',
		'h6'   => ':where( h6 ).wp-block-jumpblocks-text, :where( h6 ).jb-posts__title',
		// Monospace is not a level; it is the type inline code is set in, which is the one place a
		// fixed-width face is wanted. Until this, the `font-family.mono` token was read by nothing.
		'mono' => '.wp-block-jumpblocks-text :where( code, pre )',
	);

	/**
	 * Which typography field becomes which CSS property.
	 *
	 * @var array<string, string>
	 */
	private const TEXT_PROPERTIES = array(
		'fontFamily'    => 'font-family',
		'fontSize'      => 'font-size',
		'fontWeight'    => 'font-weight',
		'lineHeight'    => 'line-height',
		'letterSpacing' => 'letter-spacing',
		'textTransform' => 'text-transform',
		'fontStyle'     => 'font-style',
		'textColor'     => 'color',
		'spaceAfter'    => 'margin-block-end',
	);

	/**
	 * The ambient typography a container may set for its whole subtree.
	 *
	 * ## Why a role rule has to read a property instead of stating a value
	 *
	 * A role rule is an **explicit declaration on the element** — `.wp-block-jumpblocks-text {
	 * font-family: public-sans }` — and an explicit declaration always beats an inherited one. So a
	 * container setting `font-family` on itself reaches a bare `<nav>` and reaches nothing at all
	 * inside a text block. Measured on a real mega panel: the menu's links were 15px/500 and the
	 * panel's links, three inches away in the same menu, were 18px/400, and the only fix was editing
	 * every block in the panel.
	 *
	 * Reading `var( --jb--type-family, public-sans )` instead puts a layer *between* the site's role
	 * and the block's own value, which is exactly the trick `Blocks\Row` already plays with
	 * `--jb--link-color`: a container writes the site-wide name scoped to itself and the cascade does
	 * the rest, with no resolution logic anywhere to disagree with itself.
	 *
	 * Precedence, and each layer is a real CSS mechanism rather than a rule we enforce:
	 *
	 *   the block's own instance rule   (same specificity, printed later in `wp_footer`)
	 *   > the nearest container that set it   (an inherited custom property)
	 *   > the site's role                     (this rule's fallback)
	 *   > the theme                           (no declaration at all — see below)
	 *
	 * ## A role that sets nothing still emits nothing
	 *
	 * That invariant is load-bearing and this must not weaken it. `var( --x )` with no fallback
	 * computes to `unset`, which for an inherited property means `inherit` — and an `<h3>` that
	 * inherits takes its *parent's* size rather than the theme's heading rule, which is the exact
	 * 18px collapse the docblock above records. So the chain is added only to declarations that were
	 * already going to be printed, and a container reaches an unconfigured role the ordinary way:
	 * through inheritance, which nothing is blocking there.
	 *
	 * `mono` is deliberately absent. A fixed-width face is a statement about the content, not about
	 * the surrounding design, and a container changing the font of a code sample is never wanted.
	 *
	 * @var array<string, string>
	 */
	private const TYPE_CASCADE = array(
		'fontFamily'    => '--jb--type-family',
		'fontSize'      => '--jb--type-size',
		'fontWeight'    => '--jb--type-weight',
		'lineHeight'    => '--jb--type-line-height',
		'letterSpacing' => '--jb--type-letter-spacing',
		'textTransform' => '--jb--type-transform',
	);

	/** Roles whose rules read the cascade. `mono` is excluded on purpose — see `TYPE_CASCADE`. */
	private const TYPE_CASCADE_ROLES = array( 'body', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6' );

	/**
	 * One design-document value as CSS, given the field it came from.
	 *
	 * `fontFamily` stores a font **slug** — the document holds a reference the way it holds
	 * `color.primary` — so it resolves through the library. Everything else takes the ordinary path.
	 *
	 * Used by the typography section *and* the button section. It served only typography at first,
	 * and the button section kept calling `css_value()` directly — which has no field name and so
	 * cannot know a slug when it sees one. The result was
	 * `--jb--button-font-family: bricolage-grotesque`: not a font stack, not valid CSS, and not
	 * fixable from the panel either, since a real stack is refused by `Styles\Value`. One of the 42
	 * button settings was simply dead, in both directions.
	 *
	 * @param string $key   Field key.
	 * @param mixed  $value Stored value.
	 * @return string|null CSS, or null.
	 */
	private static function design_value( string $key, mixed $value ): ?string {
		if ( 'fontFamily' !== $key ) {
			return self::css_value( $value );
		}

		return is_string( $value ) && '' !== $value ? Library::stack( $value ) : null;
	}

	/**
	 * The typography section, as CSS.
	 *
	 * @return string CSS.
	 */
	private static function text_rules(): string {
		$roles = Design::values( 'typography' )['presets'] ?? array();
		$out   = '';

		foreach ( self::TEXT_SELECTORS as $role => $selector ) {
			$values       = (array) ( $roles[ $role ] ?? array() );
			$declarations = '';

			$cascades = in_array( $role, self::TYPE_CASCADE_ROLES, true );

			foreach ( self::TEXT_PROPERTIES as $key => $property ) {
				$css = self::design_value( $key, $values[ $key ] ?? null );
				if ( null === $css ) {
					continue;
				}

				if ( $cascades && isset( self::TYPE_CASCADE[ $key ] ) ) {
					$css = sprintf( 'var(%s,%s)', self::TYPE_CASCADE[ $key ], $css );
				}

				$declarations .= sprintf( '%s:%s;', $property, $css );
			}

			if ( '' !== $declarations ) {
				$out .= sprintf( '%s{%s}', $selector, $declarations );
			}
		}

		/*
		 * The Body font, published for a theme to adopt (2026-11-16). JumpBlocks itself still styles
		 * only its own blocks (Principle 5): nothing here touches `<body>`. A theme that wants the
		 * site's text — forms, core blocks, its own parts — in the same face reads this variable,
		 * with its own font as the fallback. Jumpstarter does, in `theme.json`. Only when set.
		 */
		$body_family = self::design_value( 'fontFamily', ( (array) ( $roles['body'] ?? array() ) )['fontFamily'] ?? null );
		if ( null !== $body_family ) {
			$out .= sprintf( ':root{--jb--body-font-family:%s}', $body_family );
		}

		/*
		 * Line wrapping (STYLES-PAGE-SPEC §4.3, ADR-109): balanced heading lines and no lonely last
		 * word in paragraphs, scoped to JumpBlocks text (Principle 5).
		 *
		 * Emitted only once someone has saved the switch, like every setting the Styles page added in
		 * ADR-109: the defaults are where the editor starts, and an update changes no site's look.
		 */
		$stored = Design::get()['typography'] ?? array();

		// Highlight+'s site style (2026-11-20): only what was set, so an update changes no site.
		$highlight = '';
		foreach ( array(
			'highlightColor'         => '--jb--highlight-color',
			'highlightBackground'    => '--jb--highlight-bg',
			'highlightFontWeight'    => '--jb--highlight-font-weight',
			'highlightTextTransform' => '--jb--highlight-text-transform',
		) as $key => $property ) {
			$css = self::css_value( $stored[ $key ] ?? null );
			if ( null !== $css ) {
				$highlight .= sprintf( '%s:%s;', $property, $css );
			}
		}
		if ( '' !== $highlight ) {
			$out .= sprintf( ':root{%s}', $highlight );
		}

		if ( true === ( $stored['balanceHeadings'] ?? null ) ) {
			$out .= ':where( h1, h2, h3, h4, h5, h6 ).wp-block-jumpblocks-text{text-wrap:balance}';
		}
		if ( true === ( $stored['prettyParagraphs'] ?? null ) ) {
			$out .= ':where( p ).wp-block-jumpblocks-text{text-wrap:pretty}';
		}

		return $out;
	}

	/**
	 * How a settings state reaches CSS.
	 *
	 * `:focus-visible`, not `:focus` — the same choice `Blocks\Renderer` makes, and for the same
	 * reason: `:focus` fires on a mouse click too, showing a keyboard affordance to a pointer user.
	 *
	 * @var array<string, string>
	 */
	private const STATE_SELECTORS = array(
		'default' => '',
		// Keyboard focus looks like hover (Michael, 2026-11-19): the same values, plus the ring.
		'hover'   => ':is(:hover, :focus-visible)',
		// Only the ring is set at Focus now (the Styles page shows nothing else there).
		'focus'   => ':focus-visible',
	);

	/**
	 * The site's content and wide widths, as custom properties.
	 *
	 * These have been a real setting since the Widths section was registered, and every block that
	 * needed one read it **in PHP** — `Design::values( 'widths' )` at render, baked into that
	 * block's own `--jb-row-max-width`. Correct as far as it went, and it meant the number existed
	 * nowhere CSS could see it: the custom-CSS escape hatch could not reference the site's content
	 * width, and neither could anything a developer wrote.
	 *
	 * Publishing them changes no stored value and no block's rendering. It makes the width available
	 * to a declaration that has to be computed against the **viewport** rather than against a
	 * container — which is what the Column's content-edge alignment needs, and what no amount of PHP
	 * can do, because the answer depends on how wide the browser is.
	 *
	 * A width may be a token reference like any other length field, so it resolves the way the link
	 * colors below do.
	 *
	 * @return string Declarations.
	 */
	private static function width_declarations(): string {
		$widths = Design::values( 'widths' );
		$out    = '';

		foreach ( array(
			'content'     => '--jb--widths--content',
			'wide'        => '--jb--widths--wide',
			'medium'      => '--jb--widths--medium',
			'sidePadding' => '--jb--widths--side-padding',
		) as $key => $property ) {
			$value = $widths[ $key ] ?? null;
			if ( ! is_string( $value ) || '' === $value ) {
				continue;
			}

			$resolved = Tokens::is_token_id( $value ) ? Tokens::to_css_var( $value ) : $value;
			if ( null !== $resolved ) {
				$out .= sprintf( '%s:%s;', $property, $resolved );
			}
		}

		return $out;
	}

	/**
	 * Site-wide link defaults, as custom properties.
	 *
	 * This is what makes "block overrides global, global is the default" work without any
	 * resolution logic: the global lands on `:root`, a block that sets its own lands on the block,
	 * and CSS does the cascade. Nothing has to ask "did the block set this?" — which is the sort of
	 * question that gets answered differently in PHP and JavaScript and then drifts.
	 *
	 * Emitted in the `--jb--*` namespace because they are site-wide. `--jb-*` (single dash) stays
	 * reserved for a single block instance.
	 *
	 * @return string Declarations.
	 */
	private static function link_declarations(): string {
		$links = Design::links();
		$out   = '';

		foreach ( array(
			'color'      => '--jb--link-color',
			'hoverColor' => '--jb--link-hover-color',
		) as $key => $property ) {
			$value = $links[ $key ] ?? null;
			if ( null === $value ) {
				continue;
			}
			$resolved = Tokens::is_token_id( $value ) ? Tokens::to_css_var( $value ) : $value;
			if ( null !== $resolved ) {
				$out .= sprintf( '%s:%s;', $property, $resolved );
			}
		}

		if ( null !== ( $links['style'] ?? null ) ) {
			$out .= sprintf( '--jb--link-decoration:%s;', 'underline' === $links['style'] ? 'underline' : 'none' );
			// "On hover" (ADR-109): no underline at rest, one on hover.
			if ( 'hover' === $links['style'] ) {
				$out .= '--jb--link-hover-decoration:underline;';
			}
		}

		foreach ( array(
			'thickness' => '--jb--link-thickness',
			'offset'    => '--jb--link-offset',
		) as $key => $property ) {
			$value = $links[ $key ] ?? null;
			if ( is_string( $value ) && '' !== $value ) {
				$out .= sprintf( '%s:%s;', $property, $value );
			}
		}

		return $out;
	}

	/**
	 * Site-wide motion defaults, as custom properties. ADR-057.
	 *
	 * Same mechanism as the links above and for the same reason: the global lands on `:root`, a
	 * block's own value lands on the block, and CSS does the cascade. Nothing resolves anything.
	 *
	 * `--jb--transition-*` is how a *state change* moves. How an element moves *as it arrives* —
	 * `--jb--anim-*` — is JumpBlocks Pro's scroll animation, and Pro emits those (ADR-091).
	 *
	 * **Only what the user set is emitted.** Every consumer already carries a shipped fallback in
	 * its own `var()` chain — `150ms` for a transition — so an unset value means "use the block's
	 * default", not "use zero". Emitting a default here would put the same number in two places and
	 * make the one in CSS unreachable.
	 *
	 * @return string Declarations.
	 */
	private static function motion_declarations(): string {
		$motion = Design::values( 'motion' );
		$out    = '';

		foreach ( array(
			'transitionDuration' => '--jb--transition-duration',
			'transitionEasing'   => '--jb--transition-easing',
		) as $key => $property ) {
			$value = $motion[ $key ] ?? null;
			if ( null === $value || '' === $value ) {
				continue;
			}
			// The Spring curve (ADR-109): a slight overshoot, then settle.
			if ( 'spring' === $value ) {
				$value = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
			}
			$out .= sprintf( '%s:%s;', $property, $value );
		}

		return $out;
	}

	/**
	 * Register the hooks that put the base layer on the page.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'wp_enqueue_scripts', array( self::class, 'enqueue' ) );
		add_action( 'enqueue_block_assets', array( self::class, 'enqueue_editor' ) );
	}

	/**
	 * Front end.
	 *
	 * Printed in `wp_head` and **unconditionally**, which is a deliberate exception to Locked
	 * Decision 6's conditional-asset rule. Two reasons, and the trade is stated rather than
	 * assumed:
	 *
	 * 1. In a block theme the template renders inside the body, so at `wp_head` time nothing has
	 *    rendered yet and there is no honest way to know whether a JumpBlocks block is coming.
	 *    The alternative — parsing post content ahead of render — misses blocks in template parts,
	 *    widgets and synced patterns, so it would be wrong in exactly the cases that are hardest
	 *    to debug.
	 * 2. Deferring it to `wp_footer` alongside instance CSS would mean the base layer arrives
	 *    after first paint, which is a flash of unstyled content on every cold load.
	 *
	 * The cost is the base layer on pages with no JumpBlocks blocks. It is a few hundred gzipped
	 * bytes of custom-property declarations, measured against the 30KB budget by
	 * `tools/measure-render.php`, and it buys the guarantee that a block can never render without
	 * its tokens.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		self::add_inline( self::HANDLE );
	}

	/**
	 * Editor.
	 *
	 * Always, and non-negotiably: Principle 5 says the editor must not lie, and an editor missing
	 * the token layer would render every block with collapsed spacing and inherited colors while
	 * the front end looked correct. `enqueue_block_assets` fires in both contexts, so this is
	 * guarded to the admin side to avoid enqueuing the same declarations twice on the front end.
	 *
	 * @return void
	 */
	public static function enqueue_editor(): void {
		if ( ! is_admin() ) {
			return;
		}
		self::add_inline( self::HANDLE . '-editor' );
	}

	/**
	 * Register an inline-only handle carrying the base layer.
	 *
	 * @param string $handle Style handle.
	 * @return void
	 */
	private static function add_inline( string $handle ): void {
		/*
		 * Idempotent, because there are now two callers: the `enqueue_block_assets` hook, and
		 * `Admin\Styles` asking for it directly on a screen where that hook does not fire. Without
		 * the guard, a screen where both happened would append the declarations to the same handle
		 * twice — harmless to render and confusing to read.
		 */
		if ( wp_style_is( $handle, 'registered' ) ) {
			wp_enqueue_style( $handle );
			return;
		}

		$css = self::css();
		if ( '' === $css ) {
			return;
		}

		// Inline-only handle: there is no file to cache-bust, so a version would be noise.
		wp_register_style( $handle, false, array(), \JumpBlocks\VERSION );
		wp_add_inline_style( $handle, $css );
		wp_enqueue_style( $handle );
	}
}
