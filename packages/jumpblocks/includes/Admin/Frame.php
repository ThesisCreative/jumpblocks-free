<?php
/**
 * The admin frame: masthead + editor frame around every JumpBlocks settings page (ADR-104).
 *
 * The frame is brand; the panels inside it keep their dialect. A dark masthead continues the
 * WordPress admin menu (#1D2327) and carries the mark, a meta line, the product switch and the tabs;
 * the page sits in a rounded frame below it, like the core Editor. The active tab is a fully rounded
 * pill floating 5px above the frame.
 *
 * Jumpstarter draws the same frame from its own code (`Jumpstarter\Admin\Frame`). Neither product
 * loads the other's — the dependency contract — so the two are kept in step by the spec, not by a
 * shared file. Their class prefixes differ (`jb-frame`, `jt-frame`) so both can sit in one admin.
 *
 * Space Grotesk is bundled (`assets/fonts`, OFL) and used only here: the product name, page titles
 * and big numbers. Admin screens never request Google Fonts.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Draws the frame and enqueues its stylesheet on our screens.
 */
final class Frame {

	/**
	 * Admin page slugs (the `page` query arg) that are framed.
	 *
	 * Extended through the `jumpblocks_frame_tabs` filter: any tab registered there is framed too.
	 */
	private const STYLE_HANDLE = 'jumpblocks-admin-frame';

	/**
	 * Hooks.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue' ) );
		add_filter( 'admin_body_class', array( self::class, 'body_class' ) );
	}

	/**
	 * The masthead tabs, in order. Slug => `{ label, url, icon, pro }`.
	 *
	 * JumpBlocks Pro adds Dark mode through `jumpblocks_frame_tabs`. Changelog and Docs appear only
	 * when something registers them — there is no such screen in the free plugin yet, and a tab that
	 * leads nowhere would be worse than none.
	 *
	 * @return array<string, array{label: string, url: string, icon: string, pro?: bool, end?: bool}>
	 */
	public static function tabs(): array {
		$tabs = array(
			Styles::SLUG                       => array(
				'label' => __( 'Styles', 'jumpblocks' ),
				'url'   => admin_url( 'admin.php?page=' . Styles::SLUG ),
				'icon'  => 'styles',
			),
			\JumpBlocks\Media\SvgUploads::PAGE => array(
				'label' => __( 'Settings', 'jumpblocks' ),
				'url'   => admin_url( 'admin.php?page=' . \JumpBlocks\Media\SvgUploads::PAGE ),
				'icon'  => 'settings',
			),
		);

		/**
		 * The JumpBlocks frame's masthead tabs.
		 *
		 * @param array $tabs Slug => `{ label, url, icon, pro?, end? }`. `end` pushes a tab right.
		 */
		return (array) apply_filters( 'jumpblocks_frame_tabs', $tabs );
	}

	/**
	 * Whether the current admin request is one of our framed pages.
	 *
	 * @return string|null The page slug, or null.
	 */
	public static function current(): ?string {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only: which screen is showing.
		$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '';

		return isset( self::tabs()[ $page ] ) ? $page : null;
	}

	/**
	 * `jb-framed` on the body, so the ground can continue the admin menu.
	 *
	 * @param string $classes Space-separated classes.
	 * @return string
	 */
	public static function body_class( string $classes ): string {
		return null === self::current() ? $classes : $classes . ' jb-framed';
	}

	/**
	 * The frame stylesheet, plus the bundled font faces with URLs resolved here.
	 *
	 * @return void
	 */
	public static function enqueue(): void {
		if ( null === self::current() ) {
			return;
		}

		$file = JUMPBLOCKS_DIR . 'assets/admin-frame.css';
		wp_enqueue_style(
			self::STYLE_HANDLE,
			plugins_url( 'assets/admin-frame.css', JUMPBLOCKS_FILE ),
			array(),
			is_readable( $file ) ? (string) filemtime( $file ) : \JumpBlocks\VERSION
		);

		$faces = '';
		foreach ( array( 500, 700 ) as $weight ) {
			$faces .= sprintf(
				"@font-face{font-family:'JB Space Grotesk';font-style:normal;font-weight:%d;font-display:swap;src:url('%s') format('woff2');}",
				$weight,
				esc_url_raw( plugins_url( "assets/fonts/space-grotesk-{$weight}.woff2", JUMPBLOCKS_FILE ) )
			);
		}
		wp_add_inline_style( self::STYLE_HANDLE, $faces );
	}

