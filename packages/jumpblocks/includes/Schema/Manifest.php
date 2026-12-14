<?php
/**
 * The schema manifest: what a machine writer may emit, read from the live block registry (ADR-115).
 *
 * `docs/schema/attributes.md` §8 has promised a generated, machine-readable schema since Milestone 1.
 * This is it. Built from the registry rather than from `block.json` files, so it includes the
 * attributes core's block supports add and the ones JumpBlocks Pro adds while Pro is active
 * (`JumpBlocksPro\Attributes`). The validator holds markup to it; the public schema reference is
 * generated from it.
 *
 * **The schema version is the editor's.** `versions.json` records the `SCHEMA_VERSION` each block's
 * editor stamps, and `tests/schema-versions.test.mjs` fails if it drifts from the JS. It is not
 * `Migrator::current()`: the header's migrations move settings between blocks, which only the editor
 * can do, so PHP's table deliberately has no header entry.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Schema;

use JumpBlocks\Blocks\Drawer;
use JumpBlocks\Icons\Library as Icons;
use JumpBlocks\Settings\Registry;
use JumpBlocks\Styles\Tokens;
use WP_Block_Type_Registry;

defined( 'ABSPATH' ) || exit;

/**
 * Builds the manifest.
 */
final class Manifest {

	/**
	 * Accepted values the editor offers but `block.json` must not list as an `enum`: WordPress drops
	 * a value that fails its `enum` when it renders, and that includes every per-screen object.
	 *
	 * @var array<string, array<string, array<int, string>>>
	 */
	private const VALUES = array(
		'jumpblocks/column'        => array(
			// Mirrors the Vertical setting in `blocks/column/index.js`.
			'justifyContent' => array( 'flex-start', 'center', 'flex-end', 'space-between' ),
		),
		// Choices only offered as a fixed set in the panel; anything else renders as the default or as
		// raw CSS (objectFit "banana" stretched the photo). Values from each panels.js (disco blkai-02).
		'jumpblocks/accordion'     => array(
			'iconStyle' => array( 'chevron', 'plus', 'arrow', 'none' ),
			'iconSide'  => array( 'start', 'end' ),
		),
		'jumpblocks/button'        => array(
			'alignment'    => array( 'start', 'center', 'end' ),
			// `top` stacks the icon above the label (disco-adv button-01); anything else renders as `before`.
			'iconPosition' => array( 'before', 'after', 'top' ),
			'width'        => array( 'auto', 'fixed', 'full' ),
		),
		'jumpblocks/divider'       => array(
			'dividerAlign' => array( 'start', 'center', 'end' ),
		),
		'jumpblocks/icon'          => array(
			'alignment' => array( 'flex-start', 'center', 'flex-end' ),
		),
		'jumpblocks/image'         => array(
			'objectFit' => array( 'cover', 'contain', 'fill' ),
		),
		// Pro's Modal+: the corners render.php allow-lists (disco proai-07). Inert without Pro.
		// Pro's Countdown+: per screen since disco-adv pro-06, so the enum lives here, not in block.json.
		'jumpblocks/countdown'     => array(
			'align' => array( 'start', 'center', 'end' ),
		),
		'jumpblocks/modal'         => array(
			'closePlacement' => array( 'top-left', 'top-right', 'bottom-left', 'bottom-right' ),
		),
		'jumpblocks/list'          => array(
			// The bullet shapes, icon and none: the gate list/render.php checks.
			'markerStyle' => array( 'disc', 'circle', 'square', 'arrow', 'dash', 'icon', 'none' ),
			'markerShape' => array( 'disc', 'circle', 'square', 'arrow', 'dash' ),
		),
		// The values each render.php gates on; anything else silently renders as the default.
		'jumpblocks/header'        => array(
			// Menu position (Michael 2026-12-10): the panel offers the first three (Left, Center, Right). Still valid
			// for saved headers, listed last: `between` (Spread, retired, renders as Center) and grouped `center`
			// (no longer offered since disco feedback 1).
			'justifyContent' => array( 'start', 'menu-center', 'end', 'between', 'center' ),
			'sticky'         => array( 'off', 'on', 'after-scroll' ),
			// `top` reaches the drawer through block context even though the bar only tells left from right.
			'drawerSide'     => array( 'left', 'right', 'top' ),
		),
		'jumpblocks/header-drawer' => array(
			'side'           => array( 'left', 'right', 'top' ),
			'widthMode'      => array( 'custom', 'full', 'auto' ),
			'transitionType' => array( 'slide', 'fade', 'slide-fade', 'reveal' ),
		),
	);

