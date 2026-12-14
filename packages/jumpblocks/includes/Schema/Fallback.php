<?php
/**
 * The plain HTML a JumpBlocks block saves so its content survives the plugin being switched off (ADR-139).
 *
 * The PHP twin of `src/shared/fallback.mjs`, which the editor's `save` uses. `tests/fixtures/fallback.json`
 * holds the two to the same bytes: a page an ability wrote opens in the editor with nothing to update.
 *
 * - `html()` is the generator.
 * - `fill()` brings every fallback in some markup up to date with its block's attributes, touching only the
 *   blocks whose fallback is missing or wrong. The abilities run it over the markup they write; the
 *   `jumpblocks/fill-fallback` ability runs it over a whole post.
 * - `children()` is for the two fallback blocks with inner blocks (list, list item): their `$content` now
 *   arrives wrapped in the fallback, and they render only what is inside it.
 *
 * Never rendered while JumpBlocks is active, and never trusted: attributes stay the stored content.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Schema;

use JumpBlocks\Abilities\Markup;
use WP_Block;

defined( 'ABSPATH' ) || exit;

/**
 * Fallback HTML: generate, fill, strip.
 */
final class Fallback {

	/**
	 * Blocks that save a fallback.
	 */
	public const BLOCKS = array( 'jumpblocks/text', 'jumpblocks/list', 'jumpblocks/list-item', 'jumpblocks/button', 'jumpblocks/image', 'jumpblocks/column' );

