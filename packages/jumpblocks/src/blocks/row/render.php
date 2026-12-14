<?php
/**
 * Row render callback. ADR-019.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner blocks markup.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Media;
use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Migrations\Migrator;
use JumpBlocks\Runtime\Pinned;
use JumpBlocks\Runtime\Scrollbar;
use JumpBlocks\Runtime\Slider;
use JumpBlocks\Settings\Design;
use JumpBlocks\Styles\Background;
use JumpBlocks\Styles\Dividers;
use JumpBlocks\Styles\Layout;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => CSS property. Iteration order is emission order, which is what makes generated CSS
 * deterministic regardless of how the editor serialized the attributes.
 *
 * Multi-part values are **not** here — a grid template, a gradient and a box shadow are composed by
 * `style.css` from the simple properties below, because `Styles\Value` allow-lists by shape and
 * refuses composites. The image URL is the one exception and it comes from `Styles\Background`,
 * which derives it from an attachment ID rather than from a stored string.
 */
$jumpblocks_style_map = array(
	'justifyContent'                 => 'justify-content',
	'alignItems'                     => 'align-items',
	/*
	 * Not `max-width` directly. A theme rule can out-specify an instance class, and Twenty
	 * Twenty-One's is (0,6,0) against our (0,1,0) — so the width the designer set lost to the
	 * theme's content measure. The value travels as a custom property and `style.css` applies it
	 * from a single `!important` declaration the theme cannot reach (ADR-029).
	 */
	'maxWidth'                       => '--jb-row-max-width',
	// Row › Content width (ADR-127): the box the columns sit in, through the padding formula.
	'contentMaxWidth'                => '--jb-row-content',
	'minHeight'                      => 'min-height',
	'zIndex'                         => 'z-index',
	// Through a property, so an extended Column can reach half the gap (ADR-123).
	'columnGap'                      => '--jb-row-column-gap',
	'rowGap'                         => 'row-gap',
	// Column dividers (disco-adv row-02, client review JB-4): read by the `[data-jb-rule]` rule in style.css.
	'columnRuleWidth'                => '--jb-row-rule-width',
	'columnRuleStyle'                => '--jb-row-rule-style',
	'columnRuleColor'                => '--jb-row-rule-color',
	/*
	 * Padding travels as custom properties so `style.css` can give a *default* the designer still
	 * overrides — a top-level Row insets its content from the window edge by 30px, a nested one does
	 * not. Emitted as longhands, the two cases could only be told apart by a selector specific enough
	 * to also beat the designer's own padding.
	 */
	'paddingBlockStart'              => '--jb-row-pad-bs',
	'paddingBlockEnd'                => '--jb-row-pad-be',
	'paddingInlineStart'             => '--jb-row-pad-is',
	'paddingInlineEnd'               => '--jb-row-pad-ie',
	/*
	 * Block axis as custom properties, read by `style.css` with `!important` (ADR-030).
	 *
	 * Not the failure the list had — a theme rule discarding a *set* margin. Measured, a set Row
	 * margin wins under every theme in the matrix. The exposure is the other direction: Twenty
	 * Twenty-One ships `.entry-content > * { margin-bottom: calc( 0.666 * … ) }` at **(0,1,0)** — a
	 * tie with a single class, which source order wins *when we emit a declaration at all*. With no
	 * margin set there is nothing to tie with, so the theme's `30px` applied to a Row the designer
	 * had left alone. The designer's "nothing" has to mean nothing (ADR-007).
	 *
	 * The **inline** axis stays a longhand deliberately: `.jb-row-block` centers with
	 * `margin-inline: auto` and full width escapes with `margin-inline: calc( 50% - 50vw )
	 * !important`. An `!important` inline default of `0` would break both.
	 */
	'marginBlockStart'               => '--jb-row-margin-block-start',
	'marginBlockEnd'                 => '--jb-row-margin-block-end',
	/*
	 * Custom properties rather than the properties themselves, so a **full-width** Row can carry an
	 * inset. Its escape is `margin-inline: calc( 50% - 50vw ) !important`, which used to discard
	 * any margin the designer set — full bleed and "inset from the window" were mutually exclusive,
	 * and an inset card spanning a wide screen could not be expressed at all.
	 *
	 * Folding the value into the escape's own `calc()` gives both: absent it behaves exactly as
	 * before, and present it insets from the viewport edge at every width.
	 */
	'marginInlineStart'              => '--jb-row-margin-is',
	'marginInlineEnd'                => '--jb-row-margin-ie',
	'backgroundColor'                => 'background-color',
	'textColor'                      => 'color',

	/*
	 * The **global** link properties, written on the row's own instance selector.
	 *
	 * Not a `--jb-row-link-*` of our own, because Text+ already resolves its link color as
	 * `var( --jb-link-color, var( --jb--link-color, currentColor ) )` — its own value first, the
	 * site-wide one behind it. Custom properties inherit, so a row setting the site-wide name scoped
	 * to itself slots exactly between those two layers: block own > this row > site > currentColor.
	 *
	 * That is the precedence the panel already promises in words — "every block inside this row that
	 * does not set its own" — and it needs no new CSS in any block to honor it. A row-specific
	 * property would have needed every descendant's stylesheet to learn about it.
	 */
	'linkColor'                      => '--jb--link-color',
	'linkHoverColor'                 => '--jb--link-hover-color',

	'backgroundSize'                 => '--jb-row-bg-size',
	'backgroundRepeat'               => '--jb-row-bg-repeat',
	'backgroundAttachment'           => '--jb-row-bg-attach',
	'backgroundParallaxDepth'        => '--jb-row-parallax-depth',
	'backgroundPositionX'            => '--jb-row-bg-x',
	'backgroundPositionY'            => '--jb-row-bg-y',

	'backgroundGradientAngle'        => '--jb-row-grad-angle',
	'backgroundGradientFrom'         => '--jb-row-grad-from',
	'backgroundGradientFromPosition' => '--jb-row-grad-from-pos',
	'backgroundGradientVia'          => '--jb-row-grad-via',
	'backgroundGradientTo'           => '--jb-row-grad-to',
	'backgroundGradientToPosition'   => '--jb-row-grad-to-pos',

	'overlayColor'                   => '--jb-row-overlay-color',
	'overlayGradientAngle'           => '--jb-row-overlay-angle',
	'overlayGradientFrom'            => '--jb-row-overlay-from',
	'overlayGradientFromPosition'    => '--jb-row-overlay-from-pos',
	'overlayGradientTo'              => '--jb-row-overlay-to',
	'overlayGradientToPosition'      => '--jb-row-overlay-to-pos',
	'overlayOpacity'                 => '--jb-row-overlay-opacity',
	'overlayBlend'                   => '--jb-row-overlay-blend',

	'shadowX'                        => '--jb-row-shadow-x',
	'shadowY'                        => '--jb-row-shadow-y',
	'shadowBlur'                     => '--jb-row-shadow-blur',
	'shadowSpread'                   => '--jb-row-shadow-spread',
	'shadowColor'                    => '--jb-row-shadow-color',

	'dividerTopColor'                => '--jb-row-divider-top-color',
	'dividerTopHeight'               => '--jb-row-divider-top-height',
	'dividerBottomColor'             => '--jb-row-divider-bottom-color',
	'dividerBottomHeight'            => '--jb-row-divider-bottom-height',

	'borderColor'                    => 'border-color',
	'borderStyle'                    => 'border-style',
	'borderBlockStartColor'          => 'border-block-start-color',
	'borderInlineEndColor'           => 'border-inline-end-color',
	'borderBlockEndColor'            => 'border-block-end-color',
	'borderInlineStartColor'         => 'border-inline-start-color',
	'borderBlockStartStyle'          => 'border-block-start-style',
	'borderInlineEndStyle'           => 'border-inline-end-style',
	'borderBlockEndStyle'            => 'border-block-end-style',
	'borderInlineStartStyle'         => 'border-inline-start-style',
	'borderBlockStartWidth'          => 'border-block-start-width',
	'borderInlineEndWidth'           => 'border-inline-end-width',
	'borderBlockEndWidth'            => 'border-block-end-width',
	'borderInlineStartWidth'         => 'border-inline-start-width',
	'borderStartStartRadius'         => 'border-start-start-radius',
	'borderStartEndRadius'           => 'border-start-end-radius',
	'borderEndStartRadius'           => 'border-end-start-radius',
	'borderEndEndRadius'             => 'border-end-end-radius',

	/*
	 * Lift on hover (ADR-101): composed by `style.css` under `data-jb-lift`, on `:hover` and
	 * `:focus-within`, so the canvas previews it by hovering and keyboard users get the same cue.
	 */
	'translateYHover'                => '--jb-row-lift-y',
	'scaleHover'                     => '--jb-row-lift-scale',
	'shadowXHover'                   => '--jb-row-lift-shadow-x',
	'shadowYHover'                   => '--jb-row-lift-shadow-y',
	'shadowBlurHover'                => '--jb-row-lift-shadow-blur',
	'shadowSpreadHover'              => '--jb-row-lift-shadow-spread',
	'shadowColorHover'               => '--jb-row-lift-shadow-color',
	'transition'                     => '--jb-row-transition',
	'easing'                         => '--jb-row-easing',
);