	/**
	 * Header+ attributes whose setting moved to Drawer+ (header v1→v2 and v2→v3). Still read for old
	 * content, so not removed, but a writer should put them on the drawer: get-block-schema shows
	 * `moved` and the validator warns `moved-attribute` (disco-adv site-ai-10). `drawerSide` is not
	 * here: the header still passes it to the drawer as context.
	 *
	 * @var array<string, array<string, string>>
	 */
	private const MOVED = array(
		'jumpblocks/header' => array(
			'drawerWidth'      => 'jumpblocks/header-drawer.width',
			'drawerBackground' => 'jumpblocks/header-drawer.background',
			'drawerScrim'      => 'jumpblocks/header-drawer.scrim',
			'triggerStyle'     => 'jumpblocks/header-drawer.triggerStyle',
			'closeIcon'        => 'jumpblocks/header-drawer.closeIcon',
		),
	);
	/**
	 * Blocks kept for saved content but hidden from the inserter, and the block to write instead.
	 * get-block-schema says `retired`; the validator warns `retired-block` (disco-adv blkai-10).
	 *
	 * @var array<string, string>
	 */
	private const RETIRED = array(
		// Hidden since Row+ (ADR-019); still rendered so saved pages keep working.
		'jumpblocks/container' => 'jumpblocks/row',
		// Pro: Stat+ draws the ring and the bar now; hidden from the inserter (disco-adv proai-09).
		'jumpblocks/progress'  => 'jumpblocks/stat',
	);

	/**
	 * Attributes declared (so old content keeps them) that nothing renders, or that another setting
	 * overwrites. A writer should leave them out: `unused` in get-block-schema, an `unused-attribute`
	 * warning from the validator (disco-adv row-05, row-06, map-02). Not removed: that needs a
	 * deprecation, which is Michael's call.
	 *
	 * @var array<string, array<string, string>>
	 */
	private const UNUSED = array(
		'jumpblocks/row' => array(
			'direction'            => 'Nothing reads it: columns are always a grid in source order. Use collapseOrder to reverse a stacked Row.',
			'backgroundVideoRatio' => 'Nothing reads it: a background video covers the Row.',
		),
		'jumpblocks/map' => array(
			'maxWidth' => 'Overwritten by width (content, wide or full).',
		),
	);

	/**
	 * The types an array's items may have, kept out of `block.json` for the same reason: WordPress
	 * would drop the whole array over one item.
	 *
	 * @var array<string, array<string, array<int, string>>>
	 */
	private const ITEMS = array(
		'jumpblocks/table' => array(
			// `42%`, or null for a column left alone. A bare number is not a CSS width, so it did nothing.
			'columnWidths' => array( 'string', 'null' ),
		),
	);

	/**
	 * Attributes that store an icon name (`set/name`, e.g. `lucide/heart`): `format: icon` in the
	 * manifest, checked against its `icons` list. An unknown name renders nothing (disco blkai-01).
	 */
	private const ICON_ATTRIBUTES = array( 'iconName', 'titleIcon', 'markerIcon', 'triggerPlayIcon' );

	/**
	 * Attributes holding a moment: ISO 8601 with its offset, the shape the editor's date field stores
	 * (`format: date-time`). "soonish" rendered nothing and a date with no offset ended hours early
	 * (disco proai-01).
	 */
	private const DATE_ATTRIBUTES = array(
		'jumpblocks/countdown' => array( 'endsAt', 'since' ),
	);

