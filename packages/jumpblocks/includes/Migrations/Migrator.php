<?php
/**
 * Forward migration of stored versioned documents.
 *
 * Principle 1 discards backward compatibility everywhere except here. Users' saved data must
 * survive our updates — this is the one mandatory compatibility surface in the project.
 *
 * Two kinds of stored data go through this, and deliberately through the *same* mechanism rather
 * than two that can diverge:
 *
 * - **Block attributes**, keyed by block name, migrated at render (ADR-003).
 * - **Settings documents**, keyed by their own identifier, migrated on read (ADR-012). Token
 *   values became user data the moment the palette was editable, so they need the same guarantee
 *   as content.
 *
 * Migrations are forward-only and chained: v1 → v2 → v3. A shipped migration is never edited,
 * only superseded. Each must be idempotent and must carry through keys it does not understand,
 * so a key added by a newer version is not destroyed by an older migration running over it.
 *
 * The JS mirror for blocks lives in each block's `deprecated/` directory. Both sides are held to
 * identical behavior by the shared fixtures in `tests/fixtures/migrations/`.
 *
 * @see docs/schema/attributes.md §7
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Migrations;

defined( 'ABSPATH' ) || exit;

/**
 * Applies chained attribute migrations at render time.
 */
final class Migrator {

	/**
	 * Subject => [ from_version => callable( array $data ): array ].
	 *
	 * The container and button chains carry the first real migration the project has shipped —
	 * v1 → v2, splitting two attributes whose names described less than they did. It was taken
	 * while `schemaVersion` was still 1 and no user content existed anywhere, which is exactly
	 * when a schema correction is free; the point of doing it then was to exercise this mechanism
	 * for real at zero stakes rather than to discover its gaps during the first one that matters.
	 *
	 * @var array<string, array<int, callable>>
	 */
	private static array $migrations = array(
		'jumpblocks/container'  => array(
			1 => array( self::class, 'container_v1_to_v2' ),
			2 => array( self::class, 'container_v2_to_v3' ),
		),
		'jumpblocks/text'       => array( 1 => array( self::class, 'text_v1_to_v2' ) ),
		'jumpblocks/button'     => array(
			1 => array( self::class, 'button_v1_to_v2' ),
			2 => array( self::class, 'button_v2_to_v3' ),
			3 => array( self::class, 'button_v3_to_v4' ),
			4 => array( self::class, 'button_v4_to_v5' ),
			5 => array( self::class, 'button_v5_to_v6' ),
		),
		'jumpblocks/row'        => array(
			1 => array( self::class, 'row_v1_to_v2' ),
			2 => array( self::class, 'row_v2_to_v3' ),
		),
		'jumpblocks/column'     => array( 1 => array( self::class, 'column_v1_to_v2' ) ),
		'jumpblocks/buttons'    => array(),
		'jumpblocks/design'     => array(
			1 => array( self::class, 'design_v1_to_v2' ),
			2 => array( self::class, 'design_v2_to_v3' ),
		),
		'jumpblocks/accordion'  => array(
			1 => array( self::class, 'accordion_v1_to_v2' ),
			2 => array( self::class, 'accordion_v2_to_v3' ),
		),
		'jumpblocks/icon'       => array( 1 => array( self::class, 'icon_v1_to_v2' ) ),
		'jumpblocks/gallery'    => array( 1 => array( self::class, 'gallery_v1_to_v2' ) ),
		'jumpblocks/image'      => array( 1 => array( self::class, 'image_v1_to_v2' ) ),
		'jumpblocks/posts'      => array( 1 => array( self::class, 'posts_v1_to_v2' ) ),
		'jumpblocks/tabs'       => array( 1 => array( self::class, 'tabs_v1_to_v2' ) ),
		'jumpblocks/navigation' => array( 1 => array( self::class, 'navigation_v1_to_v2' ) ),
		'jumpblocks/stat'       => array( 1 => array( self::class, 'stat_v1_to_v2' ) ),
		// v1 → v3 moved values to the Drawer, which PHP cannot do (see the header's deprecations);
		// those steps only advance the version. v3 → v4 is PHP's to do.
		'jumpblocks/header'     => array(
			1 => array( self::class, 'unchanged' ),
			2 => array( self::class, 'unchanged' ),
			3 => array( self::class, 'header_v3_to_v4' ),
			4 => array( self::class, 'header_v4_to_v5' ),
		),
	);