/*
 * `width` resolves to a max-width, or to none at all (ADR-021).
 *
 * `content` and `wide` are **our** values, read from the settings hub, not the theme's. That is the
 * whole point of the attribute: `alignWide` comes from `get_theme_support( 'align-wide' )`, which a
 * classic theme may never have declared, so a width that depended on it would render differently on
 * every install (ADR-009, Principle 5).
 *
 * A stored `maxWidth` is left in place when the width is not `custom`, so switching back and forth
 * restores the number the designer chose instead of clearing it. It simply stops being emitted.
 */
/*
 * Migrated *here* rather than relying on `Renderer::prepare()` to do it, because the width has to be
 * known before the style map runs and `prepare()` migrates inside itself. Running the chain twice is
 * safe by construction: every step is required to be idempotent, which is exactly the property that
 * lets it run at render on every request.
 */
$jumpblocks_input  = Migrator::apply( 'jumpblocks/row', $attributes );
$jumpblocks_widths = Design::values( 'widths' );
// Unset is Default: Styles › Widths › Row default, which ships as Layout (`medium`) (ADR-123).
$jumpblocks_width = $jumpblocks_input['width'] ?? ( $jumpblocks_widths['rowDefault'] ?? 'medium' );

/*
 * Full width is only full at the top of the document.
 *
 * `full` escapes with `margin-inline: calc( 50% - 50vw )`, measured against the **viewport**. Inside
 * a Column that is not an escape, it is a Row leaving its container and landing off-screen — 190px
 * of horizontal overflow, in the case that found this. So a Row nested in a Row that is *not* full
 * has no viewport to bleed to, and fills its parent instead.
 *
 * The parent's width arrives as block context (`providesContext` on the Row), which is core's own
 * mechanism for a block knowing something about its ancestry.
 *
 * One honest limit: context carries the parent's *stored* width, not its effective one, so a full
 * Row three deep under a constrained Row sees the demoted Row above it still saying `full`. The
 * editor walks the whole ancestor chain and is exact; this is the safety net for content that
 * arrives by import or paste, and it catches the case that actually happens.
 */
