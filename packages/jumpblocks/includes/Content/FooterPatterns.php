<?php
/**
 * The footer family: five layouts, each light and dark (Claude Design handoff, 2026-11-24).
 *
 * Replaces the three footers ADR-131 shipped ("Footer: simple", "three columns", "centered"), which
 * Michael found too plain. The handoff (`docs/design-briefs/footer-family.md`, with the reference build) asked for layouts a site
 * can drop in, swap its own colors, fonts and logo into, and still get something finished; so every
 * value here is a token or a size from its scale, and the colors are roles:
 *
 * | Role in the handoff | Light          | Dark            |
 * | ------------------- | -------------- | --------------- |
 * | background          | `base`         | `contrast`      |
 * | surface             | `neutral-100`  | `neutral-900`   |
 * | text                | `contrast`     | `base`          |
 * | muted text          | `neutral-700`  | `neutral-300`   |
 * | border              | `neutral-300`  | `neutral-700`   |
 * | accent              | `primary`      | `primary`, lightened by `footer.css` so it reads on dark |
 *
 * Built from JumpBlocks' own blocks wherever one can do it (Michael: "convert to existing where
 * possible"): Rows whose column counts change per breakpoint carry every reflow in the handoff, List+
 * carries menus and link groups (inline on wide screens, a two-column grid of 44px rows on phones),
 * and Text+ carries labels, contact details and the copyright. The social icons are core's Social
 * Icons, through the site's shared "Social profiles" pattern. What no block setting can do lives in
 * `assets/footer.css`, keyed to the `jb-footer` class each footer's outer Row carries: the outlined
 * icon rings, the accent on hover and focus, and where an inline menu sits.
 *
 * Breakpoints are JumpBlocks' own (tablet ≤ 1024px, phone ≤ 767px) rather than the handoff's 600px,
 * as its brief allows.
 *
 * @package JumpBlocks
 */

namespace JumpBlocks\Content;

defined( 'ABSPATH' ) || exit;

/**
 * Footer patterns.
 */
final class FooterPatterns {

	/**
	 * Color roles per tone.
	 */
	private const TONES = array(
		'light' => array(
			'background' => 'color.base',
			'surface'    => 'color.neutral-100',
			'text'       => 'color.contrast',
			'muted'      => 'color.neutral-700',
			'border'     => 'color.neutral-300',
		),
		'dark'  => array(
			'background' => 'color.contrast',
			'surface'    => 'color.neutral-900',
			'text'       => 'color.base',
			'muted'      => 'color.neutral-300',
			'border'     => 'color.neutral-700',
		),
	);

	/**
	 * The tone being built.
	 *
	 * @var array<string, string>
	 */
	private array $c;

	/**
	 * The tone's name.
	 *
	 * @var string
	 */
	private string $tone;

	/**
	 * Inline social icons rather than the shared pattern (a theme's static part, which cannot name a
	 * post ID).
	 *
	 * @var boolean
	 */
	private bool $inline_social;

	/**
	 * Unique IDs, when building a static part that never passes through the editor; otherwise none,
	 * as patterns leave them to the editor.
	 *
	 * @var string|null
	 */
	private ?string $seed;

	/**
	 * IDs handed out so far.
	 *
	 * @var integer
	 */
	private int $count = 0;

	/**
	 * @param string      $tone          Light or dark.
	 * @param boolean     $inline_social Inline icons instead of the shared pattern.
	 * @param string|null $seed          Give blocks fixed IDs from this seed.
	 */
	private function __construct( string $tone, bool $inline_social = false, ?string $seed = null ) {
		$this->c             = self::TONES[ $tone ];
		$this->tone          = $tone;
		$this->inline_social = $inline_social;
		$this->seed          = $seed;
	}

	/**
	 * Hook up the stylesheet: on the page when a footer renders, and always in the editor.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_filter( 'render_block_jumpblocks/row', array( self::class, 'maybe_enqueue' ), 10, 2 );
		add_action(
			'enqueue_block_assets',
			static function (): void {
				if ( is_admin() ) {
					self::enqueue();
				}
			}
		);
	}

	/**
	 * Enqueue the stylesheet when a footer's outer Row renders.
	 *
	 * Block themes render the template before `wp_head()`, so a style enqueued here still prints in
	 * the head.
	 *
	 * @param string               $html  Rendered block.
	 * @param array<string, mixed> $block Parsed block.
	 * @return string The block, unchanged.
	 */
	public static function maybe_enqueue( string $html, array $block ): string {
		if ( str_contains( (string) ( $block['attrs']['className'] ?? '' ), 'jb-footer' ) ) {
			self::enqueue();
		}
		return $html;
	}

