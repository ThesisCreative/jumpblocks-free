<?php
/**
 * Header Setup's generator: a header recipe in, ordinary blocks out. ADR-129.
 *
 * A recipe is the answers to Header Setup's questions (`docs/schema/header-recipe.md`). This class
 * is the one place they become blocks, so the wizard's preview and its Create button cannot
 * disagree: both call `build()`. Nothing in the result refers back to the recipe; the header that
 * comes out is edited like any other.
 *
 * ## Only blocks that already exist
 *
 * Every answer maps onto attributes JumpBlocks blocks already have (the schema doc's §4), with one
 * exception made for it, the header's `logoPosition`. The structure is the one Corporate's header
 * was built and verified with by hand: logo, then the Drawer (main menu, Drawer extras, the pinned
 * bottom row), then the pushed-to-end Buttons.
 *
 * ## IDs and versions are written here
 *
 * Patterns leave `uniqueId` out because the editor assigns one on insert. A generated header is
 * saved to a template part and rendered without ever passing through the editor, and a block with
 * no six-character `uniqueId` emits no instance class, so none of its styles would apply. IDs come
 * from a seed (by default the recipe itself), so the same recipe builds the same markup.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Content;

use JumpBlocks\Settings\Design;
use JumpBlocks\Styles\Tokens;
use WP_Error;
use WP_Post;

defined( 'ABSPATH' ) || exit;

/**
 * Header recipe → block markup.
 */
final class HeaderRecipe {

	/**
	 * The recipe version this class reads.
	 */
	public const VERSION = 1;

	/**
	 * Variants `build()` takes (schema doc §5).
	 */
	public const VARIANTS = array( 'default', 'transparent', 'minimal' );

	/**
	 * Every closed value, by key path.
	 *
	 * @var array<string, list<string>>
	 */
	private const ENUMS = array(
		'preset'               => array( 'corporate', 'classic', 'centered-boutique', 'split-centered', 'stacked', 'minimal', 'two-row-retail', 'agency', 'scratch' ),
		'topRow'               => array( 'none', 'contact-strip', 'announcement', 'contact-social' ),
		'logoPosition'         => array( 'start', 'center', 'split', 'stacked' ),
		'menuAlignment'        => array( 'beside-logo', 'center', 'end' ),
		'mainMenu.source'      => array( 'pages', 'menu', 'empty' ),
		'button.style'         => array( 'solid', 'outline' ),
		'button.onPhone'       => array( 'hide', 'top-bar', 'menu-panel' ),
		'colors.header'        => array( 'light', 'dark', 'brand' ),
		'colors.topRow'        => array( 'dark', 'brand', 'accent' ),
		'colors.edge'          => array( 'none', 'line', 'shadow' ),
		'colors.button'        => array( 'primary', 'secondary' ),
		'colors.stuck'         => array( 'same', 'shadow', 'light', 'dark' ),
		'menuFolds'            => array( 'out-of-room', 'tablet-and-phone', 'phone', 'always' ),
		'menuButtonSide'       => array( 'auto', 'start', 'end', 'start-desktop' ),
		'sticky'               => array( 'off', 'on', 'scroll-up' ),
		'menuPanel.kind'       => array( 'side', 'full-screen' ),
		'menuPanel.side'       => array( 'left', 'right' ),
		'menuPanel.width.unit' => array( 'px', '%' ),
		'menuPanel.backdrop'   => array( 'dim', 'blur' ),
		'menuPanel.background' => array( 'light', 'dark', 'brand' ),
		'search.style'         => array( 'none', 'icon', 'box', 'top-row', 'shop-row', 'takeover', 'full', 'dropdown' ),
		'conditionalHeaders.*' => array( 'same', 'transparent', 'minimal' ),
		'megaMenus.*'          => array( 'plain', 'cards', 'link-columns', 'featured-image', 'icon-list', 'category-tabs' ),
	);

	/**
	 * Keys whose value is a map with free keys (validated per value through `ENUMS`).
	 */
	private const MAPS = array( 'megaMenus', 'conditionalHeaders' );

	/**
	 * Keys whose value is a list of menu items.
	 */
	private const ITEM_LISTS = array( 'mainMenu.items', 'secondMenu.items' );

	/**
	 * Header and top-row inline padding, per size: the prototype's `layout()` pads (40 / 28 / 16).
	 */
	private const SIDE_PADDING = array(
		'desktop' => '40px',
		'tablet'  => '28px',
		'mobile'  => '16px',
	);

	/**
	 * The logo's box: at most this wide, and this tall (see `logo_width()`).
	 */
	private const LOGO_MAX_WIDTH  = 160;
	private const LOGO_MAX_HEIGHT = 48;

	/**
	 * The bar's top and bottom padding, so a logo never touches the edge of the page or the header's
	 * foot (Michael, 2026-11-24). Inside the bar's height, not added to it: the header is border-box.
	 */
	private const BLOCK_PADDING = '12px';

	/**
	 * Placeholder links when the site has no published pages (open question: none; brief §6).
	 */
	private const PLACEHOLDER_LINKS = array( 'Link one', 'Link two', 'Link three', 'Link four' );

	/**
	 * The parsed presets file, cached.
	 *
	 * @var array<string, mixed>|null
	 */
	private static ?array $data = null;

	/**
	 * The seed IDs are derived from.
	 *
	 * @var string
	 */
	private string $seed;

	/**
	 * How many IDs have been handed out.
	 *
	 * @var integer
	 */
	private int $count = 0;

	/**
	 * Anything the build could not honor, said in words (a mega menu without Pro, say).
	 *
	 * @var list<string>
	 */
	private array $notices = array();

	/**
	 * The header's button, `{ label, url }`, or empty: a mega menu's offer reuses it (2026-12-04).
	 *
	 * @var array<string, string>
	 */
	private array $offer = array();

	/**
	 * Whether the build may create the "Social profiles" pattern when the site has none.
	 *
	 * @var boolean
	 */
	private bool $create_social;

	/**
	 * Private: built through `build()`.
	 *
	 * @param string  $seed          The ID seed.
	 * @param boolean $create_social Create the "Social profiles" pattern if it does not exist yet.
	 */
	private function __construct( string $seed, bool $create_social ) {
		$this->seed          = $seed;
		$this->create_social = $create_social;
	}

