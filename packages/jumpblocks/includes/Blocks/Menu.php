<?php
/**
 * Resolving a menu reference, and the one attribute a menu item cannot build inline.
 *
 * Both of these are used by a `render.php`, and a `render.php` is `include`d once per block
 * instance — so a plain function declared in one would fatal on the second menu item on the page.
 * That is the whole reason this is a class.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Menu-reference resolution for `jumpblocks/navigation`.
 */
final class Menu {

	/**
	 * The post type a menu is stored in.
	 *
	 * Core's, not ours, and deliberately (ADR-059). A menu authored in the Site Editor's
	 * Navigation screen renders in our navigation, and one authored in ours renders in
	 * `core/navigation` to the extent core can render our blocks — we are a second door onto
	 * core's storage, never a fork of it. Shipping our own CPT would have meant a user owning two
	 * lists of menus with no way to tell which a given header was using.
	 */
	public const POST_TYPE = 'wp_navigation';

	/**
	 * Render the blocks stored in a `wp_navigation` post.
	 *
	 * Mirrors `WP_Navigation_Block_Renderer::get_inner_blocks_from_navigation_post()` in WordPress
	 * 7.1 — same publish-status check, same `parse_blocks()`. It is not shared with core because
	 * that method is `private` on a class core marks `@access private`; copying twelve lines is
	 * the smaller risk against reaching into an internal API that has already been renamed once.
	 *
	 * ## Null and empty string are different answers
	 *
	 * `null` means *no usable reference* — no `ref`, a deleted post, a draft, the wrong post type —
	 * and the caller falls back to its own inner blocks. `''` means the reference resolved and the
	 * menu is genuinely empty, and the caller must **not** fall back, because falling back would
	 * silently show a different menu than the one the author selected. Principle 5: the editor
	 * must not lie, and neither may the page.
	 *
	 * @param mixed                $ref     The `ref` attribute as stored.
	 * @param array<string, mixed> $inherit Optional. Context the navigation itself received, passed on
	 *                                      to the menu's blocks. A menu rendered from a post starts a
	 *                                      fresh tree, so without this a Row in a mega panel would not
	 *                                      know it is in a header (`jumpblocks/headerId`, 2026-11-21).
	 * @return string|null Rendered inner blocks, or null when the reference is unusable.
	 */
	public static function items_from_ref( mixed $ref, array $inherit = array() ): ?string {
		if ( ! is_int( $ref ) && ! ( is_string( $ref ) && ctype_digit( $ref ) ) ) {
			return null;
		}

		$post = get_post( (int) $ref );
		if ( ! $post instanceof \WP_Post ) {
			return null;
		}

		/*
		 * Post type is checked as well as status. `ref` is a number in stored content, so nothing
		 * stops it pointing at a page — and rendering an arbitrary post's blocks inside a `<ul>`
		 * would be both invalid markup and a way to surface content the author never put in a
		 * menu.
		 */
		if ( self::POST_TYPE !== $post->post_type || 'publish' !== $post->post_status ) {
			return null;
		}

		$blocks = parse_blocks( $post->post_content );

		/*
		 * **Block context, injected around this loop and nowhere else.**
		 *
		 * `providesContext` on our block.json reaches *inner* blocks, and a referenced menu's items
		 * are not inner blocks — they are parsed out of another post and rendered here, one
		 * `render_block()` call each, outside the tree. So the declaration is correct and never
		 * arrives, which is how it was measured: `core/page-list` kept emitting its own classes.
		 *
		 * `showSubmenuIcon` is the key core checks — `array_key_exists`, not its value
		 * (`page-list.php:329`) — to answer "am I inside a navigation". With it, a page list adds
		 * `wp-block-navigation-item__content` to its links, so the one rule that styles every other
		 * core item styles those too, instead of a parallel rule that could drift from it.
		 *
		 * **`false`, and the value matters even though the detection does not.** At `true` core
		 * draws its own submenu control, which is focusable — measured as a Tab from a submenu's
		 * parent landing on an empty-labeled button instead of the first item inside. We are
		 * answering a question core asked so that a page list can style itself, not asking core to
		 * add furniture to a menu whose furniture is ours.
		 *
		 * The filter is added and removed around the loop rather than at `init`. It is global while
		 * it is attached, and a menu is the only place we have any business answering this question
		 * for somebody else's block.
		 */
		$context = static function ( array $available ) use ( $inherit ): array {
			$available['showSubmenuIcon'] = false;
			if ( isset( $inherit['jumpblocks/headerId'] ) ) {
				$available['jumpblocks/headerId'] = $inherit['jumpblocks/headerId'];
			}

			return $available;
		};

		add_filter( 'render_block_context', $context );

		$markup = '';
		foreach ( $blocks as $block ) {
			// `parse_blocks()` emits a null block for the whitespace between blocks. Rendering it
			// is harmless but it is noise in the output, and core strips it for the same reason.
			if ( null === ( $block['blockName'] ?? null ) && '' === trim( $block['innerHTML'] ?? '' ) ) {
				continue;
			}
			$markup .= self::as_list_item( render_block( $block ) );
		}

		remove_filter( 'render_block_context', $context );

		return $markup;
	}

