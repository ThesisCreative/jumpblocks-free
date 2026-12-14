<?php
/**
 * A JumpBlocks menu item that opens the theme's header or footer part (ADR-129 addendum, ADR-131).
 *
 * The menu item is a launcher, not a screen. Where it goes depends on the theme:
 *
 * - **A theme that manages these parts itself** says so through `jumpblocks_{area}_screen_url`,
 *   and the launcher goes to that screen. Jumpstarter does: its active header and footer are chosen
 *   in its settings and swapped in at render (ADR-083), so the `header` part may not be the one on
 *   the page.
 * - **A block theme** has its part opened in the Site Editor with `?jumpblocks-{area}=1`, which the
 *   editor scripts act on (`src/header-setup/switch.js`, `src/header-setup/launch.js`). Nothing is
 *   saved: the editor's Undo and Save decide.
 * - **A classic or hybrid theme** has no template parts, so nothing in the plugin can put a header
 *   or footer on every page (ADR-009). The screen says so, rather than pretending.
 *
 * ADR-008 puts template parts and their wiring in the theme. This writes no part and registers
 * none: it opens the theme's own part for the user, who decides what to save (the deletion test:
 * without JumpBlocks blocks, it has no reason to exist).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * The shared launcher. Subclasses name the area and the words.
 */
abstract class PartLauncher {

	/**
	 * `header` or `footer`: the template part area, and the slug it is looked up by.
	 *
	 * @return string
	 */
	abstract public static function area(): string;

	/**
	 * The menu label.
	 *
	 * @return string
	 */
	abstract protected static function label(): string;

	/**
	 * Its place in the JumpBlocks submenu, counted after `GetStarted` and Styles are in (ADR-131).
	 *
	 * @return integer
	 */
	abstract protected static function position(): int;

	/**
	 * The screen's text when the theme has no part of this area: [ block theme, classic theme ].
	 *
	 * @param string $theme The theme's name.
	 * @return array{0: string, 1: string}
	 */
	abstract protected static function explanations( string $theme ): array;

	/**
	 * The page slug, which is also the query argument the editor acts on.
	 *
	 * @return string
	 */
	public static function slug(): string {
		return 'jumpblocks-' . static::area();
	}

	/**
	 * Hooks. After Settings (20) and Get Started, so the positions land in ADR-131's order.
	 *
	 * @param integer $priority The `admin_menu` priority.
	 * @return void
	 */
	public static function init( int $priority ): void {
		add_action( 'admin_menu', array( static::class, 'register' ), $priority );
	}

	/**
	 * The submenu entry, and the redirect before any output.
	 *
	 * @return void
	 */
	public static function register(): void {
		$hook = add_submenu_page(
			Styles::SLUG,
			static::label(),
			static::label(),
			Styles::CAPABILITY,
			static::slug(),
			array( static::class, 'render' ),
			static::position()
		);

		if ( is_string( $hook ) && '' !== $hook ) {
			add_action( 'load-' . $hook, array( static::class, 'redirect' ) );
		}
	}

	/**
	 * The screen of a theme that manages this area itself, or ''.
	 *
	 * @return string URL.
	 */
	public static function theme_screen(): string {
		/**
		 * Where JumpBlocks › Header (or › Footer) should go when the theme manages that part itself.
		 *
		 * The hook names the area: `jumpblocks_header_screen_url`, `jumpblocks_footer_screen_url`.
		 * Return the URL of that screen. The launcher goes there instead of the template part, and
		 * the editor's notices stay quiet.
		 *
		 * @param string $url '' by default.
		 */
		return (string) apply_filters( 'jumpblocks_' . static::area() . '_screen_url', '' );
	}

	/**
	 * The block theme's part: the one whose slug is the area, else the first in that area.
	 *
	 * @return \WP_Block_Template|null The part.
	 */
	public static function part(): ?\WP_Block_Template {
		if ( ! wp_is_block_theme() ) {
			return null;
		}

		$part = get_block_template( get_stylesheet() . '//' . static::area(), 'wp_template_part' );
		if ( $part && static::area() === $part->area ) {
			return $part;
		}

		$parts = get_block_templates( array( 'area' => static::area() ), 'wp_template_part' );

		return $parts[0] ?? null;
	}

	/**
	 * The URL a part is edited at, with the launch argument.
	 *
	 * @param \WP_Block_Template $part The part.
	 * @return string URL.
	 */
	public static function edit_url( \WP_Block_Template $part ): string {
		// The Site Editor's own address for a part, as its routes build it (WordPress 7.1).
		return admin_url( 'site-editor.php?p=' . rawurlencode( '/wp_template_part/' . $part->id ) . '&canvas=edit&' . static::slug() . '=1' );
	}

	/**
	 * Where the launcher goes, or null to show the screen instead.
	 *
	 * @return string|null URL.
	 */
	public static function target(): ?string {
		$screen = static::theme_screen();
		if ( '' !== $screen ) {
			return $screen;
		}

		$part = static::part();

		return $part ? static::edit_url( $part ) : null;
	}

	/**
	 * Go there, on `load-{hook}`, before the page prints anything.
	 *
	 * @return void
	 */
	public static function redirect(): void {
		$url = static::target();
		if ( null !== $url ) {
			static::prepare();
			wp_safe_redirect( $url );
			exit;
		}
	}

	/**
	 * Anything the area needs before its editor opens. Nothing by default.
	 *
	 * @return void
	 */
	protected static function prepare(): void {}

	/**
	 * Only reached when there is nowhere to go: a classic theme, or a block theme without the part.
	 *
	 * @return void
	 */
	public static function render(): void {
		list( $block, $classic ) = static::explanations( (string) wp_get_theme()->get( 'Name' ) );

		echo '<div class="wrap">';
		echo '<h1>' . esc_html( static::label() ) . '</h1>';

		if ( wp_is_block_theme() ) {
			printf(
				'<p>%s</p><p><a class="button button-primary" href="%s">%s</a></p>',
				esc_html( $block ),
				esc_url( admin_url( 'site-editor.php?p=' . rawurlencode( '/pattern' ) ) ),
				esc_html__( 'Open Patterns', 'jumpblocks' )
			);
		} else {
			printf( '<p>%s</p>', esc_html( $classic ) );
		}

		echo '</div>';
	}
}