	/**
	 * The stylesheet.
	 *
	 * @return void
	 */
	private static function enqueue(): void {
		wp_enqueue_style( 'jumpblocks-footer', plugins_url( 'assets/footer.css', JUMPBLOCKS_FILE ), array(), \JumpBlocks\VERSION );
	}

	/**
	 * Every layout, for registration: slug => [ title, description, builder method ].
	 *
	 * @return array<string, array{0: string, 1: string, 2: string}>
	 */
	public static function layouts(): array {
		return array(
			'minimal-bar' => array(
				__( 'Footer: minimal bar', 'jumpblocks' ),
				__( 'Logo and menu on one row, the copyright and social icons below. For sites that want the page to end quietly.', 'jumpblocks' ),
				'minimal_bar',
			),
			'columns'     => array(
				__( 'Footer: columns', 'jumpblocks' ),
				__( 'Logo, tagline and social icons beside three groups of links, with the copyright and legal links below.', 'jumpblocks' ),
				'columns',
			),
			'centered'    => array(
				__( 'Footer: centered', 'jumpblocks' ),
				__( 'Logo, menu, social icons and copyright on one center line. A calm sign-off for personal sites and studios.', 'jumpblocks' ),
				'centered',
			),
			'cta'         => array(
				__( 'Footer: call to action', 'jumpblocks' ),
				__( 'A closing headline and button above a compact footer. For service businesses that want one last prompt.', 'jumpblocks' ),
				'cta',
			),
			'contact'     => array(
				__( 'Footer: contact details', 'jumpblocks' ),
				__( 'Address, phone, email and opening hours up front, for local businesses people visit or call.', 'jumpblocks' ),
				'contact',
			),
		);
	}

	/**
	 * Register the ten patterns: each layout, light and dark.
	 *
	 * @param string $category The JumpBlocks pattern category.
	 * @return void
	 */
	public static function register( string $category ): void {
		foreach ( self::layouts() as $slug => list( $title, $description, $method ) ) {
			foreach ( array( 'light', 'dark' ) as $tone ) {
				register_block_pattern(
					'jumpblocks/footer-' . $slug . ( 'dark' === $tone ? '-dark' : '' ),
					array(
						/* translators: %s: a footer layout's name, e.g. "Footer: columns". */
						'title'         => 'dark' === $tone ? sprintf( __( '%s, dark', 'jumpblocks' ), $title ) : $title,
						'description'   => $description,
						'categories'    => array( $category, 'footer' ),
						'keywords'      => array( 'footer', 'copyright', 'menu', 'social', $tone ),
						'blockTypes'    => array( 'core/template-part/footer' ),
						'templateTypes' => array( 'footer' ),
						'content'       => ( new self( $tone ) )->$method(),
					)
				);
			}
		}
	}

	/**
	 * One layout's markup with fixed IDs and inline icons, for a theme's static footer part.
	 *
	 * @param string $slug A key of `layouts()`.
	 * @param string $tone Light or dark.
	 * @return string Block markup.
	 */
	public static function static_markup( string $slug, string $tone = 'light' ): string {
		$method = self::layouts()[ $slug ][2];
		return ( new self( $tone, true, 'footer-' . $slug ) )->$method();
	}

	/* ---- the five layouts ------------------------------------------------------------------- */

	/**
	 * 1 · Minimal bar.
	 *
	 * @return string Block markup.
	 */
	private function minimal_bar(): string {
		$main = $this->row(
			array(
				'columns'    => array(
					'desktop' => 2,
					'mobile'  => 1,
				),
				'alignItems' => 'center',
				'rowGap'     => 'spacing.xxs',
			),
			$this->col( $this->brand() ) . $this->col( $this->menu( 'end' ) )
		);

		// Phones: the bar reverses, so the social icons come up under the menu and the copyright ends it.
		$bar = $this->bar(
			array(
				'columns'          => array(
					'desktop' => 2,
					'mobile'  => 1,
				),
				'collapseOrder'    => 'reverse',
				'alignItems'       => 'center',
				'rowGap'           => 'spacing.xs',
				'marginBlockStart' => 'spacing.m',
			),
			$this->col( $this->copyright() ) . $this->col( $this->social( 'right' ) )
		);

		return $this->shell( 'minimal-bar', $this->pad( 'xl', 'l', 'l' ), $this->pad( 'xl', 'l', 'l' ), $main . $bar );
	}