	/**
	 * The schema version each subject currently writes.
	 *
	 * @var array<string, int>
	 */
	private const CURRENT = array(
		'jumpblocks/container'  => 3,
		'jumpblocks/text'       => 2,
		'jumpblocks/button'     => 6,
		'jumpblocks/row'        => 3,
		'jumpblocks/column'     => 2,
		'jumpblocks/buttons'    => 1,
		'jumpblocks/design'     => 3,
		'jumpblocks/accordion'  => 3,
		'jumpblocks/icon'       => 2,
		'jumpblocks/gallery'    => 2,
		'jumpblocks/image'      => 2,
		'jumpblocks/posts'      => 2,
		'jumpblocks/tabs'       => 2,
		'jumpblocks/navigation' => 2,
		'jumpblocks/stat'       => 2,
		'jumpblocks/header'     => 5,
	);

	/**
	 * The schema version a subject currently writes; 1 for a subject that has never migrated.
	 *
	 * @param string $subject Block name or settings document id.
	 * @return integer Version.
	 */
	public static function current( string $subject ): int {
		return self::CURRENT[ $subject ] ?? 1;
	}

	/**
	 * Copy one attribute's value onto siblings that do not have one yet.
	 *
	 * The shape of every v1 → v2 migration in this file: an attribute that secretly drove several
	 * CSS properties becomes several attributes that each drive one, and the stored value fans out
	 * so the rendered result is byte-for-byte what it was before.
	 *
	 * A target that already holds a value is left alone. Nothing at v1 could have written one, but
	 * that is what makes the step idempotent, and idempotence is what lets it run at render on
	 * every request without accumulating damage.
	 *
	 * @param array<string, mixed> $data    Stored attributes.
	 * @param string               $source  Attribute holding the value.
	 * @param string[]             $targets Attributes to seed from it.
	 * @return array<string, mixed> Attributes with the targets filled in.
	 */
	private static function fan_out( array $data, string $source, array $targets ): array {
		if ( ! array_key_exists( $source, $data ) || null === $data[ $source ] ) {
			return $data;
		}

		foreach ( $targets as $target ) {
			if ( ! array_key_exists( $target, $data ) || null === $data[ $target ] ) {
				$data[ $target ] = $data[ $source ];
			}
		}

		return $data;
	}

	/**
	 * Fan a value onto its replacements and take the old name away.
	 *
	 * Mirrored by `renameTo()` in `src/shared/migrations.mjs`. `fan_out()` exists for the case where
	 * the old name *is* one of the new ones — the container's `borderStartStartRadius` kept meaning
	 * the start-start corner — so it deliberately leaves the source in place. A rename is the other
	 * case: `panelPadding` is not one of the four sides it becomes, and leaving it behind would mean
	 * two attributes answering one question forever.
	 *
	 * Border widths that are current attributes again use `fan_out()` instead: ADR-108 made
	 * `{head}Width` the linked width, the meaning the v1 shorthand had, and removing it erased the
	 * linked width from any block written without a `schemaVersion` (Leo's markup, an import), since
	 * the oldest migration runs on those (2026-11-16, `deprecation-keeps-attributes.spec.js`).
	 *
	 * @param array<string, mixed> $data    Stored attributes.
	 * @param string               $source  The attribute being retired.
	 * @param string[]             $targets Attributes that replace it.
	 * @return array<string, mixed> Attributes with the targets filled in and the source removed.
	 */
	private static function rename_to( array $data, string $source, array $targets ): array {
		if ( ! array_key_exists( $source, $data ) ) {
			return $data;
		}

		$data = self::fan_out( $data, $source, $targets );
		unset( $data[ $source ] );

		return $data;
	}

