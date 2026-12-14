<?php
/**
 * Header Setup's preview: the site renders the header it would build. ADR-129 §3.
 *
 * Not a drawing of the header. A front-end request renders the generated markup with the site's
 * real styles and the real JumpBlocks runtime, so Auto Detect folds at exactly the width it will on
 * the page, and a theme that styles links or buttons shows here as it will there.
 *
 * ## How a preview is asked for
 *
 * The wizard POSTs a recipe to `jumpblocks/v1/header-recipe/preview` and gets back a URL. The
 * recipe is kept for an hour under a key belonging to that user, never put in the URL: a recipe in
 * a query string is a recipe in every server log and in the browser history. The URL carries the
 * key and a nonce, and the request has to come from the same logged-in user who can edit posts.
 *
 * ## What the page is
 *
 * Not the theme's template. The header (and its top row) on a stand-in page body: a greyed hero
 * and a few lines, so the menu panel and the scrim have something to sit over. The theme's styles
 * load through `wp_head()` as on any page; the template does not, because a second header from the
 * template would be the one thing the preview must not show.
 *
 * ## Real words, and the report
 *
 * The header shows its real words, logo and site title (SPEC.md, 2 Dec 2026: "real text, no grey
 * bars"; they used to be bars of their own color). `preview.js` reports where every named block
 * went (top bar, menu panel, hidden) to the wizard around it, and takes its commands (open the
 * panel, flash what moved). The names are the generator's `metadata.name`, written onto each
 * block's element as `data-jb-hs` here and only here.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Content;

defined( 'ABSPATH' ) || exit;

/**
 * Renders a header preview for Header Setup.
 */
final class HeaderPreview {

	/**
	 * Query argument carrying the preview key.
	 */
	public const ARG = 'jb_header_preview';

	/**
	 * Nonce action.
	 */
	public const NONCE = 'jb_header_preview';

	/**
	 * How long a stored recipe is kept.
	 */
	private const TTL = HOUR_IN_SECONDS;

	/**
	 * Hook up.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'template_redirect', array( self::class, 'maybe_render' ), 0 );
	}

	/**
	 * Keep a recipe for the current user and return the URL that previews it.
	 *
	 * @param array<string, mixed> $recipe  The recipe; validated when rendered.
	 * @param string               $variant The variant.
	 * @return array{key: string, url: string}
	 */
	public static function store( array $recipe, string $variant ): array {
		$user = get_current_user_id();
		$key  = substr( md5( (string) wp_json_encode( array( $recipe, $variant, $user ) ) ), 0, 12 );

		set_transient(
			self::transient( $user, $key ),
			array(
				'recipe'  => $recipe,
				'variant' => $variant,
			),
			self::TTL
		);

		return array(
			'key' => $key,
			'url' => add_query_arg(
				array(
					self::ARG  => $key,
					'_wpnonce' => wp_create_nonce( self::NONCE ),
				),
				home_url( '/' )
			),
		);
	}

	/**
	 * Render the preview, when this request is one.
	 *
	 * @return void
	 */
	public static function maybe_render(): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Checked below, before anything is read.
		if ( ! isset( $_GET[ self::ARG ] ) ) {
			return;
		}

		if ( ! current_user_can( 'edit_posts' ) || ! check_ajax_referer( self::NONCE, '_wpnonce', false ) ) {
			wp_die( esc_html__( 'This header preview has expired. Reload the page that showed it.', 'jumpblocks' ), '', array( 'response' => 403 ) );
		}

		$key    = sanitize_key( wp_unslash( $_GET[ self::ARG ] ) );
		$stored = get_transient( self::transient( get_current_user_id(), $key ) );
		if ( ! is_array( $stored ) ) {
			wp_die( esc_html__( 'This header preview has expired. Reload the page that showed it.', 'jumpblocks' ), '', array( 'response' => 404 ) );
		}

		// A page load, so it must not create the Social profiles pattern.
		$built = HeaderRecipe::build( (array) $stored['recipe'], (string) $stored['variant'], '', false );
		if ( is_wp_error( $built ) ) {
			wp_die( esc_html( $built->get_error_message() ), '', array( 'response' => 400 ) );
		}