	/**
	 * The manifest for every registered JumpBlocks block.
	 *
	 * @return array{blocks: array<string, array<string, mixed>>, tokens: array<int, string>, icons: array<int, string>} Manifest.
	 */
	public static function build(): array {
		$versions = self::versions();
		$blocks   = array();
		// Values resolved outside block.json: the menu button shapes (Drawer, stored on both blocks) and button presets.
		$gated = array(
			'jumpblocks/header'        => Drawer::accepted(),
			'jumpblocks/header-drawer' => Drawer::accepted(),
			// The site's button presets; render.php turns any other name into the first (disco site-ai-06).
			'jumpblocks/button'        => array( 'preset' => array_keys( Registry::section( 'buttons' )['scopes']['presets'] ?? array() ) ),
			// Pro's Modal+ trigger uses the same presets and the same fallback (disco proai-07).
			'jumpblocks/modal'         => array( 'triggerPreset' => array_keys( Registry::section( 'buttons' )['scopes']['presets'] ?? array() ) ),
			// Pro's Show More+ toggle, unset = text link (disco-adv pro-02).
			'jumpblocks/show-more'     => array( 'buttonPreset' => array_keys( Registry::section( 'buttons' )['scopes']['presets'] ?? array() ) ),
		);
		foreach ( WP_Block_Type_Registry::get_instance()->get_all_registered() as $name => $type ) {
			if ( ! str_starts_with( $name, 'jumpblocks/' ) ) {
				continue;
			}
			$attributes = array();
			foreach ( (array) $type->attributes as $attribute => $schema ) {
				$entry = array();
				if ( isset( $schema['type'] ) ) {
					$entry['type'] = array_values( (array) $schema['type'] );
				}
				// An array's `enum` lists what each item may be: block.json's `items.enum` (disco proai-03).
				$values = $schema['enum'] ?? self::VALUES[ $name ][ $attribute ] ?? $gated[ $name ][ $attribute ] ?? $schema['items']['enum'] ?? null;
				if ( is_array( $values ) ) {
					$entry['enum'] = array_values( $values );
				}
				if ( in_array( $attribute, self::ICON_ATTRIBUTES, true ) ) {
					$entry['format'] = 'icon';
				} elseif ( in_array( $attribute, self::DATE_ATTRIBUTES[ $name ] ?? array(), true ) ) {
					$entry['format'] = 'date-time';
				}
				if ( isset( self::ITEMS[ $name ][ $attribute ] ) ) {
					$entry['items'] = self::ITEMS[ $name ][ $attribute ];
				}
				if ( array_key_exists( 'default', $schema ) ) {
					$entry['default'] = $schema['default'];
				}
				if ( isset( self::MOVED[ $name ][ $attribute ] ) ) {
					$entry['moved'] = self::MOVED[ $name ][ $attribute ];
				}
				if ( isset( self::UNUSED[ $name ][ $attribute ] ) ) {
					$entry['unused'] = self::UNUSED[ $name ][ $attribute ];
				} elseif ( 'pushToEnd' === $attribute ) {
					// On every block that can sit in a header: no-op since Menu position (Michael 2026-12-10).
					$entry['unused'] = 'Nothing reads it: in a header, every block after the menu sits at the bar\'s end by itself (Header+ justifyContent is the menu\'s position).';
				}
				$attributes[ $attribute ] = $entry;
			}
			ksort( $attributes );
			$blocks[ $name ] = array(
				'title'      => (string) $type->title,
				'current'    => $versions[ $name ] ?? 1,
				'parent'     => is_array( $type->parent ) ? array_values( $type->parent ) : null,
				'ancestor'   => is_array( $type->ancestor ) ? array_values( $type->ancestor ) : null,
				'attributes' => $attributes,
			);
			if ( isset( self::RETIRED[ $name ] ) ) {
				$blocks[ $name ]['retired'] = self::RETIRED[ $name ];
			}
		}
		ksort( $blocks );

		return array(
			'blocks' => $blocks,
			'tokens' => Tokens::known_ids(),
			'icons'  => Icons::names(),
		);
	}

	/**
	 * Block name => the schema version its editor stamps. Pro adds its own through the filter.
	 *
	 * @return array<string, int> Versions.
	 */
	public static function versions(): array {
		static $versions = null;
		if ( null === $versions ) {
			// Reads a file shipped beside this class, never a URL.
			$read     = json_decode( (string) file_get_contents( __DIR__ . '/versions.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			$versions = is_array( $read ) ? array_map( 'intval', $read ) : array();
		}

		/**
		 * Filters the schema version each block's editor stamps.
		 *
		 * @param array<string, int> $versions Block name => version.
		 */
		return (array) apply_filters( 'jumpblocks_schema_versions', $versions );
	}
}
