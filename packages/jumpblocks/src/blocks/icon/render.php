<?php
/**
 * Icon render callback. ADR-050.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Unused.
 * @var WP_Block $block      Block instance.
 *
 * @package JumpBlocks
 */

use JumpBlocks\Blocks\Renderer;
use JumpBlocks\Icons\Library as Icons;

defined( 'ABSPATH' ) || exit;

/**
 * Attribute => custom property.
 *
 * Everything travels as a property read by `style.css`, never as a declaration on the instance
 * rule. The icon's own box and the `<svg>` inside it need different halves of this, and a
 * descendant rule is a specificity bet against an unknown theme (ADR-030).
 */
$jumpblocks_style_map = array(
	'size'                   => '--jb-icon-size',
	'strokeWidth'            => '--jb-icon-stroke',

	'color'                  => '--jb-icon-color',
	'hoverColor'             => '--jb-icon-color-hover',
	'background'             => '--jb-icon-bg',
	'hoverBackground'        => '--jb-icon-bg-hover',
	'translateY'             => '--jb-icon-translate-y',

	'paddingBlockStart'      => '--jb-icon-pad-bs',
	'paddingBlockEnd'        => '--jb-icon-pad-be',
	'paddingInlineStart'     => '--jb-icon-pad-is',
	'paddingInlineEnd'       => '--jb-icon-pad-ie',

	'marginBlockStart'       => '--jb-icon-margin-block-start',
	'marginBlockEnd'         => '--jb-icon-margin-block-end',
	'marginInlineStart'      => '--jb-icon-margin-inline-start',
	'marginInlineEnd'        => '--jb-icon-margin-inline-end',

	'borderBlockStartWidth'  => '--jb-icon-border-bs',
	'borderInlineEndWidth'   => '--jb-icon-border-ie',
	'borderBlockEndWidth'    => '--jb-icon-border-be',
	'borderInlineStartWidth' => '--jb-icon-border-is',
	'borderStyle'            => '--jb-icon-border-style',
	'borderColor'            => '--jb-icon-border-color',
	'borderBlockStartColor'  => '--jb-icon-border-bs-color',
	'borderInlineEndColor'   => '--jb-icon-border-ie-color',
	'borderBlockEndColor'    => '--jb-icon-border-be-color',
	'borderInlineStartColor' => '--jb-icon-border-is-color',
	'borderBlockStartStyle'  => '--jb-icon-border-bs-style',
	'borderInlineEndStyle'   => '--jb-icon-border-ie-style',
	'borderBlockEndStyle'    => '--jb-icon-border-be-style',
	'borderInlineStartStyle' => '--jb-icon-border-is-style',
	'hoverBorderColor'       => '--jb-icon-border-color-hover',
	'borderRadiusStartStart' => '--jb-icon-radius-ss',
	'borderRadiusStartEnd'   => '--jb-icon-radius-se',
	'borderRadiusEndStart'   => '--jb-icon-radius-es',
	'borderRadiusEndEnd'     => '--jb-icon-radius-ee',

	'alignment'              => '--jb-icon-align',

	'transition'             => '--jb-icon-transition',
	'easing'                 => '--jb-icon-easing',
);

/*
 * Placement moves the icon's box with auto margins (F60, stress test 2026-11-18). The box is
 * `fit-content`, so `justify-content` inside it had no room and every Placement looked like Left.
 * Same shape as `alignment`, one value or one per breakpoint, emitted as derived CSS because the
 * two values are not attributes. Mirrors `placement()` and `PLACEMENT_MAP` in styles.js.
 */