	/**
	 * Accordion v1 → v2: `titleBorderWidth`, `contentBorderWidth` each become four.
	 *
	 * Mirrored by `accordionV1To2()` in `src/shared/migrations.mjs` and held to it by the shared
	 * fixture, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function accordion_v1_to_v2( array $data ): array {
		$data = self::fan_out(
			$data,
			'titleBorderWidth',
			array(
				'titleBorderBlockStartWidth',
				'titleBorderInlineEndWidth',
				'titleBorderBlockEndWidth',
				'titleBorderInlineStartWidth',
			)
		);

		$data = self::fan_out(
			$data,
			'contentBorderWidth',
			array(
				'contentBorderBlockStartWidth',
				'contentBorderInlineEndWidth',
				'contentBorderBlockEndWidth',
				'contentBorderInlineStartWidth',
			)
		);

		return $data;
	}

	/**
	 * Column v1 → v2: `borderWidth` each become four.
	 *
	 * Mirrored by `columnV1To2()` in `src/shared/migrations.mjs` and held to it by the shared
	 * fixture, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function column_v1_to_v2( array $data ): array {
		$data = self::rename_to(
			$data,
			'borderWidth',
			array(
				'borderBlockStartWidth',
				'borderInlineEndWidth',
				'borderBlockEndWidth',
				'borderInlineStartWidth',
			)
		);

		return $data;
	}

	/**
	 * Icon v1 → v2: `borderWidth` each become four.
	 *
	 * Mirrored by `iconV1To2()` in `src/shared/migrations.mjs` and held to it by the shared
	 * fixture, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function icon_v1_to_v2( array $data ): array {
		$data = self::fan_out(
			$data,
			'borderWidth',
			array(
				'borderBlockStartWidth',
				'borderInlineEndWidth',
				'borderBlockEndWidth',
				'borderInlineStartWidth',
			)
		);

		return $data;
	}

	/**
	 * Image v1 → v2: `borderWidth` each become four.
	 *
	 * Mirrored by `imageV1To2()` in `src/shared/migrations.mjs` and held to it by the shared
	 * fixture, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function image_v1_to_v2( array $data ): array {
		$data = self::fan_out(
			$data,
			'borderWidth',
			array(
				'borderBlockStartWidth',
				'borderInlineEndWidth',
				'borderBlockEndWidth',
				'borderInlineStartWidth',
			)
		);

		return $data;
	}

	/**
	 * Posts v1 → v2: `cardBorderWidth`, `imageRadius` each become four.
	 *
	 * Mirrored by `postsV1To2()` in `src/shared/migrations.mjs` and held to it by the shared
	 * fixture, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function posts_v1_to_v2( array $data ): array {
		$data = self::fan_out(
			$data,
			'cardBorderWidth',
			array(
				'cardBorderBlockStartWidth',
				'cardBorderInlineEndWidth',
				'cardBorderBlockEndWidth',
				'cardBorderInlineStartWidth',
			)
		);

		$data = self::rename_to(
			$data,
			'imageRadius',
			array(
				'imageRadiusStartStart',
				'imageRadiusStartEnd',
				'imageRadiusEndEnd',
				'imageRadiusEndStart',
			)
		);

		return $data;
	}

	/**
	 * Row v2 → v3: `borderWidth` each become four.
	 *
	 * Mirrored by `rowV2To3()` in `src/shared/migrations.mjs` and held to it by the shared
	 * fixture, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function row_v2_to_v3( array $data ): array {
		$data = self::fan_out(
			$data,
			'borderWidth',
			array(
				'borderBlockStartWidth',
				'borderInlineEndWidth',
				'borderBlockEndWidth',
				'borderInlineStartWidth',
			)
		);

		return $data;
	}

	/**
	 * Stat v1 → v2: Trend is removed (Michael, QA 2026-12-04). Its three attributes go; nothing else
	 * changes. Mirrored by `statV1ToV2()` in `src/shared/migrations.mjs`.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function stat_v1_to_v2( array $data ): array {
		unset( $data['trend'], $data['trendText'], $data['trendColor'] );
		return $data;
	}

	/**
	 * Tabs v1 → v2: `titleBorderWidth`, `contentBorderWidth` each become four.
	 *
	 * Mirrored by `tabsV1To2()` in `src/shared/migrations.mjs` and held to it by the shared
	 * fixture, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function tabs_v1_to_v2( array $data ): array {
		$data = self::fan_out(
			$data,
			'titleBorderWidth',
			array(
				'titleBorderBlockStartWidth',
				'titleBorderInlineEndWidth',
				'titleBorderBlockEndWidth',
				'titleBorderInlineStartWidth',
			)
		);

		$data = self::fan_out(
			$data,
			'contentBorderWidth',
			array(
				'contentBorderBlockStartWidth',
				'contentBorderInlineEndWidth',
				'contentBorderBlockEndWidth',
				'contentBorderInlineStartWidth',
			)
		);

		return $data;
	}

	/**
	 * Text v1 → v2: `borderWidth`, `highlightBorderWidth`, `iconRadius` each become four.
	 *
	 * Mirrored by `textV1To2()` in `src/shared/migrations.mjs` and held to it by the shared
	 * fixture, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function text_v1_to_v2( array $data ): array {
		$data = self::fan_out(
			$data,
			'borderWidth',
			array(
				'borderBlockStartWidth',
				'borderInlineEndWidth',
				'borderBlockEndWidth',
				'borderInlineStartWidth',
			)
		);

		$data = self::fan_out(
			$data,
			'highlightBorderWidth',
			array(
				'highlightBorderBlockStartWidth',
				'highlightBorderInlineEndWidth',
				'highlightBorderBlockEndWidth',
				'highlightBorderInlineStartWidth',
			)
		);

		$data = self::rename_to(
			$data,
			'iconRadius',
			array(
				'iconRadiusStartStart',
				'iconRadiusStartEnd',
				'iconRadiusEndEnd',
				'iconRadiusEndStart',
			)
		);

		return $data;
	}

	/**
	 * Navigation v1 → v2: four single values become sixteen sides and corners.
	 *
	 * Mirrored by `navigationV1ToV2()` in `src/shared/migrations.mjs`, and held to it by
	 * `tests/fixtures/migrations/v1-to-v2.json`, which both languages run.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function navigation_v1_to_v2( array $data ): array {
		$data = self::rename_to(
			$data,
			'panelPadding',
			array(
				'panelPaddingBlockStart',
				'panelPaddingInlineEnd',
				'panelPaddingBlockEnd',
				'panelPaddingInlineStart',
			)
		);
		$data = self::rename_to(
			$data,
			'panelRadius',
			array(
				'panelRadiusStartStart',
				'panelRadiusStartEnd',
				'panelRadiusEndEnd',
				'panelRadiusEndStart',
			)
		);
		$data = self::rename_to(
			$data,
			'itemRadius',
			array(
				'itemRadiusStartStart',
				'itemRadiusStartEnd',
				'itemRadiusEndEnd',
				'itemRadiusEndStart',
			)
		);
		$data = self::rename_to(
			$data,
			'panelBorderWidth',
			array(
				'panelBorderBlockStartWidth',
				'panelBorderInlineEndWidth',
				'panelBorderBlockEndWidth',
				'panelBorderInlineStartWidth',
			)
		);

		return $data;
	}

	/**
	 * Container v1 → v2: one radius attribute becomes four corners.
	 *
	 * At v1, `borderStartStartRadius` was mapped to the `border-radius` shorthand, so a value named
	 * for the start-start corner set all four. v2 adds the other three corners and maps each to its
	 * own longhand. Existing content keeps the appearance it had by having its single value copied
	 * onto the three new corners.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function container_v1_to_v2( array $data ): array {
		return self::fan_out(
			$data,
			'borderStartStartRadius',
			array( 'borderStartEndRadius', 'borderEndStartRadius', 'borderEndEndRadius' )
		);
	}

	/**
	 * Button v1 → v2: symmetric padding and one radius become four sides and four corners.
	 *
	 * At v1, `paddingBlockStart` emitted both block sides, `paddingInlineStart` emitted both inline
	 * sides, and `borderStartStartRadius` emitted all four corners. Each stored value fans out onto
	 * the siblings it used to drive implicitly, so a v1 button renders identically at v2.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function button_v1_to_v2( array $data ): array {
		$data = self::fan_out( $data, 'paddingBlockStart', array( 'paddingBlockEnd' ) );
		$data = self::fan_out( $data, 'paddingInlineStart', array( 'paddingInlineEnd' ) );

		return self::fan_out(
			$data,
			'borderStartStartRadius',
			array( 'borderStartEndRadius', 'borderEndStartRadius', 'borderEndEndRadius' )
		);
	}

	/**
	 * Button v2 → v3: `presetColor` is dropped.
	 *
	 * It recorded which palette color a preset was drawn in, and it never reached the page — its
	 * only jobs were tinting the preset tiles and deciding what a re-apply would write. Both belong
	 * to the act of *choosing* a preset rather than to the button afterwards, and keeping it stored
	 * let the two disagree: edit the text color directly and the tile deselects while `presetColor`
	 * goes on naming a color nothing renders.
	 *
	 * **Lossless.** Whatever the preset wrote is already in `backgroundColor`, `textColor`,
	 * `borderColor` and friends; `presetColor` duplicated information those already carry.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function button_v2_to_v3( array $data ): array {
		unset( $data['presetColor'] );

		return $data;
	}

	/**
	 * Button v3 → v4: the `soft` preset becomes `secondary`. ADR-024.
	 *
	 * `soft` was named for what it could be built from rather than for what it is — ADR-023 chose a
	 * neutral tint because a tint of an arbitrary token needs `color-mix()`, which the style layer
	 * refuses. With the site defining each preset outright that constraint is gone.
	 *
	 * Only the name moves. Values the old preset wrote are ordinary attributes and stay untouched,
	 * which matters more at v4 than before: a preset now drives rendering rather than seeding it.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function button_v3_to_v4( array $data ): array {
		if ( 'soft' === ( $data['preset'] ?? null ) ) {
			$data['preset'] = 'secondary';
		}

		return $data;
	}

	/**
	 * Button v5 → v6: the Focus state is gone; its values move to Hover where Hover has none
	 * (Michael, 2026-11-19). The ring is not state-scoped and is untouched. The JS twin is
	 * `buttonV5ToV6()` in `shared/migrations.mjs`.
	 *
	 * @param array<string, mixed> $data Attributes.
	 * @return array<string, mixed> Migrated.
	 */
	public static function button_v5_to_v6( array $data ): array {
		foreach ( $data as $key => $value ) {
			$folded = self::fold_focus( $value );
			if ( null === $folded ) {
				unset( $data[ $key ] );
			} else {
				$data[ $key ] = $folded;
			}
		}
		return $data;
	}

