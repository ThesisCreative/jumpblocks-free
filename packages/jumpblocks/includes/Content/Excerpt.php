<?php
/**
 * Automatic excerpts read JumpBlocks text.
 *
 * client pilot, 2026-11-19 (an internal handoff note).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Content;

defined( 'ABSPATH' ) || exit;

/**
 * Adds our text blocks and our layout wrappers to core's excerpt allow-lists.
 *
 * A post without a hand-written excerpt gets one from `wp_trim_excerpt()`, which keeps only the
 * blocks `excerpt_remove_blocks()` allows: core's text blocks, rendered, and the inner blocks of
 * core's three wrappers (columns, column, group). Every JumpBlocks block was outside both lists, so
 * a post built from them got an empty automatic excerpt, and a posts grid or archive showed cards
 * with no snippet. Kadence registers its own heading, row and column the same way.
 *
 * Verified against WordPress 7.1.5 (`wp-includes/blocks.php`): an allowed block with inner blocks
 * that is not a wrapper is dropped when any inner block is outside core's fixed inner list, so a
 * List is a wrapper here (its items render one by one) rather than a text block.
 *
 * Text is dynamic, and core warns that a dynamic block on this list must not build an excerpt of
 * its own: Text renders its saved content and never calls `get_the_excerpt()`.
 *
 * Words from separate blocks stay apart without help: `wp_trim_excerpt()` runs the kept blocks
 * through `the_content`, whose `wpautop` breaks lines between block-level tags.
 */
final class Excerpt {

	/** Blocks whose rendered output is excerpt text. */
	private const TEXT = array( 'jumpblocks/text', 'jumpblocks/list-item' );

	/** Blocks whose inner blocks are read, in order. */
	private const WRAPPERS = array( 'jumpblocks/row', 'jumpblocks/column', 'jumpblocks/list' );

	/**
	 * Hooks the two filters.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_filter( 'excerpt_allowed_blocks', array( self::class, 'allowed' ) );
		add_filter( 'excerpt_allowed_wrapper_blocks', array( self::class, 'wrappers' ) );
	}

	/**
	 * Core's list of blocks that may contribute, plus ours.
	 *
	 * @param mixed $blocks Block names from core or an earlier filter.
	 * @return mixed
	 */
	public static function allowed( mixed $blocks ): mixed {
		return is_array( $blocks ) ? array_values( array_unique( array_merge( $blocks, self::TEXT, self::WRAPPERS ) ) ) : $blocks;
	}

	/**
	 * Core's wrapper list, plus ours.
	 *
	 * @param mixed $blocks Block names from core or an earlier filter.
	 * @return mixed
	 */
	public static function wrappers( mixed $blocks ): mixed {
		return is_array( $blocks ) ? array_values( array_unique( array_merge( $blocks, self::WRAPPERS ) ) ) : $blocks;
	}
}