$jumpblocks_parent_width = $block->context['jumpblocks/rowWidth'] ?? null;

if ( 'full' === $jumpblocks_width && is_string( $jumpblocks_parent_width ) && 'full' !== $jumpblocks_parent_width ) {
	// `custom` with no `maxWidth` is the shape that means "fill the parent" — see the width switch.
	$jumpblocks_width = 'custom';
	unset( $jumpblocks_input['maxWidth'] );
}

switch ( $jumpblocks_width ) {
	case 'full':
		unset( $jumpblocks_input['maxWidth'] );
		break;

	case 'medium':
		$jumpblocks_input['maxWidth'] = $jumpblocks_widths['medium'] ?? null;
		break;

	case 'wide':
		$jumpblocks_input['maxWidth'] = $jumpblocks_widths['wide'] ?? null;
		break;

	case 'custom':
		// Whatever the designer set. Left as-is, including a responsive envelope.
		break;

	case 'content':
	default:
		$jumpblocks_input['maxWidth'] = $jumpblocks_widths['content'] ?? null;
		break;
}

if ( null === ( $jumpblocks_input['maxWidth'] ?? null ) ) {
	unset( $jumpblocks_input['maxWidth'] );
}

/*
 * Row › Content width (ADR-127). Unset is the Layout width, which the stylesheet falls back to, so
 * only the other three emit anything. A Default (Layout) Row is the Layout box already, so it has
 * none. `row` is "same as the Row": a length no Row reaches, so the padding floor wins (not `100vw`, which
 * a Row wider than the window exceeds).
 */