	/**
	 * Fold a state envelope's `focus` into `hover`: keyboard focus now looks like hover (Michael,
	 * 2026-11-19). Kept only where no hover value exists; collapses to a bare value when only
	 * `default` is left. Anything that is not a state envelope is returned unchanged. The JS twin is
	 * `foldFocus()` in `shared/migrations.mjs`.
	 *
	 * @param mixed $value Stored value.
	 * @return mixed Folded value, or null when nothing is left.
	 */
	public static function fold_focus( mixed $value ): mixed {
		if ( ! is_array( $value ) || array() === $value || ! array_key_exists( 'focus', $value ) ) {
			return $value;
		}
		if ( array_diff( array_keys( $value ), array( 'default', 'hover', 'focus' ) ) ) {
			return $value;
		}
		$focus = $value['focus'];
		unset( $value['focus'] );
		if ( ! array_key_exists( 'hover', $value ) ) {
			$value['hover'] = $focus;
		}
		if ( array( 'default' ) === array_keys( $value ) ) {
			return $value['default'];
		}
		return $value;
	}

	/**
	 * The design document, v2 → v3: Styles › Buttons has no Focus look any more; a focus value moves
	 * to Hover where Hover has none (Michael, 2026-11-19). The ring fields stay at Focus, the only
	 * thing that view sets.
	 *
	 * @param array<string, mixed> $data Design document.
	 * @return array<string, mixed> Migrated.
	 */
	public static function design_v2_to_v3( array $data ): array {
		$buttons = $data['buttons'] ?? null;
		if ( ! is_array( $buttons ) ) {
			return $data;
		}
		$fold    = static function ( array $values ): array {
			foreach ( $values as $key => $value ) {
				if ( 0 === strpos( (string) $key, 'outline' ) ) {
					continue;
				}
				$folded = self::fold_focus( $value );
				if ( null === $folded ) {
					unset( $values[ $key ] );
				} else {
					$values[ $key ] = $folded;
				}
			}
			return $values;
		};
		$presets = $buttons['presets'] ?? null;
		$buttons = $fold( array_diff_key( $buttons, array( 'presets' => true ) ) ) + ( null === $presets ? array() : array( 'presets' => $presets ) );
		if ( is_array( $presets ) ) {
			foreach ( $presets as $preset => $values ) {
				if ( is_array( $values ) ) {
					$buttons['presets'][ $preset ] = $fold( $values );
				}
			}
		}
		$data['buttons'] = $buttons;
		return $data;
	}

