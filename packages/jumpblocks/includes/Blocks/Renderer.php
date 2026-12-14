<?php
/**
 * Shared render-time plumbing for JumpBlocks primitives.
 *
 * Every primitive's `render.php` does the same four things: migrate the stored attributes
 * forward, derive the instance class, generate that instance's CSS, and hand the CSS to the
 * registry so it reaches the page. Doing them in one place keeps the render files thin enough
 * that the interesting part of each block is visible.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Blocks;

use JumpBlocks\Migrations\Migrator;
use JumpBlocks\Styles\CustomCss;
use JumpBlocks\Styles\Generator;
use JumpBlocks\Styles\Registry;
use JumpBlocks\Styles\Visibility;

defined( 'ABSPATH' ) || exit;

/**
 * Render-time helper.
 */
final class Renderer {

	/**
	 * Interaction state => CSS selector suffix.
	 *
	 * `default` is absent because it *is* the base rule — giving it a suffix would double every
	 * declaration for nothing.
	 */
	private const STATE_SELECTORS = array(
		'hover' => ':hover',
		'focus' => ':focus-visible',
	);

	/**
	 * States a block may declare instead of the two above, and the selector each emits.
	 *
	 * ADR-060. `sticky` and `transparent` are not interaction states and do not emit pseudo-classes
	 * — they emit the runtime classes `jumpblocks/header`'s script toggles from scroll position and
	 * page type. Mechanically a class suffix composes exactly as `:hover` does, which is why the
	 * same generator serves both.
	 *
	 * Kept out of `STATE_SELECTORS` deliberately. A block that has no sticky state must not have
	 * `.is-stuck` rules considered for it at all: the emission is inert either way, but a shared
	 * constant claiming every block has a sticky state is a claim, and this file should not make
	 * one it cannot support.
	 *
	 * **The order is the precedence.** States are emitted in this order at equal specificity, so the
	 * later one wins where both classes are present. Sticky comes last because a transparent header
	 * that has stuck is no longer over a hero: it takes its sticky appearance (ADR-060). In the other
	 * order `.is-transparent` won and a stuck header stayed see-through over the content (client site,
	 * 2026-11-14).
	 *
	 * @var array<string, string>
	 */
	public const CONTEXT_STATE_SELECTORS = array(
		/*
		 * Not once the header has stuck (2026-11-18, client site): a transparent header that has stuck is
		 * no longer over a hero (header `style.css` says so and makes it fixed), but it keeps the
		 * `is-transparent` class, so its transparent background outlived the hero and the bar went
		 * see-through over the page. Stuck, it takes its sticky values, or its defaults.
		 */
		'transparent' => '.is-transparent:not(.is-stuck)',
		'sticky'      => '.is-stuck',
	);