switch ( 'medium' === $jumpblocks_width ? '' : (string) ( $jumpblocks_input['contentWidth'] ?? '' ) ) {
	case 'wide':
		$jumpblocks_input['contentMaxWidth'] = $jumpblocks_widths['wide'] ?? '80rem';
		break;

	case 'row':
		$jumpblocks_input['contentMaxWidth'] = '100000px';
		break;

	case 'custom':
		// The designer's length, responsive envelope included.
		break;

	default:
		unset( $jumpblocks_input['contentMaxWidth'] );
		break;
}

$jumpblocks_prepared = Renderer::prepare(
	'jumpblocks/row',
	\JumpBlocks\Styles\BorderSides::resolve( $jumpblocks_input, array( '' ) ),
	$jumpblocks_style_map,
	/*
	 * Vertical also packs stacked rows (ADR-113, 2026-11-17). The same value as `align-items`, written
	 * a second time as `align-content`, on the same selector (the empty suffix).
	 *
	 * A Row taller than its content (stretched by its parent, or given a minimum height) spreads the
	 * spare height between its grid rows: the bio under each client team photo sat 16 to 38px below
	 * it. With Top, Middle or Bottom chosen, the rows now pack at that end. A single-row Row looks
	 * exactly as before (both properties agree), and Stretch, the default, changes nothing. Match
	 * heights is exempt in `style.css`, because it needs the rows to stretch.
	 */
	array(
		'' => array(
			'alignItems' => 'align-content',
			// Reaches links in headings, which the site's link color does not (text/style.css).
			'linkColor'  => '--jb--section-link-color',
		),
	),
	/**
	 * Both derived builders, in one callback.
	 *
	 * @param string               $selector Instance selector.
	 * @param array<string, mixed> $attrs    Migrated attributes.
	 * @return string CSS.
	 */
	static fn( string $selector, array $attrs ): string =>
		Layout::css(
			$selector,
			$attrs,
			Layout::hidden_columns( (array) ( $block->parsed_block['innerBlocks'] ?? array() ) ),
			// Inside a header, so possibly in its drawer: the drawer's width decides too (Layout::css()).
			isset( $block->context['jumpblocks/headerId'] )
		)
			. ( Background::bound( $block ) ? '' : Background::css( $selector, $attrs ) )
			. Dividers::css( $selector, $attrs )
);

$jumpblocks_attrs = $jumpblocks_prepared['attributes'];

/*
 * `data-*` gates. Each one both selects a rule in style.css and switches the feature on, so turning
 * a gradient or a shadow off clears one attribute and leaves everything it was configured with.
 *
 * Allow-listed rather than interpolated: these reach HTML attributes, and the enums in block.json
 * are editor-side validation, which is not a security boundary.
 */
$jumpblocks_extra = array( 'class' => 'jb-row-block' );

/*
 * `data-width` gates the full-bleed rule in `style.css`, and the named widths' padding (ADR-127).
 *
 * Custom needs no markup: it is just a `max-width`. Emitted as a gate rather than as a class so the
 * CSS reads the same way every other feature on this block does.
 */
