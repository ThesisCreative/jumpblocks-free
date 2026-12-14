<?php
/**
 * The in-site Kadence scan: how this site's Kadence content would switch, block by block. ADR-137.
 *
 * Read-only and no AI. For every Kadence block in the site's pages, posts, synced patterns, templates and
 * template parts, it decides whether the block converts **by rules alone** (every attribute it sets is
 * handled or carried by a rule), **needs AI** (an attribute whose meaning a rule cannot read, such as a
 * class someone added), or **needs a person** (something JumpBlocks has no target for). The buckets come
 * from the switcher's coverage map (`docs/switcher/kadence-map.json`, ADR-117), copied into
 * `kadence-buckets.json` by `tools/switcher/build-scan-buckets.mjs`.
 *
 * It is `tools/kadence-scan.mjs` rule for rule, and `tools/verify-kadence-scan.php` holds the two to the same
 * answer on real content. The free URL scan on jumpstarterlabs.com estimates the same three numbers from public
 * pages; this one reads the stored markup, so it is exact.
 *
 * Reports counts, block names and attribute names. No content leaves the site.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Switcher;

use JumpBlocks\Schema\Validator;

defined( 'ABSPATH' ) || exit;

/**
 * Scans stored content against the coverage map.
 */
final class KadenceScan {

	/**
	 * Post types scanned.
	 */
	public const TYPES = array( 'page', 'post', 'wp_block', 'wp_template', 'wp_template_part' );

	/**
	 * Classes Kadence writes itself, which carry nothing a switch needs: palette classes stamped beside a
	 * color it also stores, and its legacy `inner-column-<n>`. A className made only of these is by rule.
	 */
	private const GENERATED_CLASS = '/^(has-theme-palette-?\d+(-background)?-color|has-(text|background|link)-color|has-background|inner-column-\d+)$/';

	/**
	 * The bucket map.
	 *
	 * @var array<string, array<string, string>>|null
	 */
	private static ?array $buckets = null;

	/**
	 * Scan the site.
	 *
	 * @param array<int, string> $statuses Post statuses to include.
	 * @return array<string, mixed> The report.
	 */
	public static function site( array $statuses = array( 'publish' ) ): array {
		$ids   = get_posts(
			array(
				'post_type'      => self::TYPES,
				'post_status'    => $statuses,
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'orderby'        => 'ID',
				'order'          => 'ASC',
			)
		);
		$items = array();
		foreach ( $ids as $id ) {
			$items[] = array(
				'id'      => (int) $id,
				'type'    => (string) get_post_type( $id ),
				'status'  => (string) get_post_status( $id ),
				'slug'    => (string) get_post_field( 'post_name', $id ),
				'title'   => (string) get_the_title( $id ),
				'content' => (string) get_post_field( 'post_content', $id, 'raw' ),
			);
		}
		return self::items( $items );
	}

	/**
	 * Scan a list of items.
	 *
	 * @param array<int, array<string, mixed>> $items Each with id, type, status, slug, content (and title).
	 * @return array<string, mixed> The report: totals, per item, per type, reasons, unmapped.
	 */
	public static function items( array $items ): array {
		$report = array(
			'outcome'       => array(
				'rules' => 0,
				'ai'    => 0,
				'gap'   => 0,
			),
			'byType'        => array(),
			'reasons'       => array(
				'ai'  => array(),
				'gap' => array(),
			),
			'unmapped'      => array(),
			'unknownBlocks' => array(),
			'items'         => array(),
		);
		foreach ( $items as $item ) {
			$tally = array(
				'kadence' => 0,
				'rules'   => 0,
				'ai'      => 0,
				'gap'     => 0,
			);
			$tree  = Validator::parse( (string) ( $item['content'] ?? '' ) );
			foreach ( $tree['blocks'] as $block ) {
				self::visit( $block, $tally, $report );
			}
			if ( $tally['kadence'] > 0 ) {
				$report['items'][] = array(
					'id'     => $item['id'] ?? null,
					'type'   => $item['type'] ?? null,
					'status' => $item['status'] ?? null,
					'slug'   => $item['slug'] ?? null,
					'title'  => $item['title'] ?? null,
				) + $tally;
			}
		}
		$total            = array_sum( $report['outcome'] );
		$report['blocks'] = $total;
		$report['share']  = array_map( static fn( int $n ): float => $total ? round( 100 * $n / $total, 1 ) : 0.0, $report['outcome'] );
		foreach ( array( 'ai', 'gap' ) as $bucket ) {
			arsort( $report['reasons'][ $bucket ] );
		}
		arsort( $report['unmapped'] );
		return $report;
	}

