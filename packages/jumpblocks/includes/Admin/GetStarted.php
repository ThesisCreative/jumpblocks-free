<?php
/**
 * JumpBlocks › Get Started: five cards, each to a surface that already exists (ADR-131).
 *
 * Add your logo and site icon (first, because the header and footer use the logo), set your styles
 * (Styles), create a header (JumpBlocks › Header), create a footer (JumpBlocks › Footer), add your
 * social profiles (the shared pattern). Each card says in one line where the site stands, read from the same places the
 * launchers read, so the two cannot disagree.
 *
 * **Locked Decision 7 is overridden here, narrowly** (Michael, 2026-11-23): this holds no settings,
 * no data and no state of its own. A setting or a chart on it would be a new decision.
 *
 * It is the first JumpBlocks menu item, so the top-level JumpBlocks link opens it (WordPress links a
 * top-level menu to its first submenu item). The menu then reads Get Started, Styles, Header,
 * Footer, Settings.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * The Get Started screen.
 */
final class GetStarted {

	public const SLUG = 'jumpblocks-get-started';

	/**
	 * Hooks. After Settings (20), so position 0 puts it first; the launchers follow at 26 and 27.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'admin_menu', array( self::class, 'register' ), 25 );
		add_filter( 'jumpblocks_frame_tabs', array( self::class, 'frame_tab' ), 5 );
		add_action( 'admin_post_' . self::SOCIAL_ACTION, array( self::class, 'open_social_profiles' ) );
	}

	/**
	 * The admin-post action behind the social profiles card when the pattern does not exist yet.
	 *
	 * @var string
	 */
	public const SOCIAL_ACTION = 'jumpblocks_social_profiles';

	/**
	 * Create the shared "Social profiles" pattern if needed, then open it in the editor. The one
	 * thing on this screen that writes, and what it writes is ordinary site content (ADR-129
	 * addendum), not state of Get Started's own.
	 *
	 * @return void
	 */
	public static function open_social_profiles(): void {
		check_admin_referer( self::SOCIAL_ACTION );
		$id = \JumpBlocks\Content\SocialProfiles::id( true );
		if ( null === $id ) {
			wp_die( esc_html__( 'The social profiles pattern could not be created.', 'jumpblocks' ), 403 );
		}
		wp_safe_redirect( admin_url( 'post.php?post=' . $id . '&action=edit' ) );
		exit;
	}

	/**
	 * The submenu entry, first.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_submenu_page(
			Styles::SLUG,
			__( 'Get Started', 'jumpblocks' ),
			__( 'Get Started', 'jumpblocks' ),
			Styles::CAPABILITY,
			self::SLUG,
			array( self::class, 'render' ),
			0
		);
	}

	/**
	 * The masthead tab, first.
	 *
	 * @param array $tabs Slug => tab.
	 * @return array
	 */
	public static function frame_tab( array $tabs ): array {
		return array(
			self::SLUG => array(
				'label' => __( 'Get Started', 'jumpblocks' ),
				'url'   => admin_url( 'admin.php?page=' . self::SLUG ),
				'icon'  => 'start',
			),
		) + $tabs;
	}

