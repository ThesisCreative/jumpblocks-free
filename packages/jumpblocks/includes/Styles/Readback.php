<?php
/**
 * Absorbs palette edits made in Global Styles into the JumpBlocks design document. ADR-064.
 *
 * ## Why this exists
 *
 * `Projection` makes core blocks follow the JumpBlocks palette. This is the other half: it makes an
 * edit made in *core's* panel reach JumpBlocks blocks. Without it the second panel is a decoy — it
 * accepts a change, saves it, and every JumpBlocks block on the site ignores it.
 *
 * Core offers no way to remove, demote, or annotate its Styles panel (no SlotFill, no filters in
 * `edit-site`, and the route registry is private). So the panel cannot be made to *look* secondary.
 * The remaining honest option is to make it genuinely work, which is what this does.
 *
 * ## Absorb, then clear — and why the clearing is not optional
 *
 * A user edit lands in the **user layer**, which outranks the theme layer `Projection` writes to.
 * Absorbing without clearing leaves that entry shadowing us forever:
 *
 *   1. Edit `primary` in Global Styles → user layer holds it → absorbed. Both agree.
 *   2. Edit `primary` again in the JumpBlocks panel → we publish to the theme layer…
 *   3. …and the **stale user-layer entry still wins** for core blocks. Drift again, reversed.
 *
 * So our absorbed entries leave the user layer. The user's intent is not discarded — it has been
 * promoted into the canonical store, which is portable across theme switches in a way the user layer
 * is not (`wp_global_styles` is scoped by the `wp_theme` term and dies with the theme).
 *
 * ## The theme's list is kept whole or not at all (ADR-064, amended 2026-11-30)
 *
 * Core's color panel saves every theme color, not the edited one, and a saved theme list *replaces*
 * the theme's. Taking only our slugs out of it deleted every other color we publish, including Twenty
 * Twenty-Five's background and text. So after absorbing:
 *
 * - nothing of the theme's own was edited: the whole list goes, and the theme's values apply again;
 * - something was: the whole list stays, and `refresh()` keeps our entries in it current.
 *
 * The partial lists the old code left are not repaired or made worse. Nothing else in Global Styles
 * is touched.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

use JumpBlocks\Settings\Design;

defined( 'ABSPATH' ) || exit;

/**
 * Reads Global Styles palette edits into the design document.
 */
final class Readback {

	/**
	 * Guards the writes this class performs against re-triggering it.
	 *
	 * @var boolean
	 */
	private static bool $writing = false;

	/**
	 * The record being absorbed. `refresh()` skips it, because `absorb()` writes it itself.
	 *
	 * @var integer
	 */
	private static int $absorbing = 0;

	/**
	 * What each record held before the save in progress, by post ID.
	 *
	 * @var array<int, string>
	 */
	private static array $previous = array();

	/**
	 * Attach the hooks.
	 *
	 * `save_post_wp_global_styles` rather than `rest_after_insert_wp_global_styles`: the REST
	 * controller subclasses the posts controller but overrides `update_item`, and a save that
	 * arrives by any other route would be missed. This fires for all of them. `post_updated` fires
	 * just before it and is the only one that carries the previous content.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'post_updated', array( self::class, 'remember' ), 10, 3 );
		add_action( 'save_post_wp_global_styles', array( self::class, 'absorb' ), 10, 2 );
		add_action( 'update_option_' . Design::OPTION, array( self::class, 'refresh' ), 10, 2 );
		// The first save adds the option instead of updating it.
		add_action(
			'add_option_' . Design::OPTION,
			static function ( string $option, mixed $value ): void {
				self::refresh( array(), $value );
			},
			10,
			2
		);
	}

	/**
	 * Absorb what the active theme's Global Styles already hold. For activation, when edits made
	 * while JumpBlocks was off have never been through `absorb()`.
	 *
	 * @return void
	 */
	public static function catch_up(): void {
		$record = \WP_Theme_JSON_Resolver::get_user_data_from_wp_global_styles( wp_get_theme() );
		$post   = empty( $record['ID'] ) ? null : get_post( (int) $record['ID'] );
		if ( $post instanceof \WP_Post ) {
			// Nothing is being saved, so what is stored is also what was there before.
			self::$previous[ $post->ID ] = $post->post_content;
			self::absorb( $post->ID, $post, self::theme_colors() );
		}
	}

