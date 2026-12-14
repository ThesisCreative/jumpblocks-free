<?php
/**
 * The Posts block's query, in one place. ADR-047.
 *
 * ## Why this is a class and not six lines in `render.php`
 *
 * The block has **two** query implementations and no way to share code between them: this one, and
 * the editor's, which asks the REST API through `getEntityRecords`. They must return the same posts
 * in the same order or the canvas lies about what the page will show — Principle 5's failure with a
 * whole section rather than one property.
 *
 * Code cannot be shared across that boundary, so the next best thing is to put every decision in one
 * readable place and pair it with a spec that renders both and compares the ids. The mapping below
 * is the contract; `src/blocks/posts/query.js` is the other half of it and names this file.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Blocks\Posts;

use WP_Query;

/*
 * Direct access, refused.
 *
 * Every other file in the plugin carries this line; three did not, and Plugin Check — the gate
 * wp.org runs on submission — treats a missing guard as an **error**, which blocks a submission
 * rather than annotating it. It caught one of the three; the other two were found by looking for
 * the same shape everywhere, because a one-file fix to a repeated omission is one third of a fix.
 */
defined( 'ABSPATH' ) || exit;

/**
 * Builds and runs the block's query.
 */
final class Query {

	/**
	 * The highest `perPage` a block may ask for.
	 *
	 * A bound rather than a preference. `perPage` is stored content and reaches `WP_Query` directly,
	 * so an unbounded value is a page that hangs on a site with fifty thousand posts. Kadence's
	 * control tops out near this; the number matters less than the existence of a ceiling.
	 */
	private const MAX_PER_PAGE = 100;

	/**
	 * The sorts the control offers, as `orderby` plus `order`.
	 *
	 * Stored as one string because "Newest to Oldest" is one decision to a designer. Splitting it
	 * into two attributes would let content hold `title` + `DESC` — a combination the control cannot
	 * produce and nobody chose.
	 *
	 * @var array<string, array{orderby: string, order: string}>
	 */
	private const SORTS = array(
		'date-desc'  => array(
			'orderby' => 'date',
			'order'   => 'DESC',
		),
		'date-asc'   => array(
			'orderby' => 'date',
			'order'   => 'ASC',
		),
		'title-asc'  => array(
			'orderby' => 'title',
			'order'   => 'ASC',
		),
		'title-desc' => array(
			'orderby' => 'title',
			'order'   => 'DESC',
		),
		'menu-order' => array(
			'orderby' => 'menu_order',
			'order'   => 'ASC',
		),
		'random'     => array(
			'orderby' => 'rand',
			'order'   => 'DESC',
		),
	);

	/**
	 * Post ids already rendered by a Posts block on this request.
	 *
	 * What "Show Unique" excludes. Per-request rather than persisted: it is a fact about *this page*,
	 * and two blocks on one page are the only things that can collide.
	 *
	 * @var array<int, integer>
	 */
	private static array $shown = array();

	/**
	 * Run the block's query.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @return WP_Query
	 */
	public static function run( array $attrs ): WP_Query {
		$query = new WP_Query( self::args( $attrs ) );

		if ( ! empty( $attrs['excludeShown'] ) ) {
			foreach ( $query->posts as $post ) {
				self::$shown[] = (int) ( is_object( $post ) ? $post->ID : $post );
			}
		}

		return $query;
	}

	/**
	 * The `WP_Query` arguments for a set of attributes.
	 *
	 * Public because the REST route the editor uses builds its preview from exactly these — one
	 * mapping, read twice, rather than two mappings that agree until somebody edits one.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @return array<string, mixed>
	 */
	public static function args( array $attrs ): array {
		$sort = self::SORTS[ (string) ( $attrs['orderBy'] ?? 'date-desc' ) ] ?? self::SORTS['date-desc'];

		$args = array(
			'post_type'           => self::post_type( $attrs ),
			'post_status'         => 'publish',
			'posts_per_page'      => self::per_page( $attrs ),
			'offset'              => max( 0, (int) ( $attrs['offset'] ?? 0 ) ),
			'orderby'             => $sort['orderby'],
			'order'               => $sort['order'],
			/*
			 * Sticky posts are **off** unless asked for, and `offset` is why it cannot be left to
			 * core. `ignore_sticky_posts = false` prepends stickies *outside* the normal ordering,
			 * so a block showing "posts 7-12" would silently start with a sticky post from page one.
			 * A grid of six is a design, not a feed.
			 */
			'ignore_sticky_posts' => empty( $attrs['allowSticky'] ),
			// The block renders titles, dates and terms — never post content — so the expensive
			// halves of the query are dead weight.
			'no_found_rows'       => true,
		);

		$terms = array_values( array_filter( array_map( 'intval', (array) ( $attrs['terms'] ?? array() ) ) ) );
		if ( array() !== $terms ) {
			$args['tax_query'] = array(
				array(
					'taxonomy' => (string) ( $attrs['taxonomy'] ?? 'category' ),
					'field'    => 'term_id',
					'terms'    => $terms,
					'operator' => 'exclude' === ( $attrs['termRelation'] ?? 'include' ) ? 'NOT IN' : 'IN',
				),
			);
		}

		if ( ! empty( $attrs['excludeShown'] ) && array() !== self::$shown ) {
			$args['post__not_in'] = self::$shown;
		}

		return $args;
	}

	/**
	 * The post type, checked against what is actually registered and public.
	 *
	 * Stored content outlives the plugin that registered a type, so a block saved against a type that
	 * has since gone away must not query it. Falling back to `post` keeps the block rendering
	 * something rather than fatally or showing nothing with no explanation.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @return string
	 */
	private static function post_type( array $attrs ): string {
		$type   = (string) ( $attrs['postType'] ?? 'post' );
		$object = get_post_type_object( $type );

		return ( $object && $object->public ) ? $type : 'post';
	}

	/**
	 * How many posts, bounded.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @return integer
	 */
	private static function per_page( array $attrs ): int {
		return max( 1, min( self::MAX_PER_PAGE, (int) ( $attrs['perPage'] ?? 6 ) ) );
	}

	/**
	 * Record posts as shown, for a block that runs its own query.
	 *
	 * "Show Unique" is a fact about the page, not about one block type: a list another plugin renders
	 * (JumpBlocks Pro's Loop, ADR-092) has to count, or a Posts block after it repeats its posts.
	 *
	 * @param array<int, int> $ids Post ids.
	 * @return void
	 */
	public static function remember( array $ids ): void {
		foreach ( $ids as $id ) {
			self::$shown[] = (int) $id;
		}
	}

	/**
	 * Forget what has been rendered.
	 *
	 * For tests and for any caller rendering more than one request in one PHP process — a static
	 * that survives between requests would make "Show Unique" exclude posts from a page nobody is
	 * looking at.
	 *
	 * @return void
	 */
	public static function reset(): void {
		self::$shown = array();
	}
}
