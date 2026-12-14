<?php
/**
 * JumpBlocks › Header: one click from the admin menu to Header Setup (ADR-129 addendum, 2026-11-23).
 *
 * Before this, a Header+ reached every page of a block theme only by Appearance › Editor ›
 * Patterns › Header, opening the part, knowing to insert the Header block, then running the wizard.
 * Michael found that on a fresh install and judged no real user would. Arriving from here,
 * `src/header-setup/switch.js` puts an empty Header+ in the part, whose placeholder says
 * "Jumpstart your header". The routing is `PartLauncher`'s.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * The JumpBlocks › Header launcher.
 */
final class HeaderLauncher extends PartLauncher {

	/**
	 * The area.
	 *
	 * @return string
	 */
	public static function area(): string {
		return 'header';
	}

	/**
	 * The menu label.
	 *
	 * @return string
	 */
	protected static function label(): string {
		return __( 'Header', 'jumpblocks' );
	}

	/**
	 * After Get Started and Styles.
	 *
	 * @return integer
	 */
	protected static function position(): int {
		return 2;
	}

	/**
	 * The screen's text without a header part.
	 *
	 * @param string $theme The theme's name.
	 * @return array{0: string, 1: string}
	 */
	protected static function explanations( string $theme ): array {
		return array(
			sprintf(
				/* translators: %s: theme name. */
				__( '%s has no header template part yet. Add one under Patterns › Header in the Site Editor, then come back here to build it with JumpBlocks.', 'jumpblocks' ),
				$theme
			),
			sprintf(
				/* translators: %s: theme name. */
				__( '%s builds its own header. A Header+ goes on every page through a block theme’s header template part, which this theme does not have. You can still add a Header+ to a page or a pattern, or switch to a block theme, such as Twenty Twenty-Five.', 'jumpblocks' ),
				$theme
			),
		);
	}
}
