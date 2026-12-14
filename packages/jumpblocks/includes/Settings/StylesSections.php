<?php
/**
 * The Styles page sections ADR-109 added: Gradients, Spacing, Shape, Content and Focus.
 *
 * Declared through `Registry::register()` like every other section. Kept in their own class only so
 * the registry file stays readable.
 *
 * **New settings emit CSS only once someone sets them** (ADR-109 §7). The spec's values are the
 * presets each row offers; until a value is stored, the site keeps its current look and the editor
 * says it follows the theme. `Styles\BaseLayer::styles_page_rules()` reads the stored document for
 * that reason, not the resolved values.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the sections.
 */
final class StylesSections {

	/**
	 * The four gradient presets.
	 */
	public const GRADIENTS = array( 'g1', 'g2', 'g3', 'g4' );

	/**
	 * Where a gradient preset is used: role => label.
	 *
	 * @return array<string, string>
	 */
	public static function roles(): array {
		return array(
			'background' => __( 'Backgrounds', 'jumpblocks' ),
			'button'     => __( 'Buttons', 'jumpblocks' ),
			'text'       => __( 'Text', 'jumpblocks' ),
			'overlay'    => __( 'Image overlays', 'jumpblocks' ),
			// No default: unset, Highlight+ follows Text (Michael, 2026-11-19).
			'highlight'  => __( 'Highlight+', 'jumpblocks' ),
		);
	}

	/**
	 * Each use's gradient as stored stops, for the editor: what a block's unset gradient falls back
	 * to, so its panel shows the gradient the page draws. Mirrors `BaseLayer`: only a stored
	 * Gradients document emits anything (ADR-109), and only a preset with both ends.
	 *
	 * @return array<string, array{type: string, angle: string|null, from: mixed, to: mixed}> Role => gradient.
	 */
	public static function role_gradients(): array {
		$doc = \JumpBlocks\Settings\Design::get();
		if ( empty( $doc['gradients'] ) ) {
			return array();
		}
		$values = \JumpBlocks\Settings\Design::values( 'gradients' );
		$out    = array();
		foreach ( array_keys( self::roles() ) as $role ) {
			$id = $values[ 'role' . ucfirst( $role ) ] ?? null;
			if ( ! is_string( $id ) || empty( $values[ "{$id}From" ] ) || empty( $values[ "{$id}To" ] ) ) {
				continue;
			}
			$out[ $role ] = array(
				'type'  => 'radial' === ( $values[ "{$id}Type" ] ?? null ) ? 'radial' : 'linear',
				'angle' => $values[ "{$id}Angle" ] ?? null,
				'from'  => $values[ "{$id}From" ],
				'to'    => $values[ "{$id}To" ],
			);
		}
		return $out;
	}

	/**
	 * Register all five.
	 *
	 * @return void
	 */
	public static function register(): void {
		self::gradients();
		self::spacing();
		self::shape();
		self::content();
		self::focus();
	}

	/**
	 * A length field.
	 *
	 * @param string $label Label.
	 * @param string $group Group, or ''.
	 * @return array<string, mixed>
	 */
	private static function length( string $label, string $group = '' ): array {
		return array_filter(
			array(
				'type'  => 'length',
				'label' => $label,
				'group' => $group,
			)
		);
	}

	/**
	 * An angle field, drawn as the same degree slider as the Button preset's gradient angle (F26).
	 *
	 * @param string $label Label.
	 * @param string $group Group, or ''.
	 * @return array<string, mixed>
	 */
	private static function angle( string $label, string $group = '' ): array {
		return array_filter(
			array(
				'type'    => 'angle',
				'control' => 'range',
				'range'   => array(
					'unit'  => 'deg',
					'min'   => 0,
					'max'   => 360,
					'tools' => true,
				),
				'label'   => $label,
				'group'   => $group,
			)
		);
	}

	/**
	 * A color field.
	 *
	 * @param string $label Label.
	 * @param string $group Group, or ''.
	 * @return array<string, mixed>
	 */
	private static function color( string $label, string $group = '' ): array {
		return array_filter(
			array(
				'type'  => 'color',
				'label' => $label,
				'group' => $group,
			)
		);
	}

