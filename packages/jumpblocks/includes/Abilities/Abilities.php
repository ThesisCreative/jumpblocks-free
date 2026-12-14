<?php
/**
 * JumpBlocks actions as WordPress abilities: ADR-116 (the spike) and ADR-136 (the core set). Off unless enabled.
 *
 * Free JumpBlocks registers the category, the switch and the Kadence scan. The read and write abilities
 * are JumpBlocks Pro's (ADR-149), registered into this category under the same names.
 *
 * Core's Abilities API (WordPress 6.9+, verified against 7.1.4) registers an action with a JSON
 * Schema for its input, a permission check and annotations, and exposes it at
 * `/wp-json/wp-abilities/v1/abilities/{name}/run`: GET for read-only abilities, POST for the rest.
 * Any agent that can call REST with an application password can use these. No plugin is required.
 * The MCP Adapter, if a site owner installs it, sees them too (`meta.mcp.public`); JumpBlocks
 * never checks for it.
 *
 * Every write (all in JumpBlocks Pro) goes through `Schema\Validator` first and is refused on any error, which is the point:
 * an agent that writes raw markup to `/wp/v2/pages` saves a misspelled attribute without a word.
 *
 * **On by default since 1.0, as a beta** (ADR-151). `define( 'JUMPBLOCKS_ABILITIES', false )` or the
 * `jumpblocks_abilities` filter turns them off.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Abilities;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the abilities.
 */
final class Abilities {

	public const CATEGORY = 'jumpblocks';

	/**
	 * Hook in, when core has the API and the flag is on.
	 *
	 * @return void
	 */
	public static function init(): void {
		// The AI tools card on JumpBlocks → Settings shows the off state too, so it is hooked first. After the License card.
		add_action( 'admin_init', array( self::class, 'register_card' ), 6 );
		if ( ! function_exists( 'wp_register_ability' ) || ! self::enabled() ) {
			return;
		}
		add_action( 'wp_abilities_api_categories_init', array( self::class, 'register_category' ) );
		add_action( 'wp_abilities_api_init', array( self::class, 'register' ) );
	}

	/**
	 * Whether the abilities are on.
	 *
	 * @return boolean On.
	 */
	public static function enabled(): bool {
		/**
		 * Filters whether JumpBlocks registers its abilities. On since 1.0, as a beta (ADR-151).
		 *
		 * @param bool $enabled Default: on, unless the `JUMPBLOCKS_ABILITIES` constant is false.
		 */
		return (bool) apply_filters( 'jumpblocks_abilities', ! defined( 'JUMPBLOCKS_ABILITIES' ) || JUMPBLOCKS_ABILITIES );
	}

	/**
	 * The AI tools card on JumpBlocks → Settings: read-only, it says what a connected AI can use and how to connect.
	 *
	 * @return void
	 */
	public static function register_card(): void {
		add_settings_section(
			'jumpblocks_ai_tools',
			__( 'AI tools (Beta)', 'jumpblocks' ),
			array( self::class, 'card' ),
			\JumpBlocks\Media\SvgUploads::PAGE
		);
	}

	/**
	 * The card.
	 *
	 * @return void
	 */
	public static function card(): void {
		if ( ! function_exists( 'wp_get_abilities' ) || ! self::enabled() ) {
			printf(
				'<p>%s</p>',
				esc_html__( 'Turned off on this site, by the JUMPBLOCKS_ABILITIES constant in wp-config.php or a filter.', 'jumpblocks' )
			);
			return;
		}

		$labels = array();
		foreach ( wp_get_abilities() as $ability ) {
			if ( in_array( $ability->get_category(), array( self::CATEGORY, 'jumpstarter' ), true ) ) {
				$labels[] = $ability->get_label();
			}
		}

		printf(
			'<p>%s</p>',
			esc_html(
				sprintf(
					/* translators: %d: number of tools. */
					_n(
						'An AI agent you connect can use %d tool on this site, through WordPress’s REST API and your own AI account. JumpBlocks has no AI built in and stores no AI key.',
						'An AI agent you connect can use %d tools on this site, through WordPress’s REST API and your own AI account. JumpBlocks has no AI built in and stores no AI key.',
						count( $labels ),
						'jumpblocks'
					),
					count( $labels )
				)
			)
		);
		if ( $labels ) {
			/* translators: %d: number of tools. */
			printf( '<details><summary>%s</summary><ul class="ul-disc">', esc_html( sprintf( _n( 'See the %d tool', 'See the %d tools', count( $labels ), 'jumpblocks' ), count( $labels ) ) ) );
			foreach ( $labels as $label ) {
				printf( '<li>%s</li>', esc_html( $label ) );
			}
			echo '</ul></details>';
		}
		// Pro registers its tools only with an active license (ADR-149, ADR-152).
		if ( count( $labels ) <= 1 ) {
			printf(
				'<p>%s</p>',
				esc_html(
					defined( 'JUMPBLOCKS_PRO_VERSION' )
						? __( 'Reading the design and pages and writing content need an active Pro license.', 'jumpblocks' )
						: __( 'Reading the design and pages and writing content need JumpBlocks Pro.', 'jumpblocks' )
				)
			);
		}
		printf(
			'<p><a href="%1$s">%2$s</a> · <a href="%3$s" target="_blank" rel="noopener">%4$s</a></p>',
			esc_url( admin_url( 'profile.php#application-passwords-section' ) ),
			esc_html__( 'Create an application password', 'jumpblocks' ),
			// The docs page is docs/reference/connect-your-ai.md, published on jumpstarterlabs.com.
			esc_url( 'https://jumpstarterlabs.com/docs/connect-your-ai/' ),
			esc_html__( 'Connect your AI (guide)', 'jumpblocks' )
		);
	}

