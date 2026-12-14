<?php
/**
 * Per-instance CSS generation.
 *
 * Turns a block's attributes into a stylesheet scoped to one instance class. Deterministic by
 * construction: declarations are emitted in the order the style map declares them, never in
 * attribute insertion order, and breakpoints are emitted in cascade order. Identical designs
 * therefore produce byte-identical CSS, which is what makes the snapshot tests meaningful.
 *
 * @see docs/schema/breakpoints.md §4
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

use JumpBlocks\Fonts\Library;

defined( 'ABSPATH' ) || exit;

/**
 * Generates instance-scoped CSS from block attributes.
 */
final class Generator {

	/**
	 * Properties a designer's value must win for against any theme (ADR-119, extending ADR-029).
	 *
	 * The four margin longhands, for the blocks that map margins straight to them (Text, Image,
	 * Column, Container). The others route margins through custom properties their stylesheets
	 * apply with `!important` already (List, Buttons, Row, …); these were the exception. Found on
	 * a client pilot under the Kadence theme: `.single-content h4 { margin-bottom: 0.5em }` is
	 * (0,1,1) and beat a Text heading's 32px at (0,1,0), so the page showed 15px while the editor,
	 * which applies the margin inline, showed 32px. Only instance rules get it, so defaults
	 * (`:where()`, zero specificity) still defer to the theme as before.
	 */
	private const OWNED = array( 'margin-block-start', 'margin-block-end', 'margin-inline-start', 'margin-inline-end' );

	/**
	 * Build the CSS for one block instance.
	 *
	 * Only breakpoints that hold a value of their own emit a declaration. An inherited value is
	 * never re-emitted, because the overlapping `max-width` queries already produce that
	 * inheritance natively — emitting it again would double the CSS for no effect.
	 *
	 * @param string                                  $selector   Instance selector, e.g. `.jb-container-a1b2c3`.
	 * @param array<string, mixed>                    $attributes Block attributes.
	 * @param array<string, string|array<int,string>> $style_map  Attribute name => CSS property,
	 *                                                            or a list of properties.
	 * @param string                                  $state      Interaction state to emit.
	 *                                                            `default` is the base rule; anything
	 *                                                            else emits only what it sets.
	 * @return string CSS, or an empty string when nothing is set.
	 */
	public static function build(
		string $selector,
		array $attributes,
		array $style_map,
		string $state = 'default'
	): string {
		$by_breakpoint = array_fill_keys( Value::BREAKPOINTS, array() );

		// Fixed iteration over the style map, not over the attributes, so ordering cannot vary
		// with how the editor happened to serialize the block.
		foreach ( $style_map as $attribute => $properties ) {
			if ( ! array_key_exists( $attribute, $attributes ) ) {
				continue;
			}

			/*
			 * A state emits **only** what it explicitly sets. An inherited value is already
			 * inherited — `:hover` falls back to the base rule natively — and restating it would
			 * both double the CSS and pin a value that should have followed a later change to normal.
			 */
			if ( ! States::is_set_at( $attributes[ $attribute ], $state ) ) {
				continue;
			}

			/*
			 * State first, then breakpoint. A value may nest them either way round (attributes.md §4)
			 * and `States` reads both. Breakpoint first handed `Value::to_css()` the panels' device
			 * map, which it rejects, so the setting emitted nothing in any state.
			 */
			$value = States::at( $attributes[ $attribute ], $state );

			foreach ( Value::BREAKPOINTS as $breakpoint ) {
				if ( ! Value::is_set_at( $value, $breakpoint ) ) {
					continue;
				}

				$css = Value::to_css( Value::at( $value, $breakpoint ) );
				if ( null === $css ) {
					continue;
				}
				foreach ( (array) $properties as $property ) {
					$final = self::font_family( $property, $css );
					if ( null === $final ) {
						continue;
					}
					$by_breakpoint[ $breakpoint ][] = sprintf( '%s:%s%s', $property, $final, in_array( $property, self::OWNED, true ) ? '!important' : '' );
				}
			}
		}

		$out = '';
		foreach ( Value::BREAKPOINTS as $breakpoint ) {
			if ( array() === $by_breakpoint[ $breakpoint ] ) {
				continue;
			}
			$rule  = sprintf( '%s{%s}', $selector, implode( ';', $by_breakpoint[ $breakpoint ] ) );
			$query = Breakpoints::media_query( $breakpoint );
			$out  .= null === $query ? $rule : sprintf( '@media %s{%s}', $query, $rule );
		}

		return $out;
	}