	/**
	 * The theme's colors without ours, which is what core's panel saved while JumpBlocks was off. It
	 * saves the whole list, so this is how an edit is told from a color that was only saved with one.
	 *
	 * @return array<string, string> Colors by slug.
	 */
	private static function theme_colors(): array {
		$publish  = array( Projection::class, 'publish' );
		$priority = has_filter( 'wp_theme_json_data_theme', $publish );
		if ( false !== $priority ) {
			remove_filter( 'wp_theme_json_data_theme', $publish, $priority );
		}

		try {
			wp_clean_theme_json_cache();
			$palette = \WP_Theme_JSON_Resolver::get_merged_data( 'theme' )->get_settings()['color']['palette']['theme'] ?? array();
		} finally {
			if ( false !== $priority ) {
				add_filter( 'wp_theme_json_data_theme', $publish, $priority );
			}
			wp_clean_theme_json_cache();
		}

		return array_column( $palette, 'color', 'slug' );
	}

	/**
	 * Note what a Global Styles record held before this save.
	 *
	 * @param integer  $post_id The post.
	 * @param \WP_Post $after   The post as saved.
	 * @param \WP_Post $before  The post before.
	 * @return void
	 */
	public static function remember( int $post_id, \WP_Post $after, \WP_Post $before ): void {
		if ( ! self::$writing && 'wp_global_styles' === $after->post_type ) {
			self::$previous[ $post_id ] = $before->post_content;
		}
	}