	/**
	 * An enum field.
	 *
	 * @param string             $label   Label.
	 * @param array<int, string> $options Options.
	 * @param string             $group   Group, or ''.
	 * @return array<string, mixed>
	 */
	private static function choice( string $label, array $options, string $group = '' ): array {
		return array_filter(
			array(
				'type'    => 'enum',
				'label'   => $label,
				'options' => $options,
				'group'   => $group,
			)
		);
	}

	/**
	 * A gradient's name: the one someone gave it, or "Gradient N".
	 *
	 * @param string $id Gradient id, `g1` … `g4`.
	 * @return string Name.
	 */
	public static function gradient_name( string $id ): string {
		$stored = \JumpBlocks\Settings\Design::get()['gradients']['names'][ $id ] ?? null;
		return is_string( $stored ) && '' !== trim( $stored ) ? $stored : self::default_gradient_name( $id );
	}

	/**
	 * "Gradient N", the name of a gradient nobody named.
	 *
	 * @param string $id Gradient id, `g1` … `g4`.
	 * @return string Name.
	 */
	public static function default_gradient_name( string $id ): string {
		/* translators: %d: gradient number, 1 to 4. */
		return sprintf( __( 'Gradient %d', 'jumpblocks' ), (int) substr( $id, 1 ) );
	}

	/**
	 * Gradients: four presets, and which one each use starts from (§4.2).
	 *
	 * @return void
	 */
	private static function gradients(): void {
		// Default names only: the stored ones are read at render time, never while registering.
		$names    = array_combine( self::GRADIENTS, array_map( array( self::class, 'default_gradient_name' ), self::GRADIENTS ) );
		$defaults = array(
			'g1' => array( 'color.primary', null, 'color.secondary', '135deg' ),
			// Two colors each (Michael, 2026-12-10): a shipped middle came back whenever it was removed.
			'g2' => array( 'color.secondary', null, 'color.base', '90deg' ),
			'g3' => array( 'color.contrast', null, 'color.primary', '180deg' ),
			'g4' => array( 'color.accent', null, 'color.base', '135deg' ),
		);

		$fields = array();
		$groups = array();
		foreach ( self::GRADIENTS as $id ) {
			$groups[ $id ]                   = array( 'label' => $names[ $id ] );
			list( $from, $via, $to, $angle ) = $defaults[ $id ];

			$fields[ "{$id}From" ]         = array_merge( self::color( __( 'Start', 'jumpblocks' ), $id ), array( 'default' => $from ) );
			$fields[ "{$id}Via" ]          = array_filter( array_merge( self::color( __( 'Middle', 'jumpblocks' ), $id ), array( 'default' => $via ) ) );
			$fields[ "{$id}To" ]           = array_merge( self::color( __( 'End', 'jumpblocks' ), $id ), array( 'default' => $to ) );
			$fields[ "{$id}Angle" ]        = array_merge( self::angle( __( 'Angle', 'jumpblocks' ), $id ), array( 'default' => $angle ) );
			$fields[ "{$id}Type" ]         = self::choice( __( 'Shape', 'jumpblocks' ), array( 'linear', 'radial' ), $id );
			$fields[ "{$id}FromPosition" ] = self::length( __( 'Start position', 'jumpblocks' ), $id );
			$fields[ "{$id}ViaPosition" ]  = self::length( __( 'Middle position', 'jumpblocks' ), $id );
			$fields[ "{$id}ToPosition" ]   = self::length( __( 'End position', 'jumpblocks' ), $id );
		}

		// A name per gradient, edited on its tab (2026-11-16): "Brand" and "Sunset" stopped fitting
		// the moment someone changed the colors. Unset, each is "Gradient N".
		$fields['names'] = array(
			'type'   => 'map',
			'group'  => 'roles',
			'label'  => __( 'Names', 'jumpblocks' ),
			'keys'   => self::GRADIENTS,
			'values' => 'text',
		);

		$groups['roles'] = array( 'label' => __( 'Where they’re used', 'jumpblocks' ) );
		$role_defaults   = array(
			'background' => 'g1',
			'button'     => 'g1',
			'text'       => 'g2',
			'overlay'    => 'g3',
		);
		foreach ( self::roles() as $role => $label ) {
			$fields[ 'role' . ucfirst( $role ) ] = array_merge(
				self::choice( $label, self::GRADIENTS, 'roles' ),
				isset( $role_defaults[ $role ] ) ? array( 'default' => $role_defaults[ $role ] ) : array()
			);
		}

		Registry::register(
			'gradients',
			array(
				'title'       => __( 'Gradients', 'jumpblocks' ),
				'description' => __( 'Four gradients, and which one each kind of block starts from.', 'jumpblocks' ),
				'priority'    => 12,
				'groups'      => $groups,
				'fields'      => $fields,
			)
		);
	}

