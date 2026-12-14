<?php
/**
 * Drawer extras (ADR-120): blocks always in the header's tray.
 *
 * A plain group. What it looks like is decided by where it is (`header/style.css`): the tray itself
 * while the header is a bar, and a group at the end of the drawer's tray once the header collapses.
 * The runtime finds it by class to send the menu button's focus and `aria-controls` to it on a wide
 * screen, so it carries an id derived from its own `uniqueId`.
 *
 * @package JumpBlocks
 *
 * @var array<string, mixed> $attributes Block attributes.
 * @var string               $content    Rendered inner blocks.
 */

declare( strict_types = 1 );

use JumpBlocks\Blocks\Renderer;

defined( 'ABSPATH' ) || exit;

if ( '' === trim( $content ) ) {
	return;
}

$jumpblocks_prepared = Renderer::prepare( 'jumpblocks/header-drawer-extras', $attributes, array() );
$jumpblocks_attrs    = $jumpblocks_prepared['attributes'];

$jumpblocks_id = 'jb-header-extras-' . ( is_string( $jumpblocks_attrs['uniqueId'] ?? null ) ? $jumpblocks_attrs['uniqueId'] : 'x' );

printf(
	'<div %1$s id="%2$s" tabindex="-1">%3$s</div>',
	Renderer::wrapper_for( $jumpblocks_prepared, array( 'class' => 'jb-header__extras' ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() escapes.
	esc_attr( $jumpblocks_id ),
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already rendered and escaped.
);