	/**
	 * Where a part stands, for its card: [ status line, button label, done ].
	 *
	 * Done: built with JumpBlocks, or, where a theme has its own screen for the area, whatever the
	 * theme says through `jumpblocks_{area}_is_set` (Jumpstarter: a header or footer is chosen).
	 *
	 * @param string   $launcher The area's launcher class, a `PartLauncher`.
	 * @param string   $built    The block name whose presence means "built with JumpBlocks".
	 * @param string[] $words    Built, not built, create, edit.
	 * @return array{0: string, 1: string, 2: bool}
	 */
	private static function part_status( string $launcher, string $built, array $words ): array {
		if ( '' !== $launcher::theme_screen() ) {
			/**
			 * Whether the site has its own header (or footer), for a theme that chooses it on its own screen.
			 *
			 * @param bool $is_set Default false.
			 */
			$done = (bool) apply_filters( 'jumpblocks_' . $launcher::area() . '_is_set', false );
			return array(
				sprintf(
					/* translators: %s: theme name. */
					__( '%s chooses which one is used. This opens its screen.', 'jumpblocks' ),
					(string) wp_get_theme()->get( 'Name' )
				),
				__( 'Open', 'jumpblocks' ),
				$done,
			);
		}
		if ( ! wp_is_block_theme() ) {
			return array( __( 'Needs a block theme. This explains why.', 'jumpblocks' ), __( 'Learn more', 'jumpblocks' ), false );
		}
		$part = $launcher::part();
		if ( $part && str_contains( (string) $part->content, '<!-- wp:' . $built ) ) {
			return array( $words[0], $words[3], true );
		}

		return array( $words[1], $words[2], false );
	}