	/**
	 * Make one top-level menu block a valid child of our list.
	 *
	 * ## The problem this exists for
	 *
	 * Core's navigation accepts twelve block types at a menu's top level (ADR-059's correction), and
	 * only three of them are list items. A `core/site-logo`, `core/search` or `core/social-links` in a
	 * menu therefore rendered a `<div>` or a `<form>` as the **direct child of a `<ul>`** — invalid
	 * markup, and untouched by every `.jb-nav__item` rule we have, so unstyled as well. Eight of the
	 * nine item kinds the menu design brief asked about failed for this one reason.
	 *
	 * ## Decided by what was produced, not by a list of names
	 *
	 * The test reads the *rendered* markup: output that already opens with `<li` or `<ul` is left
	 * exactly as it is, and anything else is wrapped. A name allow-list was the obvious alternative
	 * and was rejected — it goes stale silently as core adds block types, and it excludes a
	 * third-party nav-item block that does emit an `<li>` and should simply join.
	 *
	 * `<ul>` is spared because `core/page-list` emits one and is already handled: `display: contents`
	 * dissolves it so the generated pages join our flex line (ADR-068). Wrapping it would undo that
	 * and make twenty-five pages a single item.
	 *
	 * ## This is one step past "styled, never rewritten"
	 *
	 * ADR-068 says core's items are styled and never rewritten, and this does not rewrite one: the
	 * block's own output is passed through untouched and a wrapper is added around it, which is what
	 * a list does to its children. The distinction is deliberate and recorded there.
	 *
	 * @param string $html One rendered top-level block.
	 * @return string The same markup, wrapped when it is not already a list item.
	 */
	private static function as_list_item( string $html ): string {
		$trimmed = ltrim( $html );

		if ( '' === $trimmed ) {
			return $html;
		}

		if ( 0 === stripos( $trimmed, '<li' ) || 0 === stripos( $trimmed, '<ul' ) ) {
			return $html;
		}

		return sprintf( '<li class="jb-nav__item jb-nav__item--block">%s</li>', $html );
	}

