<?php
/**
 * REST for Header Setup's generator. ADR-129.
 *
 * `POST jumpblocks/v1/header-recipe/build` turns a recipe into block markup; `POST .../preview`
 * returns a URL that renders it (ADR-129 §3); `GET
 * jumpblocks/v1/header-recipe/presets` lists the presets as full recipes. Both the editor (tier 1)
 * and Jumpstarter's screens (tiers 2 and 3) call these, so the theme never reaches into the
 * generator's internals.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Rest;

use JumpBlocks\Content\HeaderPreview;
use JumpBlocks\Content\HeaderRecipe;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * The header recipe routes.
 */
final class HeaderRecipeController {

	private const NS = 'jumpblocks/v1';

	/**
	 * Hook up.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'rest_api_init', array( self::class, 'register_routes' ) );
	}

	/**
	 * Register the routes.
	 *
	 * @return void
	 */
	public static function register_routes(): void {
		register_rest_route(
			self::NS,
			'/header-recipe/build',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( self::class, 'build' ),
					'permission_callback' => array( self::class, 'can_build' ),
					'args'                => array(
						'recipe'  => array(
							'type'        => 'object',
							'required'    => true,
							'description' => __( 'A header recipe (docs/schema/header-recipe.md).', 'jumpblocks' ),
						),
						'variant' => array(
							'type'    => 'string',
							'enum'    => HeaderRecipe::VARIANTS,
							'default' => 'default',
						),
					),
				),
			)
		);

		register_rest_route(
			self::NS,
			'/header-recipe/preview',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( self::class, 'preview' ),
					'permission_callback' => array( self::class, 'can_build' ),
					'args'                => array(
						'recipe'  => array(
							'type'        => 'object',
							'required'    => true,
							'description' => __( 'A header recipe (docs/schema/header-recipe.md).', 'jumpblocks' ),
						),
						'variant' => array(
							'type'    => 'string',
							'enum'    => HeaderRecipe::VARIANTS,
							'default' => 'default',
						),
					),
				),
			)
		);

		register_rest_route(
			self::NS,
			'/header-recipe/presets',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( self::class, 'presets' ),
					'permission_callback' => array( self::class, 'can_build' ),
				),
			)
		);
	}

	/**
	 * Anyone who can edit posts can build a header: tier 1 runs in the post editor. The result is
	 * markup returned to them, not saved; saving it is the caller's own permission check.
	 *
	 * @return boolean
	 */
	public static function can_build(): bool {
		return current_user_can( 'edit_posts' );
	}

	/**
	 * Build.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|\WP_Error
	 */
	public static function build( WP_REST_Request $request ) {
		$result = HeaderRecipe::build( (array) $request->get_param( 'recipe' ), (string) $request->get_param( 'variant' ) );

		return is_wp_error( $result ) ? $result : new WP_REST_Response( $result );
	}

	/**
	 * A preview URL for a recipe (ADR-129 §3). The recipe is checked now, so a bad one is refused
	 * here with its key named rather than as a broken frame.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|\WP_Error
	 */
	public static function preview( WP_REST_Request $request ) {
		$recipe  = (array) $request->get_param( 'recipe' );
		$variant = (string) $request->get_param( 'variant' );
		$checked = HeaderRecipe::normalize( $recipe );
		if ( is_wp_error( $checked ) ) {
			return $checked;
		}

		return new WP_REST_Response( HeaderPreview::store( $recipe, $variant ) );
	}

	/**
	 * The presets, each as a full recipe, in the wizard's order.
	 *
	 * @return WP_REST_Response
	 */
	public static function presets(): WP_REST_Response {
		$data = HeaderRecipe::data();
		$out  = array();

		foreach ( (array) ( $data['order'] ?? array() ) as $id ) {
			$preset = $data['presets'][ $id ] ?? null;
			$recipe = HeaderRecipe::preset( (string) $id );
			if ( is_array( $preset ) && null !== $recipe ) {
				$out[] = array(
					'id'          => $id,
					'name'        => $preset['name'],
					'description' => $preset['description'],
					'recipe'      => $recipe,
				);
			}
		}

		return new WP_REST_Response(
			array(
				'defaults' => HeaderRecipe::defaults(),
				'presets'  => $out,
			)
		);
	}
}