	/**
	 * 2 · Columns.
	 *
	 * @return string Block markup.
	 */
	private function columns(): string {
		// Desktop the brand is one column of 2fr beside three links columns of 1fr; tablet it is a full
		// row (logo and tagline left, icons right) over the three; phones it stacks over two.
		$brand = $this->row(
			array(
				'columns'    => array(
					'desktop' => 1,
					'tablet'  => 2,
					'mobile'  => 1,
				),
				'alignItems' => array(
					'desktop' => 'start',
					'tablet'  => 'end',
				),
				'rowGap'     => array(
					'desktop' => 'spacing.s',
					'mobile'  => '20px',
				),
			),
			$this->col( $this->brand() . $this->tagline() ) . $this->col( $this->social( 'left' ) )
		);

		$groups = array(
			__( 'Company', 'jumpblocks' )   => array( __( 'About', 'jumpblocks' ), __( 'Work', 'jumpblocks' ), __( 'Careers', 'jumpblocks' ), __( 'Contact', 'jumpblocks' ) ),
			__( 'Services', 'jumpblocks' )  => array( __( 'Strategy', 'jumpblocks' ), __( 'Design', 'jumpblocks' ), __( 'Development', 'jumpblocks' ), __( 'Support', 'jumpblocks' ) ),
			__( 'Resources', 'jumpblocks' ) => array( __( 'Blog', 'jumpblocks' ), __( 'Guides', 'jumpblocks' ), __( 'FAQ', 'jumpblocks' ), __( 'Help center', 'jumpblocks' ) ),
		);
		$cols   = '';
		foreach ( $groups as $label => $links ) {
			$cols .= $this->col( $this->label( $label ) . $this->links( array_map( static fn( string $l ): array => array( $l, '#' ), $links ), 'stack' ) );
		}
		$link_row = $this->row(
			array(
				'columns'    => array(
					'desktop' => 3,
					'mobile'  => 2,
				),
				'columnGap'  => array(
					'desktop' => 'spacing.l',
					'tablet'  => 'spacing.m',
					'mobile'  => 'spacing.s',
				),
				'rowGap'     => 'spacing.m',
				'collapseAt' => 'none',
			),
			$cols
		);

		$main = $this->row(
			array(
				'columns'      => array(
					'desktop' => 2,
					'tablet'  => 1,
				),
				'columnWidths' => array( 2, 3 ),
				'columnGap'    => 'spacing.l',
				'rowGap'       => array(
					'desktop' => 'spacing.l',
					'mobile'  => '2.5rem',
				),
			),
			$this->col( $brand ) . $this->col( $link_row )
		);

		// Phones: legal links above the copyright.
		$bar = $this->bar(
			array(
				'columns'          => array(
					'desktop' => 2,
					'mobile'  => 1,
				),
				'collapseOrder'    => 'reverse',
				'alignItems'       => 'center',
				'rowGap'           => 'spacing.xxs',
				'marginBlockStart' => array(
					'desktop' => 'spacing.xl',
					'tablet'  => 'spacing.l',
					'mobile'  => '2.5rem',
				),
			),
			$this->col( $this->copyright() ) . $this->col( $this->legal() )
		);

		return $this->shell( 'columns', $this->pad( '5rem', 'xl', 'l' ), $this->pad( '2.5rem', '2.5rem', 'm' ), $main . $bar );
	}

	/**
	 * 3 · Centered.
	 *
	 * @return string Block markup.
	 */
	private function centered(): string {
		$stack = $this->col(
			$this->brand( 'center' )
			. $this->menu(
				'center',
				array(
					'marginBlockStart' => array(
						'desktop' => 'spacing.m',
						'mobile'  => 'spacing.xs',
					),
				)
			)
			. $this->spaced(
				$this->social( 'center' ),
				array(
					'desktop' => 'spacing.m',
					'mobile'  => 'spacing.xs',
				)
			),
			array( 'textAlign' => 'center' )
		);

		$bar = $this->bar(
			array(
				'marginBlockStart' => array(
					'desktop' => 'spacing.l',
					'mobile'  => '2.5rem',
				),
			),
			$this->col( $this->copyright( 'center' ) )
		);

		return $this->shell( 'centered', $this->pad( 'xxl', '5rem', 'xl' ), $this->pad( 'xl', '3.5rem', 'l' ), $this->row( array(), $stack ) . $bar );
	}