		self::render( $built['markup'] );
		exit;
	}

	/**
	 * Print the preview document.
	 *
	 * The header is rendered before `wp_head()`, so the styles its blocks enqueue as they render are
	 * printed with the rest, the same order a block theme's template gives.
	 *
	 * @param string $markup The generated block markup.
	 * @return void
	 */
	private static function render( string $markup ): void {
		/*
		 * Off for this request. `show_admin_bar()` sets the cached answer: a filter added here comes after
		 * core has asked, so the bar's 32px bump still printed, a gap above the header (SPEC.md).
		 */
		show_admin_bar( false );
		nocache_headers();

		add_filter( 'render_block', array( self::class, 'name_hook' ), 10, 2 );
		add_filter( 'render_block_data', array( self::class, 'unset_social' ) );
		$header = do_blocks( $markup );
		remove_filter( 'render_block_data', array( self::class, 'unset_social' ) );
		remove_filter( 'render_block', array( self::class, 'name_hook' ), 10 );

		$base = plugins_url( 'assets/header-preview/', JUMPBLOCKS_FILE );
		$dir  = JUMPBLOCKS_DIR . 'assets/header-preview/';
		// Versioned by the file, so a changed stylesheet is never an old cached one in the frame.
		$ver = static fn( string $file ): string => \JumpBlocks\VERSION . '.' . (string) filemtime( $dir . $file );
		wp_enqueue_style( 'jumpblocks-header-preview', $base . 'preview.css', array(), $ver( 'preview.css' ) );
		wp_enqueue_script(
			'jumpblocks-header-preview',
			$base . 'preview.js',
			array(),
			$ver( 'preview.js' ),
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);

		?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
		<?php wp_head(); ?>
</head>
<body class="jb-hs-preview" data-jb-hs-sample="<?php echo esc_attr__( 'Sample content', 'jumpblocks' ); ?>">
<div class="jb-hs-stage">
		<?php
		echo $header; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Rendered blocks.
		?>
</div>
<main class="jb-hs-page" aria-hidden="true">
	<div class="jb-hs-hero"><span></span><span></span><span class="jb-hs-short"></span><span class="jb-hs-button"></span></div>
	<div class="jb-hs-lines"><span></span><span></span><span class="jb-hs-short"></span></div>
</main>
		<?php wp_footer(); ?>
</body>
</html>
		<?php
	}

	/**
	 * An empty social icon, shown in the preview (Michael, 2026-12-10).
	 *
	 * Core leaves a Social Icons link off the page until it has a URL, and a new site has none, so
	 * "Social icons" on drew nothing. Only while the preview renders: a `#` URL and `jb-hs-unset`
	 * (drawn faded, `preview.css`). The created header is untouched.
	 *
	 * @param array<string, mixed> $block Parsed block.
	 * @return array<string, mixed>
	 */
	public static function unset_social( array $block ): array {
		if ( 'core/social-link' === ( $block['blockName'] ?? '' ) && '' === trim( (string) ( $block['attrs']['url'] ?? '' ) ) ) {
			$block['attrs']['url']       = '#';
			$block['attrs']['className'] = trim( ( $block['attrs']['className'] ?? '' ) . ' jb-hs-unset' );
		}
		return $block;
	}

	/**
	 * Write a generated block's name onto its element, as `data-jb-hs`, for the report.
	 *
	 * Only while the preview renders: the created header carries the names in `metadata` (List View
	 * shows them) and nothing on the page.
	 *
	 * @param string               $html  Rendered block.
	 * @param array<string, mixed> $block Parsed block.
	 * @return string
	 */
	public static function name_hook( string $html, array $block ): string {
		$name = $block['attrs']['metadata']['name'] ?? '';
		if ( ! is_string( $name ) || '' === $name || '' === trim( $html ) ) {
			return $html;
		}

		$tags = new \WP_HTML_Tag_Processor( $html );
		if ( $tags->next_tag() ) {
			$tags->set_attribute( 'data-jb-hs', $name );
			return $tags->get_updated_html();
		}

		return $html;
	}

	/**
	 * The transient a user's preview lives in.
	 *
	 * @param integer $user User ID.
	 * @param string  $key  Preview key.
	 * @return string
	 */
	private static function transient( int $user, string $key ): string {
		return 'jb_hs_' . $user . '_' . $key;
	}
}