	/**
	 * Accordion v2 → v3: a title's Focus colors become its Opened colors (QA 2026-11-20). Focus was
	 * applied to the wrapper, which is never focused, so it never drew; what it was set for is the
	 * open pane, `active` in v3. The JS twin is `accordionV2ToV3()` in `shared/migrations.mjs`.
	 *
	 * @param array<string, mixed> $data Attributes.
	 * @return array<string, mixed> Migrated.
	 */
	public static function accordion_v2_to_v3( array $data ): array {
		$move = static function ( $value ) use ( &$move ) {
			if ( ! is_array( $value ) || array() === $value || array_is_list( $value ) ) {
				return $value;
			}
			$keys = array_keys( $value );
			if ( array_intersect( $keys, array( 'desktop', 'tablet', 'mobile' ) ) ) {
				foreach ( array( 'desktop', 'tablet', 'mobile' ) as $breakpoint ) {
					if ( array_key_exists( $breakpoint, $value ) ) {
						$value[ $breakpoint ] = $move( $value[ $breakpoint ] );
					}
				}
				return $value;
			}
			if ( ! array_key_exists( 'focus', $value ) || array_diff( $keys, array( 'default', 'hover', 'focus', 'active' ) ) ) {
				return $value;
			}
			$focus = $value['focus'];
			unset( $value['focus'] );
			if ( ! array_key_exists( 'active', $value ) ) {
				$value['active'] = $focus;
			}
			return $value;
		};
		foreach ( $data as $key => $value ) {
			$data[ $key ] = $move( $value );
		}
		return $data;
	}