	/**
	 * Spacing: layout gaps and the in-text rules (§4.4).
	 *
	 * @return void
	 */
	private static function spacing(): void {
		Registry::register(
			'spacing',
			array(
				'title'       => __( 'Spacing', 'jumpblocks' ),
				'description' => __( 'The space between and inside blocks, and between the parts of a post.', 'jumpblocks' ),
				'priority'    => 18,
				'groups'      => array(
					'layout' => array( 'label' => __( 'Layout', 'jumpblocks' ) ),
					'text'   => array( 'label' => __( 'In text', 'jumpblocks' ) ),
				),
				'fields'      => array(
					// Vertical spacing is the key `sectionPadding`: the top and bottom padding of a Row
					// (2026-11-16, Michael: the space between sections, which "Between blocks" was
					// mistaken for). Row and column spacing are a new Row's two gaps, set apart.
					'sectionPadding' => self::length( __( 'Vertical spacing', 'jumpblocks' ), 'layout' ),
					'columnSpacing'  => self::length( __( 'Column spacing', 'jumpblocks' ), 'layout' ),
					'rowSpacing'     => self::length( __( 'Row spacing', 'jumpblocks' ), 'layout' ),
					'cardPadding'    => self::length( __( 'Inside cards', 'jumpblocks' ), 'layout' ),
					'paragraphs'     => self::length( __( 'Between paragraphs', 'jumpblocks' ), 'text' ),
					'beforeHeadings' => self::length( __( 'Before headings', 'jumpblocks' ), 'text' ),
					'listItems'      => self::length( __( 'Between list items', 'jumpblocks' ), 'text' ),
					'aroundMedia'    => self::length( __( 'Around images & quotes', 'jumpblocks' ), 'text' ),
				),
			)
		);
	}

	/**
	 * Shape: the corner scale and the shadow (§4.6).
	 *
	 * @return void
	 */
	private static function shape(): void {
		Registry::register(
			'shape',
			array(
				'title'       => __( 'Shape', 'jumpblocks' ),
				'description' => __( 'How round corners are, and how shadows fall, everywhere that follows Shape.', 'jumpblocks' ),
				'priority'    => 22,
				'groups'      => array(
					'corners' => array( 'label' => __( 'Corners', 'jumpblocks' ) ),
					'shadow'  => array( 'label' => __( 'Shadow', 'jumpblocks' ) ),
				),
				'fields'      => array(
					'corners'      => self::choice( __( 'Corners', 'jumpblocks' ), array( 'none', 'subtle', 'rounded', 'soft' ), 'corners' ),
					'radiusSmall'  => self::length( __( 'Small', 'jumpblocks' ), 'corners' ),
					'radiusMedium' => self::length( __( 'Medium', 'jumpblocks' ), 'corners' ),
					'radiusLarge'  => self::length( __( 'Large', 'jumpblocks' ), 'corners' ),
					'shadow'       => self::choice( __( 'Shadow', 'jumpblocks' ), array( 'none', 'soft', 'lifted', 'crisp' ), 'shadow' ),
					'shadowX'      => self::length( __( 'X', 'jumpblocks' ), 'shadow' ),
					'shadowY'      => self::length( __( 'Y', 'jumpblocks' ), 'shadow' ),
					'shadowBlur'   => self::length( __( 'Blur', 'jumpblocks' ), 'shadow' ),
					'shadowSpread' => self::length( __( 'Spread', 'jumpblocks' ), 'shadow' ),
					'shadowColor'  => self::color( __( 'Shadow color', 'jumpblocks' ), 'shadow' ),
				),
			)
		);
	}