	/**
	 * The category.
	 *
	 * @return void
	 */
	public static function register_category(): void {
		wp_register_ability_category(
			self::CATEGORY,
			array(
				'label'       => __( 'JumpBlocks (Beta)', 'jumpblocks' ),
				'description' => __( 'Scan a site\'s Kadence content. With JumpBlocks Pro: read the JumpBlocks schema and design, and write validated JumpBlocks content.', 'jumpblocks' ),
			)
		);
	}

	/**
	 * An ability's label, marked as a beta (ADR-151). JumpBlocks Pro uses it too.
	 *
	 * @param string $label Label.
	 * @return string Label.
	 */
	public static function beta( string $label ): string {
		/* translators: %s: an ability's name. */
		return sprintf( __( '%s (Beta)', 'jumpblocks' ), $label );
	}

	/**
	 * Shared meta: in REST, offered to any agent, with annotations. JumpBlocks Pro uses it too.
	 *
	 * @param boolean $read_only   Changes nothing.
	 * @param boolean $destructive May replace or remove existing data.
	 * @param boolean $idempotent  Repeating it changes nothing more.
	 * @return array<string, mixed> Meta.
	 */
	public static function meta( bool $read_only, bool $destructive, bool $idempotent ): array {
		return array(
			'beta'         => true,
			'public'       => true,
			'show_in_rest' => true,
			'mcp'          => array( 'public' => true ),
			'annotations'  => array(
				'readonly'    => $read_only,
				'destructive' => $destructive,
				'idempotent'  => $idempotent,
			),
		);
	}

	/**
	 * The abilities free JumpBlocks registers: the Kadence scan only (ADR-137). JumpBlocks Pro registers the
	 * read and write abilities in this same category (ADR-149), with the same names they had before.
	 *
	 * @return void
	 */
	public static function register(): void {
		wp_register_ability(
			'jumpblocks/scan-kadence',
			array(
				'label'               => self::beta( __( 'Scan the site\'s Kadence content', 'jumpblocks' ) ),
				'description'         => __( 'Reads every Kadence block in the site\'s pages, posts, synced patterns, templates and template parts and reports how it would switch to JumpBlocks: by rules alone, needing AI, or needing a person, with the reasons by block and attribute, per page and in total. Read-only and exact; no AI. Published content only unless include_drafts is set.', 'jumpblocks' ),
				'category'            => self::CATEGORY,
				'input_schema'        => array(
					'type'                 => 'object',
					'additionalProperties' => false,
					'properties'           => array(
						'include_drafts' => array(
							'type'    => 'boolean',
							'default' => false,
						),
					),
					// Nothing required, so it can be called with no input at all: core applies this default first.
					'default'              => array(),
				),
				'output_schema'       => array( 'type' => 'object' ),
				'execute_callback'    => array( self::class, 'scan_kadence' ),
				'permission_callback' => static fn(): bool => current_user_can( 'edit_others_pages' ),
				'meta'                => self::meta( true, false, true ),
			)
		);
	}

	/**
	 * The in-site Kadence scan (ADR-137).
	 *
	 * @param mixed $input Input.
	 * @return array<string, mixed> The report.
	 */
	public static function scan_kadence( mixed $input = null ): array {
		$drafts = is_array( $input ) && ! empty( $input['include_drafts'] );
		return \JumpBlocks\Switcher\KadenceScan::site( $drafts ? array( 'publish', 'draft', 'pending', 'private', 'future' ) : array( 'publish' ) );
	}
}