	/**
	 * Gallery v1 → v2: `autoplayInterval` in seconds becomes milliseconds (QA 2026-11-20; BRIEF §2).
	 * A number under 100 is seconds; one already in ms is left alone, so the step is idempotent.
	 * The JS twin is `galleryV1ToV2()` in `shared/migrations.mjs`.
	 *
	 * @param array<string, mixed> $data Attributes.
	 * @return array<string, mixed> Migrated.
	 */
	public static function gallery_v1_to_v2( array $data ): array {
		$seconds = $data['autoplayInterval'] ?? null;
		if ( ( is_int( $seconds ) || is_float( $seconds ) ) && $seconds < 100 ) {
			$data['autoplayInterval'] = (int) round( $seconds * 1000 );
		}
		return $data;
	}

	/**
	 * Button v4 → v5: `transition` text ("200ms", "0.3s") becomes a number of ms
	 * (BRIEF-ROUND-DECISIONS §2). Unreadable text is dropped; it never rendered. The JS twin is
	 * `buttonV4ToV5()` in `shared/migrations.mjs`.
	 *
	 * @param array<string, mixed> $data Attributes.
	 * @return array<string, mixed> Migrated.
	 */
	public static function button_v4_to_v5( array $data ): array {
		if ( ! array_key_exists( 'transition', $data ) || is_int( $data['transition'] ) || is_float( $data['transition'] ) ) {
			return $data;
		}
		if ( is_string( $data['transition'] ) && preg_match( '/^\s*(\d+(?:\.\d+)?)\s*(ms|s)?\s*$/i', $data['transition'], $m ) ) {
			$n                  = (float) $m[1];
			$data['transition'] = (int) round( 's' === strtolower( $m[2] ?? '' ) ? $n * 1000 : $n );
			return $data;
		}
		// Text this cannot read is kept as stored: the page passes it through exactly as before.
		return $data;
	}

