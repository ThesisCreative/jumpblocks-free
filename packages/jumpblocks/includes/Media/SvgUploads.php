<?php
/**
 * SVG in the media library, when a site turns it on. ADR-101.
 *
 * Off by default, and only an administrator can turn it on (JumpBlocks › Settings). Once it is on, anyone
 * who can upload files can upload an SVG, because the file is checked rather than the person:
 * `Media\Svg` refuses anything that could run or fetch, and what is stored is the cleaned file.
 *
 * ## Every way a file arrives
 *
 * WordPress has two upload paths and every route uses one of them: `wp_handle_upload()` (the media
 * screens, the block editor's REST uploads with a multipart body) and `wp_handle_sideload()` (REST
 * uploads with a raw body, `media_handle_sideload()`, importers, WP-CLI). Both run a prefilter on
 * the temporary file before it is moved into uploads, and that is where the check happens: a file
 * that is refused never reaches the uploads folder, and one that passes is replaced by its cleaned
 * version first. Replacing a file through either path is checked the same way.
 *
 * ## Output
 *
 * An SVG attachment renders through core like any image: `wp_get_attachment_image()` as an `<img>`,
 * and a Row background as a CSS `url()`. Both are image contexts, where a browser runs no script and
 * fetches nothing from the file. `wp_attachment_is_image()` accepts it by its `image/` MIME prefix
 * (verified in WordPress 7.1.4, `wp-includes/post.php`), so its width and height in the attachment
 * metadata are all core needs to size it. It has no raster sub-sizes and so no `srcset`.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Media;

defined( 'ABSPATH' ) || exit;

/**
 * Hooks for SVG uploads.
 */
final class SvgUploads {

	/**
	 * The site option. A boolean; absent means off.
	 */
	public const OPTION = 'jumpblocks_svg_uploads';

	/**
	 * The MIME type.
	 */
	private const MIME = 'image/svg+xml';

	/**
	 * The JumpBlocks › Settings screen: site options that are not design settings (ADR-010's "thin
	 * admin screen"). Its own option group, so it never shares a form with the design document.
	 */
	public const PAGE = 'jumpblocks-settings';

	/**
	 * The Settings API group for that screen. The same as the page slug, so JumpBlocks Pro registers
	 * its own options (the Maps API key) into the same group and they save with one button.
	 */
	public const GROUP = 'jumpblocks-settings';

	/**
	 * Attach the hooks.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'admin_init', array( self::class, 'register_setting' ) );
		// After the JumpBlocks menu exists (`Admin\Styles` registers it at the default priority).
		add_action( 'admin_menu', array( self::class, 'register_page' ), 20 );
		add_filter( 'upload_mimes', array( self::class, 'mimes' ), 10, 2 );
		add_filter( 'wp_handle_upload_prefilter', array( self::class, 'prefilter' ) );
		add_filter( 'wp_handle_sideload_prefilter', array( self::class, 'prefilter' ) );
		add_filter( 'wp_check_filetype_and_ext', array( self::class, 'filetype' ), 10, 4 );
		add_filter( 'wp_generate_attachment_metadata', array( self::class, 'metadata' ), 10, 2 );
	}

	/**
	 * Is SVG upload turned on for this site?
	 *
	 * @return boolean True when an administrator turned it on.
	 */
	public static function enabled(): bool {
		return true === (bool) get_option( self::OPTION, false );
	}

	/**
	 * The setting, on JumpBlocks › Settings, with a pointer to it from Settings › Media.
	 *
	 * Admin only: both screens require `manage_options`. Deliberately **not** in the Styles hub or the
	 * design document (`jumpblocks.json`): whether a site accepts SVG uploads is a security decision,
	 * it must not travel between sites with a design, and the design endpoint must not be able to
	 * change it. ADR-101.
	 *
	 * @return void
	 */
	public static function register_setting(): void {
		register_setting(
			self::GROUP,
			self::OPTION,
			array(
				'type'              => 'boolean',
				'default'           => false,
				'sanitize_callback' => 'rest_sanitize_boolean',
				'show_in_rest'      => false,
			)
		);

		add_settings_section(
			'jumpblocks_uploads',
			__( 'Uploads', 'jumpblocks' ),
			'__return_false',
			self::PAGE
		);

		add_settings_field(
			self::OPTION,
			__( 'SVG uploads', 'jumpblocks' ),
			array( self::class, 'field' ),
			self::PAGE,
			'jumpblocks_uploads',
			array( 'label_for' => self::OPTION )
		);

		// Where WordPress keeps upload options, a pointer rather than a second switch.
		add_settings_field(
			self::OPTION,
			__( 'SVG uploads', 'jumpblocks' ),
			array( self::class, 'pointer' ),
			'media',
			'uploads'
		);
	}