	/**
	 * The presets file: defaults, presets and default page slugs.
	 *
	 * @return array<string, mixed>
	 */
	public static function data(): array {
		if ( null === self::$data ) {
			$json       = file_get_contents( __DIR__ . '/header-recipe-presets.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- A bundled file, not a URL.
			self::$data = is_string( $json ) ? (array) json_decode( $json, true ) : array();
		}

		return self::$data;
	}

	/**
	 * The default recipe.
	 *
	 * @return array<string, mixed>
	 */
	public static function defaults(): array {
		return (array) ( self::data()['defaults'] ?? array() );
	}

	/**
	 * One preset as a full recipe: its answers merged over the defaults.
	 *
	 * @param string $id Preset id.
	 * @return array<string, mixed>|null The recipe, or null for an unknown preset.
	 */
	public static function preset( string $id ): ?array {
		$preset = self::data()['presets'][ $id ] ?? null;
		if ( ! is_array( $preset ) ) {
			return null;
		}

		$recipe           = self::merge( self::defaults(), (array) ( $preset['recipe'] ?? array() ) );
		$recipe['preset'] = $id;
		return $recipe;
	}

	/**
	 * Fill a recipe out to every key and check every value.
	 *
	 * Missing keys take their default; an unknown key, or a value outside its enum, is refused with
	 * the key named. Never guessed at: a machine writer that typed `"menuFolds": "tablet"` should
	 * hear that `tablet` is not a value, not get a header folding somewhere it did not ask for.
	 *
	 * @param array<string, mixed> $recipe A recipe, possibly partial.
	 * @return array<string, mixed>|WP_Error The full recipe, or why not.
	 */
	public static function normalize( array $recipe ): array|WP_Error {
		$version = $recipe['schemaVersion'] ?? self::VERSION;
		if ( self::VERSION !== (int) $version ) {
			return self::refuse( 'schemaVersion', __( 'Only header recipe version 1 is understood.', 'jumpblocks' ) );
		}

		$unknown = self::unknown_key( $recipe, self::defaults(), '' );
		if ( null !== $unknown ) {
			return self::refuse( $unknown, __( 'This key is not part of a header recipe.', 'jumpblocks' ) );
		}

		$full = self::merge( self::defaults(), $recipe );

		foreach ( self::ENUMS as $path => $allowed ) {
			foreach ( self::values_at( $full, $path ) as $where => $value ) {
				if ( ! is_string( $value ) || ! in_array( $value, $allowed, true ) ) {
					/* translators: %s: the allowed values, comma separated. */
					return self::refuse( $where, sprintf( __( 'Expected one of: %s.', 'jumpblocks' ), implode( ', ', $allowed ) ) );
				}
			}
		}

		$label = $full['button']['label'];
		if ( ! is_string( $label ) || '' === trim( $label ) || mb_strlen( $label ) > 40 ) {
			return self::refuse( 'button.label', __( 'The button label needs 1 to 40 characters.', 'jumpblocks' ) );
		}

		$width = $full['menuPanel']['width'];
		$value = is_numeric( $width['value'] ?? null ) ? (float) $width['value'] : -1;
		$fits  = 'px' === $width['unit'] ? ( $value >= 200 && $value <= 2000 ) : ( $value >= 10 && $value <= 100 );
		if ( ! $fits ) {
			return self::refuse( 'menuPanel.width', __( 'The menu panel width is 200 to 2000px, or 10 to 100%.', 'jumpblocks' ) );
		}

		foreach ( self::ITEM_LISTS as $path ) {
			list( $group, $key ) = explode( '.', $path );
			foreach ( (array) $full[ $group ][ $key ] as $i => $item ) {
				$valid = is_array( $item )
					&& ( ( isset( $item['pageId'] ) && is_int( $item['pageId'] ) )
						|| ( isset( $item['label'], $item['url'] ) && is_string( $item['label'] ) && is_string( $item['url'] ) ) );
				if ( ! $valid ) {
					return self::refuse( $path . '.' . $i, __( 'A menu item is a pageId, or a label and a url.', 'jumpblocks' ) );
				}
			}
		}

		return $full;
	}

	/**
	 * Build a header from a recipe.
	 *
	 * @param array<string, mixed> $recipe        A recipe, possibly partial.
	 * @param string               $variant       One of `default`, `transparent` or `minimal` (schema doc §5).
	 * @param string               $seed          ID seed; empty means "from the recipe", so the same recipe
	 *                                            builds the same markup.
	 * @param boolean              $create_social Create the "Social profiles" pattern if it does not exist
	 *                                            yet. False for a preview, which must write nothing: the
	 *                                            icons are inline until there is a pattern.
	 * @return array{markup: string, notices: list<string>, recipe: array<string, mixed>}|WP_Error
	 */
	public static function build( array $recipe, string $variant = 'default', string $seed = '', bool $create_social = true ): array|WP_Error {
		$full = self::normalize( $recipe );
		if ( is_wp_error( $full ) ) {
			return $full;
		}

		if ( ! in_array( $variant, self::VARIANTS, true ) ) {
			return self::refuse( 'variant', __( 'Expected default, transparent or minimal.', 'jumpblocks' ) );
		}

		$builder = new self( '' !== $seed ? $seed : md5( (string) wp_json_encode( $full ) . '|' . $variant ), $create_social );
		$blocks  = $builder->blocks( $full, $variant );

		// With the plain-HTML fallback (ADR-139): the wizard writes this markup straight into a template
		// part over REST, with no editor save to add it.
		return array(
			'markup'  => \JumpBlocks\Schema\Fallback::fill( serialize_blocks( $blocks ) ),
			'notices' => $builder->notices,
			'recipe'  => $full,
		);
	}

	/**
	 * The top row (if any) and the header.
	 *
	 * @param array<string, mixed> $r       The full recipe.
	 * @param string               $variant The variant.
	 * @return list<array<string, mixed>> Parsed-block arrays.
	 */
	private function blocks( array $r, string $variant ): array {
		$minimal = 'minimal' === $variant;
		// Before the links: their mega menus read it.
		$this->offer = $r['button']['isShown'] ? array(
			'label' => (string) $r['button']['label'],
			'url'   => $this->button_url( $r['button'] ),
		) : array();
		$links       = $minimal ? array() : $this->main_items( $r );
		$second      = ( $minimal || ! $r['secondMenu']['isShown'] ) ? array() : $this->second_items( $r );
		$button      = $r['button']['isShown'] ? $r['button'] : null;
		$out         = array();

		$search = $minimal ? 'none' : self::search_style( $r );

		if ( ! $minimal && 'none' !== $r['topRow'] ) {
			$out[] = $this->top_row( $r['topRow'], $r['colors'], 'top-row' === $search ? $this->search( 'top-row' ) : null );
		}

		$drawer = $this->drawer( $r, $links, $second, $button, 'none' !== $search );
		$bar    = array( $this->logo() );
		if ( 'shop-row' === $search ) {
			// After the logo, so the menu can wrap to a row of its own below (header/style.css).
			$bar[] = $this->search( 'shop-row' );
		}
		if ( null !== $drawer ) {
			$bar[] = $drawer;
		}
		$bar_search = in_array( $search, array( 'icon', 'box', 'takeover', 'full', 'dropdown' ), true ) ? $this->search( $search ) : null;
		if ( null !== $button || null !== $bar_search ) {
			$bar[] = $this->bar_button( $r, $button, $bar_search );
		}

		$out[] = $this->block( 'header', $this->header_attrs( $r, $variant, array() !== $links, array() !== $second ), $bar, __( 'Header', 'jumpblocks' ) );

		return $out;
	}

	/**
	 * The header's own attributes.
	 *
	 * @param array<string, mixed> $r          The full recipe.
	 * @param string               $variant    The variant.
	 * @param boolean              $has_links  Whether there is a main menu.
	 * @param boolean              $has_second Whether there is a second menu.
	 * @return array<string, mixed>
	 */
	private function header_attrs( array $r, string $variant, bool $has_links, bool $has_second ): array {
		$collapse = array(
			'out-of-room'      => 'fit',
			'tablet-and-phone' => 'tablet',
			'phone'            => 'mobile',
			'always'           => 'always',
		)[ $r['menuFolds'] ];

		$attrs = array(
			'width'              => 'full',
			// With no main menu nothing can fold; Drawer extras still bring their own button.
			'collapseAt'         => $has_links ? $collapse : 'never',
			'minHeight'          => array(
				'desktop' => '80px',
				'tablet'  => '68px',
				'mobile'  => '60px',
			),
			'verticalAlignment'  => 'center',
			'gap'                => '28px',
			// One text size for the bar: the menu links inherit it, and a button in the header uses
			// it unless the button or its type sets one (Michael, 2026-11-23).
			'fontSize'           => '16px',
			'paddingBlockStart'  => self::BLOCK_PADDING,
			'paddingBlockEnd'    => self::BLOCK_PADDING,
			'paddingInlineStart' => self::SIDE_PADDING,
			'paddingInlineEnd'   => self::SIDE_PADDING,
			'drawerSide'         => $r['menuPanel']['side'],
		);
		$attrs = array_merge( $attrs, self::bar_colors( $r ) );

		/*
		 * The menu button's side (2026-11-24). `auto` leaves it to the header's own placement: the left
		 * on desktop for a menu split around a centered logo, the right everywhere else.
		 */
		$side = $r['menuButtonSide'] ?? 'auto';
		if ( 'start-desktop' === $side ) {
			$attrs['toggleSide'] = array(
				'desktop' => 'start',
				'tablet'  => 'end',
				'mobile'  => 'end',
			);
		} elseif ( 'auto' !== $side ) {
			$attrs['toggleSide'] = $side;
		}

		if ( 'stacked' === $r['logoPosition'] ) {
			// The menu on its own row under the centered logo (2026-11-24).
			$attrs['logoPosition'] = 'stacked';
		} elseif ( 'center' === $r['logoPosition'] || 'split' === $r['logoPosition'] ) {
			$attrs['logoPosition'] = 'center';
			// `split`: the one menu split around the centered logo (2026-11-23).
			if ( 'split' === $r['logoPosition'] ) {
				$attrs['splitMenu'] = true;
			}
		} else {
			$attrs['justifyContent'] = array(
				// Menu position Left: the menu beside the logo, the button still at the end (Michael 2026-12-10).
				'beside-logo' => 'start',
				'end'         => 'end',
				// Centered in the bar, as the wizard's preview draws it (disco-adv site-01; was Spread,
				// which centers between the logo and the button and drifts by half their difference).
				'center'      => 'menu-center',
			)[ $r['menuAlignment'] ];
		}

		if ( 'off' !== $r['sticky'] ) {
			$attrs['sticky'] = 'on';
			if ( 'scroll-up' === $r['sticky'] ) {
				$attrs['revealOnScrollUp'] = true;
			}
			if ( $r['shrinksWhenStuck'] ) {
				$attrs['stickyShrink'] = '60px';
			}
		}

		if ( 'transparent' === $variant ) {
			$attrs['transparentOn'] = array( 'front', 'singular', 'archive' );
			// Its content clear of the header, as a person gets by switching Transparent on (disco feedback 3).
			$attrs['transparentPad'] = true;
			$attrs                  = self::in_state( $attrs, 'backgroundColor', 'transparent', 'transparent' );
			$attrs                  = self::in_state( $attrs + array( 'textColor' => 'color.contrast' ), 'textColor', 'transparent', 'color.base' );
		}

		unset( $has_second );
		return $attrs;
	}

	/**
	 * The site's logo, or its title while it has none.
	 *
	 * @return array<string, mixed>
	 */
	private function logo(): array {
		$has_logo = has_custom_logo() || (int) get_option( 'site_logo' ) > 0;

		return $has_logo
			? self::core(
				'site-logo',
				array(
					'width'          => self::logo_width(),
					'shouldSyncIcon' => false,
				)
			)
			: self::core( 'site-title', array( 'level' => 0 ) );
	}

	/**
	 * The logo's width, from its shape: 160px wide, or narrower where that would make it taller than
	 * the bar has room for. Core's Site Logo sizes by width alone, so a square logo at 160 was 160px
	 * tall (Michael, 2026-11-24). 48px tall fits the desktop bar (80px) inside its 12px padding; Site
	 * Logo has one width for every size, so on tablets and phones a square logo grows the bar to 72px.
	 *
	 * @return integer Pixels.
	 */
	private static function logo_width(): int {
		$id = (int) get_theme_mod( 'custom_logo' );
		if ( 0 === $id ) {
			$id = (int) get_option( 'site_logo' );
		}
		$meta = $id ? wp_get_attachment_metadata( $id ) : false;
		$w    = (int) ( $meta['width'] ?? 0 );
		$h    = (int) ( $meta['height'] ?? 0 );

		// An SVG has no dimensions in its metadata; its shape is unknown, so the old width stands.
		if ( $w < 1 || $h < 1 ) {
			return self::LOGO_MAX_WIDTH;
		}
		return (int) max( 1, min( self::LOGO_MAX_WIDTH, round( self::LOGO_MAX_HEIGHT * $w / $h ) ) );
	}

	/**
	 * The bar's colors, edge and stuck look (the Colors group, 2026-12-05). Tokens, so a brand change
	 * later recolors the header.
	 *
	 * @param array<string, mixed> $r The recipe.
	 * @return array<string, mixed> Header attributes.
	 */
	private static function bar_colors( array $r ): array {
		$c      = $r['colors'];
		$scheme = self::scheme( $c['header'] );
		$attrs  = array( 'backgroundColor' => $scheme['bg'] );
		if ( 'light' !== $c['header'] ) {
			$attrs['textColor'] = $scheme['text'];
		}

		if ( 'line' === $c['edge'] ) {
			$attrs['borderBlockEndWidth'] = '1px';
			$attrs['borderBlockEndColor'] = 'light' === $c['header'] ? 'color.neutral-300' : ( $scheme['light_text'] ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.14)' );
		} else {
			// Explicitly none: the block draws a 1px line when no width is set.
			$attrs['borderBlockEndWidth'] = '0px';
			if ( 'shadow' === $c['edge'] ) {
				$attrs += self::SHADOW;
			}
		}

		if ( 'off' === $r['sticky'] || 'same' === $c['stuck'] ) {
			return $attrs;
		}
		if ( 'shadow' === $c['stuck'] ) {
			if ( 'shadow' !== $c['edge'] ) {
				// No shadow at rest, one once stuck: the stylesheet paints an unset color transparent.
				foreach ( self::SHADOW as $key => $value ) {
					$attrs[ $key ] = array( 'sticky' => $value );
				}
			}
			return $attrs;
		}
		$stuck = self::scheme( $c['stuck'] );
		$attrs = self::in_state( $attrs, 'backgroundColor', 'sticky', $stuck['bg'] );
		return self::in_state( $attrs + array( 'textColor' => 'color.contrast' ), 'textColor', 'sticky', $stuck['text'] );
	}

	/**
	 * The button's preset: outline, or the Colors answer. On a Brand header a Primary button would be
	 * the bar's own color and vanish, so it is Secondary there. The same on a Brand menu panel.
	 *
	 * @param array<string, mixed> $r       The recipe.
	 * @param array<string, mixed> $button  The button answers.
	 * @param string               $surface What the button sits on: `light`, `dark` or `brand`.
	 * @return string `outline`, `primary` or `secondary`.
	 */
	private static function button_preset( array $r, array $button, string $surface = '' ): string {
		if ( 'outline' === $button['style'] ) {
			return 'outline';
		}
		$surface = '' === $surface ? $r['colors']['header'] : $surface;
		return 'secondary' === $r['colors']['button'] || 'brand' === $surface ? 'secondary' : 'primary';
	}

	/**
	 * A soft shadow under the bar.
	 */
	private const SHADOW = array(
		'shadowX'      => '0px',
		'shadowY'      => '4px',
		'shadowBlur'   => '18px',
		'shadowSpread' => '0px',
		'shadowColor'  => 'rgba(20,22,26,0.18)',
	);

	/**
	 * An attribute's value in one state, the others kept: a plain value becomes the default.
	 *
	 * @param array<string, mixed> $attrs Attributes.
	 * @param string               $key   The attribute.
	 * @param string               $state The state: `sticky` or `transparent`.
	 * @param string               $value The value in that state.
	 * @return array<string, mixed>
	 */
	private static function in_state( array $attrs, string $key, string $state, string $value ): array {
		$was           = $attrs[ $key ] ?? null;
		$attrs[ $key ] = array( $state => $value ) + ( is_array( $was ) ? $was : ( null === $was ? array() : array( 'default' => $was ) ) );
		return $attrs;
	}

	/**
	 * A color scheme: its background and text tokens, and whether the text is light. Brand and accent
	 * take whichever of the site's light and dark colors reads better on them.
	 *
	 * @param string $name The scheme: `light`, `dark`, `brand` or `accent`.
	 * @return array{bg: string, text: string, light_text: bool}
	 */
	private static function scheme( string $name ): array {
		if ( 'dark' === $name ) {
			return array(
				'bg'         => 'color.contrast',
				'text'       => 'color.base',
				'light_text' => true,
			);
		}
		if ( 'brand' === $name || 'accent' === $name ) {
			$slug  = 'brand' === $name ? 'primary' : 'accent';
			$light = self::light_reads_better( $slug );
			return array(
				'bg'         => 'color.' . $slug,
				'text'       => $light ? 'color.base' : 'color.contrast',
				'light_text' => $light,
			);
		}
		return array(
			'bg'         => 'color.base',
			'text'       => 'color.contrast',
			'light_text' => false,
		);
	}

	/**
	 * Whether the site's light color (`base`) contrasts more with a palette color than its dark one.
	 *
	 * @param string $slug A palette slug.
	 * @return boolean
	 */
	public static function light_reads_better( string $slug ): bool {
		$palette = Design::resolved_palette();
		$bg      = self::luminance( (string) ( $palette[ $slug ] ?? '#000000' ) );
		$ratio   = static fn( float $a, float $b ): float => ( max( $a, $b ) + 0.05 ) / ( min( $a, $b ) + 0.05 );
		return $ratio( $bg, self::luminance( (string) ( $palette['base'] ?? '#ffffff' ) ) ) >= $ratio( $bg, self::luminance( (string) ( $palette['contrast'] ?? '#000000' ) ) );
	}

	/**
	 * A hex color's relative luminance (WCAG); black when unparseable.
	 *
	 * @param string $hex A hex color.
	 * @return float 0 to 1.
	 */
	private static function luminance( string $hex ): float {
		$rgb = Tokens::parse_hex( $hex );
		if ( null === $rgb ) {
			return 0.0;
		}
		$lin = static fn( int $c ): float => ( $c / 255 ) <= 0.03928 ? ( $c / 255 ) / 12.92 : ( ( ( $c / 255 ) + 0.055 ) / 1.055 ) ** 2.4;
		return 0.2126 * $lin( $rgb['r'] ) + 0.7152 * $lin( $rgb['g'] ) + 0.0722 * $lin( $rgb['b'] );
	}

	/**
	 * The plain dropdown (design handoff, 2026-12-04): a 260px list under its link, 40px rows tinted on
	 * hover, corners from the site's buttons (at most 12px), and the mega menus' shadow. A mega menu
	 * item sets its own panel, so this only shapes plain dropdowns.
	 *
	 * @return array<string, string> Navigation attributes.
	 */
	private static function dropdown_style(): array {
		$corners = method_exists( \JumpBlocks\Styles\BaseLayer::class, 'theme_button_radius' ) ? \JumpBlocks\Styles\BaseLayer::theme_button_radius() : array();
		$radius  = 1 === preg_match( '/^(\d+(?:\.\d+)?)px$/', (string) ( $corners['radius-ss'] ?? '' ), $m ) ? min( 12, (int) round( (float) $m[1] ) ) . 'px' : '8px';
		$inner   = max( 0, (int) $radius - 4 ) . 'px';

		$attrs = array(
			'panelWidth'                  => '260px',
			'panelBackground'             => 'color.base',
			// Dark text in the white dropdown whatever the bar's own text color (a dark header's is light).
			'panelTextColor'              => 'color.contrast',
			'panelItemColor'              => 'color.contrast',
			'panelBorderStyle'            => 'solid',
			'panelBorderColor'            => 'color.neutral-300',
			'panelBorderBlockStartWidth'  => '1px',
			'panelBorderInlineEndWidth'   => '1px',
			'panelBorderBlockEndWidth'    => '1px',
			'panelBorderInlineStartWidth' => '1px',
			'panelPaddingBlockStart'      => '6px',
			'panelPaddingInlineEnd'       => '6px',
			'panelPaddingBlockEnd'        => '6px',
			'panelPaddingInlineStart'     => '6px',
			'panelItemFontSize'           => '15px',
			'panelItemLineHeight'         => '20px',
			'panelItemPaddingBlockStart'  => '10px',
			'panelItemPaddingInlineEnd'   => '12px',
			'panelItemPaddingBlockEnd'    => '10px',
			'panelItemPaddingInlineStart' => '12px',
			'panelItemHoverBackground'    => 'color.neutral-100',
			'panelShadowX'                => '0px',
			'panelShadowY'                => '18px',
			'panelShadowBlur'             => '32px',
			'panelShadowSpread'           => '0px',
			'panelShadowColor'            => 'rgba(15,25,40,0.14)',
		);
		foreach ( array( 'StartStart', 'StartEnd', 'EndEnd', 'EndStart' ) as $corner ) {
			$attrs[ "panelRadius{$corner}" ]     = $radius;
			$attrs[ "panelItemRadius{$corner}" ] = $inner;
		}
		return $attrs;
	}

	/**
	 * The Drawer: the main menu, then what the menu panel holds. Null when there is nothing to hold.
	 *
	 * ## Where the panel's contents go
	 *
	 * With a second menu, the panel exists at every width (ADR-120's Drawer extras), so its contents
	 * go in the extras box and show on desktop too. Without one, the panel exists only once the
	 * menu folds, so the same contents go straight in the Drawer, each hidden in the rail
	 * (ADR-128). Either way the button-on-a-phone copy and the contact details share one bottom row,
	 * the last block, pinned (brief §4: the button, then contact details, at the bottom).
	 *
	 * @param array<string, mixed>       $r      The full recipe.
	 * @param list<array<string, mixed>> $links  Main menu nav items.
	 * @param list<array<string, mixed>> $second Second menu nav items.
	 * @param array<string, mixed>|null  $button The button answers, or null.
	 * @param boolean                    $search Whether the header has search: a box goes first in the panel.
	 * @return array<string, mixed>|null
	 */
	private function drawer( array $r, array $links, array $second, ?array $button, bool $search = false ): ?array {
		$has_button_menu = array() !== $links || array() !== $second;
		$children        = array();
		$scheme          = self::scheme( $r['menuPanel']['background'] );
		// Labels keep the quieter secondary color on a light panel, and the panel's text on the others.
		$label_color = 'light' === $r['menuPanel']['background'] ? array() : array( 'textColor' => $scheme['text'] );

		if ( array() !== $links ) {
			$children[] = $this->label( __( 'Main menu', 'jumpblocks' ), array( 'hideInRail' => true ) + $label_color );
			$children[] = $this->block( 'navigation', array( 'label' => __( 'Main', 'jumpblocks' ) ) + self::dropdown_style(), $links, __( 'Main menu', 'jumpblocks' ) );
		}

		$panel = array();
		if ( array() !== $second ) {
			$panel[] = $this->label( __( 'More', 'jumpblocks' ), $label_color );
			$panel[] = $this->block( 'navigation', array( 'label' => __( 'More', 'jumpblocks' ) ), $second, __( 'Second menu', 'jumpblocks' ) );
		}
		if ( $has_button_menu && $r['panelContent']['hasSocialIcons'] ) {
			$panel[] = $this->social( array() );
		}

		$bottom = $has_button_menu ? $this->bottom_row( $r, $button ) : null;
		if ( null !== $bottom ) {
			$panel[] = $bottom;
		}

		if ( array() !== $second ) {
			$children[] = $this->block( 'header-drawer-extras', array(), $panel, __( 'Menu panel', 'jumpblocks' ) );
		} else {
			foreach ( $panel as $block ) {
				// `hideInRail` is ours; a core block (the social profiles group) cannot carry it, so it
				// rides in a bare one-column Row+ that can.
				if ( ! str_starts_with( (string) $block['blockName'], 'jumpblocks/' ) ) {
					// The name moves to the wrapper, which is what is shown and hidden.
					$name = (string) ( $block['attrs']['metadata']['name'] ?? '' );
					unset( $block['attrs']['metadata'] );
					$block = $this->bare_row( $block, $name );
				}
				$block['attrs']['hideInRail'] = true;
				$children[]                   = $block;
			}
		}

		if ( array() === $children ) {
			return null;
		}
		if ( $search ) {
			// Search goes first in the menu panel, whatever the bar has: phones have no room for it there.
			$box = $this->search( 'panel' );
			array_unshift( $children, $this->bare_row( $box, __( 'Search', 'jumpblocks' ) ) );
			$children[0]['attrs']['hideInRail'] = true;
		}

		$panel_answers = $r['menuPanel'];
		$full          = 'full-screen' === $panel_answers['kind'];
		$width         = $panel_answers['width']['value'] . $panel_answers['width']['unit'];

		$attrs = array(
			'side'         => $panel_answers['side'],
			'widthMode'    => $full ? 'full' : 'custom',
			'coversHeader' => (bool) $panel_answers['coversHeader'],
			// Its own colors, not the header's: the drawer resets its text unless `textColor` names one.
			'background'   => $scheme['bg'],
			'textColor'    => $scheme['text'],
			'closeIcon'    => 'x',
			'triggerStyle' => 'hamburger',
			'gap'          => '24px',
		);
		/*
		 * Beside a pushed-to-end button the menu button keeps a fixed gap; the button took the auto
		 * margin. With no button in the bar, the menu button keeps its own auto margin and sits at
		 * the end. Where the bar button is hidden (phones), `Visibility` hands the push back.
		 */
		if ( null !== $button ) {
			// 12px between the button and the menu icon you see (Michael, 2026-12-10): the bar's 28px gap
			// less 27 leaves 1px between the boxes, and the 22px strokes sit 11px inside the 44px button.
			$attrs['buttonMarginInlineStart'] = '-27px';
		}
		if ( ! $full ) {
			// Phones are always full width (brief §4), whatever the answer says.
			$attrs['width'] = array(
				'desktop' => $width,
				'tablet'  => $width,
				'mobile'  => '100%',
			);
		}
		if ( 'blur' === $panel_answers['backdrop'] ) {
			$attrs['scrim']        = false;
			$attrs['blurStrength'] = 8;
		} else {
			$attrs['scrim'] = true;
		}
		if ( null !== $bottom ) {
			$attrs['pinLast'] = true;
		}

		return $this->block( 'header-drawer', $attrs, $children, __( 'Menu', 'jumpblocks' ) );
	}

	/**
	 * The pinned bottom of the menu panel: the button's phone copy, then contact details.
	 *
	 * @param array<string, mixed>      $r      The full recipe.
	 * @param array<string, mixed>|null $button The button answers, or null.
	 * @return array<string, mixed>|null
	 */
	private function bottom_row( array $r, ?array $button ): ?array {
		$inside   = array();
		$on_phone = null !== $button && 'menu-panel' === $button['onPhone'];

		if ( $on_phone ) {
			$inside[] = $this->block(
				'buttons',
				array(
					'hideOnDesktop' => true,
					'hideOnTablet'  => true,
				),
				array(
					$this->block(
						'button',
						array(
							'text'   => esc_html( $button['label'] ),
							'url'    => $this->button_url( $button ),
							'preset' => self::button_preset( $r, $button, $r['menuPanel']['background'] ),
							'width'  => 'full',
						)
					),
				),
				__( 'Button in the menu panel', 'jumpblocks' )
			);
		}

		if ( $r['panelContent']['hasContactDetails'] ) {
			// Header Setup asks no contact questions, so these are visible placeholders until the site
			// has them. (Open question 1, decided: they are on by default with a contact row.)
			$color    = 'light' === $r['menuPanel']['background'] ? array() : array( 'textColor' => self::scheme( $r['menuPanel']['background'] )['text'] );
			$inside[] = $this->label( __( 'Get in touch', 'jumpblocks' ), ( $on_phone ? array( 'marginBlockStart' => '16px' ) : array() ) + $color );
			$inside[] = $this->text(
				__( 'Your phone number', 'jumpblocks' ),
				array(
					'fontSize'    => '15px',
					'wrapLinkUrl' => 'tel:',
				)
			);
			$inside[] = $this->text(
				__( 'Your email address', 'jumpblocks' ),
				array(
					'fontSize'    => '15px',
					'wrapLinkUrl' => 'mailto:',
				)
			);
		}

		if ( array() === $inside ) {
			return null;
		}

		$attrs = array(
			'columns'               => 1,
			'collapseAt'            => 'none',
			'marginBlockStart'      => 'auto',
			'paddingBlockStart'     => '20px',
			'paddingBlockEnd'       => '0px',
			'paddingInlineStart'    => '0px',
			'paddingInlineEnd'      => '0px',
			'borderSides'           => 'separate',
			'borderBlockStartWidth' => '1px',
			'borderStyle'           => 'solid',
			'borderColor'           => 'color.neutral-300',
		);
		// Only the phone copy inside: the row has nothing to show at the larger sizes.
		if ( $on_phone && ! $r['panelContent']['hasContactDetails'] ) {
			$attrs['hideOnDesktop'] = true;
			$attrs['hideOnTablet']  = true;
		}

		return $this->block(
			'row',
			$attrs,
			array( $this->block( 'column', array(), $inside ) ),
			$r['panelContent']['hasContactDetails'] ? __( 'Contact details', 'jumpblocks' ) : __( 'Button in the menu panel', 'jumpblocks' )
		);
	}

	/**
	 * The button in the top bar.
	 *
	 * Desktop and tablet always keep it in the top bar (orange sticky, decided 2026-11-22: tablets
	 * have room for it, so they do not get the phone's choice).
	 *
	 * @param array<string, mixed>      $r      The full recipe.
	 * @param array<string, mixed>|null $button The button answers, or null for a search alone.
	 * @param array<string, mixed>|null $search The bar's search block, or null.
	 * @return array<string, mixed>
	 */
	private function bar_button( array $r, ?array $button, ?array $search = null ): array {
		$attrs = array();
		// No `pushToEnd`: since Menu position (Michael 2026-12-10) the button sits at the bar's end by itself.
		if ( null !== $button && 'top-bar' !== $button['onPhone'] ) {
			$attrs['hideOnMobile'] = true;
		}

		/*
		 * A search in the bar rides in the button's group, so it is one item wherever the layout puts
		 * the end of the bar, centered logos included, whose grid has one cell for it (2026-12-05).
		 */
		$children = null === $search ? array() : array( $search );
		if ( null !== $button ) {
			$children[] = $this->block(
				'button',
				array(
					'text'   => esc_html( $button['label'] ),
					'url'    => $this->button_url( $button ),
					'preset' => self::button_preset( $r, $button ),
				)
			);
		}

		return $this->block( 'buttons', $attrs, $children, null === $button ? __( 'Search in the bar', 'jumpblocks' ) : __( 'Button', 'jumpblocks' ) );
	}

	/**
	 * The row above the header.
	 *
	 * On phones the contact strip and the contact + social row are hidden. Open question 1, decided
	 * 2026-11-22: the wizard turns on Contact details in the menu panel with either row, so phones
	 * still find the number there.
	 *
	 * @param string                    $kind   One of `contact-strip`, `announcement` or `contact-social`.
	 * @param array<string, string>     $colors The Colors answers.
	 * @param array<string, mixed>|null $search A search block for the end column, or null.
	 * @return array<string, mixed>
	 */
	private function top_row( string $kind, array $colors, ?array $search = null ): array {
		$scheme = self::scheme( $colors['topRow'] );
		$link   = array(
			'linkColor'      => $scheme['text'],
			'linkHoverColor' => $scheme['text'],
			'linkStyle'      => 'none',
		);
		$attrs  = array(
			'tagName'            => 'div',
			// Lets the header's social icon rule reach the top row, which sits beside the header.
			'className'          => 'jb-header-top',
			'width'              => 'full',
			'contentWidth'       => 'row',
			'collapseAt'         => 'none',
			'backgroundColor'    => $scheme['bg'],
			'textColor'          => $scheme['text'],
			'alignItems'         => 'center',
			'paddingBlockStart'  => '8px',
			'paddingBlockEnd'    => '8px',
			'paddingInlineStart' => self::SIDE_PADDING,
			'paddingInlineEnd'   => self::SIDE_PADDING,
		);

		if ( 'announcement' === $kind ) {
			$attrs['columns'] = 1;
			$columns          = array(
				$this->block(
					'column',
					array(),
					array(
						$this->text(
							__( 'Your announcement. Learn more', 'jumpblocks' ),
							$link + array(
								'fontSize'    => '14px',
								'textAlign'   => 'center',
								'wrapLinkUrl' => '#',
							)
						),
					)
				),
			);
		} else {
			$attrs['columns']      = 2;
			$attrs['columnWidths'] = array( 70, 30 );
			$attrs['hideOnMobile'] = true;
			$contact               = $this->text(
				__( 'Your phone number · Your hours', 'jumpblocks' ),
				$link + array(
					'fontSize' => '14px',
					'iconName' => 'lucide/phone',
					'iconSize' => '14px',
					'iconGap'  => '8px',
				)
			);
			$end                   = 'contact-strip' === $kind
				? $this->text(
					__( 'Client login', 'jumpblocks' ),
					$link + array(
						'fontSize'    => '14px',
						'iconName'    => 'lucide/lock',
						'iconSize'    => '14px',
						'iconGap'     => '8px',
						'textAlign'   => 'end',
						'wrapLinkUrl' => '#',
					)
				)
				: $this->social( array( 'justifyEnd' => true ) );
			$columns               = array(
				$this->block( 'column', array(), array( $contact ) ),
				$this->block( 'column', array( 'textAlign' => 'end' ), null === $search ? array( $end ) : array( $search, $end ) ),
			);
		}

		return $this->block( 'row', $attrs, $columns, __( 'Top row', 'jumpblocks' ) );
	}

	/**
	 * Social icons: the site's shared "Social profiles" pattern (`SocialProfiles`), core's Social
	 * Icons in one compact row, so the header and footer share one set of links (Michael,
	 * 2026-11-23). It used to be four Icon blocks in a four-column Row: generic glyphs on `#`, spread
	 * across the drawer, and nothing a URL set elsewhere could reach.
	 *
	 * In a header the icons take the header's text color (`header/style.css`), so `$color` is no
	 * longer an argument.
	 *
	 * @param array<string, mixed> $options Set `justifyEnd` to sit at the row's end.
	 * @return array<string, mixed>
	 */
	private function social( array $options ): array {
		$block = parse_blocks( SocialProfiles::placed( empty( $options['justifyEnd'] ) ? 'left' : 'right', $this->create_social ) )[0];
		// Named as the header's other parts are, in List View and for the layout rules.
		$block['attrs']['metadata'] = array( 'name' => __( 'Social icons', 'jumpblocks' ) );
		return $block;
	}

	/**
	 * The main menu's nav items.
	 *
	 * @param array<string, mixed> $r The full recipe.
	 * @return list<array<string, mixed>>
	 */
	private function main_items( array $r ): array {
		$menu = $r['mainMenu'];

		if ( 'empty' === $menu['source'] ) {
			return array();
		}

		if ( 'menu' === $menu['source'] ) {
			// A saved menu renders from its own post; the navigation holds no items of its own.
			return (int) $menu['menuId'] > 0 ? array( array( '__ref' => (int) $menu['menuId'] ) ) : array();
		}

		$items = array() !== $menu['items'] ? $menu['items'] : $this->default_items( 'mainMenu' );

		if ( array() === $items && $menu['hasPlaceholders'] ) {
			$items = array_map(
				fn( string $label ): array => array(
					'label' => $label,
					'url'   => '#',
				),
				self::PLACEHOLDER_LINKS
			);
		}

		return $this->nav_items( $items, $r['megaMenus'], true );
	}

	/**
	 * The second menu's nav items.
	 *
	 * @param array<string, mixed> $r The full recipe.
	 * @return list<array<string, mixed>>
	 */
	private function second_items( array $r ): array {
		$items = array() !== $r['secondMenu']['items'] ? $r['secondMenu']['items'] : $this->default_items( 'secondMenu' );
		return $this->nav_items( $items, array(), false );
	}

	/**
	 * Recipe items as nav-item blocks.
	 *
	 * @param list<array<string, mixed>> $items         Recipe items.
	 * @param array<string, string>      $mega          Mega menu answers by item key.
	 * @param boolean                    $with_children Whether pages with children get dropdowns.
	 * @return list<array<string, mixed>>
	 */
	private function nav_items( array $items, array $mega, bool $with_children ): array {
		$out = array();

		foreach ( $items as $item ) {
			$page = isset( $item['pageId'] ) ? get_post( (int) $item['pageId'] ) : null;

			if ( isset( $item['pageId'] ) && ! $this->is_live_page( $page ) ) {
				/* translators: %d: a page ID. */
				$this->notices[] = sprintf( __( 'Page %d is not a published page, so it was left out of the menu.', 'jumpblocks' ), (int) $item['pageId'] );
				continue;
			}

			$attrs = $page instanceof WP_Post
				? array(
					'label' => isset( $item['label'] ) ? (string) $item['label'] : get_the_title( $page ),
					'url'   => wp_make_link_relative( (string) get_permalink( $page ) ),
					'kind'  => 'page',
					'id'    => $page->ID,
				)
				: array(
					'label' => (string) $item['label'],
					'url'   => (string) $item['url'],
				);

			$key = $page instanceof WP_Post ? $page->post_name : sanitize_title( (string) $item['label'] );
			// No layout picked: with Pro (the Mega menus step starts with none) no dropdown at all; without
			// Pro there is no step to pick in, so a page with sub-pages keeps its plain dropdown.
			$type  = $mega[ $key ] ?? ( has_filter( 'jumpblocks_header_recipe_mega' ) ? '' : 'plain' );
			$inner = '' === $type ? array() : $this->mega( $type, $attrs );

			if ( array() !== $inner ) {
				/**
				 * A mega menu item's own attributes (its panel's width, say), for Header Setup
				 * (ADR-129). JumpBlocks Pro answers it, as it does the panel.
				 *
				 * @param array<string, mixed> $attrs The nav item's attributes.
				 * @param string               $type  A mega menu type (`megaMenus.*`, not `plain`).
				 */
				$attrs = (array) apply_filters( 'jumpblocks_header_recipe_mega_item', $attrs, $type );
			}

			// Open question 4, decided: a page with published child pages gets a dropdown of them (the
			// Layout step says so).
			if ( array() === $inner && $with_children && '' !== $type && $page instanceof WP_Post ) {
				foreach ( $this->children( $page ) as $child ) {
					$inner[] = $this->block(
						'nav-item',
						array(
							'label' => get_the_title( $child ),
							'url'   => wp_make_link_relative( (string) get_permalink( $child ) ),
							'kind'  => 'page',
							'id'    => $child->ID,
						)
					);
				}
			}

			$out[] = $this->block( 'nav-item', $attrs, $inner );
		}

		return $out;
	}

	/**
	 * A mega menu's panel, from JumpBlocks Pro. Empty without Pro, or for `plain`.
	 *
	 * @param string               $type The answer.
	 * @param array<string, mixed> $item The nav item's attributes.
	 * @return list<array<string, mixed>>
	 */
	private function mega( string $type, array $item ): array {
		if ( 'plain' === $type ) {
			return array();
		}

		if ( ! defined( 'JUMPBLOCKS_PRO_VERSION' ) ) {
			/* translators: %s: a menu link's label. */
			$this->notices[] = sprintf( __( '%s uses a plain dropdown: mega menus need JumpBlocks Pro.', 'jumpblocks' ), $item['label'] );
			return array();
		}

		/**
		 * A mega menu panel for Header Setup (ADR-129). JumpBlocks Pro answers it.
		 *
		 * @param list<array<string, mixed>> $blocks Parsed-block arrays for the item's panel.
		 * @param string                     $type   `cards`, `link-columns`, `featured-image`, `icon-list` or `category-tabs`.
		 * @param array<string, mixed>       $item   The nav item's attributes.
		 * @param array<string, string>      $offer  The header's button, `{ label, url }`, or empty.
		 */
		$blocks = apply_filters( 'jumpblocks_header_recipe_mega', array(), $type, $item, $this->offer );

		return is_array( $blocks ) ? array_values( array_map( array( $this, 'stamp' ), $blocks ) ) : array();
	}

	/**
	 * Give Pro's blocks IDs and versions too, recursively.
	 *
	 * @param array<string, mixed> $block A parsed-block array.
	 * @return array<string, mixed>
	 */
	public function stamp( array $block ): array {
		$name = (string) ( $block['blockName'] ?? '' );
		if ( str_starts_with( $name, 'jumpblocks/' ) ) {
			$block['attrs'] = $this->identity( substr( $name, 11 ) ) + (array) ( $block['attrs'] ?? array() );
		}
		$block['innerBlocks'] = array_map( array( $this, 'stamp' ), (array) ( $block['innerBlocks'] ?? array() ) );
		return self::shape( $block );
	}

	/**
	 * A page's published child pages, in menu order.
	 *
	 * @param WP_Post $page The parent.
	 * @return list<WP_Post>
	 */
	private function children( WP_Post $page ): array {
		return array_values(
			get_pages(
				array(
					'parent'      => $page->ID,
					'post_status' => 'publish',
					'sort_column' => 'menu_order,post_title',
				)
			)
		);
	}

	/**
	 * Default menu items: the preset slugs that exist, else the first top-level pages.
	 *
	 * @param string $menu Either `mainMenu` or `secondMenu`.
	 * @return list<array<string, int>>
	 */
	private function default_items( string $menu ): array {
		$slugs = (array) ( self::data()['defaultPages'][ $menu ] ?? array() );
		$found = array();
		foreach ( $slugs as $slug ) {
			$page = get_page_by_path( (string) $slug );
			if ( $this->is_live_page( $page ) ) {
				$found[] = array( 'pageId' => $page->ID );
			}
		}

		if ( array() !== $found || 'mainMenu' !== $menu ) {
			return $found;
		}

		$front = (int) get_option( 'page_on_front' );
		$pages = get_pages(
			array(
				'parent'      => 0,
				'post_status' => 'publish',
				'sort_column' => 'menu_order,post_title',
				'exclude'     => $front > 0 ? array( $front ) : array(),
				'number'      => 5,
			)
		);

		return array_values( array_map( fn( WP_Post $page ): array => array( 'pageId' => $page->ID ), $pages ) );
	}

	/**
	 * Where the button goes: its page, its URL, else the Contact page, else nowhere yet.
	 *
	 * @param array<string, mixed> $button The button answers.
	 * @return string
	 */
	private function button_url( array $button ): string {
		$page = (int) $button['pageId'] > 0 ? get_post( (int) $button['pageId'] ) : null;
		if ( $this->is_live_page( $page ) ) {
			return wp_make_link_relative( (string) get_permalink( $page ) );
		}

		if ( '' !== $button['url'] ) {
			return esc_url_raw( $button['url'] );
		}

		$contact = get_page_by_path( (string) ( self::data()['defaultPages']['button'] ?? 'contact' ) );
		return $this->is_live_page( $contact ) ? wp_make_link_relative( (string) get_permalink( $contact ) ) : '#';
	}

	/**
	 * Is this a published page?
	 *
	 * @param mixed $post A post, or anything.
	 * @return boolean
	 * @phpstan-assert-if-true WP_Post $post
	 */
	private function is_live_page( mixed $post ): bool {
		return $post instanceof WP_Post && 'page' === $post->post_type && 'publish' === $post->post_status;
	}

	/**
	 * The search answer as built: a row-above search needs a row with an end column, and the shop row
	 * needs the logo on the left, so either falls back to a search that fits.
	 *
	 * @param array<string, mixed> $r The full recipe.
	 * @return string A `search.style` value.
	 */
	private static function search_style( array $r ): string {
		$style = (string) $r['search']['style'];
		if ( 'top-row' === $style && ! in_array( $r['topRow'], array( 'contact-strip', 'contact-social' ), true ) ) {
			return 'icon';
		}
		if ( 'shop-row' === $style && 'start' !== $r['logoPosition'] ) {
			return 'box';
		}
		return $style;
	}

	/**
	 * Core's Search block, in one of the header's looks (Michael, 2026-12-05: core search, our styling).
	 *
	 * Icon, takeover, full screen and dropdown are core's "button only" search, whose own script opens
	 * and closes it (Escape and clicking away included); `header/style.css` gives each its look. Only
	 * core's own attributes: we never add attributes to a core block (Locked Decision 2).
	 *
	 * @param string $style A `search.style` value, or `panel` for the menu panel's box.
	 * @return array<string, mixed>
	 */
	private function search( string $style ): array {
		$only  = in_array( $style, array( 'icon', 'takeover', 'full', 'dropdown' ), true );
		$attrs = array(
			'label'          => __( 'Search', 'jumpblocks' ),
			'showLabel'      => false,
			'placeholder'    => __( 'Search…', 'jumpblocks' ),
			'buttonText'     => __( 'Search', 'jumpblocks' ),
			'buttonPosition' => $only ? 'button-only' : ( 'shop-row' === $style ? 'button-outside' : 'button-inside' ),
			'buttonUseIcon'  => 'shop-row' !== $style,
			'className'      => 'jb-search jb-search--' . $style,
		);
		if ( 'box' === $style || 'top-row' === $style ) {
			$attrs['width']     = 'box' === $style ? 220 : 200;
			$attrs['widthUnit'] = 'px';
		}
		if ( 'full' === $style ) {
			// Core draws no hint, and a translated line in CSS is impossible: the placeholder says it.
			$attrs['placeholder'] = __( 'Search… (Escape to close)', 'jumpblocks' );
		}
		return self::core( 'search', $attrs );
	}

	/**
	 * A bare one-column Row+ around a block, so a core block can carry our attributes (`hideInRail`).
	 *
	 * @param array<string, mixed> $block The block.
	 * @param string               $name  The wrapper's name.
	 * @return array<string, mixed>
	 */
	private function bare_row( array $block, string $name ): array {
		return $this->block(
			'row',
			array(
				'columns'            => 1,
				'collapseAt'         => 'none',
				'paddingBlockStart'  => '0px',
				'paddingBlockEnd'    => '0px',
				'paddingInlineStart' => '0px',
				'paddingInlineEnd'   => '0px',
			),
			array( $this->block( 'column', array(), array( $block ) ) ),
			$name
		);
	}

	/**
	 * A small uppercase label, the one Corporate's panel uses.
	 *
	 * @param string               $text  The words.
	 * @param array<string, mixed> $extra More attributes.
	 * @return array<string, mixed>
	 */
	private function label( string $text, array $extra = array() ): array {
		return $this->text(
			$text,
			$extra + array(
				'fontSize'      => '12px',
				'fontWeight'    => '600',
				'letterSpacing' => '0.08em',
				'textTransform' => 'uppercase',
				'textColor'     => 'color.secondary',
			)
		);
	}

	/**
	 * A Text block.
	 *
	 * @param string               $text  Plain words; escaped here.
	 * @param array<string, mixed> $attrs More attributes.
	 * @return array<string, mixed>
	 */
	private function text( string $text, array $attrs = array() ): array {
		return $this->block( 'text', array( 'content' => esc_html( $text ) ) + $attrs );
	}

	/**
	 * A JumpBlocks block, with its `schemaVersion`, a `uniqueId` and, given one, a name.
	 *
	 * A main-menu `__ref` item is the one special case: a navigation built from a saved menu carries
	 * `ref` and no items of its own.
	 *
	 * @param string                     $name     Block name without the namespace.
	 * @param array<string, mixed>       $attrs    Attributes.
	 * @param list<array<string, mixed>> $children Inner blocks.
	 * @param string                     $label    The List View name, or empty.
	 * @return array<string, mixed>
	 */
	private function block( string $name, array $attrs = array(), array $children = array(), string $label = '' ): array {
		if ( 'navigation' === $name && isset( $children[0]['__ref'] ) ) {
			$attrs['ref'] = $children[0]['__ref'];
			$children     = array();
		}

		$attrs = $this->identity( $name ) + $attrs;
		if ( '' !== $label ) {
			$attrs['metadata'] = array( 'name' => $label );
		}

		return self::shape(
			array(
				'blockName'   => 'jumpblocks/' . $name,
				'attrs'       => $attrs,
				'innerBlocks' => $children,
			)
		);
	}

	/**
	 * `schemaVersion` and a fresh `uniqueId` for a JumpBlocks block.
	 *
	 * IDs are six characters of `[a-z0-9]` (the instance-class rule), derived from the seed and a
	 * counter, so the same seed always hands out the same IDs in the same order.
	 *
	 * @param string $name Block name without the namespace.
	 * @return array{schemaVersion?: int, uniqueId: string}
	 */
	private function identity( string $name ): array {
		static $versions = null;
		if ( null === $versions ) {
			$json     = file_get_contents( dirname( __DIR__ ) . '/Schema/versions.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- A bundled file.
			$versions = is_string( $json ) ? (array) json_decode( $json, true ) : array();
		}

		++$this->count;
		$out = array();
		if ( isset( $versions[ 'jumpblocks/' . $name ] ) ) {
			$out['schemaVersion'] = (int) $versions[ 'jumpblocks/' . $name ];
		}
		$out['uniqueId'] = substr( md5( $this->seed . '|' . $this->count ), 0, 6 );

		return $out;
	}

	/**
	 * A core block.
	 *
	 * @param string               $name  Block name without the namespace.
	 * @param array<string, mixed> $attrs Attributes.
	 * @return array<string, mixed>
	 */
	private static function core( string $name, array $attrs ): array {
		return self::shape(
			array(
				'blockName'   => 'core/' . $name,
				'attrs'       => $attrs,
				'innerBlocks' => array(),
			)
		);
	}

	/**
	 * Complete a parsed-block array for `serialize_blocks()`: one null in `innerContent` per inner
	 * block, which is where the serializer puts each child.
	 *
	 * @param array<string, mixed> $block Name, attrs, innerBlocks.
	 * @return array<string, mixed>
	 */
	private static function shape( array $block ): array {
		$children              = array_values( (array) ( $block['innerBlocks'] ?? array() ) );
		$block['innerBlocks']  = $children;
		$block['innerHTML']    = '';
		$block['innerContent'] = array_fill( 0, count( $children ), null );
		return $block;
	}

	/**
	 * Deep merge for recipes: maps merge key by key, lists and scalars replace.
	 *
	 * @param array<string, mixed> $base Defaults.
	 * @param array<string, mixed> $over Overrides.
	 * @return array<string, mixed>
	 */
	private static function merge( array $base, array $over ): array {
		foreach ( $over as $key => $value ) {
			$is_map       = is_array( $value ) && ! array_is_list( $value ) && isset( $base[ $key ] ) && is_array( $base[ $key ] ) && ! array_is_list( $base[ $key ] );
			$base[ $key ] = $is_map ? self::merge( $base[ $key ], $value ) : $value;
		}
		return $base;
	}

	/**
	 * The first key in `$recipe` that the defaults do not have, as a dotted path.
	 *
	 * @param array<string, mixed> $recipe   The recipe (or part).
	 * @param array<string, mixed> $defaults The defaults at the same level.
	 * @param string               $prefix   Path so far.
	 * @return string|null
	 */
	private static function unknown_key( array $recipe, array $defaults, string $prefix ): ?string {
		foreach ( $recipe as $key => $value ) {
			$path = '' === $prefix ? (string) $key : $prefix . '.' . $key;
			if ( ! array_key_exists( $key, $defaults ) ) {
				return $path;
			}
			if ( in_array( $path, self::MAPS, true ) || in_array( $path, self::ITEM_LISTS, true ) ) {
				continue;
			}
			if ( is_array( $value ) && is_array( $defaults[ $key ] ) && ! array_is_list( $defaults[ $key ] ) ) {
				$deeper = self::unknown_key( $value, $defaults[ $key ], $path );
				if ( null !== $deeper ) {
					return $deeper;
				}
			}
		}
		return null;
	}

	/**
	 * The values at a dotted path, `*` matching every key of a map.
	 *
	 * @param array<string, mixed> $recipe The full recipe.
	 * @param string               $path   Dotted path.
	 * @return array<string, mixed> Path => value.
	 */
	private static function values_at( array $recipe, string $path ): array {
		$parts = explode( '.', $path );
		$level = array( '' => $recipe );

		foreach ( $parts as $part ) {
			$next = array();
			foreach ( $level as $where => $node ) {
				if ( ! is_array( $node ) ) {
					continue;
				}
				$keys = '*' === $part ? array_keys( $node ) : ( array_key_exists( $part, $node ) ? array( $part ) : array() );
				foreach ( $keys as $key ) {
					$next[ ltrim( $where . '.' . $key, '.' ) ] = $node[ $key ];
				}
			}
			$level = $next;
		}

		return $level;
	}

	/**
	 * A refusal naming the key.
	 *
	 * @param string $key     Dotted path.
	 * @param string $message Why.
	 * @return WP_Error
	 */
	private static function refuse( string $key, string $message ): WP_Error {
		return new WP_Error(
			'jumpblocks_header_recipe_invalid',
			/* translators: 1: a recipe key such as button.label, 2: what is wrong with it. */
			sprintf( __( 'Header recipe, %1$s: %2$s', 'jumpblocks' ), $key, $message ),
			array(
				'status' => 400,
				'key'    => $key,
			)
		);
	}
}