	/**
	 * The design document, v1 → v2. ADR-026 §5.
	 *
	 * The **settings** document rather than block content, and the distinction matters: the button's
	 * own `schemaVersion` is untouched at 4, because every attribute ADR-026 adds is new and optional.
	 * Here fields were genuinely renamed, so stored values would otherwise be orphaned — a site would
	 * open the hub and find its button padding silently back at the default.
	 *
	 * `paddingBlock` and `paddingInline` split across their two sides; `radius` fans out to four
	 * corners. The linked value is copied to each side rather than divided, because it always *meant*
	 * every side — the same shape as every v1 → v2 migration above it.
	 *
	 * Radius is preset-scoped, so it lives under `presets[ id ]` rather than at the top level. The
	 * first version of the hub's "Reset all" made exactly this mistake, walking top-level keys and
	 * silently missing every preset value.
	 *
	 * @param array<string, mixed> $data Design document.
	 * @return array<string, mixed> Migrated.
	 */
	public static function design_v1_to_v2( array $data ): array {
		$buttons = $data['buttons'] ?? null;
		if ( ! is_array( $buttons ) ) {
			return $data;
		}

		$pairs = array(
			'paddingBlock'  => array( 'paddingBlockStart', 'paddingBlockEnd' ),
			'paddingInline' => array( 'paddingInlineStart', 'paddingInlineEnd' ),
		);

		foreach ( $pairs as $old => $sides ) {
			if ( ! array_key_exists( $old, $buttons ) ) {
				continue;
			}
			foreach ( $sides as $side ) {
				if ( ! array_key_exists( $side, $buttons ) ) {
					$buttons[ $side ] = $buttons[ $old ];
				}
			}
			unset( $buttons[ $old ] );
		}

		$corners = array( 'radiusStartStart', 'radiusStartEnd', 'radiusEndStart', 'radiusEndEnd' );

		foreach ( ( $buttons['presets'] ?? array() ) as $preset => $values ) {
			if ( ! is_array( $values ) || ! array_key_exists( 'radius', $values ) ) {
				continue;
			}
			foreach ( $corners as $corner ) {
				if ( ! array_key_exists( $corner, $values ) ) {
					$values[ $corner ] = $values['radius'];
				}
			}
			unset( $values['radius'] );
			$buttons['presets'][ $preset ] = $values;
		}

		// A shared radius was never offered by the UI, but a hand-written or imported document may
		// carry one, and dropping it silently would lose a value somebody chose.
		if ( array_key_exists( 'radius', $buttons ) ) {
			foreach ( $corners as $corner ) {
				if ( ! array_key_exists( $corner, $buttons ) ) {
					$buttons[ $corner ] = $buttons['radius'];
				}
			}
			unset( $buttons['radius'] );
		}

		$data['buttons'] = $buttons;

		return $data;
	}

	/**
	 * Which `width` an old alignment and max-width toggle add up to.
	 *
	 * Order matters and is not arbitrary. At v1, `inheritMaxWidth: false` meant "emit our own
	 * `max-width`", and that declaration applied *regardless* of `align` — core's alignment only
	 * removes the theme's max-width, never ours. So a Row with both a custom max-width and
	 * `alignfull` rendered at its custom width, and `custom` has to win here or that Row would
	 * suddenly go full-bleed.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return string One of `custom`, `full`, `wide`, `content`.
	 */
	private static function width_from( array $data ): string {
		if ( false === ( $data['inheritMaxWidth'] ?? null ) ) {
			return 'custom';
		}
		if ( 'full' === ( $data['align'] ?? null ) ) {
			return 'full';
		}
		if ( 'wide' === ( $data['align'] ?? null ) ) {
			return 'wide';
		}

		return 'content';
	}

	/**
	 * Row v1 → v2: `align` and `inheritMaxWidth` become one `width` (ADR-021).
	 *
	 * `maxWidth` is deliberately **kept** even when the result is not `custom`. At v1 the toggle was
	 * reversible because the stored width survived being switched off, and throwing it away here
	 * would quietly make the same gesture destructive.
	 *
	 * `align` and `inheritMaxWidth` are removed rather than left behind, because a stale attribute
	 * that no longer drives anything is the next person's false lead.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function row_v1_to_v2( array $data ): array {
		// Idempotent: a document that already carries `width` keeps the value it has.
		if ( ! isset( $data['width'] ) ) {
			$data['width'] = self::width_from( $data );
		}

		unset( $data['align'], $data['inheritMaxWidth'] );

		return $data;
	}

	/**
	 * Container v2 → v3: `align` becomes `width` (ADR-021).
	 *
	 * The container is retired and slated for deletion at 1.0 (ADR-019), but it still renders
	 * whatever a user saved, and leaving it on core alignment would leave one shipped block behaving
	 * differently depending on the active theme. It has no `maxWidth`, so it has no `custom`.
	 *
	 * @param array<string, mixed> $data Stored attributes.
	 * @return array<string, mixed> Migrated attributes.
	 */
	public static function container_v2_to_v3( array $data ): array {
		if ( ! isset( $data['width'] ) ) {
			$align         = $data['align'] ?? null;
			$data['width'] = in_array( $align, array( 'full', 'wide' ), true ) ? $align : 'content';
		}

		unset( $data['align'] );

		return $data;
	}