	/**
	 * Absorb any palette edit in this revision of the user's global styles.
	 *
	 * @param integer               $post_id  The global styles post.
	 * @param \WP_Post              $post     The post.
	 * @param array<string, string> $unedited Theme colors by slug: one saved as it is here was not edited.
	 * @return void
	 */
	public static function absorb( int $post_id, \WP_Post $post, array $unedited = array() ): void {
		if ( self::$writing ) {
			return;
		}

		$previous = json_decode( self::$previous[ $post_id ] ?? '', true );
		unset( self::$previous[ $post_id ] );

		$config  = json_decode( (string) $post->post_content, true );
		$palette = is_array( $config ) ? ( $config['settings']['color']['palette'] ?? null ) : null;
		if ( ! is_array( $palette ) ) {
			return;
		}

		/*
		 * The user layer keys its palette by origin (`theme`, `custom`). Core reads a flat list here
		 * as custom colors, which add to the theme's rather than replace them, so only a list under
		 * `theme` has to stay whole. Theme first: on a shared slug, core prints the custom color last.
		 */
		$lists = isset( $palette[0] ) ? array( 'custom' => $palette ) : array_filter( $palette, 'is_array' );
		$theme = $lists['theme'] ?? null;
		$found = array();
		$saved = array_filter(
			$theme ?? array(),
			static fn( $entry ) => ! self::is_ours( $entry ) || ! self::same_color( $entry['color'], $unedited[ $entry['slug'] ] ?? null )
		);
		foreach ( array_merge( $saved, ...array_values( array_diff_key( $lists, array( 'theme' => 0 ) ) ) ) as $entry ) {
			if ( self::is_ours( $entry ) ) {
				$found[ $entry['slug'] ] = $entry['color'];
			}
		}

		// The old code took every hex color of ours out, so a list that has one is not its leftover.
		$was      = is_array( $previous ) ? ( $previous['settings']['color']['palette']['theme'] ?? null ) : null;
		$leftover = is_array( $theme ) && ! array_filter( $theme, array( self::class, 'is_ours' ) )
			&& is_array( $was ) && ! array_filter( $was, array( self::class, 'is_ours' ) );

		if ( array() === $found && ( null === $theme || $leftover ) ) {
			return;
		}

		// Another theme's record cannot be compared with, or completed from, this theme's colors.
		$active = \WP_Theme_JSON_Resolver::get_user_data_from_wp_global_styles( wp_get_theme() );
		if ( (int) ( $active['ID'] ?? 0 ) !== $post_id ) {
			return;
		}

		// What applies with no saved list: the theme's colors, with ours published among them.
		wp_clean_theme_json_cache();
		$base    = \WP_Theme_JSON_Resolver::get_merged_data( 'theme' )->get_settings()['color']['palette']['theme'] ?? array();
		$current = array_column( Projection::union( $base ), null, 'slug' );

		/*
		 * Only what differs. Storing an untouched neutral would pin it (ADR-011), and it would stop
		 * following Base and Contrast. A neutral that already matches what the new Base and Contrast
		 * generate is not a pin either: restoring a revision brings back both together.
		 */
		$changed = array_filter(
			$found,
			static fn( $color, $slug ) => ! self::same_color( $color, $current[ $slug ]['color'] ?? null ),
			ARRAY_FILTER_USE_BOTH
		);
		$seeds   = array_intersect_key( $changed, array_flip( Tokens::PALETTE_SEEDS ) );
		$next    = Tokens::resolve_palette( array_merge( Design::colors(), $seeds ) );
		$changed = array_filter(
			$changed,
			static fn( $color, $slug ) => isset( $seeds[ $slug ] ) || ! self::same_color( $color, $next[ $slug ] ?? null ),
			ARRAY_FILTER_USE_BOTH
		);

		self::$absorbing = $post_id;

		try {
			if ( array() !== $changed ) {
				// The stored colors, not `Design::colors()`: that also holds a file's or a filter's.
				$stored = Design::get()['palette'];
				Design::save_palette( array_merge( $stored['colors'], $changed ), $stored['labels'] );
			}

			foreach ( $lists as $origin => $entries ) {
				if ( 'theme' === $origin && $leftover ) {
					continue;
				}

				$rest = array_values( array_filter( $entries, static fn( $entry ) => ! self::is_ours( $entry ) ) );

				if ( 'theme' === $origin ) {
					$rest   = array_column( $rest, null, 'slug' );
					$edited = array_filter(
						$rest,
						static fn( $entry, $slug ) => ! self::same_color( $entry['color'] ?? null, $current[ $slug ]['color'] ?? null )
							|| ( isset( $entry['name'] ) && $entry['name'] !== $current[ $slug ]['name'] ),
						ARRAY_FILTER_USE_BOTH
					);
					// `array_replace()`, because `array_merge()` renumbers a numeric slug.
					$added = Projection::union( array_filter( array_map( array( self::class, 'theme_entry' ), $base ) ) );
					$rest  = array() === $edited
						? array()
						: array_values( array_replace( array_column( $added, null, 'slug' ), $rest ) );
				}

				$lists[ $origin ] = $rest;
				if ( array() === $rest ) {
					unset( $lists[ $origin ] );
				}
			}

			/*
			 * Nothing emptied is left behind, and this is not tidiness: `"theme": []` does not mean
			 * "nothing to override", it means "the palette is empty", and it wipes every preset color
			 * on the site. An absorbed edit has to leave the record as it was before: absent.
			 */
			$updated = $config;

			$updated['settings']['color']['palette'] = isset( $palette[0] ) ? ( $lists['custom'] ?? array() ) : $lists;
			if ( array() === $updated['settings']['color']['palette'] ) {
				unset( $updated['settings']['color']['palette'] );
			}
			if ( array() === $updated['settings']['color'] ) {
				unset( $updated['settings']['color'] );
			}
			if ( array() === $updated['settings'] ) {
				unset( $updated['settings'] );
			}

			if ( $updated !== $config ) {
				self::write( $post_id, $updated );
			}
		} finally {
			self::$absorbing = 0;
			wp_clean_theme_json_cache();
		}
	}