	private const TEXT_TAGS    = array( 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div' );
	private const SAFE_SCHEMES = array( 'http', 'https', 'mailto', 'tel' );
	private const WHITESPACE   = " \t\n\r\f\v";

	/**
	 * A block's fallback HTML.
	 *
	 * @param string               $name  Block name.
	 * @param array<string, mixed> $attrs Attributes.
	 * @return array{lead: string, tail: string}|null The HTML around its inner blocks, or null when it saves none.
	 */
	public static function html( string $name, array $attrs ): ?array {
		switch ( $name ) {
			case 'jumpblocks/text':
				$content = self::rich_text( $attrs['content'] ?? null );
				if ( self::blank( $content ) ) {
					return null;
				}
				$tag     = in_array( $attrs['tagName'] ?? null, self::TEXT_TAGS, true ) ? $attrs['tagName'] : 'p';
				$html    = '<' . $tag . '>' . $content . '</' . $tag . '>';
				$url     = self::safe_url( $attrs['wrapLinkUrl'] ?? null );
				$new_tab = $attrs['wrapLinkNewTab'] ?? false;
				return array(
					'lead' => '' !== $url ? self::link( $url, true === $new_tab, '', $html ) : $html,
					'tail' => '',
				);

			case 'jumpblocks/list':
				if ( 'ordered' !== ( $attrs['listType'] ?? null ) ) {
					return array(
						'lead' => '<ul>',
						'tail' => '</ul>',
					);
				}
				$start = is_int( $attrs['start'] ?? null ) ? ' start="' . $attrs['start'] . '"' : '';
				return array(
					'lead' => '<ol' . $start . ( true === ( $attrs['reversed'] ?? null ) ? ' reversed' : '' ) . '>',
					'tail' => '</ol>',
				);

			case 'jumpblocks/list-item':
				return array(
					'lead' => '<li>' . self::rich_text( $attrs['content'] ?? null ),
					'tail' => '</li>',
				);

			case 'jumpblocks/button':
				$text = self::rich_text( $attrs['text'] ?? null );
				if ( self::blank( $text ) ) {
					return null;
				}
				$url    = self::safe_url( $attrs['url'] ?? null );
				$target = $attrs['linkTarget'] ?? '';
				return array(
					'lead' => '' !== $url ? self::link( $url, '_blank' === $target, $attrs['rel'] ?? '', $text ) : '<span>' . $text . '</span>',
					'tail' => '',
				);

			case 'jumpblocks/column':
				// A linked column's overlay link, after its content, and only with a label (render.php agrees).
				$url   = self::safe_url( $attrs['linkUrl'] ?? null );
				$label = trim( is_string( $attrs['linkLabel'] ?? null ) ? $attrs['linkLabel'] : '', self::WHITESPACE );
				if ( '' === $url || '' === $label ) {
					return null;
				}
				$new_tab = $attrs['linkTarget'] ?? null;
				return array(
					'lead' => '',
					'tail' => self::link( $url, true === $new_tab, '', self::attr( $label ) ),
				);

			case 'jumpblocks/image':
				$src = self::safe_url( $attrs['imageUrl'] ?? null );
				if ( '' === $src ) {
					return null;
				}
				// `wp-image-{id}` lets core's wp_filter_content_tags() add srcset, sizes and lazy loading.
				$id   = is_int( $attrs['imageId'] ?? null ) && $attrs['imageId'] > 0 ? ' class="wp-image-' . $attrs['imageId'] . '"' : '';
				$html = '<img src="' . self::attr( $src ) . '" alt="' . self::attr( $attrs['alt'] ?? null ) . '"' . $id . '/>';
				$url  = self::safe_url( $attrs['linkUrl'] ?? null );
				if ( '' !== $url ) {
					$target = $attrs['linkTarget'] ?? '';
					$html   = self::link( $url, '_blank' === $target, $attrs['rel'] ?? '', $html );
				}
				$caption = self::rich_text( $attrs['caption'] ?? null );
				return array(
					'lead' => self::blank( $caption ) ? $html : '<figure>' . $html . '<figcaption>' . $caption . '</figcaption></figure>',
					'tail' => '',
				);
		}
		return null;
	}

	/**
	 * Bring every fallback in some markup up to date. Blocks whose fallback is already right keep every
	 * byte; so does everything that is not a fallback block.
	 *
	 * @param string       $content Serialized blocks.
	 * @param integer|null $at      Only the block whose opening delimiter starts at this offset.
	 * @return string The markup, filled. Unchanged when it does not balance.
	 */
	public static function fill( string $content, ?int $at = null ): string {
		$from = 0;
		// One rewrite per pass, offsets re-read after each; a rewrite never adds or removes a block, so
		// block ordinals are stable and each pass starts after the last block it fixed.
		while ( true ) {
			$blocks = self::blocks( $content );
			if ( null === $blocks ) {
				return $content;
			}
			$fixed = null;
			foreach ( array_slice( $blocks, $from, null, true ) as $ordinal => $block ) {
				if ( null !== $at && $at !== $block['open']['start'] ) {
					continue;
				}
				$next = self::rewrite( $content, $block );
				if ( null !== $next ) {
					$content = $next;
					$fixed   = $ordinal;
					break;
				}
			}
			if ( null === $fixed ) {
				return $content;
			}
			$from = $fixed + 1;
		}
	}

	/**
	 * A fallback block's inner blocks, without the fallback around them: what `render.php` prints.
	 *
	 * Core builds `$content` by joining the block's own HTML chunks with its rendered inner blocks
	 * (`WP_Block::render()`, WordPress 7.1.5), so the first and last chunks are exactly the fallback.
	 *
	 * @param string   $content The block's rendered content.
	 * @param WP_Block $block   The block.
	 * @return string The rendered inner blocks.
	 */
	public static function children( string $content, WP_Block $block ): string {
		$chunks = (array) $block->inner_content;
		if ( ! in_array( null, $chunks, true ) ) {
			return '';
		}
		$lead = is_string( $chunks[0] ?? null ) ? $chunks[0] : '';
		$tail = is_string( end( $chunks ) ) ? (string) end( $chunks ) : '';
		if ( '' !== $lead && str_starts_with( $content, $lead ) ) {
			$content = substr( $content, strlen( $lead ) );
		}
		if ( '' !== $tail && str_ends_with( $content, $tail ) ) {
			$content = substr( $content, 0, -strlen( $tail ) );
		}
		return $content;
	}

	/**
	 * Every block, in document order, with its delimiters and the span of its direct children.
	 *
	 * @param string $content Serialized blocks.
	 * @return array<int, array{open: array<string, mixed>, close: array<string, mixed>|null, first: int|null, last: int|null}>|null Blocks, or null when unbalanced.
	 */
	private static function blocks( string $content ): ?array {
		$blocks = array();
		$stack  = array();
		foreach ( Markup::delimiters( $content ) as $d ) {
			if ( $d['closer'] ) {
				$open = array_pop( $stack );
				if ( null === $open || $blocks[ $open ]['open']['name'] !== $d['name'] ) {
					return null;
				}
				$blocks[ $open ]['close'] = $d;
				if ( array() !== $stack ) {
					$blocks[ end( $stack ) ]['last'] = $d['end'];
				}
				continue;
			}
			$ordinal            = count( $blocks );
			$blocks[ $ordinal ] = array(
				'open'  => $d,
				'close' => null,
				'first' => null,
				'last'  => null,
			);
			if ( array() !== $stack ) {
				$parent                       = end( $stack );
				$blocks[ $parent ]['first'] ??= $d['start'];
				$blocks[ $parent ]['last']    = $d['end'];
			}
			if ( ! $d['void'] ) {
				$stack[] = $ordinal;
			}
		}
		return array() === $stack ? $blocks : null;
	}

	/**
	 * One block with its fallback made right, or null when it already is (or saves none).
	 *
	 * @param string               $content Serialized blocks.
	 * @param array<string, mixed> $block   From `blocks()`.
	 * @return string|null The new markup.
	 */
	private static function rewrite( string $content, array $block ): ?string {
		$open = $block['open'];
		if ( ! in_array( $open['name'], self::BLOCKS, true ) ) {
			return null;
		}
		$want = self::html( $open['name'], Markup::attrs( $open['json'] ) ) ?? array(
			'lead' => '',
			'tail' => '',
		);

		// Compared with only the outer whitespace trimmed (what the serializer puts there); a space
		// inside, at the end of a list item's text, is content.
		$close = $block['close'];
		if ( null === $close ) {
			$right = '' === $want['lead'] . $want['tail'];
		} elseif ( null === $block['first'] ) {
			$right = trim( substr( $content, $open['end'], $close['start'] - $open['end'] ), self::WHITESPACE ) === $want['lead'] . $want['tail'];
		} else {
			$right = ltrim( substr( $content, $open['end'], $block['first'] - $open['end'] ), self::WHITESPACE ) === $want['lead']
				&& rtrim( substr( $content, $block['last'], $close['start'] - $block['last'] ), self::WHITESPACE ) === $want['tail'];
		}
		if ( $right ) {
			return null;
		}

		$opener = substr( $content, $open['start'], $open['end'] - $open['start'] );
		$end    = null === $close ? $open['end'] : $close['end'];
		$inner  = null === $block['first'] ? '' : substr( $content, $block['first'], $block['last'] - $block['first'] );
		if ( '' === $want['lead'] && '' === $want['tail'] && '' === $inner ) {
			$markup = (string) preg_replace( '/\s*\/?-->$/', ' /-->', $opener );
		} else {
			$markup = (string) preg_replace( '/\s*\/?-->$/', ' -->', $opener )
				. "\n" . $want['lead'] . $inner . $want['tail'] . "\n"
				. ( null === $close ? '<!-- /wp:' . $open['written'] . ' -->' : substr( $content, $close['start'], $close['end'] - $close['start'] ) );
		}
		return substr( $content, 0, $open['start'] ) . $markup . substr( $content, $end );
	}

	/**
	 * Escape a value for a double-quoted HTML attribute. Not esc_attr(): this must match the JS byte for byte.
	 *
	 * @param mixed $value Value.
	 * @return string Escaped.
	 */
	public static function attr( mixed $value ): string {
		return str_replace( array( '&', '"', '<', '>' ), array( '&amp;', '&quot;', '&lt;', '&gt;' ), is_string( $value ) ? $value : '' );
	}

	/**
	 * A link target the fallback may carry: empty when unset or when its scheme is not plainly safe.
	 *
	 * @param mixed $value URL.
	 * @return string URL, trimmed, or ''.
	 */
	public static function safe_url( mixed $value ): string {
		$url = trim( is_string( $value ) ? $value : '', self::WHITESPACE );
		if ( preg_match( '/^([a-zA-Z][a-zA-Z0-9+.-]*):/', $url, $m ) && ! in_array( strtolower( $m[1] ), self::SAFE_SCHEMES, true ) ) {
			return '';
		}
		return $url;
	}

	/**
	 * Rich text as stored, made safe to sit between block delimiters.
	 *
	 * @param mixed $value Rich text.
	 * @return string HTML.
	 */
	private static function rich_text( mixed $value ): string {
		return str_replace( '<!--', '&lt;!--', is_string( $value ) ? $value : '' );
	}

	/**
	 * Whether a string is empty or ASCII whitespace.
	 *
	 * @param string $value Value.
	 * @return boolean Blank.
	 */
	private static function blank( string $value ): bool {
		return '' === trim( $value, self::WHITESPACE );
	}

	/**
	 * A link around some HTML.
	 *
	 * @param string  $url     URL, already safe.
	 * @param boolean $new_tab Opens in a new tab.
	 * @param mixed   $rel     The rel value, if set.
	 * @param string  $inner   HTML.
	 * @return string HTML.
	 */
	private static function link( string $url, bool $new_tab, mixed $rel, string $inner ): string {
		$rels = trim( is_string( $rel ) ? $rel : '', self::WHITESPACE );
		$rels = '' !== $rels ? $rels : ( $new_tab ? 'noopener' : '' );
		return '<a href="' . self::attr( $url ) . '"' . ( $new_tab ? ' target="_blank"' : '' ) . ( '' !== $rels ? ' rel="' . self::attr( $rels ) . '"' : '' ) . '>' . $inner . '</a>';
	}
}