	/**
	 * Opens the frame: masthead, then the frame body. Pair with `close()`.
	 *
	 * @param string $current The page slug being shown.
	 * @param array  $args    Options: `ground` is 'white' or 'grey'; the Styles hub sits on white.
	 * @return void
	 */
	public static function open( string $current, array $args = array() ): void {
		$white = 'white' === ( $args['ground'] ?? 'grey' );

		echo '<div class="jb-frame-wrap">';
		echo self::ribbon(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static markup built in this class.

		echo '<header class="jb-mast">';
		echo '<div class="jb-mast__row">';
		echo '<span class="jb-mast__logo">' . self::mark() . '<span class="jb-mast__name">' . esc_html__( 'JumpBlocks', 'jumpblocks' ) . '</span></span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static SVG.
		echo '<span class="jb-mast__meta">' . esc_html( self::meta() ) . '</span>';
		echo '<div class="jb-mast__end">';
		echo self::product_switch(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped inside.
		echo '</div></div>';

		echo '<nav class="jb-mast__tabs" aria-label="' . esc_attr__( 'JumpBlocks screens', 'jumpblocks' ) . '">';
		$pushed = false;
		foreach ( self::tabs() as $slug => $tab ) {
			$end    = ! empty( $tab['end'] ) && ! $pushed;
			$pushed = $pushed || $end;
			printf(
				'<a href="%1$s" class="jb-mast__tab%2$s%3$s"%4$s>%5$s<span>%6$s</span>%7$s</a>',
				esc_url( $tab['url'] ),
				$slug === $current ? ' is-active' : '',
				$end ? ' is-end' : '',
				$slug === $current ? ' aria-current="page"' : '',
				self::icon( (string) ( $tab['icon'] ?? '' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static SVG.
				esc_html( (string) $tab['label'] ),
				empty( $tab['pro'] ) ? '' : '<span class="jb-pro-badge">' . esc_html__( 'PRO', 'jumpblocks' ) . '</span>'
			);
		}
		echo '</nav></header>';

		echo '<div class="jb-frame' . ( $white ? ' is-white' : '' ) . '">';
		// Admin notices are moved after this marker by core's common.js, so they land inside the frame.
		echo '<hr class="wp-header-end">';
		echo '<div class="jb-frame__body">';
	}

	/**
	 * Closes the frame.
	 *
	 * @param string $save_bar Optional save-bar markup, drawn at the frame's foot.
	 * @return void
	 */
	public static function close( string $save_bar = '' ): void {
		echo '</div>';
		echo $save_bar; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built by save_bar(), escaped there.
		echo '</div></div>';
	}

	/**
	 * The save bar for a Settings API form: status, Discard, Save (R11 — one Save per screen).
	 *
	 * The status starts as "All changes saved" and turns to "N unsaved changes" as fields change;
	 * Discard reloads the saved values. Both need the form id.
	 *
	 * @param string $form_id The form's id attribute.
	 * @return string Markup.
	 */
	public static function save_bar( string $form_id ): string {
		return sprintf(
			'<div class="jb-frame__bar" data-form="%1$s">'
			. '<span class="jb-frame__status is-saved" role="status" aria-live="polite" data-saved="%2$s" data-dirty-one="%3$s" data-dirty-many="%4$s">%2$s</span>'
			. '<button type="button" class="jb-frame__btn" data-discard disabled>%5$s</button>'
			. '<button type="submit" form="%1$s" id="submit" name="submit" class="jb-frame__btn is-primary">%6$s</button>'
			. '</div>',
			esc_attr( $form_id ),
			esc_attr__( 'All changes saved', 'jumpblocks' ),
			/* translators: always the singular. */
			esc_attr__( '1 unsaved change', 'jumpblocks' ),
			/* translators: %d: number of unsaved changes. */
			esc_attr__( '%d unsaved changes', 'jumpblocks' ),
			esc_html__( 'Discard', 'jumpblocks' ),
			esc_html__( 'Save', 'jumpblocks' )
		) . self::save_bar_script();
	}

	/**
	 * The few lines that make the save bar honest: count changed fields, enable Discard.
	 *
	 * @return string Inline script.
	 */
	private static function save_bar_script(): string {
		return "<script>(function(){document.querySelectorAll('.jb-frame__bar').forEach(function(bar){var form=document.getElementById(bar.dataset.form);if(!form){return;}var status=bar.querySelector('.jb-frame__status');var discard=bar.querySelector('[data-discard]');var initial=new Map();var key=function(el){return el.type==='checkbox'||el.type==='radio'?String(el.checked):el.value;};form.querySelectorAll('input,select,textarea').forEach(function(el){if(el.form===form){initial.set(el,key(el));}});var update=function(){var n=0;initial.forEach(function(v,el){if(key(el)!==v){n++;}});status.classList.toggle('is-saved',!n);status.classList.toggle('is-dirty',!!n);status.textContent=!n?status.dataset.saved:(n===1?status.dataset.dirtyOne:status.dataset.dirtyMany.replace('%d',n));discard.disabled=!n;};form.addEventListener('input',update);form.addEventListener('change',update);discard.addEventListener('click',function(){form.reset();update();});});})();</script>";
	}

	/**
	 * "Blocks plugin · Pro active · 0.1.0".
	 *
	 * @return string
	 */
	private static function meta(): string {
		$parts = array( __( 'Blocks plugin', 'jumpblocks' ) );
		if ( defined( 'JUMPBLOCKS_PRO_VERSION' ) ) {
			$parts[] = __( 'Pro active', 'jumpblocks' );
		}
		$parts[] = \JumpBlocks\VERSION;

		return implode( ' · ', $parts );
	}

	/**
	 * The product switch: a track, shown only when Jumpstarter is the active theme too.
	 *
	 * Detected by Jumpstarter's own admin class being loaded — a string, never a call into it, so
	 * the plugin still never requires the theme.
	 *
	 * @return string Markup, or '' when there is nothing to switch to.
	 */
	private static function product_switch(): string {
		if ( ! class_exists( '\Jumpstarter\Admin\Headers' ) ) {
			return '';
		}

		return sprintf(
			'<div class="jb-switch" role="group" aria-label="%1$s"><a class="jb-switch__item" href="%2$s">%3$s</a><span class="jb-switch__item is-on" aria-current="true">%4$s</span></div>',
			esc_attr__( 'Switch product', 'jumpblocks' ),
			esc_url( admin_url( 'themes.php?page=jumpstarter-headers' ) ),
			esc_html__( 'Jumpstarter', 'jumpblocks' ),
			esc_html__( 'JumpBlocks', 'jumpblocks' )
		);
	}

	/**
	 * The JumpBlocks mark: three stepping squares. A placeholder until the mark exploration lands.
	 *
	 * @return string SVG.
	 */
	private static function mark(): string {
		return '<svg class="jb-mast__mark" width="28" height="28" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><defs><linearGradient id="jb-mark-g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0B5C99"/><stop offset="1" stop-color="#3DB8E9"/></linearGradient></defs><rect x="2" y="19" width="10" height="10" rx="2.5" fill="url(#jb-mark-g)" opacity=".55"/><rect x="11" y="11" width="10" height="10" rx="2.5" fill="url(#jb-mark-g)" opacity=".8"/><rect x="20" y="3" width="10" height="10" rx="2.5" fill="url(#jb-mark-g)"/></svg>';
	}

	/**
	 * The ribbon: a semi-transparent infinity loop, decorative only.
	 *
	 * @return string SVG.
	 */
	public static function ribbon(): string {
		return '<svg class="jb-ribbon" width="760" height="150" viewBox="0 0 600 190" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false"><defs><linearGradient id="jb-ribbon-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#BACAD9"/><stop offset=".42" stop-color="#DCE6EF"/><stop offset=".58" stop-color="#3DB8E9"/><stop offset="1" stop-color="#0B5C99"/></linearGradient></defs><g transform="translate(230 44) rotate(-14) scale(0.651)" fill="none" stroke-width="26"><path d="M0 0 C58 -66 150 -64 150 0 C150 64 58 66 0 0 C-58 -66 -150 -64 -150 0 C-150 64 -58 66 0 0 Z" stroke="url(#jb-ribbon-g)"/></g></svg>';
	}

	/**
	 * A 15px tab icon, in the kit's stroke style.
	 *
	 * @param string $name Icon key.
	 * @return string SVG, or '' for an unknown key.
	 */
	private static function icon( string $name ): string {
		$paths = array(
			'start'     => '<path d="M5 12h11M12 7l5 5-5 5"/><path d="M19 5v14"/>',
			'styles'    => '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none"/>',
			'settings'  => '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
			'dark'      => '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
			'changelog' => '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="8"/>',
			'docs'      => '<path d="M6 4h9l3 3v13H6z"/><path d="M9 11h6M9 15h6"/>',
		);
		if ( ! isset( $paths[ $name ] ) ) {
			return '';
		}

		return '<svg class="jb-mast__icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' . $paths[ $name ] . '</svg>';
	}
}