if ( 'full' === $jumpblocks_width ) {
	$jumpblocks_extra['data-width'] = 'full';
	Scrollbar::need();
} elseif ( 'medium' === $jumpblocks_width || 'wide' === $jumpblocks_width ) {
	// The named widths measure the columns, so the Row adds its side padding to them (ADR-127).
	$jumpblocks_extra['data-width'] = $jumpblocks_width;
}

$jumpblocks_background = $jumpblocks_attrs['backgroundType'] ?? 'color';
if ( 'image' === $jumpblocks_background && Background::bound( $block ) ) {
	// A field's image differs per post: on the element, not in the shared instance rule.
	$jumpblocks_bg = Background::declaration( $jumpblocks_attrs['backgroundImageId'] ?? null, '--jb-row-image' );
	if ( '' !== $jumpblocks_bg ) {
		$jumpblocks_extra['style'] = $jumpblocks_bg;
	}
}
if ( in_array( $jumpblocks_background, array( 'gradient', 'image', 'video', 'slider' ), true ) ) {
	$jumpblocks_extra['data-background'] = $jumpblocks_background;

	if ( 'gradient' === $jumpblocks_background
		&& in_array( $jumpblocks_attrs['backgroundGradientType'] ?? '', array( 'linear', 'radial' ), true ) ) {
		$jumpblocks_extra['data-gradient-type'] = $jumpblocks_attrs['backgroundGradientType'];
	}

	// A middle stop, halfway, when one is set (2026-11-14; the same gate Text's gradient uses, ADR-096).
	if ( 'gradient' === $jumpblocks_background && ! empty( $jumpblocks_attrs['backgroundGradientVia'] ) ) {
		$jumpblocks_extra['data-gradient-via'] = '';
	}
}

/*
 * Video and slides are markup, not style, so they are built rather than declared (see `Blocks\Media`).
 *
 * The gate above still fires for both, because the *layer* they paint into is positioned and clipped
 * by the same rules an image background uses — only the thing inside it differs.
 */
$jumpblocks_media = Media::markup( $jumpblocks_attrs );

/*
 * The slideshow runtime is enqueued per **instance** that needs it, not per block type. A page whose
 * Rows all use an image background never loads it, which is the conditional-loading half of Locked
 * Decision 6; a single-slide slideshow is a still image and needs it no more than an image does.
 */
if ( Media::needs_runtime( $jumpblocks_attrs ) ) {
	Slider::need();
}

/*
 * Parallax is a gate rather than a property, because it is several rules working together — an
 * overscanned layer, a scroll-driven animation and a reduced-motion opt-out — and none of them is a
 * value the style pipeline could carry.
 *
 * Only on the three background types that have something to move. A color or a gradient parallaxes
 * into an identical color or gradient, so offering it there would be a setting that does nothing.
 */
if ( true === ( $jumpblocks_attrs['backgroundParallax'] ?? false )
	&& in_array( $jumpblocks_background, array( 'image', 'video', 'slider' ), true ) ) {
	$jumpblocks_extra['data-parallax'] = 'on';
}

if ( in_array( $jumpblocks_attrs['overlayType'] ?? '', array( 'color', 'gradient' ), true ) ) {
	$jumpblocks_extra['data-overlay'] = $jumpblocks_attrs['overlayType'];
}

/*
 * **A rounded Row clips its children.**
 *
 * The radius draws on the Row's own box; a Column with a background of its own paints over the
 * corner and squares it off again. Every rounded card built on these blocks hit it, and the
 * workaround was to repeat the radius on whichever Column touched each corner — which is a
 * duplicate value that falls out of step the moment the Row's radius changes.
 *
 * Gated on a radius actually being set, so a Row without one is untouched. `overflow: clip` rather
 * than `hidden` in `style.css`: `hidden` establishes a scroll container, which would break a
 * `position: sticky` descendant and let a stray wide child become scrollable instead of visible.
 *
 * The cost, stated because someone will meet it: a submenu or dropdown inside a rounded Row is
 * clipped at its edge. That is what clipping means, and a Row carrying a menu rarely carries a
 * radius — but it is a real trade and the escape is to move the radius to a Column.
 */
