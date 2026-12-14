<?php
/**
 * Where things are in a post's block markup, by byte offset, so an ability can change one section
 * and leave every other byte exactly as it was. ADR-136.
 *
 * `parse_blocks()` and `serialize_blocks()` would round-trip most content, but "most" is the wrong
 * bar for an agent editing a client's page: a re-serialization can re-encode attributes in sections
 * nobody asked to change, and the revision diff then shows the whole page moved. So this reads the
 * block delimiters with the validator's own tokenizer and splices text.
 *
 * A **section** is a top-level block. Freeform HTML between top-level blocks (classic content) is
 * not a section and is never touched.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Abilities;

use JumpBlocks\Schema\Validator;

defined( 'ABSPATH' ) || exit;

/**
 * Byte-exact reading and splicing of serialized blocks.
 */
final class Markup {

	/**
	 * Every block delimiter, in order, with its offsets.
	 *
	 * @param string $content Serialized blocks.
	 * @return array<int, array{start: int, end: int, closer: bool, void: bool, name: string, written: string, json: string}> Delimiters.
	 */
	public static function delimiters( string $content ): array {
		preg_match_all( Validator::TOKENIZER, $content, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE );
		$out = array();
		foreach ( $matches as $match ) {
			$namespace = isset( $match[2] ) && -1 !== $match[2][1] ? $match[2][0] : '';
			$out[]     = array(
				'start'   => $match[0][1],
				'end'     => $match[0][1] + strlen( $match[0][0] ),
				'closer'  => isset( $match[1] ) && -1 !== $match[1][1] && '' !== $match[1][0],
				'void'    => isset( $match[5] ) && -1 !== $match[5][1] && '' !== $match[5][0],
				'name'    => ( '' !== $namespace ? $namespace : 'core/' ) . $match[3][0],
				// As written: core blocks are usually written without `core/`, and stay that way.
				'written' => $namespace . $match[3][0],
				'json'    => isset( $match[4] ) && -1 !== $match[4][1] ? trim( $match[4][0] ) : '',
			);
		}
		return $out;
	}

	/**
	 * The top-level blocks, with where each one starts and ends.
	 *
	 * @param string $content Serialized blocks.
	 * @return array<int, array{start: int, end: int, name: string, attrs: array<string, mixed>}>|null Sections, or null when the markup does not balance.
	 */
	public static function sections( string $content ): ?array {
		$sections = array();
		$depth    = 0;
		$open     = null;
		foreach ( self::delimiters( $content ) as $d ) {
			if ( $d['closer'] ) {
				--$depth;
				if ( $depth < 0 ) {
					return null;
				}
				if ( 0 === $depth && null !== $open ) {
					$open['end'] = $d['end'];
					$sections[]  = $open;
					$open        = null;
				}
				continue;
			}
			if ( 0 === $depth ) {
				$section = array(
					'start' => $d['start'],
					'end'   => $d['end'],
					'name'  => $d['name'],
					'attrs' => self::attrs( $d['json'] ),
				);
				if ( $d['void'] ) {
					$sections[] = $section;
					continue;
				}
				$open = $section;
			}
			if ( ! $d['void'] ) {
				++$depth;
			}
		}
		return 0 === $depth ? $sections : null;
	}

	/**
	 * The opening delimiter of the block with this uniqueId, anywhere in the tree.
	 *
	 * @param string $content   Serialized blocks.
	 * @param string $unique_id The uniqueId.
	 * @return array<int, array<string, mixed>> Every match (more than one means the page already has a clash).
	 */
	public static function find( string $content, string $unique_id ): array {
		$found = array();
		foreach ( self::delimiters( $content ) as $d ) {
			if ( ! $d['closer'] && '' !== $d['json'] && ( self::attrs( $d['json'] )['uniqueId'] ?? null ) === $unique_id ) {
				$found[] = $d;
			}
		}
		return $found;
	}

	/**
	 * The HTML a block saves itself, outside its inner blocks. Empty for a void block and for one that
	 * only wraps inner blocks, which is every JumpBlocks block.
	 *
	 * @param string               $content Serialized blocks.
	 * @param array<string, mixed> $opener  The block's opening delimiter, from `find()`.
	 * @return string Its own HTML, whitespace trimmed.
	 */
	public static function own_html( string $content, array $opener ): string {
		if ( $opener['void'] ) {
			return '';
		}
		$own   = '';
		$depth = 0;
		$from  = $opener['end'];
		foreach ( self::delimiters( $content ) as $d ) {
			if ( $d['start'] < $opener['end'] ) {
				continue;
			}
			if ( 0 === $depth ) {
				$own .= substr( $content, $from, $d['start'] - $from );
			}
			if ( $d['closer'] ) {
				if ( 0 === $depth ) {
					break;
				}
				--$depth;
			} elseif ( ! $d['void'] ) {
				++$depth;
			}
			$from = $d['end'];
		}
		return trim( $own );
	}

	/**
	 * Decoded attributes.
	 *
	 * @param string $json The delimiter's JSON.
	 * @return array<string, mixed> Attributes.
	 */
	public static function attrs( string $json ): array {
		if ( '' === $json ) {
			return array();
		}
		$decoded = json_decode( $json, true );
		return is_array( $decoded ) ? $decoded : array();
	}

	/**
	 * An opening delimiter, written the way core's serializer writes one.
	 *
	 * @param string               $written The name as it was written.
	 * @param array<string, mixed> $attrs   Attributes.
	 * @param boolean              $is_void Self-closing.
	 * @return string Delimiter.
	 */
	public static function opener( string $written, array $attrs, bool $is_void ): string {
		$json = array() === $attrs ? '' : serialize_block_attributes( $attrs ) . ' ';
		return '<!-- wp:' . $written . ' ' . $json . ( $is_void ? '/' : '' ) . '-->';
	}

	/**
	 * Insert markup before the section at `$index` (or after the last one).
	 *
	 * @param string                           $content  Serialized blocks.
	 * @param array<int, array<string, mixed>> $sections From `sections()`.
	 * @param integer                          $index    From 0 to the section count.
	 * @param string                           $markup   What goes in.
	 * @return string The new content.
	 */
	public static function insert( string $content, array $sections, int $index, string $markup ): string {
		if ( $index < count( $sections ) ) {
			$at = $sections[ $index ]['start'];
			return substr( $content, 0, $at ) . $markup . "\n\n" . substr( $content, $at );
		}
		if ( '' === trim( $content ) ) {
			return $markup;
		}
		$at = array() === $sections ? strlen( rtrim( $content ) ) : $sections[ count( $sections ) - 1 ]['end'];
		return substr( $content, 0, $at ) . "\n\n" . $markup . substr( $content, $at );
	}

	/**
	 * Remove a section and the blank lines after it.
	 *
	 * @param string               $content Serialized blocks.
	 * @param array<string, mixed> $section From `sections()`.
	 * @return string The new content.
	 */
	public static function remove( string $content, array $section ): string {
		$length = strlen( $content );
		$end    = $section['end'];
		while ( $end < $length && ctype_space( $content[ $end ] ) ) {
			++$end;
		}
		$start = $section['start'];
		// The last section: take the blank lines before it instead, so none are left dangling.
		if ( $length === $end ) {
			while ( $start > 0 && ctype_space( $content[ $start - 1 ] ) ) {
				--$start;
			}
		}
		return substr( $content, 0, $start ) . substr( $content, $end );
	}
}
