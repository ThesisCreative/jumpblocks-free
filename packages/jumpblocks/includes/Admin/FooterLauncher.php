<?php
/**
 * JumpBlocks › Footer: the theme's footer part, with a choice of footer layouts (ADR-131).
 *
 * The footer's counterpart to JumpBlocks › Header, without a wizard: Michael asked for "a few preset
 * layouts", not a setup builder. Arriving from here, `src/header-setup/launch.js` offers the
 * JumpBlocks footer patterns (`Content\Patterns`, "Footer: …") when the part has no JumpBlocks
 * blocks yet. Choosing one replaces the part's blocks, unsaved and Undo-able. The routing is
 * `PartLauncher`'s.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * The JumpBlocks › Footer launcher.
 */
final class FooterLauncher extends PartLauncher {

	/**
	 * The area.
	 *
	 * @return string
	 */
	public static function area(): string {
		return 'footer';
	}

	/**
	 * The menu label.
	 *
	 * @return string
	 */
	protected static function label(): string {
		return __( 'Footer', 'jumpblocks' );
	}

	/**
	 * After Header.
	 *
	 * @return integer
	 */
	protected static function position(): int {
		return 3;
	}

	/**
	 * Make the shared "Social profiles" pattern before the footer layouts open, so the layouts place
	 * it rather than icons of their own (ADR-129 addendum). Here, on the user's click, and not when the
	 * layouts are registered, which happens on every admin request. Not when a theme's own footer
	 * screen is the destination: that is the theme's business.
	 *
	 * @return void
	 */
	protected static function prepare(): void {
		if ( '' === self::theme_screen() ) {
			\JumpBlocks\Content\SocialProfiles::id( true );
		}
	}

	/**
	 * The screen's text without a footer part.
	 *
	 * @param string $theme The theme's name.
	 * @return array{0: string, 1: string}
	 */
	protected static function explanations( string $theme ): array {
		return array(
			sprintf(
				/* translators: %s: theme name. */
				__( '%s has no footer template part yet. Add one under Patterns › Footer in the Site Editor, then come back here to choose a JumpBlocks layout for it.', 'jumpblocks' ),
				$theme
			),
			sprintf(
				/* translators: %s: theme name. */
				__( '%s builds its own footer. A JumpBlocks footer goes on every page through a block theme’s footer template part, which this theme does not have. You can still use the JumpBlocks footer patterns on a page, or switch to a block theme, such as Twenty Twenty-Five.', 'jumpblocks' ),
				$theme
			),
		);
	}
}