	/**
	 * The screen.
	 *
	 * @return void
	 */
	public static function render(): void {
		/*
		 * Styles shows what is in effect, not whether something was saved: Readback (ADR-064) stores
		 * a color a person set in Global Styles without anyone opening Styles, so "saved" would not
		 * mean "chosen here" (ADR-131, ADR-132).
		 */
		$palette  = \JumpBlocks\Settings\Design::resolved_palette();
		$swatches = '';
		foreach ( \JumpBlocks\Styles\Tokens::PALETTE_SEEDS as $seed ) {
			if ( isset( $palette[ $seed ] ) ) {
				$swatches .= sprintf( '<span class="jb-start__swatch" style="background:%1$s" title="%2$s"></span>', esc_attr( $palette[ $seed ] ), esc_attr( $seed ) );
			}
		}

		list( $header_status, $header_button, $header_done ) = self::part_status(
			HeaderLauncher::class,
			'jumpblocks/header',
			array(
				__( 'Your header is built with Header+.', 'jumpblocks' ),
				__( 'Your header isn’t built with JumpBlocks yet.', 'jumpblocks' ),
				__( 'Create a header', 'jumpblocks' ),
				__( 'Edit your header', 'jumpblocks' ),
			)
		);
		/*
		 * A theme with its own header screen (Jumpstarter): the card promises Header Setup, so open it
		 * there with `jumpstart`, the argument that screen's own button sets (disco site-15).
		 */
		$header_url    = admin_url( 'admin.php?page=' . HeaderLauncher::slug() );
		$header_screen = HeaderLauncher::theme_screen();
		if ( '' !== $header_screen ) {
			$header_button = __( 'Start Header Setup', 'jumpblocks' );
			$header_url    = add_query_arg( 'jumpstart', '1', $header_screen );
		}
		/*
		 * The three layouts open from JumpBlocks › Footer in the Site Editor. A theme with its own footer
		 * screen (Jumpstarter) lands there instead, which has no layouts, so the card must not promise them
		 * (disco site-16).
		 */
		$footer_text = '' === FooterLauncher::theme_screen()
			? __( 'Start from one of three footer layouts, then make it yours. It goes in your theme’s own footer, on every page.', 'jumpblocks' )
			: sprintf(
				/* translators: %s: theme name. */
				__( 'Build your footer from JumpBlocks blocks and patterns. %s’s footer screen chooses which footer shows, on every page.', 'jumpblocks' ),
				(string) wp_get_theme()->get( 'Name' )
			);
		list( $footer_status, $footer_button, $footer_done ) = self::part_status(
			FooterLauncher::class,
			'jumpblocks/',
			array(
				__( 'Your footer is built with JumpBlocks.', 'jumpblocks' ),
				__( 'Your footer isn’t built with JumpBlocks yet.', 'jumpblocks' ),
				__( 'Create a footer', 'jumpblocks' ),
				__( 'Edit your footer', 'jumpblocks' ),
			)
		);

		/*
		 * The logo and site icon (2026-11-23). Header Setup and the footer layouts read the site's
		 * logo, and a fresh site has none. The logo is set where it shows, in the header's Site Logo
		 * block; the site icon has its own setting under Settings › General.
		 */
		$logo = has_custom_logo();
		$icon = has_site_icon();
		if ( $logo && $icon ) {
			$identity = __( 'Your logo and site icon are set.', 'jumpblocks' );
		} elseif ( $logo ) {
			$identity = __( 'Your logo is set. No site icon yet.', 'jumpblocks' );
		} elseif ( $icon ) {
			$identity = __( 'Your site icon is set. No logo yet.', 'jumpblocks' );
		} else {
			$identity = __( 'No logo or site icon yet.', 'jumpblocks' );
		}

		/*
		 * The shared social profiles pattern (ADR-129 addendum): how many of its links have a URL.
		 * When it does not exist yet, the button makes it and opens it.
		 */
		$social_id = \JumpBlocks\Content\SocialProfiles::id( false );
		$filled    = 0;
		if ( null === $social_id ) {
			$social_status = __( 'Not set up yet.', 'jumpblocks' );
			$social_url    = wp_nonce_url( admin_url( 'admin-post.php?action=' . self::SOCIAL_ACTION ), self::SOCIAL_ACTION );
		} else {
			$filled        = preg_match_all( '/<!-- wp:social-link \{[^}]*"url":"[^"]+"/', (string) get_post_field( 'post_content', $social_id ) );
			$social_status = sprintf(
				/* translators: %d: number of social profiles with a link. */
				_n( '%d profile linked.', '%d profiles linked.', (int) $filled, 'jumpblocks' ),
				(int) $filled
			);
			$social_url = admin_url( 'post.php?post=' . $social_id . '&action=edit' );
		}

		/*
		 * Styles are done once a palette color differs from the shipped one: chosen in Styles, or in
		 * Jumpstarter's setup, which saves its colors here too. Not "saved": see the top of this method.
		 */
		$shipped     = \JumpBlocks\Styles\Tokens::resolve_palette( array() );
		$styles_done = array() !== array_filter(
			\JumpBlocks\Settings\Design::colors(),
			static fn( $hex, $slug ): bool => in_array( $slug, \JumpBlocks\Styles\Tokens::PALETTE_SEEDS, true ) && strtolower( (string) $hex ) !== strtolower( (string) ( $shipped[ $slug ] ?? '' ) ),
			ARRAY_FILTER_USE_BOTH
		);

		// The logo first: Header Setup and the footer layouts use it (Michael, 2026-11-23).
		$cards = array(
			array(
				'number'    => '1',
				'title'     => __( 'Add your logo and site icon', 'jumpblocks' ),
				'text'      => __( 'Your header and footer show your logo. The site icon is the small image in browser tabs and bookmarks.', 'jumpblocks' ),
				'status'    => $identity,
				'button'    => $logo ? __( 'Change your logo', 'jumpblocks' ) : __( 'Add your logo', 'jumpblocks' ),
				'url'       => admin_url( 'admin.php?page=' . HeaderLauncher::slug() ),
				'secondary' => array( $icon ? __( 'Change the site icon', 'jumpblocks' ) : __( 'Set the site icon', 'jumpblocks' ), admin_url( 'options-general.php#site-icon' ) ),
				'done'      => $logo && $icon,
			),
			array(
				'number' => '2',
				'title'  => __( 'Set your styles', 'jumpblocks' ),
				'text'   => __( 'Colors, fonts, spacing and buttons, set once for the whole site. Every JumpBlocks block uses them, on any theme.', 'jumpblocks' ),
				'status' => __( 'Your colors now:', 'jumpblocks' ),
				'extra'  => $swatches,
				'button' => __( 'Set your styles', 'jumpblocks' ),
				'url'    => admin_url( 'admin.php?page=' . Styles::SLUG ),
				'done'   => $styles_done,
			),
			array(
				'number' => '3',
				'title'  => __( 'Create a header', 'jumpblocks' ),
				'text'   => __( 'Answer a dozen questions and Header Setup builds your header, with a live preview. It goes in your theme’s own header, on every page.', 'jumpblocks' ),
				'status' => $header_status,
				'button' => $header_button,
				'url'    => $header_url,
				'done'   => $header_done,
			),
			array(
				'number' => '4',
				'title'  => __( 'Create a footer', 'jumpblocks' ),
				'text'   => $footer_text,
				'status' => $footer_status,
				'button' => $footer_button,
				'url'    => admin_url( 'admin.php?page=' . FooterLauncher::slug() ),
				'done'   => $footer_done,
			),
			array(
				'number' => '5',
				'title'  => __( 'Add your social profiles', 'jumpblocks' ),
				'text'   => __( 'One set of social links for your header and footer. Fill in a link once and it shows everywhere the icons are; an icon with no link stays hidden.', 'jumpblocks' ),
				'status' => $social_status,
				'button' => __( 'Add your profiles', 'jumpblocks' ),
				'url'    => $social_url,
				'done'   => $filled > 0,
			),
		);

		echo '<div class="wrap">';
		Frame::open( self::SLUG );
		echo '<div class="jb-frame__col jb-start">';
		echo '<h1 class="jb-frame__title">' . esc_html__( 'Get started', 'jumpblocks' ) . '</h1>';
		echo '<p class="jb-frame__intro">' . esc_html__( 'A few steps make a site look like yours. Each one can be changed later.', 'jumpblocks' ) . '</p>';
		echo '<div class="jb-start__cards">';
		foreach ( $cards as $card ) {
			$secondary = isset( $card['secondary'] )
				? sprintf( ' <a class="jb-start__secondary" href="%1$s">%2$s</a>', esc_url( $card['secondary'][1] ), esc_html( $card['secondary'][0] ) )
				: '';
			// Done: a check for the number, and the button steps back to secondary (Michael, 2026-12-10).
			printf(
				'<section class="jb-card jb-start__card%9$s"><span class="jb-start__number" aria-hidden="true">%1$s</span>%10$s<h2>%2$s</h2><p class="description">%3$s</p><p class="jb-start__status">%4$s%5$s</p><p class="jb-start__action"><a class="button %11$s" href="%6$s">%7$s</a>%8$s</p></section>',
				$card['done'] ? '&#10003;' : esc_html( $card['number'] ),
				esc_html( $card['title'] ),
				esc_html( $card['text'] ),
				esc_html( $card['status'] ),
				$card['extra'] ?? '', // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Swatches built above, attributes escaped there.
				esc_url( $card['url'] ),
				esc_html( $card['button'] ),
				$secondary, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above, escaped there.
				$card['done'] ? ' is-done' : '',
				$card['done'] ? '<span class="screen-reader-text">' . esc_html__( 'Done:', 'jumpblocks' ) . '</span>' : '',
				$card['done'] ? 'button-secondary' : 'button-primary'
			);
		}
		// Every step done: a sixth card that says so (Michael, 2026-12-10).
		if ( array() === array_filter( $cards, static fn( array $card ): bool => ! $card['done'] ) ) {
			printf(
				'<section class="jb-card jb-start__celebrate"><span class="jb-start__number" aria-hidden="true">&#9733;</span><h2>%1$s</h2><p class="description">%2$s</p><p class="jb-start__action"><a class="button" href="%3$s" target="_blank" rel="noopener">%4$s</a></p></section>',
				esc_html__( 'Your site is set up', 'jumpblocks' ),
				esc_html__( 'Logo, styles, header, footer and social profiles: all in place. Every one of them can still be changed here.', 'jumpblocks' ),
				esc_url( home_url( '/' ) ),
				esc_html__( 'View your site', 'jumpblocks' )
			);
		}
		echo '</div></div>';
		Frame::close();
		echo '</div>';
	}
}