	/**
	 * 4 · Call to action + footer.
	 *
	 * @return string Block markup.
	 */
	private function cta(): string {
		$band = $this->block(
			'row',
			array(
				'tagName'           => 'section',
				'width'             => 'full',
				'columns'           => array(
					'desktop' => 2,
					'tablet'  => 1,
				),
				'columnWidths'      => array( 3, 1 ),
				'alignItems'        => array(
					'desktop' => 'center',
					'tablet'  => 'start',
				),
				'columnGap'         => 'spacing.l',
				'rowGap'            => array(
					'desktop' => 'spacing.m',
					'mobile'  => '1.75rem',
				),
				'paddingBlockStart' => $this->pad( 'xxl', '4.5rem', 'xl' ),
				'paddingBlockEnd'   => $this->pad( 'xxl', '4.5rem', 'xl' ),
				'backgroundColor'   => $this->c['surface'],
				'textColor'         => $this->c['text'],
				'className'         => 'jb-footer jb-footer--' . $this->tone . ' jb-footer--cta-band',
			),
			$this->col(
				$this->text(
					__( 'Ready to start your project?', 'jumpblocks' ),
					array(
						'tagName'       => 'h2',
						'fontFamily'    => 'font-family.heading',
						'fontSize'      => array(
							'desktop' => '36px',
							'tablet'  => '32px',
							'mobile'  => '28px',
						),
						'lineHeight'    => array(
							'desktop' => '44px',
							'tablet'  => '40px',
							'mobile'  => '36px',
						),
						'fontWeight'    => '600',
						'letterSpacing' => '-0.02em',
						'maxWidth'      => '560px',
					)
				)
				. $this->text(
					__( 'Tell us what you need and we will get back to you within one business day.', 'jumpblocks' ),
					array(
						'fontSize'         => array(
							'desktop' => '17px',
							'mobile'  => '16px',
						),
						'lineHeight'       => array(
							'desktop' => '28px',
							'mobile'  => '26px',
						),
						'textColor'        => $this->c['muted'],
						'maxWidth'         => '560px',
						'marginBlockStart' => '0.75rem',
					)
				)
			)
			. $this->col(
				$this->block(
					'buttons',
					array(
						'justifyContent' => array(
							'desktop' => 'end',
							'tablet'  => 'start',
						),
					),
					$this->block(
						'button',
						array(
							'text'   => __( 'Get in touch', 'jumpblocks' ),
							'url'    => '#',
							'preset' => 'primary',
						)
					)
				)
			)
		);

		$compact = $this->row(
			array(
				'columns'      => array(
					'desktop' => 3,
					'tablet'  => 2,
					'mobile'  => 1,
				),
				'columnWidths' => array( 1, 2, 1 ),
				'alignItems'   => 'center',
				'columnGap'    => 'spacing.m',
				'rowGap'       => array(
					'desktop' => 'spacing.xs',
					'mobile'  => 'spacing.xxs',
				),
			),
			$this->col( $this->brand() ) . $this->col( $this->menu( 'center' ) ) . $this->col( $this->copyright(), array( 'className' => 'jb-footer__end-text' ) )
		);

		return $band . $this->shell( 'cta', $this->pad( 'm', 'm', '2.5rem' ), $this->pad( 'm', 'm', 'm' ), $compact );
	}

