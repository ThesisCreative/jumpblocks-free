<?php
/**
 * Projects the JumpBlocks palette into `theme.json`, so core blocks follow it too. ADR-064.
 *
 * ## The bug this exists to fix
 *
 * Before this, `theme.json`'s palette was a **hand-copied snapshot** of the plugin's token defaults
 * with nothing keeping the two in step. Setting a brand color produced this, on one page:
 *
 *     --jb--color--primary:         #ff0090   ← JumpBlocks blocks followed
 *     --wp--preset--color--primary: #1f4ed8   ← core blocks kept the stale value
 *
 * Worse for the neutral ramp, which is *generated* from base and contrast — a derived value cannot
 * be hand-maintained in a static file at all, so `neutral-100…900` drifted the moment either end
 * moved. (The hand-copy said `neutral-100: #f5f6f7`; the generator says `#f6f6f6`.)
 *
 * ## Why projection rather than the reverse
 *
 * Reading a *host theme's* slugs fails, and the measurement is unambiguous — Twenty Twenty-Five
 * shares 2 of our 10 slugs, **Kadence shares 0** (`theme-palette1…9`). Our slugs are semantic
 * (`primary`, `secondary`), theirs positional; there is no shared vocabulary to adopt, and an
 * undefined custom property invalidates the whole declaration. **Publishing our own slugs succeeds
 * on any theme, because a slug we publish is one we defined.** Kadence reached the same design and
 * publishes `kb-palette-*` alongside its own `--global-palette*`.
 *
 * ## The constraint that makes this delicate
 *
 * **`update_with()` on a palette replaces it; it does not merge.** Verified: publishing two colors
 * wiped the host theme's other eight out of the editor's picker entirely. So every publish sends a
 * *union* — the host theme's entries plus ours — or we silently delete a foreign theme's palette,
 * which is the substitution ADR-007 forbids pointed outward.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

use JumpBlocks\Settings\Design;

defined( 'ABSPATH' ) || exit;

/**
 * Publishes the resolved palette into the theme layer of `theme.json`.
 */
final class Projection {

	/**
	 * Attach the filter.
	 *
	 * The **theme** layer, deliberately, not the user layer. A user's own Global Styles edits sit
	 * above this and must keep winning — ADR-064's rule is that human edits always win, and writing
	 * at the user layer would silently revert them on the next page load, which is a worse lie than
	 * the drift this fixes. Their edits are picked up by `Readback` instead.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_filter( 'wp_theme_json_data_theme', array( self::class, 'publish' ) );
	}

	/**
	 * Merge the JumpBlocks palette into the theme's.
	 *
	 * @param \WP_Theme_JSON_Data $theme_json The theme layer.
	 * @return \WP_Theme_JSON_Data The theme layer, carrying our palette.
	 */
	public static function publish( \WP_Theme_JSON_Data $theme_json ): \WP_Theme_JSON_Data {
		$data     = $theme_json->get_data();
		$existing = self::flatten( $data['settings']['color']['palette'] ?? self::parent_palette() );

		$settings = array(
			'color' => array(
				'palette' => self::union( $existing ),
			),
		);

		/*
		 * The Styles page's gradients and shadow (ADR-109), so core blocks offer them too. Added
		 * beside the theme's own entries, once set. Our entries carry a `jumpblocks-` slug, so
		 * they never replace one of the theme's.
		 */
		$gradients = self::gradients();
		if ( array() !== $gradients ) {
			$settings['color']['gradients'] = array_merge(
				self::flatten( $data['settings']['color']['gradients'] ?? array() ),
				$gradients
			);
		}
		$shadow = BaseLayer::shadow( (array) ( Design::get()['shape'] ?? array() ) );
		if ( null !== $shadow && 'none' !== $shadow ) {
			$settings['shadow'] = array(
				'presets' => array_merge(
					self::flatten( $data['settings']['shadow']['presets'] ?? array() ),
					array(
						array(
							'slug'   => 'jumpblocks',
							'name'   => __( 'Site shadow', 'jumpblocks' ),
							'shadow' => $shadow,
						),
					)
				),
			);
		}

		/*
		 * The Styles page's type sizes and layout spacing (ADR-109: our own setting, copied to core),
		 * so a core Paragraph or Group can pick "Heading 2" or "Section padding" too. Only what has
		 * been set, beside the theme's own entries, under `jumpblocks-` slugs that never replace one
		 * of the theme's.
		 */
		$font_sizes = self::font_sizes();
		if ( array() !== $font_sizes ) {
			$settings['typography']['fontSizes'] = array_merge(
				self::flatten( $data['settings']['typography']['fontSizes'] ?? array() ),
				$font_sizes
			);
		}
		$spacing_sizes = self::spacing_sizes();
		if ( array() !== $spacing_sizes ) {
			$settings['spacing']['spacingSizes'] = array_merge(
				self::flatten( $data['settings']['spacing']['spacingSizes'] ?? array() ),
				$spacing_sizes
			);
		}

		return $theme_json->update_with(
			array(
				'version'  => 3,
				'settings' => $settings,
			)
		);
	}

