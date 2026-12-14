<?php
/**
 * One "Social profiles" synced pattern, shared by Header Setup and the footer layouts.
 *
 * WordPress has no site-wide store for social profile links: core's Social Icons block keeps each
 * URL inside the block. A **synced pattern** (a `wp_block` post) is core's way to have one copy used
 * in many places, so the header's icons and the footer's are the same block, and filling in a URL
 * once fills it in everywhere (Michael, 2026-11-23). Nothing of ours stores the URLs, so there is no
 * new setting and nothing to migrate; the pattern is ordinary content the site owns.
 *
 * Core's Social Icons block, not our own icons: it has the brand marks our icon library lacks, sits
 * in one compact row, and leaves a link off the page until it has a URL.
 *
 * Found by a marker in post meta rather than by title, so renaming the pattern does not orphan it.
 * Created only by an action: Header Setup, JumpBlocks › Footer, or the Get Started card. Never by
 * merely loading a page, admin or front end.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Content;

defined( 'ABSPATH' ) || exit;

/**
 * The shared social profiles pattern.
 */
final class SocialProfiles {

	/**
	 * Post meta marking the pattern as this one.
	 *
	 * @var string
	 */
	public const META = '_jumpblocks_social_profiles';

	/**
	 * The services offered to start with; each stays off the page until it has a URL.
	 *
	 * @var string[]
	 */
	private const SERVICES = array( 'facebook', 'instagram', 'linkedin', 'youtube' );

	/**
	 * The pattern's content: core Social Icons, logos only, no URLs yet.
	 *
	 * @return string Block markup.
	 */
	public static function markup(): string {
		$links = '';
		foreach ( self::SERVICES as $service ) {
			$links .= '<!-- wp:social-link {"service":"' . $service . '"} /-->';
		}

		return '<!-- wp:social-links {"className":"is-style-logos-only","layout":{"type":"flex"}} --><ul class="wp-block-social-links is-style-logos-only">' . $links . '</ul><!-- /wp:social-links -->';
	}

	/**
	 * The pattern's post ID, creating it when asked to and allowed to.
	 *
	 * @param boolean $create Create it when it does not exist yet.
	 * @return integer|null The ID, or null when there is none.
	 */
	public static function id( bool $create = false ): ?int {
		$found = get_posts(
			array(
				'post_type'      => 'wp_block',
				'post_status'    => array( 'publish', 'draft', 'private' ),
				'meta_key'       => self::META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- One lookup, on editor requests only.
				'posts_per_page' => 1,
				'fields'         => 'ids',
				'no_found_rows'  => true,
			)
		);
		if ( array() !== $found ) {
			return (int) $found[0];
		}

		if ( ! $create || ! current_user_can( 'publish_posts' ) ) {
			return null;
		}

		$id = wp_insert_post(
			array(
				'post_type'    => 'wp_block',
				'post_status'  => 'publish',
				'post_title'   => __( 'Social profiles', 'jumpblocks' ),
				'post_content' => self::markup(),
				'meta_input'   => array( self::META => 1 ),
			),
			true
		);

		return is_wp_error( $id ) ? null : (int) $id;
	}

	/**
	 * The pattern, placed: a reference to it in a flex group that sets which side it sits on. The
	 * group is there because a synced pattern has one layout and its uses do not (the header's top
	 * row puts the icons on the right, its drawer on the left, a footer in the middle).
	 *
	 * Falls back to the icons inline, unsynced, when there is no pattern and none can be made (a
	 * request with no editor, such as a gate run from the command line).
	 *
	 * @param string  $justify One of left, center or right.
	 * @param boolean $create  Create the pattern if it does not exist yet.
	 * @return string Block markup.
	 */
	public static function placed( string $justify, bool $create ): string {
		$id = self::id( $create );
		if ( null === $id ) {
			return str_replace( '"layout":{"type":"flex"}', '"layout":{"type":"flex","justifyContent":"' . $justify . '"}', self::markup() );
		}

		return '<!-- wp:group {"metadata":{"name":"' . esc_attr__( 'Social profiles', 'jumpblocks' ) . '"},"layout":{"type":"flex","justifyContent":"' . $justify . '"}} --><div class="wp-block-group"><!-- wp:block {"ref":' . $id . '} /--></div><!-- /wp:group -->';
	}
}
