<?php
/**
 * Gravity Forms buttons take the site's button style.
 *
 * 0.2.x builds, 2026-11-21 (two client sites convert from Kadence; both use Gravity Forms).
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Content;

defined( 'ABSPATH' ) || exit;

/**
 * Marks a form's Submit, Next and Previous buttons as JumpBlocks buttons with the Primary preset.
 *
 * Under a Kadence site Gravity Forms buttons looked like the theme's buttons; converted, they fell back
 * to the browser's grey default, because neither Jumpstarter nor JumpBlocks styled them. Giving them the
 * Button block's classes and preset lets the stylesheet and Styles › Buttons do the rest, hover and focus
 * included, with no second copy of the button's CSS to drift. Previous takes Outline, the usual
 * secondary step in a multi-page form.
 *
 * Gravity Forms' own filters, so the form's markup and behavior are otherwise untouched (verified against
 * Gravity Forms 2.9: `gform_submit_button`, `gform_next_button` and `gform_previous_button` each pass the
 * button's HTML). Forms using Gravity Forms' Orbital theme style their buttons from its own variables at a
 * higher specificity and keep that look; this targets the plain "Gravity Forms 2.5" theme and no theme.
 *
 * `jumpblocks_style_gravity_forms_buttons` returns false to leave every form alone.
 */
final class GravityFormsButtons {

	/**
	 * Hooks.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_filter( 'gform_submit_button', array( self::class, 'submit' ), 10, 2 );
		add_filter( 'gform_next_button', array( self::class, 'submit' ), 10, 2 );
		add_filter( 'gform_previous_button', array( self::class, 'previous' ), 10, 2 );
	}

	/**
	 * Submit and Next: the Primary preset.
	 *
	 * @param mixed $html Button HTML.
	 * @param mixed $form Form array.
	 * @return mixed Button HTML.
	 */
	public static function submit( mixed $html, mixed $form = null ): mixed {
		return self::mark( $html, 'primary', $form );
	}

	/**
	 * Previous: the Outline preset.
	 *
	 * @param mixed $html Button HTML.
	 * @param mixed $form Form array.
	 * @return mixed Button HTML.
	 */
	public static function previous( mixed $html, mixed $form = null ): mixed {
		return self::mark( $html, 'outline', $form );
	}

	/**
	 * Add the Button block's classes and a preset to the first button or submit input.
	 *
	 * @param mixed  $html   Button HTML.
	 * @param string $preset Preset id.
	 * @param mixed  $form   Form array.
	 * @return mixed Button HTML.
	 */
	private static function mark( mixed $html, string $preset, mixed $form ): mixed {
		if ( ! is_string( $html ) || '' === $html || ! apply_filters( 'jumpblocks_style_gravity_forms_buttons', true, $form ) ) {
			return $html;
		}

		$tags = new \WP_HTML_Tag_Processor( $html );
		while ( $tags->next_tag() ) {
			$name = $tags->get_tag();
			$type = strtolower( (string) $tags->get_attribute( 'type' ) );
			if ( 'BUTTON' === $name || ( 'INPUT' === $name && in_array( $type, array( 'submit', 'button', 'image' ), true ) ) ) {
				if ( 'image' === $type ) {
					return $html;
				}
				$tags->add_class( 'jb-button' );
				$tags->add_class( 'wp-block-jumpblocks-button' );
				$tags->set_attribute( 'data-preset', $preset );
				self::enqueue();
				return $tags->get_updated_html();
			}
		}

		return $html;
	}

	/**
	 * The Button block's stylesheet, which conditional loading would otherwise leave out of a page with
	 * no Button block on it.
	 *
	 * @return void
	 */
	private static function enqueue(): void {
		$handle = generate_block_asset_handle( 'jumpblocks/button', 'style' );
		if ( wp_style_is( $handle, 'registered' ) ) {
			wp_enqueue_style( $handle );
		}
	}
}