	/**
	 * The title of a referenced menu, for use as a default landmark label.
	 *
	 * Core's navigation does the same thing, and the reason is `landmark-unique`: a page with a
	 * header menu and a footer menu has two `<nav>` landmarks, and two landmarks with the same
	 * accessible name is a failure. Falling back to a constant — "Main" for both — *creates* the
	 * collision it was meant to prevent, which is what the first version of this block did.
	 *
	 * Two navigations pointing at two different saved menus now get two different names without
	 * anyone being told to name them. Two navigations holding their own items still collide, and
	 * that is what the inspector's help text is for; there is no honest default for content the
	 * block has no name for.
	 *
	 * @param mixed $ref The `ref` attribute as stored.
	 * @return string The menu's title, or ''.
	 */
	public static function title_from_ref( mixed $ref ): string {
		if ( ! is_int( $ref ) && ! ( is_string( $ref ) && ctype_digit( $ref ) ) ) {
			return '';
		}

		$post = get_post( (int) $ref );
		if ( ! $post instanceof \WP_Post || self::POST_TYPE !== $post->post_type ) {
			return '';
		}

		return trim( wp_strip_all_tags( $post->post_title ) );
	}

	/**
	 * The `rel` attribute for a menu item, or an empty string.
	 *
	 * `noopener` is added to anything opening in a new tab whether or not the author asked for it.
	 * Modern browsers imply it for `target="_blank"`, but "modern browsers do it anyway" is an
	 * argument about defaults rather than about what we emit, and the cost of stating it is eight
	 * characters.
	 *
	 * The author's own `rel` is filtered against a small allow-list rather than passed through.
	 * It reaches an HTML attribute from stored content, and `rel` is the attribute where a wrong
	 * value is silently consequential — `rel="nofollow"` on every menu item would cost a site its
	 * internal link graph, and nothing in the UI would show it happening.
	 *
	 * @param array<string, mixed> $attributes Migrated block attributes.
	 * @return string An attribute ready to concatenate, with its leading space, or ''.
	 */
	public static function rel_attribute( array $attributes ): string {
		$allowed = array( 'nofollow', 'noopener', 'noreferrer', 'sponsored', 'ugc', 'me', 'external' );

		$tokens = array();
		foreach ( preg_split( '/\s+/', (string) ( $attributes['rel'] ?? '' ), -1, PREG_SPLIT_NO_EMPTY ) as $token ) {
			if ( in_array( $token, $allowed, true ) ) {
				$tokens[] = $token;
			}
		}

		if ( ! empty( $attributes['newTab'] ) ) {
			$tokens[] = 'noopener';
		}

		$tokens = array_unique( $tokens );
		if ( array() === $tokens ) {
			return '';
		}

		return ' rel="' . esc_attr( implode( ' ', $tokens ) ) . '"';
	}

	/**
	 * A menu's rendered items in two halves, for a menu split around a centered logo (2026-11-23).
	 *
	 * Counts **top-level** items only: a sub-menu's `<li>`s sit inside their parent's and travel with
	 * it. Each top-level item runs from its `<li` to the `</li>` that closes it, found by depth.
	 *
	 * @param string  $html  The rendered items, as the `<ul>` would hold them.
	 * @param integer $after Items in the first half; 0 for the middle (the extra item going first).
	 * @return array{0: string, 1: string}|null The halves, or null when there are fewer than two items.
	 */
	public static function split_items( string $html, int $after = 0 ): ?array {
		$items = array();
		$depth = 0;
		$start = null;

		if ( false === preg_match_all( '#<li\b|</li\s*>#i', $html, $tags, PREG_OFFSET_CAPTURE ) ) {
			return null;
		}

		foreach ( $tags[0] as $tag ) {
			list( $text, $at ) = $tag;
			if ( '<' === $text[0] && '/' !== $text[1] ) {
				if ( 0 === $depth ) {
					$start = $at;
				}
				++$depth;
				continue;
			}
			--$depth;
			if ( 0 === $depth && null !== $start ) {
				$items[] = substr( $html, $start, $at + strlen( $text ) - $start );
				$start   = null;
			}
		}

		$count = count( $items );
		if ( $count < 2 ) {
			return null;
		}

		$cut = $after > 0 ? min( $after, $count - 1 ) : (int) ceil( $count / 2 );

		return array(
			implode( '', array_slice( $items, 0, $cut ) ),
			implode( '', array_slice( $items, $cut ) ),
		);
	}
}