	/**
	 * 5 · Contact-forward.
	 *
	 * @return string Block markup.
	 */
	private function contact(): string {
		$brand = $this->row(
			array(
				'columns'    => array(
					'desktop' => 1,
					'tablet'  => 2,
					'mobile'  => 1,
				),
				'alignItems' => array(
					'desktop' => 'start',
					'tablet'  => 'end',
				),
				'rowGap'     => 'spacing.s',
			),
			$this->col( $this->brand() . $this->tagline() )
			// On phones the icons move below the hours (contact comes first there).
			. $this->col( $this->social( 'left' ), array( 'hideOnMobile' => true ) )
		);

		$address = __( '123 Main Street, Springfield', 'jumpblocks' );
		$visit   = $this->label( __( 'Visit', 'jumpblocks' ) )
			. $this->text(
				__( '123 Main Street', 'jumpblocks' ) . '<br>' . __( 'Springfield', 'jumpblocks' ),
				array(
					'fontSize'   => array(
						'desktop' => '17px',
						'mobile'  => '16px',
					),
					'lineHeight' => '26px',
				)
			)
			. $this->text(
				'<a href="' . esc_url( 'https://www.google.com/maps/search/?api=1&query=' . rawurlencode( $address ) ) . '">' . __( 'Get directions →', 'jumpblocks' ) . '</a>',
				array(
					'fontSize'         => '15px',
					'className'        => 'jb-footer__accent',
					'marginBlockStart' => 'spacing.xxs',
				)
			);

		$call = $this->label( __( 'Call or email', 'jumpblocks' ) )
			. $this->text(
				'<a href="tel:+15551234567">(555) 123-4567</a>',
				array(
					'fontSize'   => array(
						'desktop' => '20px',
						'mobile'  => '18px',
					),
					'lineHeight' => '28px',
					'fontWeight' => '600',
				)
			)
			. $this->text(
				'<a href="mailto:hello@example.com">hello@example.com</a>',
				array(
					'fontSize'         => array(
						'desktop' => '17px',
						'mobile'  => '16px',
					),
					'lineHeight'       => '26px',
					'marginBlockStart' => 'spacing.xxxs',
				)
			);

		$hours = $this->label( __( 'Hours', 'jumpblocks' ) )
			. $this->row(
				array(
					'columns'           => 2,
					'columnWidths'      => array( 1, 2 ),
					'collapseAt'        => 'none',
					'columnGap'         => 'spacing.xs',
					'marginBlockStart'  => '0px',
					'marginInlineStart' => '0px',
					'width'             => 'custom',
					'maxWidth'          => '240px',
				),
				$this->col(
					$this->text(
						__( 'Mon–Fri', 'jumpblocks' ) . '<br>' . __( 'Saturday', 'jumpblocks' ) . '<br>' . __( 'Sunday', 'jumpblocks' ),
						array(
							'fontSize'   => '15px',
							'lineHeight' => '28px',
							'textColor'  => $this->c['muted'],
						)
					)
				)
				. $this->col(
					$this->text(
						__( '9am – 6pm', 'jumpblocks' ) . '<br>' . __( '10am – 4pm', 'jumpblocks' ) . '<br>' . __( 'Closed', 'jumpblocks' ),
						array(
							'fontSize'   => '15px',
							'lineHeight' => '28px',
						)
					)
				)
			);

		$info = $this->row(
			array(
				'columns'    => array(
					'desktop' => 3,
					'tablet'  => 2,
					'mobile'  => 1,
				),
				'columnGap'  => 'spacing.m',
				'rowGap'     => array(
					'desktop' => 'spacing.m',
					'tablet'  => '2.5rem',
					'mobile'  => 'spacing.s',
				),
				'collapseAt' => 'none',
			),
			$this->col( $visit ) . $this->col( $call ) . $this->col( $hours )
		);

		$main = $this->row(
			array(
				'columns'      => array(
					'desktop' => 2,
					'tablet'  => 1,
				),
				'columnWidths' => array( 4, 8 ),
				'columnGap'    => 'spacing.xl',
				'rowGap'       => array(
					'desktop' => 'spacing.l',
					'mobile'  => 'spacing.s',
				),
			),
			$this->col( $brand ) . $this->col(
				$info . $this->spaced(
					$this->social( 'left' ),
					'spacing.m',
					array(
						'hideOnDesktop' => true,
						'hideOnTablet'  => true,
					)
				)
			)
		);

		$bar = $this->bar(
			array(
				'columns'          => array(
					'desktop' => 2,
					'tablet'  => 1,
				),
				'alignItems'       => 'center',
				'rowGap'           => array(
					'desktop' => 'spacing.xs',
					'tablet'  => '0.75rem',
				),
				'marginBlockStart' => array(
					'desktop' => 'spacing.xl',
					'mobile'  => 'spacing.m',
				),
			),
			$this->col( $this->menu( 'start' ) ) . $this->col( $this->copyright(), array( 'className' => 'jb-footer__end-text' ) )
		);

		return $this->shell( 'contact', $this->pad( '5rem', 'xl', 'l' ), $this->pad( '2.5rem', '2.5rem', 'm' ), $main . $bar );
	}

	/* ---- shared pieces ---------------------------------------------------------------------- */

	/**
	 * The outer Row: full width, columns at the layout width, the tone's ground and a top rule.
	 *
	 * @param string               $layout Layout slug, for its class.
	 * @param array<string, mixed> $top    Responsive top padding.
	 * @param array<string, mixed> $bottom Responsive bottom padding.
	 * @param string               $inner  Rows inside it.
	 * @return string Block markup.
	 */
	private function shell( string $layout, array $top, array $bottom, string $inner ): string {
		return $this->block(
			'row',
			array(
				'width'                 => 'full',
				'columns'               => 1,
				'paddingBlockStart'     => $top,
				'paddingBlockEnd'       => $bottom,
				'backgroundColor'       => $this->c['background'],
				'textColor'             => $this->c['text'],
				'linkColor'             => $this->c['text'],
				'borderSides'           => 'separate',
				'borderBlockStartWidth' => '1px',
				'borderStyle'           => 'solid',
				'borderColor'           => $this->c['border'],
				'className'             => 'jb-footer jb-footer--' . $this->tone . ' jb-footer--' . $layout,
			),
			$this->col( $inner )
		);
	}

