<?php
/**
 * Site-wide defaults List+ reads when a block sets nothing (Styles › Content › Lists).
 *
 * One reader for both surfaces: the renderer calls it, and `Editor\Settings` ships the same value to
 * the editor, so an unset list shows one marker in the canvas and on the page (Principle 5).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Blocks;

use JumpBlocks\Settings\Design;

defined( 'ABSPATH' ) || exit;

/**
 * List+'s site defaults.
 */
final class ListDefaults {

	/**
	 * Bullets a site may default to. Arrow added with the block's (QA 2026-11-20). Icon is left out: it needs an icon chosen per list.
	 */
	public const MARKERS = array( 'disc', 'circle', 'square', 'arrow', 'dash', 'none' );

	/**
	 * The marker an unset, unordered List+ shows. Stored only — unset means a disc, as before.
	 *
	 * @return string Marker style.
	 */
	public static function marker(): string {
		$stored = Design::get()['content']['listMarker'] ?? null;
		return is_string( $stored ) && in_array( $stored, self::MARKERS, true ) ? $stored : 'disc';
	}
}
