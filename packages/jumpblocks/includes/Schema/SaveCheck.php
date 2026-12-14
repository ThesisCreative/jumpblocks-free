<?php
/**
 * Tell a REST writer what is wrong with the JumpBlocks markup it just saved (ADR-114 step 1.4).
 *
 * WordPress saves block markup over REST without checking attributes: a misspelled setting saves, does
 * nothing, and the writer is never told. After any REST save that sent `content` (posts, pages, templates,
 * template parts, synced patterns, menus), this runs the validator (ADR-115) over what was stored and adds
 * its findings to the response: `jumpblocks_findings` in the body and an `X-JumpBlocks-Findings` header.
 *
 * **A warning only.** The save has already happened and is not changed or refused; the abilities
 * (ADR-136) are the path that refuses. Saves whose content holds no JumpBlocks block are left alone, and
 * a clean save adds nothing.
 *
 * `rest_post_dispatch` rather than `rest_prepare_{type}`, because core's templates controller has no
 * prepare filter (WordPress 7.1.5). Both controllers return the stored content as `content.raw` in the edit
 * context a save responds in.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Schema;

use WP_REST_Request;
use WP_REST_Response;

defined( 'ABSPATH' ) || exit;

/**
 * Validates REST-saved content and reports, never blocks.
 */
final class SaveCheck {

	/**
	 * The response header.
	 */
	public const HEADER = 'X-JumpBlocks-Findings';

	/**
	 * Hook up.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_filter( 'rest_post_dispatch', array( self::class, 'check' ), 10, 3 );
	}

	/**
	 * Add findings to a save's response.
	 *
	 * @param mixed           $result  The response.
	 * @param mixed           $server  The server.
	 * @param WP_REST_Request $request The request.
	 * @return mixed The response, with findings when there are any.
	 */
	public static function check( mixed $result, mixed $server, WP_REST_Request $request ): mixed {
		unset( $server );
		if ( ! $result instanceof WP_REST_Response || $result->is_error() ) {
			return $result;
		}
		if ( ! in_array( $request->get_method(), array( 'POST', 'PUT', 'PATCH' ), true ) || null === $request->get_param( 'content' ) ) {
			return $result;
		}
		$data = $result->get_data();
		$raw  = is_array( $data ) ? ( $data['content']['raw'] ?? null ) : null;
		if ( ! is_string( $raw ) || ! str_contains( $raw, '<!-- wp:jumpblocks/' ) ) {
			return $result;
		}
		$context  = 'wp_navigation' === ( $data['type'] ?? null ) ? array( 'jumpblocks/navigation' ) : array();
		$findings = Validator::check( $raw, Manifest::build(), $context );
		if ( array() === $findings ) {
			return $result;
		}
		$errors                      = count( array_filter( $findings, static fn( array $f ): bool => 'error' === $f['severity'] ) );
		$data['jumpblocks_findings'] = $findings;
		$result->set_data( $data );
		$result->header( self::HEADER, sprintf( 'errors=%d; warnings=%d', $errors, count( $findings ) - $errors ) );
		return $result;
	}
}
