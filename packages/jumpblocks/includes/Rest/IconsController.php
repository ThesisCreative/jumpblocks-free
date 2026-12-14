<?php
/**
 * `POST jumpblocks/v1/icons/check` — run an SVG through the icon sanitizer. ADR-097.
 *
 * The hub's icon upload sends the file here before it touches the design document, so a refused
 * file comes back with its reasons ("the element <script>") rather than as a save that silently
 * dropped it. Nothing is stored: this answers "what would this icon be", and the document's own
 * sanitizer runs again when the record is saved.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Rest;

use JumpBlocks\Icons\Sanitizer;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * `jumpblocks/v1/icons/check`.
 */
final class IconsController {

	/**
	 * Namespace, matching the design route.
	 */
	private const NS = 'jumpblocks/v1';

	/**
	 * Register the routes.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'rest_api_init', array( self::class, 'register_routes' ) );
	}

	/**
	 * @return void
	 */
	public static function register_routes(): void {
		register_rest_route(
			self::NS,
			'/icons/check',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( self::class, 'check' ),
					// Same capability as the design document the icon is headed for.
					'permission_callback' => array( DesignController::class, 'can_edit' ),
					'args'                => array(
						'svg'   => array(
							'type'        => 'string',
							'required'    => true,
							'description' => __( 'The SVG file contents.', 'jumpblocks' ),
						),
						'color' => array(
							'type'        => 'boolean',
							'default'     => true,
							'description' => __( 'Rewrite fills and strokes to the text color.', 'jumpblocks' ),
						),
					),
				),
			)
		);
	}

	/**
	 * Check one SVG.
	 *
	 * A refusal is a 200 with `ok: false`, not an error status: the request was fine, the file was
	 * not, and the hub shows the reasons inline.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response `{ ok, viewBox, body }` or `{ ok, refused }`.
	 */
	public static function check( WP_REST_Request $request ): WP_REST_Response {
		return new WP_REST_Response(
			Sanitizer::clean( (string) $request->get_param( 'svg' ), (bool) $request->get_param( 'color' ) )
		);
	}
}