	/**
	 * Content: captions, quotes, tables and lists (§4.10). Tables and Lists style Table+ and List
	 * Pro only (ADR-109).
	 *
	 * @return void
	 */
	private static function content(): void {
		Registry::register(
			'content',
			array(
				'title'       => __( 'Content', 'jumpblocks' ),
				'description' => __( 'Captions, quotes, tables and lists.', 'jumpblocks' ),
				/*
				 * Only what reaches a page site-wide. Striped rows, the header style, table lines and the
				 * list marker are choices on each Table+ and List+ block; a site default for them
				 * would be a stored value nothing draws.
				 */
				'priority'    => 45,
				'groups'      => array(
					'captions' => array( 'label' => __( 'Captions', 'jumpblocks' ) ),
					'quotes'   => array( 'label' => __( 'Quotes', 'jumpblocks' ) ),
					'tables'   => array( 'label' => __( 'Tables', 'jumpblocks' ) ),
					'lists'    => array( 'label' => __( 'Lists', 'jumpblocks' ) ),
				),
				'fields'      => array(
					'captionSize'  => self::length( __( 'Size', 'jumpblocks' ), 'captions' ),
					'captionColor' => self::color( __( 'Color', 'jumpblocks' ), 'captions' ),
					'captionAlign' => self::choice( __( 'Alignment', 'jumpblocks' ), array( 'left', 'center' ), 'captions' ),
					'captionStyle' => self::choice( __( 'Style', 'jumpblocks' ), array( 'normal', 'italic' ), 'captions' ),
					'quoteStyle'   => self::choice( __( 'Style', 'jumpblocks' ), array( 'border', 'icon', 'plain' ), 'quotes' ),
					'quoteColor'   => self::color( __( 'Border or icon color', 'jumpblocks' ), 'quotes' ),
					'quoteBorder'  => self::length( __( 'Border width', 'jumpblocks' ), 'quotes' ),
					'quoteSize'    => self::length( __( 'Text size', 'jumpblocks' ), 'quotes' ),
					'quoteItalic'  => array(
						'type'  => 'boolean',
						'label' => __( 'Italic', 'jumpblocks' ),
						'group' => 'quotes',
					),
					'tableStripe'  => self::color( __( 'Stripe color', 'jumpblocks' ), 'tables' ),
					'tablePadding' => self::length( __( 'Cell padding', 'jumpblocks' ), 'tables' ),
					// The bullet a new List+ starts with (2026-11-16). Unset, it is a disc, as before.
					'listMarker'   => self::choice( __( 'Marker', 'jumpblocks' ), \JumpBlocks\Blocks\ListDefaults::MARKERS, 'lists' ),
					'listColor'    => self::color( __( 'Marker color', 'jumpblocks' ), 'lists' ),
					'listIndent'   => self::length( __( 'Indent', 'jumpblocks' ), 'lists' ),
				),
			)
		);
	}

	/**
	 * Focus: one ring for the whole site (§4.11).
	 *
	 * @return void
	 */
	private static function focus(): void {
		Registry::register(
			'focus',
			array(
				'title'       => __( 'Focus', 'jumpblocks' ),
				'description' => __( 'The ring keyboard users see on whatever has focus.', 'jumpblocks' ),
				'priority'    => 48,
				'fields'      => array(
					'color'     => self::color( __( 'Ring color', 'jumpblocks' ) ),
					'thickness' => self::length( __( 'Thickness', 'jumpblocks' ) ),
					'gap'       => self::length( __( 'Gap', 'jumpblocks' ) ),
					// Double is CSS's own double outline; Glow is a solid ring with a soft halo (Michael,
					// 2026-11-23). Glow keeps its outline so forced-colors mode, which drops shadows,
					// still shows focus.
					'style'     => self::choice( __( 'Style', 'jumpblocks' ), array( 'solid', 'dashed', 'dotted', 'double', 'glow' ) ),
					'softness'  => self::length( __( 'Softness', 'jumpblocks' ) ),
					'corners'   => self::choice( __( 'Corners', 'jumpblocks' ), array( 'match', 'square' ) ),
				),
			)
		);
	}
}