	/**
	 * A Row inside the footer: no width of its own, so it fills its column (a nested Row has no
	 * Layout box, ADR-127), and no side padding.
	 *
	 * @param array<string, mixed> $attrs Attributes.
	 * @param string               $inner Columns.
	 * @return string Block markup.
	 */
	private function row( array $attrs, string $inner ): string {
		return $this->block(
			'row',
			array_merge(
				array(
					'collapseAt'         => 'mobile',
					'paddingInlineStart' => '0px',
					'paddingInlineEnd'   => '0px',
				),
				$attrs
			),
			$inner
		);
	}

	/**
	 * The bottom bar: a Row with a rule above it.
	 *
	 * @param array<string, mixed> $attrs Attributes.
	 * @param string               $inner Columns.
	 * @return string Block markup.
	 */
	private function bar( array $attrs, string $inner ): string {
		return $this->row(
			array_merge(
				array(
					'paddingBlockStart'     => 'spacing.s',
					'borderSides'           => 'separate',
					'borderBlockStartWidth' => '1px',
					'borderStyle'           => 'solid',
					'borderColor'           => $this->c['border'],
				),
				$attrs
			),
			$inner
		);
	}

	/**
	 * A column.
	 *
	 * @param string               $inner Blocks.
	 * @param array<string, mixed> $attrs Attributes.
	 * @return string Block markup.
	 */
	private function col( string $inner, array $attrs = array() ): string {
		return $this->block( 'column', $attrs, $inner );
	}

	/**
	 * Something with space above it, in a one-column Row (social icons have no margin of their own).
	 *
	 * @param string               $inner Blocks.
	 * @param mixed                $space Margin above.
	 * @param array<string, mixed> $attrs More Row attributes.
	 * @return string Block markup.
	 */
	private function spaced( string $inner, mixed $space, array $attrs = array() ): string {
		return $this->row( array_merge( array( 'marginBlockStart' => $space ), $attrs ), $this->col( $inner ) );
	}

	/**
	 * The site's logo and title, side by side: core's blocks, so they are the site's own.
	 *
	 * @param string $justify Left or center.
	 * @return string Block markup.
	 */
	private function brand( string $justify = 'left' ): string {
		return '<!-- wp:group {"metadata":{"name":"' . esc_attr__( 'Logo and site title', 'jumpblocks' ) . '"},"className":"jb-footer__brand","style":{"spacing":{"blockGap":"10px"}},"layout":{"type":"flex","flexWrap":"nowrap","justifyContent":"' . $justify . '"}} --><div class="wp-block-group jb-footer__brand">'
			. '<!-- wp:site-logo {"width":32} /-->'
			. '<!-- wp:site-title {"level":0,"style":{"typography":{"fontSize":"17px","fontWeight":"600","lineHeight":"1.4","letterSpacing":"-0.01em"}}} /-->'
			. '</div><!-- /wp:group -->';
	}

	/**
	 * The tagline: the site's own, from Settings › General, as text to edit.
	 *
	 * @return string Block markup.
	 */
	private function tagline(): string {
		// A static part cannot hold this site's tagline as text: core's block reads it wherever it lands.
		if ( null !== $this->seed ) {
			return '<!-- wp:site-tagline {"style":{"typography":{"fontSize":"15px","lineHeight":"1.6"},"spacing":{"margin":{"top":"var:preset|spacing|medium"}}},"textColor":"' . substr( $this->c['muted'], 6 ) . '"} /-->';
		}
		$tagline = (string) get_bloginfo( 'description' );
		return $this->text(
			'' !== trim( $tagline ) ? esc_html( $tagline ) : __( 'Helping small businesses look and work their best.', 'jumpblocks' ),
			array(
				'fontSize'         => '15px',
				'lineHeight'       => '24px',
				'textColor'        => $this->c['muted'],
				'maxWidth'         => '300px',
				'marginBlockStart' => array(
					'desktop' => 'spacing.xs',
					'mobile'  => 'spacing.xxxs',
				),
			)
		);
	}

	/**
	 * A column label: 13px, semibold, uppercase, muted. A label, never a heading size.
	 *
	 * @param string $text Label.
	 * @return string Block markup.
	 */
	private function label( string $text ): string {
		return $this->text(
			$text,
			array(
				'fontSize'       => 'font-size.small',
				'lineHeight'     => '20px',
				'fontWeight'     => '600',
				'textTransform'  => 'uppercase',
				'letterSpacing'  => '0.06em',
				'textColor'      => $this->c['muted'],
				'marginBlockEnd' => array(
					'desktop' => '0.75rem',
					'mobile'  => 'spacing.xxxs',
				),
			)
		);
	}