	/**
	 * The parent theme's palette, for a child theme that declares none.
	 *
	 * Core filters the child's data alone and merges it over the parent's afterward, so ours would
	 * replace the parent's palette instead of joining it. An empty palette in the child is a choice
	 * and never gets here. A child with no `theme.json` is already given the parent's file.
	 *
	 * @return mixed Palette, keyed by origin, or an empty array.
	 */
	private static function parent_palette(): mixed {
		$parent = wp_get_theme()->parent();
		$file   = $parent ? $parent->get_file_path( 'theme.json' ) : '';
		if ( ! is_readable( $file ) ) {
			return array();
		}

		$json = wp_json_file_decode( $file, array( 'associative' => true ) );
		if ( ! is_array( $json ) ) {
			return array();
		}

		// As core does, so the names are translated and an older file is migrated.
		$json = translate_settings_using_i18n_schema(
			wp_json_file_decode( ABSPATH . WPINC . '/theme-i18n.json' ),
			$json,
			$parent->get( 'TextDomain' )
		);

		return ( new \WP_Theme_JSON_Data( $json, 'theme' ) )->get_data()['settings']['color']['palette'] ?? array();
	}

	/**
	 * Type sizes someone set on the Styles page, as core font size presets.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	private static function font_sizes(): array {
		$roles = (array) ( Design::get()['typography']['presets'] ?? array() );
		$names = array(
			'body' => __( 'Body', 'jumpblocks' ),
			/* translators: %d: heading level. */
			'h1'   => sprintf( __( 'Heading %d', 'jumpblocks' ), 1 ),
			/* translators: %d: heading level. */
			'h2'   => sprintf( __( 'Heading %d', 'jumpblocks' ), 2 ),
			/* translators: %d: heading level. */
			'h3'   => sprintf( __( 'Heading %d', 'jumpblocks' ), 3 ),
			/* translators: %d: heading level. */
			'h4'   => sprintf( __( 'Heading %d', 'jumpblocks' ), 4 ),
			/* translators: %d: heading level. */
			'h5'   => sprintf( __( 'Heading %d', 'jumpblocks' ), 5 ),
			/* translators: %d: heading level. */
			'h6'   => sprintf( __( 'Heading %d', 'jumpblocks' ), 6 ),
		);
		$out   = array();
		foreach ( $names as $role => $name ) {
			$size = BaseLayer::css_value( ( (array) ( $roles[ $role ] ?? array() ) )['fontSize'] ?? null );
			if ( null !== $size ) {
				// Already fluid when it should be; core must not compute a second clamp() over it.
				$out[] = array(
					'slug'  => 'jumpblocks-' . $role,
					'name'  => $name,
					'size'  => $size,
					'fluid' => false,
				);
			}
		}
		return $out;
	}

	/**
	 * Layout spacing someone set on the Styles page, as core spacing presets.
	 *
	 * @return array<int, array<string, string>>
	 */
	private static function spacing_sizes(): array {
		$spacing = (array) ( Design::get()['spacing'] ?? array() );
		$names   = array(
			'sectionPadding' => array( 'section-padding', __( 'Vertical spacing', 'jumpblocks' ) ),
			'columnSpacing'  => array( 'column-spacing', __( 'Column spacing', 'jumpblocks' ) ),
			'rowSpacing'     => array( 'row-spacing', __( 'Row spacing', 'jumpblocks' ) ),
			'cardPadding'    => array( 'card-padding', __( 'Inside cards', 'jumpblocks' ) ),
		);
		$out     = array();
		foreach ( $names as $key => list( $slug, $name ) ) {
			$size = BaseLayer::css_value( $spacing[ $key ] ?? null );
			if ( null !== $size ) {
				$out[] = array(
					'slug' => 'jumpblocks-' . $slug,
					'name' => $name,
					'size' => $size,
				);
			}
		}
		return $out;
	}

	/**
	 * The four Styles gradients as core gradient presets, once someone has set Gradients.
	 *
	 * @return array<int, array<string, string>>
	 */
	private static function gradients(): array {
		// Only once a gradient value is actually set. An empty map (`names: {}`) is not a setting,
		// and it used to switch all four presets on (release check, 2026-11-16).
		$set = array_filter(
			(array) ( Design::get()['gradients'] ?? array() ),
			static fn( $value ): bool => null !== $value && '' !== $value && array() !== $value
		);
		if ( array() === $set ) {
			return array();
		}
		$out = array();
		foreach ( \JumpBlocks\Settings\StylesSections::GRADIENTS as $id ) {
			$out[] = array(
				'slug'     => 'jumpblocks-' . $id,
				'name'     => \JumpBlocks\Settings\StylesSections::gradient_name( $id ),
				'gradient' => 'var(--jb--gradient-' . $id . ')',
			);
		}
		return $out;
	}

	/**
	 * The host theme's palette entries, whichever shape they arrive in.
	 *
	 * `get_data()` hands back the palette **keyed by origin** — `array( 'theme' => array( …entries ) )`
	 * — while a `theme.json` file and `update_with()` both use a flat list. Reading it as flat finds
	 * one "entry" with no slug, drops it, and silently deletes the host theme's whole palette.
	 *
	 * That is not hypothetical: it shipped in the first version of this class and was invisible on
	 * Jumpstarter, because our slugs there are a superset of the theme's own, so the union came back
	 * the same size. It only surfaced on Twenty Twenty-Five, where `accent-1…6` vanished from the
	 * picker. A foreign theme is the only place this bug is observable, which is exactly why one is
	 * kept in the test matrix.
	 *
	 * @param mixed $palette Palette in either shape.
	 * @return array<int, array<string, mixed>> A flat list of entries.
	 */
	private static function flatten( mixed $palette ): array {
		if ( ! is_array( $palette ) || array() === $palette ) {
			return array();
		}

		// A flat list is numerically indexed and its first element is an entry.
		if ( isset( $palette[0] ) ) {
			return array_values( array_filter( $palette, 'is_array' ) );
		}

		$out = array();
		foreach ( $palette as $entries ) {
			if ( ! is_array( $entries ) ) {
				continue;
			}
			foreach ( $entries as $entry ) {
				if ( is_array( $entry ) && isset( $entry['slug'] ) ) {
					$out[] = $entry;
				}
			}
		}

		return $out;
	}

	/**
	 * The host theme's palette with ours merged over it, ours winning on a slug collision.
	 *
	 * Order is deliberate: the host's entries keep their original positions, and ours are appended
	 * in palette order. A picker reads top to bottom, so a foreign theme's colors stay where its
	 * users expect to find them rather than being shuffled by our arrival.
	 *
	 * @param array<int, array<string, mixed>> $existing The theme's own palette entries.
	 * @return array<int, array<string, string>> The union.
	 */
	public static function union( array $existing ): array {
		$ours    = self::entries();
		$by_ours = array();
		foreach ( $ours as $entry ) {
			$by_ours[ $entry['slug'] ] = $entry;
		}

		$out  = array();
		$seen = array();

		foreach ( $existing as $entry ) {
			$slug = is_array( $entry ) ? ( $entry['slug'] ?? null ) : null;
			if ( ! is_string( $slug ) || '' === $slug ) {
				continue;
			}
			// Ours wins the slug, but keeps the host's position in the list.
			$out[]         = $by_ours[ $slug ] ?? $entry;
			$seen[ $slug ] = true;
		}

		foreach ( $ours as $entry ) {
			if ( ! isset( $seen[ $entry['slug'] ] ) ) {
				$out[] = $entry;
			}
		}

		return $out;
	}

	/**
	 * The JumpBlocks palette as `theme.json` entries.
	 *
	 * Resolved, not stored: `Design::resolved_palette()` applies the user's overrides *and*
	 * regenerates the neutral ramp, which is the whole reason a hand-copy could never stay correct.
	 *
	 * @return array<int, array<string, string>> Palette entries.
	 */
	private static function entries(): array {
		$labels = Design::labels();
		$out    = array();

		foreach ( Design::resolved_palette() as $slug => $color ) {
			if ( ! is_string( $color ) || '' === $color ) {
				continue;
			}

			$label = $labels[ $slug ] ?? null;

			$out[] = array(
				'slug'  => $slug,
				'name'  => is_string( $label ) && '' !== $label ? $label : self::title( $slug ),
				'color' => $color,
			);
		}

		return $out;
	}

	/**
	 * A readable name for a slug the user has not renamed.
	 *
	 * @param string $slug Color slug.
	 * @return string e.g. `neutral-100` => `Neutral 100`.
	 */
	private static function title( string $slug ): string {
		if ( preg_match( '/^extra-(\d)$/', $slug, $match ) ) {
			/* translators: %s: accent number, 1–6. */
			return sprintf( __( 'Accent %s', 'jumpblocks' ), $match[1] );
		}
		return ucwords( str_replace( '-', ' ', $slug ) );
	}
}