	/**
	 * A family slug resolved to its stack, for any property that is a font family.
	 *
	 * ## The bug this exists for
	 *
	 * Blocks are meant to store a finished CSS stack — `FontPicker` says so in its own comment, and
	 * matches an installed family *by* its stack to decide what to show as selected. Nothing
	 * enforced it. A document that stored a **slug** emitted `font-family:instrument-sans`, which
	 * names no font anybody has: the declaration is syntactically valid, so no browser and no gate
	 * complains, and the text silently falls back to the default face. Found on a real client build
	 * (client site, 2026-10-20), where a build script had been writing slugs all along.
	 *
	 * ## Why here
	 *
	 * This is the one place every block's font value passes through, *after* the breakpoint and
	 * state envelopes are unwrapped — so one check covers eleven mappings across the library, every
	 * breakpoint and every state, rather than eleven render callbacks each remembering to do it.
	 * The property name is the test, custom properties included (`--jb-button-font-family` and
	 * friends), because every one of them ends up in a real `font-family` declaration.
	 *
	 * ## Why an unknown slug emits nothing
	 *
	 * The reasoning `Styles\BaseLayer::design_value()` already gives for the settings layer: null
	 * rather than a guess. A slug naming nothing is a real state — a font was uninstalled, or a
	 * design document was imported onto a site that never had it — and emitting a `font-family` for
	 * an absent family puts text in a face nobody chose. Dropping the declaration lets the cascade
	 * supply the site's own font, which is the honest answer.
	 *
	 * @param string $property The CSS property being written.
	 * @param string $css      The value, already resolved to a literal.
	 * @return string|null The value to emit, or null to emit nothing.
	 */
	private static function font_family( string $property, string $css ): ?string {
		if ( ! str_ends_with( $property, 'font-family' ) ) {
			return $css;
		}

		/*
		 * A stack already. `Library::stack()` answers null for a stack as surely as for an unknown
		 * slug, so the order matters: ask "is this a stack" before "is this a slug", or every
		 * correctly-stored value would be dropped.
		 *
		 * A slug is `[a-z0-9-]+` by construction, so any comma, space or quote means a stack.
		 */
		if ( 1 !== preg_match( '/^[a-z0-9-]+$/', $css ) ) {
			return $css;
		}

		return Library::stack( $css );
	}

	/**
	 * The instance class for a block.
	 *
	 * `uniqueId` is content, generated once in the editor and stable across saves. A hash of
	 * the attributes would change on every edit, invalidating the class name, the generated
	 * stylesheet, and every snapshot test.
	 *
	 * @param string $block_name Full block name, e.g. `jumpblocks/container`.
	 * @param mixed  $unique_id  Stored `uniqueId` attribute.
	 * @return string|null Class name, or null when the id is missing or malformed.
	 */
	public static function instance_class( string $block_name, mixed $unique_id ): ?string {
		if ( ! is_string( $unique_id ) || 1 !== preg_match( '/^[a-z0-9]{6}$/', $unique_id ) ) {
			return null;
		}
		$slug = str_contains( $block_name, '/' ) ? substr( $block_name, strpos( $block_name, '/' ) + 1 ) : $block_name;
		return sprintf( 'jb-%s-%s', $slug, $unique_id );
	}
}