$jumpblocks_radii = array(
	'borderStartStartRadius',
	'borderStartEndRadius',
	'borderEndStartRadius',
	'borderEndEndRadius',
);

foreach ( $jumpblocks_radii as $jumpblocks_corner ) {
	if ( null !== ( $jumpblocks_attrs[ $jumpblocks_corner ] ?? null ) ) {
		$jumpblocks_extra['data-jb-clip'] = '1';
		break;
	}
}

/*
 * Equal-height boxes.
 *
 * The columns of a Row already fill its height — measured, and the reason this is not a fix to the
 * grid. What does not fill is what a designer puts *inside* a column: a card built as a nested Row
 * is as tall as its own text, so a three-card row has three different card heights even though its
 * three columns are identical. This gate makes each column's children share the column's height,
 * which is the "equal height backgrounds" a Kadence row gets from its own toggle.
 */
if ( true === ( $jumpblocks_attrs['equalHeight'] ?? false ) ) {
	$jumpblocks_extra['data-equal-height'] = '1';
}

// Column dividers: a gate, so a Row without them carries no `column-rule` at all.
if ( ! empty( $jumpblocks_attrs['columnRuleWidth'] ) || ! empty( $jumpblocks_attrs['columnRuleColor'] ) ) {
	$jumpblocks_extra['data-jb-rule'] = '';
}

/*
 * Lift on hover: two gates, so a block that sets none of it has no transform rule and no transition
 * on `transform` at all, and one that only lifts keeps its resting shadow (ADR-101).
 */
foreach ( array( 'translateYHover', 'scaleHover', 'shadowColorHover', 'shadowXHover', 'shadowYHover', 'shadowBlurHover', 'shadowSpreadHover' ) as $jumpblocks_key ) {
	if ( ! empty( $jumpblocks_attrs[ $jumpblocks_key ] ) ) {
		$jumpblocks_extra['data-jb-lift'] = '';
		break;
	}
}
// Any part: a preset tile writes the numbers only, and the color defaults (2026-11-19).
foreach ( array( 'shadowColorHover', 'shadowXHover', 'shadowYHover', 'shadowBlurHover', 'shadowSpreadHover' ) as $jumpblocks_key ) {
	if ( ! empty( $jumpblocks_attrs[ $jumpblocks_key ] ) ) {
		$jumpblocks_extra['data-jb-lift-shadow'] = '';
		break;
	}
}

if ( false !== ( $jumpblocks_attrs['shadowEnabled'] ?? false ) ) {
	$jumpblocks_extra['data-shadow'] = true === ( $jumpblocks_attrs['shadowInset'] ?? false )
		? 'inset'
		: 'outer';
}

$jumpblocks_allowed_tags = array( 'div', 'section', 'article', 'aside', 'header', 'footer', 'main', 'nav' );
$jumpblocks_tag          = in_array( $jumpblocks_attrs['tagName'] ?? 'div', $jumpblocks_allowed_tags, true )
	? $jumpblocks_attrs['tagName']
	: 'div';

/**
 * The edge shapes.
 *
 * Rendered as real elements rather than pseudo-elements: `::before` is the overlay, and each edge
 * needs its own color and height. Emitted only when the shape resolves, so an unknown name costs an
 * attribute rather than an empty node — the same degradation rule the icon library follows.
 *
 * @param array<string, mixed> $attrs Migrated attributes.
 * @return string Markup.
 */
$jumpblocks_dividers = static function ( array $attrs ): string {
	$out   = '';
	$edges = array(
		'Top'    => 'top',
		'Bottom' => 'bottom',
	);
	foreach ( $edges as $edge => $key ) {
		$shape = $attrs[ 'divider' . $edge . 'Shape' ] ?? null;
		if ( is_string( $shape ) && null !== Dividers::mask( $shape ) ) {
			// `out` (F68): outside the row, in the row's own color unless one is set. Mirrors index.js.
			$outward = 'out' === ( $attrs[ 'divider' . $edge . 'Direction' ] ?? null );
			$out    .= sprintf(
				'<span class="jb-row__divider" data-edge="%s"%s aria-hidden="true"></span>',
				esc_attr( $key ),
				$outward ? ' data-direction="out"' . ( empty( $attrs[ 'divider' . $edge . 'Color' ] ) ? ' data-own-color' : '' ) : ''
			);
		}
	}
	return $out;
};