	/**
	 * The copyright line, with the site's name and this year.
	 *
	 * @param string $align Alignment, or ''.
	 * @return string Block markup.
	 */
	private function copyright( string $align = '' ): string {
		// A static part is built once, so it names no site and no year.
		$line = null !== $this->seed
			? __( 'All rights reserved.', 'jumpblocks' )
			: esc_html(
				sprintf(
					/* translators: 1: the year, 2: the site's name. */
					__( '© %1$s %2$s. All rights reserved.', 'jumpblocks' ),
					wp_date( 'Y' ),
					get_bloginfo( 'name' )
				)
			);
		return $this->text(
			$line,
			array_filter(
				array(
					'fontSize'   => 'font-size.small',
					'lineHeight' => '20px',
					'textColor'  => $this->c['muted'],
					'textAlign'  => $align,
				)
			)
		);
	}

	/**
	 * The legal links: inline, 13px, muted.
	 *
	 * @return string Block markup.
	 */
	private function legal(): string {
		return $this->links(
			array(
				array( __( 'Privacy', 'jumpblocks' ), null === $this->seed && '' !== get_privacy_policy_url() ? get_privacy_policy_url() : '#' ),
				array( __( 'Terms', 'jumpblocks' ), '#' ),
				array( __( 'Cookies', 'jumpblocks' ), '#' ),
			),
			'inline',
			array(
				'fontSize'  => 'font-size.small',
				'textColor' => $this->c['muted'],
				'columnGap' => 'spacing.s',
				'className' => 'jb-footer__menu jb-footer__menu--end jb-footer__legal',
			)
		);
	}

	/**
	 * The site's menu, as links to its own pages: its first five top-level pages, or the handoff's
	 * placeholders on a site with none. Ordinary links to edit afterwards, like the copyright.
	 *
	 * Inline on wide screens; on phones `footer.css` makes it a two-column grid of 44px rows (the
	 * centered layout keeps it inline and centered there, wrapping).
	 *
	 * @param string               $align Start, center or end, on wide screens.
	 * @param array<string, mixed> $attrs More List+ attributes.
	 * @return string Block markup.
	 */
	private function menu( string $align, array $attrs = array() ): string {
		return $this->links(
			self::pages(),
			'menu',
			array_merge( array( 'className' => 'jb-footer__menu jb-footer__menu--' . $align ), $attrs )
		);
	}

	/**
	 * A List+ of links.
	 *
	 * @param array<int, array{0: string, 1: string}> $links Label and URL pairs.
	 * @param string                                  $mode  Stack (link groups), inline (legal),
	 *                                                       or menu (inline, a phone grid).
	 * @param array<string, mixed>                    $attrs More attributes.
	 * @return string Block markup.
	 */
	private function links( array $links, string $mode, array $attrs = array() ): string {
		$items = '';
		foreach ( $links as list( $label, $url ) ) {
			$items .= $this->block( 'list-item', array( 'content' => '<a href="' . esc_url( $url ) . '">' . esc_html( $label ) . '</a>' ) );
		}

		// 44px rows on phones: 16px text on a 24px line, 10px above and below.
		$phone_rows = array(
			'itemPaddingBlockStart' => array(
				'desktop' => '0px',
				'mobile'  => '10px',
			),
			'itemPaddingBlockEnd'   => array(
				'desktop' => '0px',
				'mobile'  => '10px',
			),
		);

		$base = array(
			'markerStyle' => 'none',
			'listIndent'  => '0px',
			'fontSize'    => array(
				'desktop' => '15px',
				'mobile'  => '16px',
			),
			'lineHeight'  => '24px',
		);

		$by_mode = array(
			'stack'  => array_merge(
				$phone_rows,
				array(
					'itemGap'   => array(
						'desktop' => '0.75rem',
						'mobile'  => '0px',
					),
					'className' => 'jb-footer__menu',
				)
			),
			'inline' => array(
				'layout'    => 'inline',
				'columnGap' => array(
					'desktop' => 'spacing.m',
					'tablet'  => 'spacing.s',
				),
			),
			'menu'   => array_merge(
				array(
					// Inline at every size: List+ reads its layout at desktop only, so the phone grid
					// is `footer.css`'s.
					'layout'    => 'inline',
					'columnGap' => array(
						'desktop' => 'spacing.m',
						'tablet'  => 'spacing.s',
						'mobile'  => 'spacing.xs',
					),
					'itemGap'   => '0px',
				)
			),
		);

		return $this->block( 'list', array_merge( $base, $by_mode[ $mode ], $attrs ), $items );
	}

