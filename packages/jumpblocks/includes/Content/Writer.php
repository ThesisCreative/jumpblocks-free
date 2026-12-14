<?php
/**
 * The supported way for a program to write JumpBlocks content into WordPress.
 *
 * Serializing blocks is the easy half. The half that loses data is `wp_insert_post()`, which
 * documents that it expects **slashed** input and calls `wp_unslash()` on what it is given — so a
 * block comment carrying `"content":"He said \"hi\""` arrives with its escaping stripped, the JSON
 * no longer parses, and WordPress discards **every attribute on that block**. It returns a post id,
 * the page renders, and nothing anywhere says a block was emptied.
 *
 * That is not a JumpBlocks defect: `core/heading` loses its attributes through the same call, in the
 * same way. It is a contract, and this class is the one place that has to remember it.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Content;

defined( 'ABSPATH' ) || exit;

/**
 * Builds and inserts block content safely.
 */
final class Writer {

	/**
	 * Serialize one block to a block comment.
	 *
	 * Attributes are encoded with `wp_json_encode`, which is what core's own serializer uses, so the
	 * output is the same shape the editor writes and round-trips through `parse_blocks()` unchanged.
	 *
	 * @param string                    $name       Block name, e.g. `jumpblocks/row`.
	 * @param array<string, mixed>      $attributes Block attributes.
	 * @param array<int, string>|string $inner      Serialized inner blocks, or ''.
	 * @return string Block markup.
	 */
	public static function block( string $name, array $attributes = array(), $inner = '' ): string {
		$inner = is_array( $inner ) ? implode( "\n", $inner ) : (string) $inner;
		$attrs = array() === $attributes ? '' : ' ' . wp_json_encode( $attributes );

		/*
		 * Self-closing when there are no children, matching what the editor serializes. A block with
		 * an empty open/close pair parses identically but differs byte-for-byte from what the editor
		 * would have written, and "the generator's output differs from the editor's" is a comparison
		 * this project will want to make.
		 */
		if ( '' === trim( $inner ) ) {
			return sprintf( '<!-- wp:%s%s /-->', $name, $attrs );
		}

		return sprintf( "<!-- wp:%1\$s%2\$s -->\n%3\$s\n<!-- /wp:%1\$s -->", $name, $attrs, $inner );
	}

	/**
	 * Insert a post whose content is block markup.
	 *
	 * @param string               $content Block markup, e.g. from `block()`.
	 * @param array<string, mixed> $post    Post fields. `post_content` is ignored if present.
	 * @return integer|\WP_Error The new post id.
	 */
	public static function insert( string $content, array $post = array() ) {
		return wp_insert_post( self::prepare( $content, $post ), true );
	}

	/**
	 * Update an existing post's block content.
	 *
	 * @param integer              $id      Post id.
	 * @param string               $content Block markup.
	 * @param array<string, mixed> $post    Further post fields.
	 * @return integer|\WP_Error The post id.
	 */
	public static function update( int $id, string $content, array $post = array() ) {
		return wp_update_post( self::prepare( $content, $post ) + array( 'ID' => $id ), true );
	}

	/**
	 * Build the post array, with the content slashed.
	 *
	 * `wp_slash` is the entire point of this class. Everything else here is convenience.
	 *
	 * @param string               $content Block markup.
	 * @param array<string, mixed> $post    Post fields.
	 * @return array<string, mixed> Post array ready for `wp_insert_post`.
	 */
	private static function prepare( string $content, array $post ): array {
		$post['post_content'] = wp_slash( $content );

		/*
		 * The title travels through the same `wp_unslash`, so it needs the same treatment — a title
		 * containing a quote loses it otherwise. Less catastrophic than losing a block's attributes
		 * and just as silent.
		 */
		if ( isset( $post['post_title'] ) && is_string( $post['post_title'] ) ) {
			$post['post_title'] = wp_slash( $post['post_title'] );
		}

		if ( isset( $post['post_excerpt'] ) && is_string( $post['post_excerpt'] ) ) {
			$post['post_excerpt'] = wp_slash( $post['post_excerpt'] );
		}

		return $post + array(
			'post_type'   => 'page',
			'post_status' => 'draft',
		);
	}
}