	/**
	 * JumpBlocks › Settings, under the JumpBlocks menu.
	 *
	 * Free owns the screen; JumpBlocks Pro adds its sections to it (`JumpBlocksPro\MapSettings`). It was
	 * Pro's until 2026-11-14, so a site without Pro had no JumpBlocks settings screen at all.
	 *
	 * @return void
	 */
	public static function register_page(): void {
		add_submenu_page(
			\JumpBlocks\Admin\Styles::SLUG,
			__( 'JumpBlocks settings', 'jumpblocks' ),
			__( 'Settings', 'jumpblocks' ),
			'manage_options',
			self::PAGE,
			array( self::class, 'render_page' )
		);
	}

	/**
	 * The settings screen.
	 *
	 * @return void
	 */
	public static function render_page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		/*
		 * Inside the admin frame (ADR-104): each settings section is a card, and the one Save sits in
		 * the frame's foot bar (R11). The form is the Settings API's, unchanged — only drawn
		 * differently — so JumpBlocks Pro's sections (`MapSettings`) arrive as cards of their own.
		 */
		echo '<div class="wrap">';
		\JumpBlocks\Admin\Frame::open( self::PAGE );
		echo '<form method="post" action="options.php" id="jumpblocks-settings-form" class="jb-frame__col">';
		echo '<h1 class="screen-reader-text">' . esc_html__( 'JumpBlocks settings', 'jumpblocks' ) . '</h1>';
		echo '<p class="jb-frame__intro">' . esc_html__( 'Site options that aren’t design. Design lives in Styles.', 'jumpblocks' ) . '</p>';
		settings_fields( self::GROUP );
		self::render_cards();
		echo '</form>';
		\JumpBlocks\Admin\Frame::close( \JumpBlocks\Admin\Frame::save_bar( 'jumpblocks-settings-form' ) );
		echo '</div>';
	}

	/**
	 * Each registered section as a card: its title, its callback, then its fields.
	 *
	 * `do_settings_sections()` prints all sections into one run of headings and tables; walking the
	 * same global ourselves is how each one gets its own card without changing how fields register.
	 * A section may name a `pro` flag in its args (`add_settings_section`'s fourth parameter, `$args`) to carry
	 * the PRO badge.
	 *
	 * @return void
	 */
	private static function render_cards(): void {
		global $wp_settings_sections, $wp_settings_fields;

		foreach ( (array) ( $wp_settings_sections[ self::PAGE ] ?? array() ) as $section ) {
			echo '<section class="jb-card">';
			if ( ! empty( $section['title'] ) ) {
				echo '<h2>' . esc_html( $section['title'] );
				if ( ! empty( $section['pro'] ) ) {
					echo ' <span class="jb-pro-badge">' . esc_html__( 'PRO', 'jumpblocks' ) . '</span>';
				}
				echo '</h2>';
			}
			if ( ! empty( $section['callback'] ) && is_callable( $section['callback'] ) ) {
				call_user_func( $section['callback'], $section );
			}
			if ( ! empty( $wp_settings_fields[ self::PAGE ][ $section['id'] ] ) ) {
				echo '<table class="form-table" role="presentation">';
				do_settings_fields( self::PAGE, $section['id'] );
				echo '</table>';
			}
			echo '</section>';
		}
	}

	/**
	 * The checkbox.
	 *
	 * @return void
	 */
	public static function field(): void {
		printf(
			'<label><input type="checkbox" id="%1$s" name="%1$s" value="1"%2$s> %3$s</label><p class="description">%4$s</p>',
			esc_attr( self::OPTION ),
			checked( self::enabled(), true, false ),
			esc_html__( 'Allow SVG files in the media library', 'jumpblocks' ),
			esc_html__( 'Each file is checked on upload. Files that could run scripts or load anything from elsewhere are refused, with the reason. Text in an SVG uses fonts installed on the visitor’s device, so convert text to outlines when you export.', 'jumpblocks' )
		);
	}

	/**
	 * The pointer on Settings › Media: the current state and where to change it.
	 *
	 * @return void
	 */
	public static function pointer(): void {
		printf(
			'<p>%1$s <a href="%2$s">%3$s</a></p>',
			esc_html( self::enabled() ? __( 'Allowed.', 'jumpblocks' ) : __( 'Not allowed.', 'jumpblocks' ) ),
			esc_url( admin_url( 'admin.php?page=' . self::PAGE ) ),
			esc_html__( 'Change in JumpBlocks › Settings', 'jumpblocks' )
		);
	}

	/**
	 * Add SVG to the allowed types while the setting is on, for a user who can upload.
	 *
	 * @param array<string, string> $mimes Extension pattern => MIME type.
	 * @param mixed                 $user  User id, object, or null for the current user.
	 * @return array<string, string> Types.
	 */
	public static function mimes( array $mimes, mixed $user = null ): array {
		if ( ! self::enabled() ) {
			return $mimes;
		}

		$can = $user instanceof \WP_User ? $user->has_cap( 'upload_files' )
			: ( is_numeric( $user ) ? user_can( (int) $user, 'upload_files' ) : current_user_can( 'upload_files' ) );

		if ( $can ) {
			$mimes['svg'] = self::MIME;
		}

		return $mimes;
	}

	/**
	 * Check an SVG before it is moved into uploads: refuse it with the reasons, or replace the
	 * temporary file with its cleaned version.
	 *
	 * Runs whatever the setting says. With it off the upload is refused by its type further on, as
	 * WordPress always has; checking it anyway costs nothing and means a type allowed by another
	 * plugin is still cleaned on the way in.
	 *
	 * @param array<string, mixed> $file An upload, shaped like a `$_FILES` entry.
	 * @return array<string, mixed> The entry, with `error` set when refused.
	 */
	public static function prefilter( array $file ): array {
		$name = strtolower( (string) ( $file['name'] ?? '' ) );
		$type = strtolower( (string) ( $file['type'] ?? '' ) );

		if ( ! str_ends_with( $name, '.svg' ) && ! str_ends_with( $name, '.svgz' ) && self::MIME !== $type ) {
			return $file;
		}

		if ( str_ends_with( $name, '.svgz' ) ) {
			$file['error'] = __( 'Compressed SVG (.svgz) is not accepted. Upload the uncompressed .svg.', 'jumpblocks' );
			return $file;
		}

		$path = (string) ( $file['tmp_name'] ?? '' );
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- the upload's own temporary file.
		$contents = '' !== $path && is_readable( $path ) ? (string) file_get_contents( $path ) : '';

		$result = Svg::clean( $contents );

		if ( ! $result['ok'] ) {
			$file['error'] = sprintf(
				/* translators: %s: what the file contained, e.g. "a script element; an event handler (onload)". */
				__( 'This SVG was not uploaded because it contains %s. Remove it in your design tool and export again.', 'jumpblocks' ),
				implode( '; ', $result['refused'] )
			);
			return $file;
		}

		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- the upload's own temporary file, before WordPress moves it.
		if ( false === file_put_contents( $path, $result['svg'] ) ) {
			$file['error'] = __( 'The SVG could not be prepared for upload.', 'jumpblocks' );
			return $file;
		}

		$file['size'] = strlen( $result['svg'] );
		$file['type'] = self::MIME;

		return $file;
	}

	/**
	 * Confirm the type of a file that has already passed `prefilter()`.
	 *
	 * Core detects types with `finfo`, which reports an SVG as `image/svg+xml` on most servers and
	 * as `text/plain` or `text/xml` on some. A file named `.svg` whose contents parse as an SVG is
	 * one; only then is the type set, and only while the setting is on.
	 *
	 * @param array<string, mixed> $data     The result so far: `ext`, `type`, `proper_filename`.
	 * @param string               $file     Full path to the file.
	 * @param string               $filename The file's name.
	 * @param mixed                $mimes    Allowed types.
	 * @return array<string, mixed> The result.
	 */
	public static function filetype( array $data, string $file, string $filename, mixed $mimes = null ): array {
		if ( ! self::enabled() || ! str_ends_with( strtolower( $filename ), '.svg' ) || ! empty( $data['type'] ) ) {
			return $data;
		}

		if ( ! is_readable( $file ) ) {
			return $data;
		}

		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- the upload's own file.
		if ( ! Svg::clean( (string) file_get_contents( $file ) )['ok'] ) {
			return $data;
		}

		$allowed = is_array( $mimes ) ? $mimes : get_allowed_mime_types();
		if ( ! in_array( self::MIME, $allowed, true ) ) {
			return $data;
		}

		return array(
			'ext'             => 'svg',
			'type'            => self::MIME,
			'proper_filename' => $data['proper_filename'] ?? false,
		);
	}

	/**
	 * Width and height from the file's viewBox, so core, Image+ and a Row background can size it.
	 *
	 * @param array<string, mixed> $metadata      Metadata core generated (nothing, for an SVG).
	 * @param integer              $attachment_id Attachment.
	 * @return array<string, mixed> Metadata.
	 */
	public static function metadata( array $metadata, int $attachment_id ): array {
		if ( self::MIME !== get_post_mime_type( $attachment_id ) ) {
			return $metadata;
		}

		$path = get_attached_file( $attachment_id );
		if ( ! is_string( $path ) || ! is_readable( $path ) ) {
			return $metadata;
		}

		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- the attachment's own file.
		$result = Svg::clean( (string) file_get_contents( $path ) );
		if ( ! $result['ok'] ) {
			return $metadata;
		}

		return array_merge(
			$metadata,
			array(
				'width'  => (int) round( $result['width'] ),
				'height' => (int) round( $result['height'] ),
				'file'   => _wp_relative_upload_path( $path ),
				'sizes'  => array(),
			)
		);
	}
}