	/**
	 * One block and its children.
	 *
	 * @param array<string, mixed> $block  From `Validator::parse()`.
	 * @param array<string, int>   $tally  The item's counts.
	 * @param array<string, mixed> $report The report so far.
	 * @return void
	 */
	private static function visit( array $block, array &$tally, array &$report ): void {
		$name = (string) $block['name'];
		if ( str_starts_with( $name, 'kadence/' ) ) {
			$spec  = self::buckets()[ $name ] ?? null;
			$worst = 'rules';
			if ( null === $spec ) {
				$report['unknownBlocks'][ $name ] = ( $report['unknownBlocks'][ $name ] ?? 0 ) + 1;
				$worst                            = 'gap';
			} else {
				foreach ( get_object_vars( $block['attrs'] ) as $attr => $value ) {
					$attr = (string) $attr;
					if ( ! self::is_set( $value ) ) {
						continue;
					}
					$bucket = self::bucket( $spec, $attr );
					if ( null === $bucket ) {
						$key                        = $name . '.' . $attr;
						$report['unmapped'][ $key ] = ( $report['unmapped'][ $key ] ?? 0 ) + 1;
						$worst                      = 'gap';
						continue;
					}
					if ( 'className' === $attr && self::generated_only( $value ) ) {
						$bucket = 'rules';
					}
					if ( 'gap' === $bucket || 'ai' === $bucket ) {
						$key                                  = substr( $name, 8 ) . '.' . $attr;
						$report['reasons'][ $bucket ][ $key ] = ( $report['reasons'][ $bucket ][ $key ] ?? 0 ) + 1;
					}
					if ( 'gap' === $bucket ) {
						$worst = 'gap';
					} elseif ( 'ai' === $bucket && 'rules' === $worst ) {
						$worst = 'ai';
					}
				}
			}
			++$report['outcome'][ $worst ];
			$report['byType'][ $name ] ??= array(
				'rules' => 0,
				'ai'    => 0,
				'gap'   => 0,
			);
			++$report['byType'][ $name ][ $worst ];
			++$tally['kadence'];
			++$tally[ $worst ];
		}
		foreach ( $block['children'] as $child ) {
			self::visit( $child, $tally, $report );
		}
	}

	/**
	 * An attribute's bucket: its exact entry, else the longest `prefix*` entry. Null when unmapped.
	 *
	 * @param array<string, string> $spec The block's attributes.
	 * @param string                $attr Attribute.
	 * @return string|null rules, ai or gap.
	 */
	private static function bucket( array $spec, string $attr ): ?string {
		$raw = $spec[ $attr ] ?? null;
		if ( null === $raw ) {
			$best = '';
			foreach ( $spec as $key => $value ) {
				if ( str_ends_with( $key, '*' ) && str_starts_with( $attr, substr( $key, 0, -1 ) ) && strlen( $key ) > strlen( $best ) ) {
					$best = $key;
					$raw  = $value;
				}
			}
		}
		if ( null === $raw || '' === $raw ) {
			return null;
		}
		// The map's own words: handled and rule are both "by rules" here.
		return match ( $raw ) {
			'handled', 'rule' => 'rules',
			default => $raw,
		};
	}

	/**
	 * Kadence counts an attribute as used when it is set and not empty (the corpus's rule).
	 *
	 * @param mixed $value Value.
	 * @return boolean Set.
	 */
	private static function is_set( mixed $value ): bool {
		if ( null === $value || '' === $value || ( is_array( $value ) && array() === $value ) ) {
			return false;
		}
		return ! ( $value instanceof \stdClass && array() === get_object_vars( $value ) );
	}

	/**
	 * A class list made only of classes Kadence writes itself.
	 *
	 * @param mixed $value The className value.
	 * @return boolean Only generated classes.
	 */
	private static function generated_only( mixed $value ): bool {
		if ( ! is_string( $value ) || '' === trim( $value ) ) {
			return false;
		}
		foreach ( preg_split( '/\s+/', trim( $value ) ) as $class ) {
			if ( ! preg_match( self::GENERATED_CLASS, $class ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * The bucket map, read once.
	 *
	 * @return array<string, array<string, string>> Block => attribute => bucket.
	 */
	private static function buckets(): array {
		if ( null === self::$buckets ) {
			$data          = json_decode( (string) file_get_contents( __DIR__ . '/kadence-buckets.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a file in the plugin.
			self::$buckets = is_array( $data['blocks'] ?? null ) ? $data['blocks'] : array();
		}
		return self::$buckets;
	}
}