$jumpblocks_placement = static function ( string $selector, array $attrs ): string {
	if ( ! isset( $attrs['alignment'] ) ) {
		return '';
	}
	$side = static function ( bool $start ): callable {
		return static function ( mixed $value ) use ( $start ): ?string {
			if ( ! is_string( $value ) ) {
				return null;
			}
			if ( 'center' === $value ) {
				return 'auto';
			}
			if ( 'flex-end' === $value ) {
				return $start ? 'auto' : '0';
			}
			return '0';
		};
	};

	$place = static function ( bool $start ) use ( $attrs, $side ): mixed {
		$alignment = $attrs['alignment'];
		return is_array( $alignment ) ? array_map( $side( $start ), $alignment ) : $side( $start )( $alignment );
	};

	return \JumpBlocks\Styles\Generator::build(
		$selector,
		array(
			'placeStart' => $place( true ),
			'placeEnd'   => $place( false ),
		),
		array(
			'placeStart' => '--jb-icon-place-start',
			'placeEnd'   => '--jb-icon-place-end',
		)
	);
};

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/icon', \JumpBlocks\Styles\BorderSides::resolve( $attributes, array( '' ) ), $jumpblocks_style_map, array(), $jumpblocks_placement );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

/*
 * The accessible name decides the markup, and the two cases are genuinely different elements.
 *
 * A **decorative** icon is `aria-hidden` and announces nothing — right for an icon sitting beside
 * text that already says the thing. A **named** one carries a `<title>` and `role="img"`.
 * `Icons::render()` owns that rule; this file only has to pass the title through.
 *
 * A **linked** icon is the case where getting it wrong is worst: a link whose only content is an
 * `aria-hidden` SVG has no accessible name at all, and a screen reader announces "link". So a link
 * with no title falls back to the icon's own name — "heart" is a poor label and an unlabeled link
 * is a broken one.
 */
$jumpblocks_name  = $jumpblocks_attrs['iconName'] ?? null;
$jumpblocks_title = trim( (string) ( $jumpblocks_attrs['iconTitle'] ?? '' ) );
$jumpblocks_url   = trim( (string) ( $jumpblocks_attrs['linkUrl'] ?? '' ) );

if ( '' !== $jumpblocks_url && '' === $jumpblocks_title && is_string( $jumpblocks_name ) ) {
	// `lucide/arrow-right` becomes "Arrow right". A poor label, and better than none.
	$jumpblocks_slug  = substr( $jumpblocks_name, (int) strrpos( $jumpblocks_name, '/' ) + 1 );
	$jumpblocks_title = ucfirst( str_replace( '-', ' ', $jumpblocks_slug ) );
}

$jumpblocks_svg = Icons::render( $jumpblocks_name, $jumpblocks_title, array( 'class' => 'jb-icon__svg' ) );

// An unknown or unset icon renders nothing at all — not an empty box holding a background and a
// border, which is what a designer would then have to explain to themselves.
if ( '' === $jumpblocks_svg ) {
	return;
}

$jumpblocks_extra = array( 'class' => 'jb-icon-block' );

if ( '' !== $jumpblocks_url ) {
	$jumpblocks_rel = trim( (string) ( $jumpblocks_attrs['rel'] ?? '' ) );

	/*
	 * `noopener` on a new tab is added if the author did not, because the alternative is handing
	 * the opened page a handle on this one. `noreferrer` is *not* added: it is a privacy choice
	 * with an analytics cost, and making it silently is the kind of invisible behavior Principle 5
	 * forbids.
	 */
	if ( ! empty( $jumpblocks_attrs['linkTarget'] ) && ! str_contains( $jumpblocks_rel, 'noopener' ) ) {
		$jumpblocks_rel = trim( $jumpblocks_rel . ' noopener' );
	}

	printf(
		'<a %1$s href="%2$s"%3$s%4$s>%5$s</a>',
		Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
		esc_url( $jumpblocks_url ),
		empty( $jumpblocks_attrs['linkTarget'] ) ? '' : ' target="_blank"',
		'' === $jumpblocks_rel ? '' : sprintf( ' rel="%s"', esc_attr( $jumpblocks_rel ) ),
		$jumpblocks_svg // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Icons\Library escapes.
	);

	return;
}

printf(
	'<span %1$s>%2$s</span>',
	Renderer::wrapper_for( $jumpblocks_prepared, $jumpblocks_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	$jumpblocks_svg // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Icons\Library escapes.
);