	/**
	 * The social icons: the site's shared "Social profiles" pattern, placed, or inline in a static
	 * part. **Never created here:** patterns are registered on every request, so creating it here made
	 * the pattern on any admin page load (found 2026-11-23). An action makes it (JumpBlocks › Footer,
	 * Header Setup, the Get Started card); until then the icons are inline.
	 *
	 * @param string $justify Left, center or right.
	 * @return string Block markup.
	 */
	private function social( string $justify ): string {
		if ( $this->inline_social ) {
			return str_replace( '"layout":{"type":"flex"}', '"layout":{"type":"flex","justifyContent":"' . $justify . '"}', SocialProfiles::markup() );
		}
		return SocialProfiles::placed( $justify, false );
	}

	/**
	 * A Text+ block.
	 *
	 * @param string               $content HTML.
	 * @param array<string, mixed> $attrs   Attributes.
	 * @return string Block markup.
	 */
	private function text( string $content, array $attrs = array() ): string {
		return $this->block(
			'text',
			array_merge(
				array(
					'tagName'        => 'p',
					'content'        => $content,
					// No paragraph margin unless asked for: a footer's gaps are the handoff's, not prose rhythm.
					'marginBlockEnd' => '0px',
				),
				$attrs
			)
		);
	}

	/**
	 * Padding per breakpoint, from tokens (`xl`) or rem values (`5rem`).
	 *
	 * @param string $desktop Desktop.
	 * @param string $tablet  Tablet.
	 * @param string $mobile  Phone.
	 * @return array<string, string>
	 */
	private function pad( string $desktop, string $tablet, string $mobile ): array {
		$v = static fn( string $s ): string => str_ends_with( $s, 'rem' ) ? $s : 'spacing.' . $s;
		return array(
			'desktop' => $v( $desktop ),
			'tablet'  => $v( $tablet ),
			'mobile'  => $v( $mobile ),
		);
	}

	/**
	 * The site's first five top-level pages as `[ title, url ]`, or the handoff's placeholders.
	 *
	 * @return array<int, array{0: string, 1: string}>
	 */
	private static function pages(): array {
		static $pages = null;
		if ( null !== $pages ) {
			return $pages;
		}
		$found = get_pages(
			array(
				'parent'      => 0,
				'number'      => 5,
				'sort_column' => 'menu_order,post_title',
				'post_status' => 'publish',
			)
		);
		$pages = array_map( static fn( \WP_Post $p ): array => array( get_the_title( $p ), (string) get_permalink( $p ) ), is_array( $found ) ? $found : array() );
		if ( array() === $pages ) {
			$pages = array_map(
				static fn( string $l ): array => array( $l, '#' ),
				array( __( 'Home', 'jumpblocks' ), __( 'About', 'jumpblocks' ), __( 'Services', 'jumpblocks' ), __( 'Work', 'jumpblocks' ), __( 'Contact', 'jumpblocks' ) )
			);
		}
		return $pages;
	}

	/**
	 * Serialize one JumpBlocks block, with its `schemaVersion`, and fixed IDs when building a static part.
	 *
	 * @param string               $name       Name without the namespace.
	 * @param array<string, mixed> $attributes Attributes.
	 * @param string               $inner      Inner markup.
	 * @return string Block markup.
	 */
	private function block( string $name, array $attributes = array(), string $inner = '' ): string {
		static $versions = null;
		if ( null === $versions ) {
			$json     = file_get_contents( dirname( __DIR__ ) . '/Schema/versions.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- A bundled file.
			$versions = is_string( $json ) ? (array) json_decode( $json, true ) : array();
		}
		$identity = array();
		if ( null !== $this->seed ) {
			++$this->count;
			$identity['uniqueId'] = substr( md5( $this->seed . '|' . $this->count ), 0, 6 );
		}
		if ( isset( $versions[ 'jumpblocks/' . $name ] ) ) {
			$identity['schemaVersion'] = (int) $versions[ 'jumpblocks/' . $name ];
		}
		$attributes = $identity + $attributes;
		$json       = array() === $attributes ? '' : ' ' . wp_json_encode( $attributes );
		if ( '' === $inner ) {
			return sprintf( '<!-- wp:jumpblocks/%s%s /-->', $name, $json );
		}
		return sprintf( '<!-- wp:jumpblocks/%1$s%2$s -->%3$s<!-- /wp:jumpblocks/%1$s -->', $name, $json, $inner );
	}
}