	/**
	 * Bring our entries up to date in every saved theme list, so an old value there cannot override a
	 * color changed in JumpBlocks. Every theme's record, because the list is still there after
	 * switching back.
	 *
	 * Only the colors this save changed. Any other entry may be an edit `absorb()` has not seen, or a
	 * value it cannot store. A list with none of our colors is an old leftover and is left alone.
	 *
	 * @param mixed $before The design document before the save.
	 * @param mixed $after  The design document after it.
	 * @return void
	 */
	public static function refresh( mixed $before, mixed $after ): void {
		$published = static function ( mixed $document ): array {
			$palette = is_array( $document ) ? (array) ( $document['palette'] ?? array() ) : array();
			return array( Tokens::resolve_palette( (array) ( $palette['colors'] ?? array() ) ), (array) ( $palette['labels'] ?? array() ) );
		};

		list( $old_colors, $old_labels ) = $published( $before );
		list( $new_colors, $new_labels ) = $published( $after );

		$changed = array_filter(
			Tokens::stored_color_slugs(),
			static fn( $slug ) => ( $old_colors[ $slug ] ?? null ) !== ( $new_colors[ $slug ] ?? null )
				|| ( $old_labels[ $slug ] ?? '' ) !== ( $new_labels[ $slug ] ?? '' )
		);
		if ( array() === $changed ) {
			return;
		}

		Design::flush_cache();
		$ours  = array_column( Projection::union( array() ), null, 'slug' );
		$posts = get_posts(
			array(
				'post_type'   => 'wp_global_styles',
				'post_status' => 'publish',
				'numberposts' => -1,
				'exclude'     => array( self::$absorbing ),
			)
		);

		foreach ( $posts as $post ) {
			$config = json_decode( (string) $post->post_content, true );
			$list   = is_array( $config ) ? ( $config['settings']['color']['palette']['theme'] ?? null ) : null;
			if ( ! is_array( $list ) || ! array_filter( $list, array( self::class, 'is_ours' ) ) ) {
				continue;
			}

			$entries = array_column( $list, null, 'slug' );
			foreach ( $changed as $slug ) {
				if ( isset( $ours[ $slug ] ) ) {
					$entries[ $slug ] = $ours[ $slug ];
				} else {
					// shortcut: a removed accent goes even if the theme also declares that `extra-*` slug; look the theme's color up if one ever does.
					unset( $entries[ $slug ] );
				}
			}

			$entries = array_values( $entries );
			if ( $entries !== $list ) {
				$config['settings']['color']['palette']['theme'] = $entries;
				self::write( $post->ID, $config );
			}
		}
	}

	/**
	 * Is this a palette entry we can store: one of our slugs, with a hex color?
	 *
	 * Every slug the palette stores, the six accents (`extra-*`) included: they are projected into
	 * the theme layer like the rest, so they are ours to absorb. Left out, they were once the only
	 * entries kept, and became the site's whole theme palette (found 2026-11-24 by
	 * `setup-wizard.spec.js` on a site using accents).
	 *
	 * @param mixed $entry Palette entry.
	 * @return boolean True when `absorb()` can store it.
	 */
	private static function is_ours( mixed $entry ): bool {
		return is_array( $entry )
			&& in_array( $entry['slug'] ?? null, Tokens::stored_color_slugs(), true )
			&& null !== Tokens::parse_hex( $entry['color'] ?? null );
	}

	/**
	 * Are these the same color, whatever the letter case and hex length?
	 *
	 * Not `Tokens::parse_hex()`, which ignores transparency.
	 *
	 * @param mixed $a Color.
	 * @param mixed $b Color, or null for none.
	 * @return boolean True when they are the same.
	 */
	private static function same_color( mixed $a, mixed $b ): bool {
		$normal = static function ( mixed $color ): ?string {
			if ( ! is_string( $color ) ) {
				return null;
			}
			$color = strtolower( trim( $color ) );
			if ( 1 === preg_match( '/^#[0-9a-f]{3,4}$/', $color ) ) {
				$color = preg_replace( '/[0-9a-f]/', '$0$0', $color );
			}
			return preg_replace( '/^(#[0-9a-f]{6})ff$/', '$1', $color );
		};

		return $normal( $a ) === $normal( $b );
	}