	/**
	 * Prepare a block for rendering.
	 *
	 * Migration runs here, at render, not only in the editor. That is the whole reason the
	 * primitives are dynamic (ADR-003): under static blocks a deprecation only helps content
	 * someone happens to reopen, and content that is never re-saved would silently keep
	 * rendering the old output. Migrations are our single mandatory compatibility surface, so
	 * that gap is not acceptable.
	 *
	 * A block may also style elements *inside* itself by passing `$parts`: a map of selector
	 * suffix to its own style map. Each part is generated with the same machinery against a
	 * descendant selector, so nested styling gets responsive values, token resolution and
	 * deterministic ordering for free. Parts are emitted after the root rule, so a part can rely
	 * on source order against it.
	 *
	 * **Prefer custom properties on the root for anything the editor must preview**, and reach for
	 * `$parts` only when a real descendant selector is unavoidable — a pseudo-element, or a rule
	 * that cannot be expressed as a property the child consumes. The reason is Principle 5:
	 * instance CSS is generated server-side at render, so a descendant rule exists on the front
	 * end and **nowhere in the editor**. Highlight+ was built with `$parts` first and rendered
	 * correctly on the page while the editor showed the browser's default yellow `<mark>`; it now
	 * sets `--jb-highlight-*` on the root and lets the block stylesheet consume them, which both
	 * contexts can do.
	 *
	 * Currently unused for that reason. Kept because the alternative is discovering the need for
	 * it mid-build, and it is four lines.
	 *
	 * ## `$derived`, for declarations a style map cannot express
	 *
	 * The style map resolves one attribute to one property through `Styles\Value`, which
	 * allow-lists values *by shape* — a number with a unit, a hex color, a bare keyword. That is a
	 * security boundary, not a formatting rule: the value is interpolated into a `<style>` element
	 * and arrives from stored content.
	 *
	 * Row's `grid-template-columns: 50fr 25fr 25fr` is none of those shapes and is rightly
	 * rejected. Rather than widen the shared allow-list for every block so one can pass a
	 * multi-part value, `$derived` receives the selector and returns CSS the block built itself —
	 * from values it validated as numbers, so nothing user-supplied reaches CSS as a string.
	 *
	 * It exists because `Registry::add()` keeps only the first CSS recorded per instance class, so
	 * a block cannot append after this returns.
	 *
	 * @param string                                  $block_name Full block name.
	 * @param array<string, mixed>                    $attributes Stored attributes.
	 * @param array<string, string|array<int,string>> $style_map  Attribute => CSS property.
	 * @param array<string, array<string, mixed>>     $parts      Selector suffix => style map,
	 *                                                            e.g. `' .jb-highlight' => [...]`.
	 * @param callable|null                           $derived    Callback `( string $selector, array $attributes ): string`
	 *                                                            returning CSS the block built itself.
	 * @param array<string, string>|null              $states     State => selector suffix, when the
	 *                                                            block's states are not the default
	 *                                                            two. See `CONTEXT_STATE_SELECTORS`.
	 * ## `extra`, and why motion is applied here
	 *
	 * ADR-056. Animate-on-scroll is cross-cutting in exactly the way device visibility is: it reads
	 * attribute names rather than block names, and every block that has the attributes wants the
	 * same behavior from them. Visibility was already applied here for that reason, and motion was
	 * not only because it began as one block's feature.
	 *
	 * So `prepare()` returns the wrapper attributes motion needs, and each `render.php` merges them
	 * into its wrapper. That is one line per block instead of six, and — the part that matters — a
	 * block cannot *forget* the three custom properties, because it never declares them.
	 *
	 * A block with no animation attributes gets an empty array and enqueues nothing, so this costs
	 * the blocks that do not animate precisely nothing.
	 *
	 * @return array{attributes: array<string, mixed>, class: string, extra: array<string, string>}
	 *         Migrated attributes, the instance class ('' when the block has no uniqueId), and the
	 *         wrapper attributes cross-cutting features asked for.
	 */
	public static function prepare( string $block_name, array $attributes, array $style_map, array $parts = array(), ?callable $derived = null, ?array $states = null ): array {
		$states     = $states ?? self::STATE_SELECTORS;
		$attributes = Migrator::apply( $block_name, $attributes );

		/**
		 * Extra attributes for the block's wrapper, from a feature that is not the block's own —
		 * JumpBlocks Pro's scroll animation is one (ADR-091). Asked before the early return below:
		 * a block with a malformed id loses its instance CSS, which is not a reason to also lose
		 * what another feature asked for.
		 *
		 * @param array<string, string> $extra      Attributes so far.
		 * @param array<string, mixed>  $attributes Block attributes, migrated.
		 * @param string                $block_name Block name.
		 */
		$extra = (array) apply_filters( 'jumpblocks_wrapper_attributes', array(), $attributes, $block_name );

		// `pushToEnd` is a no-op since Menu position (Michael 2026-12-10): no `data-jb-push-end` any more.

		$instance_class = Generator::instance_class( $block_name, $attributes['uniqueId'] ?? null );
		if ( null === $instance_class ) {
			// No usable id — render the block, but without instance styles. Better a block
			// with default styling than a fatal or a class collision.
			return array(
				'attributes' => $attributes,
				'class'      => '',
				'extra'      => $extra,
			);
		}

		/**
		 * Attribute => custom property entries another feature adds to every block's instance CSS.
		 * The block's own map wins a collision, since it is merged first.
		 *
		 * @param array<string, string> $extra      Entries to add.
		 * @param string                $block_name Block name.
		 */
		$style_map = $style_map + (array) apply_filters( 'jumpblocks_style_map', array(), $block_name );

		$selector = '.' . $instance_class;
		$css      = Generator::build( $selector, $attributes, $style_map );

		foreach ( $parts as $suffix => $part_map ) {
			$css .= Generator::build( $selector . $suffix, $attributes, $part_map );
		}

		/*
		 * Interaction states, after the base rule so they win at equal specificity.
		 *
		 * `:focus-visible` rather than `:focus` on purpose. `:focus` fires on mouse clicks too, so a
		 * focus style built for keyboard users would flash on every click — which is why authors
		 * historically removed focus styling altogether and left keyboard users with nothing.
		 * `:focus-visible` is the browser's own answer to that, and buttons are the element where it
		 * matters most (ADR-023).
		 *
		 * Nothing is emitted unless a state carries an explicit value, so a block that never uses
		 * states pays nothing for this.
		 */
		foreach ( $states as $state => $suffix ) {
			$css .= Generator::build( $selector . $suffix, $attributes, $style_map, $state );

			foreach ( $parts as $part_suffix => $part_map ) {
				$css .= Generator::build( $selector . $part_suffix . $suffix, $attributes, $part_map, $state );
			}
		}

		if ( null !== $derived ) {
			$css .= (string) $derived( $selector, $attributes );
		}

		/*
		 * The escape hatch (ADR-056), after everything the controls generated so a hand-written
		 * rule beats the control it is there to escape — that is the entire point of it — and
		 * before visibility, which keeps the last word. `display: none` from a Hide toggle is a
		 * decision about whether the block is there at all, and custom CSS quietly un-hiding a
		 * block would be a control that stops working with no message saying why.
		 *
		 * Every block declares `customCss` (ADR-094); a block with none set emits nothing here.
		 */
		$css .= CustomCss::css( $selector, $attributes );

		/*
		 * Device visibility is cross-cutting, so it is applied here rather than in each block's
		 * style map. Every block that goes through `prepare()` gets it without its `render.php`
		 * remembering to ask — the alternative is a feature that silently works on some blocks.
		 *
		 * Appended last so the `display:none` rules sit after anything the style map emitted; at
		 * equal specificity the later rule wins, and hiding must beat showing.
		 *
		 * Note these are *exclusive* breakpoint ranges, unlike everything above them. See
		 * `Styles\Visibility` for why that inconsistency is deliberate.
		 */
		$css .= Visibility::css( $attributes, $instance_class );

		Registry::add( $block_name, $instance_class, $css );

		return array(
			'attributes' => $attributes,
			'class'      => $instance_class,
			'extra'      => $extra,
		);
	}

