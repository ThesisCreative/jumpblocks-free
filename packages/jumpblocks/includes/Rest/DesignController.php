<?php
/**
 * REST access to the design document.
 *
 * Deliberately thin. The editor computes the *resolved* palette itself using the shared schema
 * layer (`@jumpblocks/controls`), so this endpoint only moves stored overrides and labels. That
 * is what makes live preview instant: changing a color re-runs the same `resolvePalette()` the
 * server would run, with no round trip, and the two cannot disagree because they are the same
 * rules asserted against the same fixture.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Rest;

use JumpBlocks\Settings\Design;
use JumpBlocks\Settings\Portable;
use JumpBlocks\Settings\Registry;
use JumpBlocks\Styles\Tokens;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * `jumpblocks/v1/design`.
 */
final class DesignController {

	/**
	 * Namespace.
	 */
	private const NS = 'jumpblocks/v1';

	/**
	 * Register hooks.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'rest_api_init', array( self::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( self::class, 'register_portable_route' ) );
	}

	/**
	 * Register the route.
	 *
	 * @return void
	 */
	public static function register_routes(): void {
		register_rest_route(
			self::NS,
			'/design',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( self::class, 'get_item' ),
					'permission_callback' => array( self::class, 'can_edit' ),
				),
				array(
					'methods'             => 'POST, PATCH',
					'callback'            => array( self::class, 'patch_item' ),
					'permission_callback' => array( self::class, 'can_edit' ),
					'args'                => self::write_args( 'Merges: only the values sent change, and null resets one to its default.' ),
				),
				array(
					'methods'             => 'PUT',
					'callback'            => array( self::class, 'update_item' ),
					'permission_callback' => array( self::class, 'can_edit' ),
					'args'                => self::write_args( 'Replaces what it names: anything left out of a sent section is removed. Use POST or PATCH to change one value.' ),
				),
			)
		);
	}

	/**
	 * The parameters both write methods accept.
	 *
	 * The description states the method's semantics because a program reads it. `OPTIONS` on this
	 * route is where a machine writer learns that PUT replaces, before it finds out.
	 *
	 * @param string $semantics What this method does with a partial body.
	 * @return array<string, array<string, mixed>> Route args.
	 */
	private static function write_args( string $semantics ): array {
		$args = array();

		foreach ( array( 'colors', 'labels', 'links', 'sections' ) as $name ) {
			$args[ $name ] = array(
				'type'        => 'object',
				'required'    => false,
				'description' => $semantics,
			);
		}

		return $args;
	}

	/**
	 * Register the export/import route.
	 *
	 * Separate from `/design` because it replaces the whole document rather than patching a section,
	 * and a destructive operation should not share a URL with an incremental one — a client that got
	 * the shape wrong would otherwise wipe a brand kit while believing it was editing one.
	 *
	 * @return void
	 */
	public static function register_portable_route(): void {
		register_rest_route(
			self::NS,
			'/design/portable',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( self::class, 'export' ),
					'permission_callback' => array( self::class, 'can_edit' ),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( self::class, 'import' ),
					'permission_callback' => array( self::class, 'can_edit' ),
					'args'                => array(
						'document' => array(
							'required' => true,
						),
					),
				),
			)
		);
	}

	/**
	 * The brand kit as a portable document.
	 *
	 * @return WP_REST_Response Document.
	 */
	public static function export(): WP_REST_Response {
		return new WP_REST_Response( Portable::export() );
	}

	/**
	 * Replace the stored document.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Result, or an error when the document is unusable.
	 */
	public static function import( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$result = Portable::import( $request->get_param( 'document' ) );

		if ( null === $result ) {
			return new WP_Error(
				'jumpblocks_bad_document',
				__( 'That does not look like a JumpBlocks design document.', 'jumpblocks' ),
				array( 'status' => 400 )
			);
		}

		return new WP_REST_Response(
			array(
				'imported' => $result['imported'],
				'skipped'  => $result['skipped'],
				'state'    => self::get_item()->get_data(),
			)
		);
	}

	/**
	 * Who may edit the design document.
	 *
	 * `edit_theme_options` rather than `manage_options`: this is design authority, the same
	 * capability core requires for Global Styles. An editor who can restyle the site should not
	 * need the capability that also grants plugin installation.
	 *
	 * @return boolean|WP_Error True when permitted.
	 */
	public static function can_edit(): bool|WP_Error {
		if ( current_user_can( 'edit_theme_options' ) ) {
			return true;
		}

		return new WP_Error(
			'jumpblocks_forbidden',
			__( 'You are not allowed to edit design settings.', 'jumpblocks' ),
			array( 'status' => rest_authorization_required_code() )
		);
	}

	/**
	 * Read.
	 *
	 * @return WP_REST_Response Stored overrides, labels, and the slugs the UI should offer.
	 */
	public static function get_item(): WP_REST_Response {
		$document = Design::get();

		// `colors`, `labels` and `links` are named explicitly because they are this endpoint's
		// shipped contract and the editor already reads them by name. `sections` carries everything
		// registered, including sections that did not exist when this controller was written — which
		// is the point of ADR-022's registry, and why adding widths needs no edit here.
		$sections = array();
		foreach ( Registry::to_json() as $section ) {
			$sections[ $section['id'] ] = $document[ $section['id'] ] ?? array();
		}

		return new WP_REST_Response(
			array(
				'schemaVersion' => $document['schemaVersion'],
				'colors'        => (object) $document['palette']['colors'],
				'labels'        => (object) $document['palette']['labels'],
				'links'         => (object) $document['links'],
				'sections'      => (object) $sections,
				'registry'      => Registry::to_json(),
				// Which keys a `jumpblocks.json` is pinning, so the hub can disable and explain
				// rather than accept an edit that would silently do nothing (ADR-022).
				'governed'      => (object) Portable::governed(),
				'slugs'         => Tokens::color_slugs(),
				'seeds'         => Tokens::PALETTE_SEEDS,
			)
		);
	}

	/**
	 * Write by replacing.
	 *
	 * PUT only. The hub's contract: the UI always holds the complete set, so what it sends is the
	 * whole truth. A parameter that is not sent is left alone, so `colors` alone cannot erase `labels`.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Saved state, read back through the same path as `get_item()`.
	 */
	public static function update_item( WP_REST_Request $request ) {
		/*
		 * An unrecognized key is an error, not a no-op.
		 *
		 * WordPress ignores body params a route did not declare, so `{ "widths": { … } }` — the
		 * shape someone reaches for before reading that sections are nested under `sections` — came
		 * back **200 with nothing written**. A write that reports success and changes nothing is the
		 * worst failure an API can have for a program: there is no exception to catch and no diff to
		 * notice, and the caller proceeds believing the setting took.
		 *
		 * Cost of being strict: a client sending a key we later add would break early rather than
		 * silently. That is the right way round — this endpoint has one caller today and is about to
		 * have programmatic ones.
		 */
		$unknown = self::unknown_parameters( $request );

		if ( null !== $unknown ) {
			return $unknown;
		}

		$conflict = self::conflicting_copies( $request );
		if ( null !== $conflict ) {
			return $conflict;
		}

		return self::apply_update( $request );
	}

	/**
	 * Write by merging: only the values sent change, and null resets one to its default (ADR-095).
	 *
	 * POST and PATCH, so the method most REST clients reach for first cannot erase what it left out.
	 * All or nothing: a value that would not be stored fails
	 * the whole request and names itself, rather than returning 200 with a typo quietly dropped.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error The design document after the write, or what was refused.
	 */
	public static function patch_item( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$unknown = self::unknown_parameters( $request );

		if ( null !== $unknown ) {
			return $unknown;
		}

		$conflict = self::conflicting_copies( $request );
		if ( null !== $conflict ) {
			return $conflict;
		}

		$sections = $request->get_param( 'sections' );
		$sections = is_array( $sections ) ? $sections : array();

		// The named parameters win over `sections`, the same precedence `apply_update()` applies.
		foreach ( array( 'colors', 'labels' ) as $name ) {
			$value = $request->get_param( $name );
			if ( is_array( $value ) ) {
				$sections['palette']          = is_array( $sections['palette'] ?? null ) ? $sections['palette'] : array();
				$sections['palette'][ $name ] = $value;
			}
		}

		$links = $request->get_param( 'links' );
		if ( is_array( $links ) ) {
			$sections['links'] = $links;
		}

		$rejected = Design::patch( $sections );

		if ( array() !== $rejected ) {
			return new WP_Error(
				'jumpblocks_rejected_values',
				sprintf(
					/* translators: %s: comma-separated setting paths, e.g. "palette.colors.primry". */
					__( 'Nothing was saved. These are not valid settings or values: %s.', 'jumpblocks' ),
					implode( ', ', $rejected )
				),
				array(
					'status'   => 400,
					'rejected' => $rejected,
				)
			);
		}

		return self::get_item();
	}

	/**
	 * Refuse a request that carries `colors`, `labels` or `links` twice with different values.
	 *
	 * The design document is returned with each of these in two places — top level (the older
	 * contract) and under `sections` — and the top-level copy used to win silently. A client that
	 * resent the whole document after changing one copy lost the change with a 200 (Jumplabs,
	 * 2026-11-16: `sections.links` overwritten by the stale top-level `links`). Preferring either copy
	 * just moves the silent loss to the other kind of client, so a disagreement is an error.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_Error|null The refusal, or null when the copies agree or only one is sent.
	 */
	private static function conflicting_copies( WP_REST_Request $request ): ?WP_Error {
		$sections = $request->get_param( 'sections' );
		$sections = is_array( $sections ) ? $sections : array();
		$copies   = array(
			'colors' => $sections['palette']['colors'] ?? null,
			'labels' => $sections['palette']['labels'] ?? null,
			'links'  => $sections['links'] ?? null,
		);

		$disagree = array();
		foreach ( $copies as $name => $in_sections ) {
			$top = $request->get_param( $name );
			if ( is_array( $top ) && is_array( $in_sections ) && self::normalized( $top ) !== self::normalized( $in_sections ) ) {
				$disagree[] = $name;
			}
		}

		if ( array() === $disagree ) {
			return null;
		}

		return new WP_Error(
			'jumpblocks_conflicting_copies',
			sprintf(
				/* translators: %s: comma-separated names, e.g. "links". */
				__( 'Nothing was saved. These were sent twice, at the top level and under sections, with different values: %s. Send one, or the same value in both.', 'jumpblocks' ),
				implode( ', ', $disagree )
			),
			array(
				'status'   => 400,
				'conflict' => $disagree,
			)
		);
	}

	/**
	 * A map with its keys sorted at every level, so two copies compare by content, not key order.
	 *
	 * @param array<mixed> $value Map.
	 * @return array<mixed> Normalized map.
	 */
	private static function normalized( array $value ): array {
		ksort( $value );
		foreach ( $value as $key => $item ) {
			if ( is_array( $item ) ) {
				$value[ $key ] = self::normalized( $item );
			}
		}
		return $value;
	}

	/**
	 * An unrecognized key is an error, not a no-op.
	 *
	 * WordPress ignores body params a route did not declare, so `{ "widths": { … } }` — the shape
	 * someone reaches for before reading that sections are nested under `sections` — would come back
	 * **200 with nothing written**. A write that reports success and changes nothing is the worst
	 * failure an API can have for a program: there is no exception to catch and no diff to notice.
	 *
	 * Both body kinds, because `get_body_params()` holds only form posts. Reading that alone left this
	 * check inert for every JSON client, which is all of them (found 2026-11-03, WP 7.1.4 source).
	 *
	 * What `get_item()` returns is accepted and ignored, so a client can read, edit and send the whole
	 * response back. That is the natural way to change a document, and it must not be an error.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_Error|null The error, or null when every key is known.
	 */
	private static function unknown_parameters( WP_REST_Request $request ): ?WP_Error {
		$known   = array( 'colors', 'labels', 'links', 'sections', 'context', '_locale', 'schemaVersion', 'registry', 'governed', 'slugs', 'seeds' );
		$sent    = array_merge( (array) $request->get_body_params(), (array) $request->get_json_params() );
		$unknown = array_values( array_diff( array_keys( $sent ), $known ) );

		if ( array() === $unknown ) {
			return null;
		}

		return new WP_Error(
			'jumpblocks_unknown_parameter',
			sprintf(
				/* translators: 1: comma-separated unknown parameter names, 2: comma-separated accepted names. */
				__( 'Unrecognized parameter(s): %1$s. This endpoint accepts %2$s — a settings section goes inside `sections`, keyed by its id.', 'jumpblocks' ),
				implode( ', ', $unknown ),
				'colors, labels, links, sections'
			),
			array( 'status' => 400 )
		);
	}

	/**
	 * Apply a validated update.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response The design document after the write.
	 */
	private static function apply_update( WP_REST_Request $request ): WP_REST_Response {
		/*
		 * `sections` first, then the named parameters.
		 *
		 * Every registered section is writable through `sections`, including `palette` and `links`.
		 * An earlier version excluded those two, reasoning that the named parameters already owned
		 * them and two spellings could disagree — which was wrong twice over. They cannot disagree,
		 * because both spellings funnel through `Registry::sanitize()`; and the exclusion silently
		 * dropped palette edits from any client that wrote generically, which is exactly what the
		 * registry exists to allow.
		 *
		 * Order is the precedence rule: the named parameters are the older, shipped contract, so they
		 * are applied last and win if a request somehow carries both.
		 */
		/*
		 * **`sections` replaces, it does not merge**, and that is the contract rather than an
		 * oversight: the hub's "Reset all" writes `{}` per section to clear it, and `Portable::import`
		 * writes a document as the whole truth. Both need a section to become exactly what was sent.
		 *
		 * So a write through this method must send the **whole section**. Sending
		 * `{ widths: { content: … } }` without `wide` removes `wide`. To change one value, POST or
		 * PATCH (`patch_item()`).
		 */
		$sections = $request->get_param( 'sections' );
		if ( is_array( $sections ) ) {
			foreach ( $sections as $id => $data ) {
				if ( is_string( $id ) && is_array( $data ) ) {
					Design::save_section( $id, $data );
				}
			}
		}

		$colors = $request->get_param( 'colors' );
		$labels = $request->get_param( 'labels' );
		$links  = $request->get_param( 'links' );

		// Written independently, so a client that only knows about the palette cannot wipe link
		// settings it never sent, and one that only sends colors cannot wipe their names.
		if ( null !== $colors || null !== $labels ) {
			$palette = Design::get()['palette'];

			Design::save_palette(
				is_array( $colors ) ? $colors : $palette['colors'],
				is_array( $labels ) ? $labels : $palette['labels']
			);
		}
		if ( null !== $links ) {
			Design::save_links( is_array( $links ) ? $links : array() );
		}

		Design::flush_cache();

		return self::get_item();
	}
}