	/**
	 * A theme color as a new entry in a saved list, or null when it is not safe to store.
	 *
	 * Any plugin can filter the theme layer, with values a user entered, and `write()` keeps what
	 * core's content filter would delete. That filter refuses every color function, so this allows
	 * those and nothing else: no `url()`, and nothing that could end or comment out the declaration.
	 *
	 * @param mixed $entry Palette entry.
	 * @return array{slug: string, name: string, color: string}|null The entry.
	 */
	private static function theme_entry( mixed $entry ): ?array {
		$slug  = is_array( $entry ) ? (string) ( $entry['slug'] ?? '' ) : '';
		$color = is_array( $entry ) && is_string( $entry['color'] ?? null ) ? trim( $entry['color'] ) : '';

		if ( '' === $slug || sanitize_html_class( $slug ) !== $slug
			|| 1 !== preg_match( '~^[a-z0-9_#%.,/*+() -]{1,200}$~iD', $color ) || str_contains( $color, '/*' )
			// Every bracket closed.
			|| 1 !== preg_match( '/^(?:[^()]++|(\((?:[^()]++|(?1))*+\)))++$/', $color )
		) {
			return null;
		}

		preg_match_all( '/([a-z0-9_-]+)\(/i', $color, $functions );
		$allowed = array( 'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix', 'light-dark', 'var', 'calc', 'min', 'max', 'clamp' );
		if ( array_diff( array_map( 'strtolower', $functions[1] ), $allowed ) ) {
			return null;
		}

		return array(
			'slug'  => $slug,
			'name'  => sanitize_text_field( (string) ( $entry['name'] ?? $slug ) ),
			'color' => $color,
		);
	}

	/**
	 * Write a Global Styles record back, encoded as core encodes it.
	 *
	 * For anyone without `unfiltered_html`, such as a site admin on multisite, core's
	 * `wp_filter_global_styles_post()` deletes palette entries it considers unsafe, `color-mix()` and
	 * names with an `&` among them, which would leave a partial list. (`wp_filter_post_kses()` does not
	 * change JSON encoded this way.) So our content is put back after core has sanitized the post and
	 * before it is written.
	 *
	 * No content filter is ever removed: other plugins can save their own posts from any hook in
	 * here. The content is put back only for this record and exactly this content, so it cannot let
	 * anything else through. It holds only what this record already stored, theme colors that passed
	 * `theme_entry()`, and design values, which are sanitized when read.
	 *
	 * @param integer              $post_id The global styles post.
	 * @param array<string, mixed> $config  Decoded global styles.
	 * @return void
	 */
	private static function write( int $post_id, array $config ): void {
		$json = wp_json_encode( $config, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP );
		if ( ! is_string( $json ) ) {
			// Saving a failed encoding would empty the record.
			return;
		}

		$content = wp_slash( $json );
		$restore = static function ( array $data, array $postarr, array $unsanitized = array() ) use ( $post_id, $content ): array {
			if ( (int) ( $unsanitized['ID'] ?? 0 ) === $post_id && ( $unsanitized['post_content'] ?? null ) === $content
				&& false !== has_filter( 'content_save_pre', 'wp_filter_global_styles_post' )
			) {
				$data['post_content'] = $content;
			}
			return $data;
		};

		self::$writing = true;
		// First, so other plugins' `wp_insert_post_data` filters still have the last word.
		add_filter( 'wp_insert_post_data', $restore, PHP_INT_MIN, 3 );

		try {
			wp_update_post(
				array(
					'ID'           => $post_id,
					'post_content' => $content,
				)
			);
		} finally {
			remove_filter( 'wp_insert_post_data', $restore, PHP_INT_MIN );
			self::$writing = false;
		}
	}
}