	/**
	 * Build the wrapper attributes string from a `prepare()` result.
	 *
	 * The form every block should call. `prepare()` decides what cross-cutting features need on the
	 * wrapper — motion's markers today — and this is where that decision reaches the element, so a
	 * block gets them by rendering normally rather than by remembering to ask.
	 *
	 * The block's own `$extra` wins on collision. Nothing cross-cutting should ever be writing an
	 * attribute a block also writes, but if that day comes, the block is the more specific claim.
	 *
	 * @param array{class: string, extra?: array<string, string>} $prepared Result of `prepare()`.
	 * @param array<string, mixed>                                $extra    The block's own attributes.
	 * @return string Escaped attribute string for the wrapper element.
	 */
	public static function wrapper_for( array $prepared, array $extra = array() ): string {
		return self::wrapper( $prepared['class'], $extra + ( $prepared['extra'] ?? array() ) );
	}

	/**
	 * Build the wrapper attributes string for a block.
	 *
	 * @param string               $instance_class Instance class, or ''.
	 * @param array<string, mixed> $extra          Extra attributes to merge.
	 * @return string Escaped attribute string for the wrapper element.
	 */
	public static function wrapper( string $instance_class, array $extra = array() ): string {
		$args = $extra;
		if ( '' !== $instance_class ) {
			$args['class'] = trim( ( $args['class'] ?? '' ) . ' ' . $instance_class );
		}
		return get_block_wrapper_attributes( $args );
	}
}