/**
 * The row's inner content. JumpBlocks Pro's repeater replaces it with the children rendered once
 * per item of a list field (ADR-066, ADR-091); without it, the content core already rendered.
 *
 * @param string    $content    Rendered inner blocks.
 * @param \WP_Block $block      The row.
 * @param array     $attributes Its attributes.
 */
$jumpblocks_inner = (string) apply_filters( 'jumpblocks_row_content', $content, $block, $jumpblocks_attrs );

/*
 * A pinned row (ADR-066, schema proposal 2026-09-21). The data attributes are read by
 * `runtime/pinned.js`; the `position: fixed` that does the actual pinning is in `style.css`, so a
 * row pinned on load still pins with the script blocked.
 */
$jumpblocks_pinned = $jumpblocks_attrs['pinned'] ?? 'none';
$jumpblocks_pin    = array();

if ( in_array( $jumpblocks_pinned, array( 'top', 'bottom' ), true ) ) {
	$jumpblocks_trigger = 'scroll' === ( $jumpblocks_attrs['pinnedTrigger'] ?? 'load' ) ? 'scroll' : 'load';

	$jumpblocks_pin = array(
		'data-jb-pinned'         => $jumpblocks_pinned,
		'data-jb-pinned-trigger' => $jumpblocks_trigger,
	);

	/*
	 * Hidden in the markup when it waits for a scroll, so it is not visible for the moment before
	 * the runtime runs. `hidden` rather than a class: it removes the bar from the accessibility
	 * tree too, which a visually-hidden class would not.
	 */
	if ( 'scroll' === $jumpblocks_trigger ) {
		$jumpblocks_pin['hidden']                = 'hidden';
		$jumpblocks_pin['data-jb-pinned-offset'] = (string) (int) ( $jumpblocks_attrs['pinnedScrollOffset'] ?? 300 );
	}

	$jumpblocks_remember = $jumpblocks_attrs['pinnedRemember'] ?? 'never';
	if ( in_array( $jumpblocks_remember, array( 'session', 'days' ), true ) ) {
		$jumpblocks_pin['data-jb-pinned-remember'] = $jumpblocks_remember;
		// Keyed on `uniqueId` (approved 2026-09-21). A duplicated bar gets a new id and so
		// reappears for someone who dismissed the original — correct, since it is a different bar,
		// and worth knowing because it will look like a bug to whoever duplicated it.
		$jumpblocks_pin['data-jb-pinned-key']  = (string) ( $jumpblocks_attrs['uniqueId'] ?? '' );
		$jumpblocks_pin['data-jb-pinned-days'] = (string) (int) ( $jumpblocks_attrs['pinnedRememberDays'] ?? 30 );
	}

	if ( ! empty( $jumpblocks_attrs['pinnedDismissible'] ) ) {
		$jumpblocks_inner .= sprintf(
			'<button type="button" class="jb-row__pinned-close" data-jb-pinned-close aria-label="%s">&times;</button>',
			esc_attr__( 'Dismiss', 'jumpblocks' )
		);
	}

	// Every bar needs the script: only it can measure the space to keep free of the bar.
	Pinned::need();
}

printf(
	'<%1$s %2$s>%3$s%4$s</%1$s>',
	esc_attr( $jumpblocks_tag ),
	Renderer::wrapper_for( $jumpblocks_prepared, array_merge( $jumpblocks_extra, $jumpblocks_pin ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_media . $jumpblocks_dividers( $jumpblocks_attrs ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from fixed tables, values escaped at the source.
	$jumpblocks_inner // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
);
