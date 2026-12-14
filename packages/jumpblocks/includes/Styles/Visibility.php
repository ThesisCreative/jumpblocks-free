<?php
/**
 * Per-device visibility — the one place this plugin uses **exclusive** breakpoint ranges.
 *
 * ADR-017.
 *
 * ## Why this breaks the cascade on purpose
 *
 * Every other responsive value here is desktop-first with **overlapping** `max-width` queries
 * (`breakpoints.md`): a value set at tablet also applies at mobile unless mobile overrides it.
 * That is right for *values* — a heading made smaller for tablet should stay smaller on a phone,
 * and requiring the designer to restate it would be tedious and error-prone.
 *
 * It is wrong for *presence*. "Hide on tablet" means tablet. Under overlapping ranges it would
 * also hide the block on mobile, and the only escape would be an explicit re-show at mobile —
 * three toggles that look independent and are not. That is precisely the trap `BoxSpacingControl`
 * hit when four margin fields sat behind four separate breakpoint switchers, and the lesson was
 * that implied independence is worse than none.
 *
 * So visibility generates exclusive ranges:
 *
 * | Toggle          | Query                                             |
 * | --------------- | ------------------------------------------------- |
 * | Hide on desktop | `(min-width: tablet + 1)`                         |
 * | Hide on tablet  | `(min-width: mobile + 1) and (max-width: tablet)`  |
 * | Hide on mobile  | `(max-width: mobile)`                             |
 *
 * Boundaries are computed from the same breakpoint tokens, never hardcoded, so a site overriding
 * them still gets correct queries.
 *
 * **If you are here to make this consistent with the cascade: don't.** The inconsistency is the
 * feature.
 *
 * ## What this is not
 *
 * `display: none` is a display rule, not access control. The markup still ships to every device.
 * The panel says so in plain language, because a user hiding a block "from mobile visitors" who
 * assumes the content is therefore private has been misled by us, not by CSS.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Styles;

defined( 'ABSPATH' ) || exit;

/**
 * Generates exclusive-range `display: none` rules for the three device toggles.
 */
final class Visibility {

	/**
	 * Attribute => the breakpoint band it hides.
	 *
	 * @var array<string, string>
	 */
	private const TOGGLES = array(
		'hideOnDesktop' => 'desktop',
		'hideOnTablet'  => 'tablet',
		'hideOnMobile'  => 'mobile',
	);

	/**
	 * Placement toggles => the value of `--jb-header-collapsed` where the block is hidden.
	 *
	 * @var array<string, string>
	 */
	private const PLACEMENT = array(
		'hideInRail'   => '0',
		'hideInDrawer' => '1',
	);

	/**
	 * CSS hiding this instance on the devices its attributes ask for.
	 *
	 * @param array<string, mixed> $attributes     Block attributes.
	 * @param string               $instance_class Instance class, without the leading dot.
	 * @return string CSS, or an empty string when nothing is hidden.
	 */
	public static function css( array $attributes, string $instance_class ): string {
		if ( '' === $instance_class ) {
			return '';
		}

		$css = '';
		foreach ( self::TOGGLES as $attribute => $band ) {
			if ( empty( $attributes[ $attribute ] ) ) {
				continue;
			}
			$query = self::band_query( $band );
			if ( null === $query ) {
				continue;
			}
			$css .= sprintf( '@media %s{.%s{display:none}}', $query, $instance_class );
		}

		/*
		 * Where it is shown, rather than on what screen (2026-11-21, the Paige header). A block in
		 * a header is either in its rail or in its drawer, and which one is the header's collapse
		 * setting's business, not the device's: Auto Detect folds a header into its drawer at a
		 * desktop width, and a header that collapses only on phones keeps its rail on a tablet.
		 * `--jb-header-collapsed` is what the header itself reads: 1 in the drawer (and always in
		 * Drawer extras), 0 in the rail. Scoped to `.jb-header`, so outside a header these do
		 * nothing; the editor offers them only inside one.
		 */
		foreach ( self::PLACEMENT as $attribute => $collapsed ) {
			if ( ! empty( $attributes[ $attribute ] ) ) {
				$css .= sprintf( '@container style(--jb-header-collapsed: %s){.jb-header .%s{display:none}}', $collapsed, $instance_class );
			}
		}

		return $css;
	}

	/**
	 * The exclusive media query for one device band.
	 *
	 * **Public because a track list has to agree with it.** Tabs+ builds its tab row from
	 * `repeat( var( --jb-tabs-count ), max-content )`, so hiding a pane has to drop a track as well
	 * as a box — and it must drop it over exactly the range this class hides over. Two places
	 * computing "what is tablet" from the same tokens would be one place too many.
	 *
	 * @param string $band Device band: `desktop`, `tablet` or `mobile`.
	 * @return string|null The query, or null when the breakpoint tokens are unusable.
	 */
	public static function band_query( string $band ): ?string {
		$values = Breakpoints::get();
		$tablet = self::pixels( $values['tablet'] ?? null );
		$mobile = self::pixels( $values['mobile'] ?? null );

		if ( null === $tablet || null === $mobile ) {
			return null;
		}

		switch ( $band ) {
			case 'desktop':
				return sprintf( '(min-width: %dpx)', $tablet + 1 );
			case 'tablet':
				return sprintf( '(min-width: %dpx) and (max-width: %dpx)', $mobile + 1, $tablet );
			case 'mobile':
				return sprintf( '(max-width: %dpx)', $mobile );
		}

		return null;
	}

	/**
	 * A breakpoint token as a whole number of pixels.
	 *
	 * Exclusive ranges need arithmetic (`token + 1`), which a bare CSS length cannot give us, so
	 * this is the one place a breakpoint is read as a number rather than passed through. Anything
	 * not expressed in pixels yields null and the rule is skipped — silently emitting a wrong
	 * boundary would hide a block on the wrong device, which is worse than not hiding it.
	 *
	 * @param mixed $value Breakpoint token value.
	 * @return integer|null Pixels, or null when not a pixel length.
	 */
	private static function pixels( mixed $value ): ?int {
		if ( ! is_string( $value ) || ! preg_match( '/^(\d+)px$/', trim( $value ), $matches ) ) {
			return null;
		}
		return (int) $matches[1];
	}
}