	/**
	 * A step that only advances the version.
	 *
	 * @param array<string, mixed> $attributes Attributes.
	 * @return array<string, mixed> The same attributes.
	 */
	public static function unchanged( array $attributes ): array {
		return $attributes;
	}

	/**
	 * Header v3 → v4: the old defaults, written onto a header that relied on them (F57).
	 *
	 * v4 defaults to full width with the site's side padding, where v3 was content width with none.
	 * A stored block omits defaults, so without this every existing header would have widened and
	 * moved its logo in. Idempotent: a value already stated is kept. Mirrors `pinned()` in the
	 * header's deprecations.
	 *
	 * @param array<string, mixed> $attributes Header attributes at v3.
	 * @return array<string, mixed> At v4.
	 */
	public static function header_v3_to_v4( array $attributes ): array {
		$attributes['width']              = $attributes['width'] ?? 'content';
		$attributes['paddingInlineStart'] = $attributes['paddingInlineStart'] ?? '0';
		$attributes['paddingInlineEnd']   = $attributes['paddingInlineEnd'] ?? '0';
		return $attributes;
	}

	/**
	 * Header v4 → v5: the old measure of its width, written onto a header that has one (ADR-144).
	 *
	 * From v5, Content and Wide measure the content, with the side padding outside, as a Row's width
	 * does. Up to v4 the padding was inside, so without this every such header would get wider. Full
	 * has no width to measure. Idempotent: a stated value is kept. Mirrors `measured()` in the header's
	 * deprecations.
	 *
	 * @param array<string, mixed> $attributes Header attributes at v4.
	 * @return array<string, mixed> At v5.
	 */
	public static function header_v4_to_v5( array $attributes ): array {
		if ( in_array( $attributes['width'] ?? null, array( 'content', 'wide' ), true ) ) {
			$attributes['widthIncludesPadding'] = $attributes['widthIncludesPadding'] ?? true;
		}
		return $attributes;
	}

	/**
	 * Migrate a stored document up to the current schema version.
	 *
	 * @param string               $subject    Block name, or a settings-document identifier.
	 * @param array<string, mixed> $attributes Stored data.
	 * @return array<string, mixed> Migrated data.
	 */
	public static function apply( string $subject, array $attributes ): array {
		$target = self::CURRENT[ $subject ] ?? null;
		if ( null === $target ) {
			return $attributes;
		}

		$version = isset( $attributes['schemaVersion'] ) && is_int( $attributes['schemaVersion'] )
			? $attributes['schemaVersion']
			: 1;

		// Data written by a *newer* version than this install understands is left alone.
		// Dropping or downgrading it would be destructive, and using it as-is degrades
		// gracefully: unknown keys simply produce no output.
		if ( $version >= $target ) {
			return $attributes;
		}

		$chain = self::$migrations[ $subject ] ?? array();
		while ( $version < $target ) {
			$step = $chain[ $version ] ?? null;
			if ( ! is_callable( $step ) ) {
				// A gap in the chain is a bug, but at render time the safe move is to stop
				// rather than to guess at the shape.
				break;
			}
			$attributes = $step( $attributes );
			++$version;
			$attributes['schemaVersion'] = $version;
		}

		return $attributes;
	}

	/**
	 * Register a migration step. Used by tests and by future versions.
	 *
	 * @param string   $subject      Block name, or a settings-document identifier.
	 * @param integer  $from_version Version this step migrates away from.
	 * @param callable $migrate      Receives and returns a data array.
	 * @return void
	 */
	public static function register( string $subject, int $from_version, callable $migrate ): void {
		self::$migrations[ $subject ][ $from_version ] = $migrate;
	}
}
