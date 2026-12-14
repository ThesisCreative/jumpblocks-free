<?php
/**
 * The font catalog and installing from it. ADR-045.
 *
 * ## Why we have a route at all when core has three
 *
 * Core's font routes exist and work, and this deliberately does not replace them — a family
 * installed through the Site Editor shows up here and vice versa, because both write core's post
 * types. What core has no route for is the thing a picker needs: *the catalog, trimmed*, and
 * *install this one*.
 *
 * Core's own install flow expects the browser to fetch the file from Google and upload the bytes
 * back. That is the Site Editor's shape. Ours downloads server-side, so the request happens once,
 * on the server, whether or not anybody's browser can reach `fonts.gstatic.com` — and a designer
 * picking a font from a dropdown never learns that a download happened.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Rest;

use JumpBlocks\Fonts\Library;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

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
 * `jumpblocks/v1/fonts`.
 */
final class FontsController {

	/**
	 * Namespace, matching the design route so a client learns one prefix.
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
			'/fonts',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( self::class, 'get_items' ),
					'permission_callback' => array( DesignController::class, 'can_edit' ),
				),
			)
		);

		register_rest_route(
			self::NS,
			'/fonts/install',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( self::class, 'install' ),
					'permission_callback' => array( DesignController::class, 'can_edit' ),
					'args'                => array(
						'slug' => array(
							'type'     => 'string',
							'required' => true,
						),
					),
				),
			)
		);
	}

	/**
	 * The catalog and what is already installed.
	 *
	 * Both in one response, because a picker needs to draw them together — an installed font is not
	 * a different kind of thing from an available one, it is the same font with the download already
	 * done, and two requests to say so would be two chances to disagree.
	 *
	 * @return WP_REST_Response
	 */
	public static function get_items(): WP_REST_Response {
		$installed = Library::installed();

		return new WP_REST_Response(
			array(
				'catalog'   => Library::catalog(),
				'installed' => array_map(
					static fn( array $family ): array => array(
						'name'    => $family['name'],
						'stack'   => $family['stack'],
						// The weights its upright faces cover, for the settings UI's weight menu
						// (grammar §6: "the weights the chosen font has"). A variable face reports
						// its range as "100 900".
						'weights' => array_values(
							array_unique(
								array_map(
									static fn( array $face ): string => (string) ( $face['fontWeight'] ?? '400' ),
									array_filter(
										$family['faces'] ?? array(),
										static fn( array $face ): bool => 'italic' !== ( $face['fontStyle'] ?? 'normal' )
									)
								)
							)
						),
					),
					$installed
				),
			)
		);
	}

	/**
	 * Install one family.
	 *
	 * Returns the resolved stack rather than a bare success, so the caller can render the choice
	 * immediately instead of refetching the list to learn what it just asked for.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function install( WP_REST_Request $request ) {
		$slug = sanitize_title( (string) $request->get_param( 'slug' ) );

		$result  = Library::install( $slug );
		$missing = array();
		if ( is_wp_error( $result ) && 'jumpblocks_font_partial' === $result->get_error_code() ) {
			// Usable: the picker selects it. The gap is reported rather than failing the pick.
			$missing = (array) ( $result->get_error_data()['missing'] ?? array() );
			$result  = true;
		}
		if ( is_wp_error( $result ) ) {
			// 502 rather than 500: the failure is almost always the download, which is somebody
			// else's server being unreachable rather than this one being broken.
			$result->add_data( array( 'status' => 502 ) );

			return $result;
		}

		return new WP_REST_Response(
			array(
				'slug'    => $slug,
				'stack'   => Library::stack( $slug ),
				'missing' => $missing,
			)
		);
	}
}
