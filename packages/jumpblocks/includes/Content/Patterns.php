<?php
/**
 * Starter patterns, made of primitives.
 *
 * ADR-056.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Content;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the JumpBlocks pattern category and the patterns in it.
 *
 * ## Why an info box is a pattern and not a block
 *
 * Kadence ships `kadence/infobox` (89 attributes) and `kadence/testimonials` (116). Both are a
 * container holding an icon or image, a heading, a paragraph and sometimes a button — which is a
 * Row holding a Column holding four blocks we already have. Building them as blocks would add two
 * entries to a catalog Locked Decision 1 exists to keep small, and would make every future
 * improvement to Text or Button something those two blocks have to be taught separately.
 *
 * It also answers a question the capability matrix raised and left open: the matrix says composite
 * marketing widgets are "built from primitives", which is true and, to a designer opening the
 * inserter looking for a testimonial, indistinguishable from "not available". A pattern is what
 * turns a true statement into a usable one.
 *
 * ## What a pattern here may not contain
 *
 * **No `uniqueId`.** It scopes an instance's generated CSS, so a fixed one in a pattern would give
 * every insertion of that pattern the same class and the same styles. `useUniqueId` regenerates for
 * the later holder of a duplicate id, so it would recover — but it would recover by changing a
 * block the user did not touch, and the honest version is simply not to claim an id. The editor
 * assigns one on insert.
 *
 * **No attachment ids.** An id is meaningful only on the site that has that attachment. The
 * testimonial ships an Image with no source, which the editor renders as the media placeholder — a
 * prompt to choose one rather than a broken reference to a file that was never there.
 *
 * ## Why the markup is built in PHP rather than stored as a file
 *
 * Patterns registered from a `patterns/` directory are PHP files with header comments, which is
 * fine for markup written by hand. These are written against attribute names that are a public
 * schema, and building them from arrays means a rename shows up as a PHP error here rather than as
 * a pattern that silently inserts blocks with attributes nobody reads any more.
 */
final class Patterns {

	/**
	 * The category all our patterns are registered under.
	 */
	private const CATEGORY = 'jumpblocks';

	/**
	 * Register hooks.
	 *
	 * @return void
	 */
	public static function init(): void {
		add_action( 'init', array( self::class, 'register' ), 20 );

		/*
		 * Header Setup's tile in core's "Choose a header" (ADR-129, tier 1). At 9, ahead of the
		 * theme's patterns (core registers those at 10), because the modal lists them in the order
		 * they were registered and this one should come first.
		 */
		add_action( 'init', array( self::class, 'register_header_setup' ), 9 );
	}

	/**
	 * Header Setup's tile in "Choose a header" (ADR-129): an empty Header block whose placeholder
	 * opens the wizard. Its own method because it registers at `init` 9, before the theme's patterns.
	 *
	 * @return void
	 */
	public static function register_header_setup(): void {
		register_block_pattern(
			'jumpblocks/header-setup',
			array(
				'title'         => __( 'Jumpstart your header', 'jumpblocks' ),
				'description'   => __( 'Answer a dozen questions. JumpBlocks builds it, with a live preview.', 'jumpblocks' ),
				'categories'    => array( self::CATEGORY, 'header' ),
				'keywords'      => array( 'header', 'setup', 'wizard', 'jumpstart', 'build' ),
				'blockTypes'    => array( 'core/template-part/header' ),
				'templateTypes' => array( 'header' ),
				// An empty Header block: in the editor it shows Header Setup's placeholder, and so
				// does its tile, which is a live preview of the block.
				'content'       => self::block( 'header', array( 'schemaVersion' => 4 ), self::block( 'header-drawer', array( 'schemaVersion' => 1 ), self::block( 'navigation', array( 'schemaVersion' => 2 ) ) ) ),
			)
		);
	}

	/**
	 * Register the category and the patterns (all but Header Setup's tile).
	 *
	 * On `init` at priority 20, after `register_blocks()` at the default 10 — a pattern naming a
	 * block that is not registered yet is not an error, but it cannot be previewed, and the order
	 * costs nothing to get right.
	 *
	 * @return void
	 */
	public static function register(): void {
		if ( ! function_exists( 'register_block_pattern' ) ) {
			return;
		}

		register_block_pattern_category(
			self::CATEGORY,
			array( 'label' => __( 'JumpBlocks', 'jumpblocks' ) )
		);

		register_block_pattern(
			'jumpblocks/info-box',
			array(
				'title'       => __( 'Info box', 'jumpblocks' ),
				'description' => __( 'An icon, a heading, a line of text and a link — the card a feature grid is made of.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY, 'featured' ),
				'keywords'    => array( 'info', 'card', 'feature', 'icon', 'service' ),
				'content'     => self::info_box(),
			)
		);

		register_block_pattern(
			'jumpblocks/steps-timeline',
			array(
				'title'       => __( 'Steps timeline', 'jumpblocks' ),
				'description' => __( 'Seven steps as rings on a gradient line, first on the left edge and last on the right. Scrolls sideways on tablets and phones instead of stacking.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY ),
				'keywords'    => array( 'steps', 'timeline', 'process', 'stages', 'roadmap' ),
				// Out of the inserter since the Timeline block (Michael, 2026-11-20): pages that used it
				// keep their copy; new pages build a timeline with the Timeline patterns below.
				'inserter'    => false,
				'content'     => self::steps_timeline( 'light' ),
			)
		);

		register_block_pattern(
			'jumpblocks/steps-timeline-dark',
			array(
				'title'       => __( 'Steps timeline, dark', 'jumpblocks' ),
				'description' => __( 'The steps timeline on a dark band, with light text.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY ),
				'keywords'    => array( 'steps', 'timeline', 'process', 'stages', 'roadmap', 'dark' ),
				// Out of the inserter since the Timeline block (Michael, 2026-11-20): pages that used it
				// keep their copy; new pages build a timeline with the Timeline patterns below.
				'inserter'    => false,
				'content'     => self::steps_timeline( 'dark' ),
			)
		);

		register_block_pattern(
			'jumpblocks/steps-vertical',
			array(
				'title'       => __( 'Steps, vertical', 'jumpblocks' ),
				'description' => __( 'Numbered stages down a line, each with a title and a detail, on a dark band. With JumpBlocks Pro a dot runs down the line and lights each number.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY ),
				'keywords'    => array( 'steps', 'stages', 'layers', 'process', 'vertical', 'train' ),
				// Out of the inserter since the Timeline block (Michael, 2026-11-20): pages that used it
				// keep their copy; new pages build a timeline with the Timeline patterns below.
				'inserter'    => false,
				'content'     => self::steps_vertical(),
			)
		);

		register_block_pattern(
			'jumpblocks/timeline-steps',
			array(
				'title'       => __( 'Timeline: how it works', 'jumpblocks' ),
				'description' => __( 'Four numbered steps across, stacking on tablets and phones. A Timeline block: the line and numbers are drawn for you.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY ),
				'keywords'    => array( 'timeline', 'steps', 'process', 'how it works' ),
				'content'     => self::timeline_steps(),
			)
		);

		register_block_pattern(
			'jumpblocks/timeline-milestones',
			array(
				'title'       => __( 'Timeline: milestones', 'jumpblocks' ),
				'description' => __( 'A history down the page, each marker a year.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY ),
				'keywords'    => array( 'timeline', 'history', 'milestones', 'years', 'about' ),
				'content'     => self::timeline_milestones(),
			)
		);

		register_block_pattern(
			'jumpblocks/section-overlap',
			array(
				'title'       => __( 'Section overlap', 'jumpblocks' ),
				'description' => __( 'A dark band with a tilted edge, and a card row on the next section pulled up across it. Stacks flat on phones.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY, 'featured' ),
				'keywords'    => array( 'overlap', 'straddle', 'cards', 'section', 'hero', 'tilt' ),
				'content'     => self::section_overlap(),
			)
		);

		register_block_pattern(
			'jumpblocks/info-box-row',
			array(
				'title'       => __( 'Three info boxes', 'jumpblocks' ),
				'description' => __( 'A row of three feature cards that collapses to one column on a phone.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY ),
				'keywords'    => array( 'info', 'features', 'services', 'grid', 'three' ),
				'content'     => self::info_box_row(),
			)
		);

		/*
		 * ## The header patterns, and why they are the on-ramp rather than a nicety
		 *
		 * ADR-008 requires Jumpstarter to be a complete theme with the plugin absent, so it ships a
		 * header of core blocks — correctly. The consequence nobody had solved: a user installs
		 * both products, opens the header, and finds `core/group` and `core/navigation`, with no
		 * path to ours short of knowing to insert `jumpblocks/header` and rebuilding by hand.
		 *
		 * These are that path. They are registered with `blockTypes` of `core/template-part`, which
		 * is what makes core offer them *when you open a template part* rather than burying them in
		 * a list of page patterns — the same mechanism core uses for its own header patterns.
		 */
		register_block_pattern(
			'jumpblocks/header-simple',
			array(
				'title'         => __( 'Header: logo, menu, button', 'jumpblocks' ),
				'description'   => __( 'A logo on the left, a menu and a call to action on the right, collapsing to a drawer on a phone.', 'jumpblocks' ),
				'categories'    => array( self::CATEGORY, 'header' ),
				'keywords'      => array( 'header', 'menu', 'navigation', 'logo', 'drawer' ),
				'blockTypes'    => array( 'core/template-part/header' ),
				'templateTypes' => array( 'header' ),
				'content'       => self::header_simple(),
			)
		);

		register_block_pattern(
			'jumpblocks/header-transparent',
			array(
				'title'         => __( 'Header: transparent over a hero', 'jumpblocks' ),
				'description'   => __( 'Sits over the front page hero with no background, turns solid once it sticks.', 'jumpblocks' ),
				'categories'    => array( self::CATEGORY, 'header' ),
				'keywords'      => array( 'header', 'transparent', 'hero', 'sticky', 'overlay' ),
				'blockTypes'    => array( 'core/template-part/header' ),
				'templateTypes' => array( 'header' ),
				'content'       => self::header_transparent(),
			)
		);

		register_block_pattern(
			'jumpblocks/header-landing',
			array(
				'title'         => __( 'Header: landing page', 'jumpblocks' ),
				'description'   => __( 'A logo and one button, with no navigation — for a squeeze page that should not offer a way out.', 'jumpblocks' ),
				'categories'    => array( self::CATEGORY, 'header' ),
				'keywords'      => array( 'header', 'landing', 'squeeze', 'campaign', 'minimal' ),
				'blockTypes'    => array( 'core/template-part/header' ),
				'templateTypes' => array( 'header' ),
				'content'       => self::header_landing(),
			)
		);

		register_block_pattern(
			'jumpblocks/testimonial',
			array(
				'title'       => __( 'Testimonial', 'jumpblocks' ),
				'description' => __( 'A quotation with an attribution and a portrait.', 'jumpblocks' ),
				'categories'  => array( self::CATEGORY, 'featured' ),
				'keywords'    => array( 'testimonial', 'quote', 'review', 'customer' ),
				'content'     => self::testimonial(),
			)
		);

		self::register_footers();
	}

	/**
	 * Footer layouts for JumpBlocks › Footer and setup's Header & Footer step: the footer family
	 * (`FooterPatterns`, 2026-11-24), five layouts each light and dark. They replaced ADR-131's three
	 * ("Footer: simple", "three columns", "centered").
	 *
	 * @return void
	 */
	private static function register_footers(): void {
		FooterPatterns::register( self::CATEGORY );
	}

	/**
	 * Serialize one block.
	 *
	 * @param string               $name       Block name without the namespace.
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $inner      Inner markup, already serialized.
	 * @return string Block markup.
	 */
	private static function block( string $name, array $attributes = array(), string $inner = '' ): string {
		$json = array() === $attributes ? '' : ' ' . wp_json_encode( $attributes );

		if ( '' === $inner ) {
			return sprintf( '<!-- wp:jumpblocks/%s%s /-->', $name, $json );
		}

		return sprintf(
			'<!-- wp:jumpblocks/%1$s%2$s -->%3$s<!-- /wp:jumpblocks/%1$s -->',
			$name,
			$json,
			$inner
		);
	}

	/**
	 * A header, from the pieces every one of them shares.
	 *
	 * The three header patterns differ in two things only — whether there is a navigation, and what
	 * the header's own attributes are — so they are one builder rather than three copies. Three
	 * copies that drift is how a pattern set stops looking like a set.
	 *
	 * **The logo is `core/site-logo`, not an image.** It reads the site's own logo setting, so the
	 * pattern arrives already showing the right mark on a site that has one and a prompt on a site
	 * that does not, rather than a reference to an attachment id that means nothing here (the rule
	 * this file already states about attachment ids).
	 *
	 * **The navigation carries no `ref`.** A pattern naming a menu id would name a menu that does
	 * not exist on the site inserting it; with no `ref` the block holds its own items, and the
	 * inspector's menu picker is how it gets attached to a saved one.
	 *
	 * @param array<string, mixed> $header_attrs The header's own attributes.
	 * @param boolean              $with_nav     Whether to include a navigation.
	 * @return string Block markup.
	 */
	private static function header( array $header_attrs, bool $with_nav ): string {
		$drawer = '';

		if ( $with_nav ) {
			$drawer .= self::block(
				'navigation',
				array(
					'schemaVersion' => 1,
					'label'         => __( 'Main', 'jumpblocks' ),
				),
				self::block(
					'nav-item',
					array(
						'label' => __( 'Home', 'jumpblocks' ),
						'url'   => '/',
					)
				)
					. self::block( 'nav-item', array( 'label' => __( 'Services', 'jumpblocks' ) ) )
					. self::block( 'nav-item', array( 'label' => __( 'About', 'jumpblocks' ) ) )
					. self::block( 'nav-item', array( 'label' => __( 'Contact', 'jumpblocks' ) ) )
			);
		}

		$drawer .= self::block(
			'buttons',
			array( 'schemaVersion' => 1 ),
			self::block(
				'button',
				array(
					'schemaVersion' => 1,
					'text'          => __( 'Get a quote', 'jumpblocks' ),
					'preset'        => 'primary',
				)
			)
		);

		return self::block(
			'header',
			$header_attrs + array( 'schemaVersion' => 1 ),
			'<!-- wp:site-logo {"width":48} /-->'
				. self::block( 'header-drawer', array( 'schemaVersion' => 1 ), $drawer )
		);
	}

	/**
	 * The ordinary header: logo, menu, call to action.
	 *
	 * @return string Block markup.
	 */
	private static function header_simple(): string {
		return self::header(
			array(
				'collapseAt'     => 'mobile',
				'justifyContent' => 'space-between',
			),
			true
		);
	}

	/**
	 * Transparent over a hero, solid once it sticks.
	 *
	 * The two states are the whole point of the pattern — it exists so somebody meets the state
	 * track already holding a value rather than as an empty control they have to guess the use of.
	 *
	 * @return string Block markup.
	 */
	private static function header_transparent(): string {
		return self::header(
			array(
				'collapseAt'      => 'mobile',
				'sticky'          => 'after-scroll',
				'transparentOn'   => array( 'front' ),
				'backgroundColor' => array(
					'default'     => 'color.base',
					'transparent' => 'transparent',
				),
				'textColor'       => array(
					'default'     => 'color.contrast',
					'transparent' => 'color.base',
				),
			),
			true
		);
	}

	/**
	 * A landing page header: no navigation, and nothing that offers a way out.
	 *
	 * `collapseAt: never`, because a header with one button has nothing to collapse — a burger
	 * standing next to a single call to action is a control with nothing behind it.
	 *
	 * @return string Block markup.
	 */
	private static function header_landing(): string {
		return self::header(
			array(
				'collapseAt'     => 'never',
				'justifyContent' => 'space-between',
			),
			false
		);
	}

	/**
	 * The contents of one info box, without its column.
	 *
	 * Separate from `info_box()` so the three-across pattern builds from the same definition —
	 * three copies that drift is how a pattern set stops looking like a set.
	 *
	 * @param string $icon    Lucide icon name.
	 * @param string $heading Heading text.
	 * @param string $body    Body text.
	 * @return string Block markup.
	 */
	private static function info_box_contents( string $icon, string $heading, string $body ): string {
		return self::block(
			'icon',
			array(
				'iconName' => $icon,
				'size'     => '32px',
				'color'    => 'color.primary',
			)
		)
		. self::block(
			'text',
			array(
				'content'          => $heading,
				'tagName'          => 'h3',
				'marginBlockStart' => 'spacing.xs',
			)
		)
		. self::block(
			'text',
			array(
				'content'          => $body,
				'tagName'          => 'p',
				'marginBlockStart' => 'spacing.xxs',
			)
		)
		. self::block(
			'buttons',
			array( 'marginBlockStart' => 'spacing.xs' ),
			self::block(
				'button',
				array(
					'text'   => __( 'Learn more', 'jumpblocks' ),
					'url'    => '#',
					'preset' => 'link',
				)
			)
		);
	}

	/**
	 * One info box: a single-column Row holding an icon, a heading, text and a link.
	 *
	 * @return string Block markup.
	 */
	private static function info_box(): string {
		return self::block(
			'row',
			array(
				'columns'                => 1,
				'width'                  => 'content',
				'paddingBlockStart'      => 'spacing.m',
				'paddingBlockEnd'        => 'spacing.m',
				'paddingInlineStart'     => 'spacing.m',
				'paddingInlineEnd'       => 'spacing.m',
				'backgroundColor'        => 'color.neutral-100',
				'borderStartStartRadius' => 'radius.large',
				'borderStartEndRadius'   => 'radius.large',
				'borderEndStartRadius'   => 'radius.large',
				'borderEndEndRadius'     => 'radius.large',
			),
			self::block(
				'column',
				array(),
				self::info_box_contents(
					'zap',
					__( 'Fast by default', 'jumpblocks' ),
					__( 'Say what this feature does and why it matters, in a sentence or two.', 'jumpblocks' )
				)
			)
		);
	}

	/**
	 * Seven steps as rings evenly spaced on a gradient line (2026-11-14, client request #10).
	 *
	 * Made of Rows, Columns and Text only; nothing here is a widget. The geometry is the part worth
	 * explaining:
	 *
	 * - **Even spacing with the first ring on the left edge and the last on the right.** Seven
	 *   columns weighted `1 2 2 2 2 2 1` in a Row inset half a ring (9px) at each end, like the line.
	 *   Each middle ring centers in a double track; the end columns move out by 9px so the first and
	 *   last ring centers sit on the track's two ends. Every ring is then two units plus one gap from
	 *   the next, and the ends of the line are the first and last ring centers.
	 * - **The line** is its own 3px Row with a three-stop gradient, inset by half a ring at each end,
	 *   and the steps Row is pulled up over it by a negative top margin so each ring's center is on
	 *   the line (the overlap idiom, ADR-030's edge rule keeps a pull). A ring's fill covers the line.
	 * - **Below 1025px** the outer Row scrolls sideways at 1100px rather than stacking (`scrollBelow`).
	 *
	 * Colors are palette tokens, so the pattern takes on whichever brand it is inserted into. `dark`
	 * puts it on the darkest neutral with base-colored text, and fills the rings to match.
	 *
	 * Motion is not named here. The free plugin does not know JumpBlocks Pro's attributes, so the
	 * line and the steps pass through `jumpblocks_pattern_block_attributes`, and Pro adds the line's
	 * draw and the rings' sequence (ADR-101). Without Pro the timeline shows complete and still.
	 *
	 * @param string $variant Either `light` or `dark`.
	 * @return string Block markup.
	 */
	private static function steps_timeline( string $variant = 'light' ): string {
		$dark    = 'dark' === $variant;
		$pattern = $dark ? 'jumpblocks/steps-timeline-dark' : 'jumpblocks/steps-timeline';
		$fill    = $dark ? 'color.neutral-900' : 'color.base';

		$steps = array(
			array( __( 'Assess', 'jumpblocks' ), __( 'Understand the starting point', 'jumpblocks' ) ),
			array( __( 'Pilot', 'jumpblocks' ), __( 'Test it on a small scale', 'jumpblocks' ) ),
			array( __( 'Design', 'jumpblocks' ), __( 'Specify the full solution', 'jumpblocks' ) ),
			array( __( 'Approve', 'jumpblocks' ), __( 'Permits and sign-off', 'jumpblocks' ) ),
			array( __( 'Build', 'jumpblocks' ), __( 'Fabrication and installation', 'jumpblocks' ) ),
			array( __( 'Launch', 'jumpblocks' ), __( 'Startup and handover', 'jumpblocks' ) ),
			array( __( 'Operate', 'jumpblocks' ), __( 'Day-to-day running and reporting', 'jumpblocks' ) ),
		);

		$last    = count( $steps ) - 1;
		$columns = '';

		foreach ( $steps as $index => list( $title, $body ) ) {
			$align = 0 === $index ? 'left' : ( $last === $index ? 'right' : 'center' );
			$ring  = 0 === $index ? 'color.primary' : ( $last === $index ? 'color.accent' : 'color.secondary' );

			/*
			 * The end columns move out by half a ring, so the first ring's center lands on the line's
			 * start and the last ring's on its end; the middle rings center in their double tracks.
			 * A Column stretches to its track less its margins (disco column-01), so a negative
			 * margin on the outer side widens it by half a ring on that side.
			 */
			$shift = array();
			if ( 0 === $index ) {
				$shift = array( 'marginInlineStart' => '-9px' );
			} elseif ( $last === $index ) {
				$shift = array( 'marginInlineEnd' => '-9px' );
			}

			$columns .= self::block(
				'column',
				$shift,
				// The ring: an 18px box with a 3px border, filled with the page color so the line
				// stops at its edge. Its inline margins place it: left, centered, or right.
				self::block(
					'row',
					array(
						'width'                  => 'custom',
						'maxWidth'               => '18px',
						'minHeight'              => '18px',
						'paddingBlockStart'      => '0',
						'paddingBlockEnd'        => '0',
						'paddingInlineStart'     => '0',
						'paddingInlineEnd'       => '0',
						'marginInlineStart'      => 0 === $index ? '0' : 'auto',
						'marginInlineEnd'        => $last === $index ? '0' : 'auto',
						'marginBlockEnd'         => 'spacing.xs',
						'backgroundColor'        => $fill,
						// Its own color as text color too: a traveling dot fills a ring with it (ADR-102).
						'textColor'              => $ring,
						'className'              => 'is-travel-marker',
						'borderStyle'            => 'solid',
						'borderColor'            => $ring,
						'borderBlockStartWidth'  => '3px',
						'borderInlineEndWidth'   => '3px',
						'borderBlockEndWidth'    => '3px',
						'borderInlineStartWidth' => '3px',
						'borderStartStartRadius' => '50%',
						'borderStartEndRadius'   => '50%',
						'borderEndStartRadius'   => '50%',
						'borderEndEndRadius'     => '50%',
					),
					self::block( 'column' )
				)
				. self::block(
					'text',
					array(
						'tagName'   => 'p',
						'textAlign' => $align,
						'fontSize'  => 'font-size.small',
						'className' => 'is-travel-label',
						'content'   => sprintf( '%02d', $index + 1 ),
					)
				)
				. self::block(
					'text',
					array(
						'tagName'   => 'h3',
						'textAlign' => $align,
						// A step's title, not a section heading: the site's h3 size would collide.
						'fontSize'  => 'font-size.medium',
						'className' => 'is-travel-label',
						'content'   => esc_html( $title ),
					)
				)
				. self::block(
					'text',
					array(
						'tagName'   => 'p',
						'textAlign' => $align,
						'fontSize'  => 'font-size.small',
						'className' => 'is-travel-label',
						'content'   => esc_html( $body ),
					)
				)
			);
		}

		$line = self::block(
			'row',
			self::pattern_attributes(
				array(
					// `custom` with no `maxWidth` fills the column.
					'width'                   => 'custom',
					'minHeight'               => '3px',
					'paddingBlockStart'       => '0',
					'paddingBlockEnd'         => '0',
					'paddingInlineStart'      => '0',
					'paddingInlineEnd'        => '0',
					'marginInlineStart'       => '9px',
					'marginInlineEnd'         => '9px',
					'backgroundType'          => 'gradient',
					'backgroundGradientAngle' => '90deg',
					'backgroundGradientFrom'  => 'color.primary',
					'backgroundGradientVia'   => 'color.secondary',
					'backgroundGradientTo'    => 'color.accent',
					'borderStartStartRadius'  => '3px',
					'borderStartEndRadius'    => '3px',
					'borderEndStartRadius'    => '3px',
					'borderEndEndRadius'      => '3px',
				),
				$pattern,
				'line'
			),
			self::block( 'column' )
		);

		$track = self::block(
			'row',
			self::pattern_attributes(
				array(
					'columns'            => count( $steps ),
					'columnWidths'       => array( 1, 2, 2, 2, 2, 2, 1 ),
					'collapseAt'         => 'none',
					'width'              => 'custom',
					'columnGap'          => 'spacing.xs',
					'paddingBlockStart'  => '0',
					'paddingBlockEnd'    => '0',
					'paddingInlineStart' => '0',
					'paddingInlineEnd'   => '0',
					// Ring center (9px into this Row) onto the line's center (1.5px into a 3px Row).
					'marginBlockStart'   => '-10.5px',
					// Inset like the line, so the first and last ring centers are the line's two ends.
					'marginInlineStart'  => '9px',
					'marginInlineEnd'    => '9px',
				),
				$pattern,
				'steps'
			),
			$columns
		);

		$outer = array(
			'width'             => 'wide',
			'collapseAt'        => 'none',
			'scrollBelow'       => 'tablet',
			'scrollMinWidth'    => '1100px',
			'paddingBlockStart' => 'spacing.xl',
			'paddingBlockEnd'   => 'spacing.xl',
		);
		if ( $dark ) {
			$outer += array(
				'backgroundColor'    => 'color.neutral-900',
				'textColor'          => 'color.base',
				'paddingInlineStart' => 'spacing.m',
				'paddingInlineEnd'   => 'spacing.m',
			);
		}

		// Shown only below desktop, where the line scrolls: the design's "swipe" line.
		$hint = self::block(
			'text',
			array(
				'tagName'       => 'p',
				'fontSize'      => 'font-size.small',
				'textTransform' => 'uppercase',
				'hideOnDesktop' => true,
				'content'       => esc_html__( 'Swipe to see all seven steps →', 'jumpblocks' ),
			)
		);

		return self::block( 'row', $outer, self::block( 'column', array(), $line . $track ) ) . $hint;
	}

	/**
	 * One block's attributes in a pattern, after other plugins have had their say.
	 *
	 * The seam JumpBlocks Pro uses to add motion to a free pattern without the free plugin naming a
	 * Pro attribute (ADR-101). `$role` names the block's part in the pattern (`line`, `steps`).
	 *
	 * @param array<string, mixed> $attributes The block's attributes.
	 * @param string               $pattern    Pattern name.
	 * @param string               $role       The block's part in the pattern.
	 * @return array<string, mixed> Attributes.
	 */
	private static function pattern_attributes( array $attributes, string $pattern, string $role ): array {
		/**
		 * Filters one block's attributes in a JumpBlocks pattern.
		 *
		 * @param array<string, mixed> $attributes Attributes.
		 * @param string               $pattern    Pattern name, e.g. `jumpblocks/steps-timeline`.
		 * @param string               $role       The block's part in the pattern, e.g. `line`.
		 */
		$filtered = apply_filters( 'jumpblocks_pattern_block_attributes', $attributes, $pattern, $role );

		return is_array( $filtered ) ? $filtered : $attributes;
	}

	/**
	 * Numbered stages down a line (2026-11-14, ADR-102): the Technology hero's four-layer train, made
	 * generic.
	 *
	 * One Row of one column holds the stages, so each stage is a Column on a line of its own. In each,
	 * a two-column Row puts a 56px numbered circle beside a title and a detail. The circle is the
	 * traveling dot's marker (`is-travel-marker`, its color as text color) and the words are its label
	 * (`is-travel-label`). The line itself is drawn by JumpBlocks Pro's traveling dot, through the same
	 * seam as the timeline's motion; without Pro the stages stand on their own.
	 *
	 * @return string Block markup.
	 */
	private static function steps_vertical(): string {
		$pattern = 'jumpblocks/steps-vertical';
		$stages  = array(
			array( __( 'Prepare', 'jumpblocks' ), __( 'The first stage, in a line', 'jumpblocks' ), 'color.primary' ),
			array( __( 'Treat', 'jumpblocks' ), __( 'The second stage', 'jumpblocks' ), 'color.secondary' ),
			array( __( 'Reduce', 'jumpblocks' ), __( 'The third stage', 'jumpblocks' ), 'color.secondary' ),
			array( __( 'Recover', 'jumpblocks' ), __( 'The last stage', 'jumpblocks' ), 'color.accent' ),
		);

		$columns = '';
		foreach ( $stages as $index => list( $title, $detail, $color ) ) {
			$circle = self::block(
				'row',
				array(
					'width'                  => 'custom',
					'maxWidth'               => '56px',
					'minHeight'              => '56px',
					'alignItems'             => 'center',
					'paddingBlockStart'      => '0',
					'paddingBlockEnd'        => '0',
					'paddingInlineStart'     => '0',
					'paddingInlineEnd'       => '0',
					'marginInlineStart'      => '0',
					'marginInlineEnd'        => 'auto',
					'backgroundColor'        => 'color.neutral-900',
					'textColor'              => $color,
					'className'              => 'is-travel-marker',
					'borderStyle'            => 'solid',
					'borderColor'            => $color,
					'borderBlockStartWidth'  => '2px',
					'borderInlineEndWidth'   => '2px',
					'borderBlockEndWidth'    => '2px',
					'borderInlineStartWidth' => '2px',
					'borderStartStartRadius' => '50%',
					'borderStartEndRadius'   => '50%',
					'borderEndStartRadius'   => '50%',
					'borderEndEndRadius'     => '50%',
				),
				self::block(
					'column',
					array(),
					self::block(
						'text',
						array(
							'tagName'   => 'p',
							'textAlign' => 'center',
							'textColor' => 'color.base',
							'content'   => sprintf( '%02d', $index + 1 ),
						)
					)
				)
			);

			$label = self::block(
				'column',
				array( 'className' => 'is-travel-label' ),
				self::block(
					'text',
					array(
						'tagName' => 'h3',
						'content' => esc_html( $title ),
					)
				)
				. self::block(
					'text',
					array(
						'tagName'  => 'p',
						'fontSize' => 'font-size.small',
						'content'  => esc_html( $detail ),
					)
				)
			);

			$columns .= self::block(
				'column',
				array(),
				self::block(
					'row',
					array(
						'columns'            => 2,
						'columnWidths'       => array( 1, 6 ),
						'collapseAt'         => 'none',
						'width'              => 'custom',
						'alignItems'         => 'start',
						'columnGap'          => 'spacing.xs',
						'paddingBlockStart'  => '0',
						'paddingBlockEnd'    => '0',
						'paddingInlineStart' => '0',
						'paddingInlineEnd'   => '0',
					),
					self::block( 'column', array(), $circle ) . $label
				)
			);
		}

		$stages_row = self::block(
			'row',
			self::pattern_attributes(
				array(
					'columns'            => 1,
					'collapseAt'         => 'none',
					'width'              => 'custom',
					'rowGap'             => 'spacing.xs',
					'paddingBlockStart'  => '0',
					'paddingBlockEnd'    => '0',
					'paddingInlineStart' => '0',
					'paddingInlineEnd'   => '0',
				),
				$pattern,
				'steps'
			),
			$columns
		);

		return self::block(
			'row',
			array(
				'width'              => 'content',
				'backgroundColor'    => 'color.neutral-900',
				'textColor'          => 'color.base',
				'paddingBlockStart'  => 'spacing.xl',
				'paddingBlockEnd'    => 'spacing.xl',
				'paddingInlineStart' => 'spacing.m',
				'paddingInlineEnd'   => 'spacing.m',
			),
			self::block( 'column', array(), $stages_row )
		);
	}

	/**
	 * Three info boxes across, collapsing to one column on a phone.
	 *
	 * `collapseAt` is `mobile` rather than the default `tablet`: three short cards fit a tablet
	 * comfortably, and stacking them there wastes the width a tablet has.
	 *
	 * @return string Block markup.
	 */
	private static function info_box_row(): string {
		$cards = array(
			array( 'zap', __( 'Fast by default', 'jumpblocks' ), __( 'Say what this feature does and why it matters.', 'jumpblocks' ) ),
			array( 'shield-check', __( 'Built to last', 'jumpblocks' ), __( 'A second benefit, in about the same number of words.', 'jumpblocks' ) ),
			array( 'sparkles', __( 'Yours to shape', 'jumpblocks' ), __( 'A third, so the row reads as a set rather than a list.', 'jumpblocks' ) ),
		);

		$columns = '';
		foreach ( $cards as list( $icon, $heading, $body ) ) {
			$columns .= self::block(
				'column',
				array(
					'paddingBlockStart'      => 'spacing.m',
					'paddingBlockEnd'        => 'spacing.m',
					'paddingInlineStart'     => 'spacing.m',
					'paddingInlineEnd'       => 'spacing.m',
					'backgroundColor'        => 'color.neutral-100',
					'borderStartStartRadius' => 'radius.large',
					'borderStartEndRadius'   => 'radius.large',
					'borderEndStartRadius'   => 'radius.large',
					'borderEndEndRadius'     => 'radius.large',
				),
				self::info_box_contents( $icon, $heading, $body )
			);
		}

		return self::block(
			'row',
			array(
				'columns'           => 3,
				'collapseAt'        => 'mobile',
				'width'             => 'wide',
				'columnGap'         => 'spacing.m',
				'rowGap'            => 'spacing.m',
				'paddingBlockStart' => 'spacing.xl',
				'paddingBlockEnd'   => 'spacing.xl',
			),
			$columns
		);
	}

	/**
	 * One Timeline step: a heading and a sentence.
	 *
	 * @param string               $title Heading.
	 * @param string               $body  Sentence.
	 * @param array<string, mixed> $attrs Step attributes.
	 * @return string Block markup.
	 */
	private static function timeline_step( string $title, string $body, array $attrs = array() ): string {
		return self::block(
			'timeline-step',
			$attrs,
			self::block(
				'text',
				array(
					'tagName' => 'h3',
					'content' => $title,
				)
			)
				. self::block( 'text', array( 'content' => $body ) )
		);
	}

	/**
	 * "How it works": four numbered steps across (ADR-125).
	 *
	 * @return string Block markup.
	 */
	private static function timeline_steps(): string {
		return self::block(
			'timeline',
			array(
				'orientation'      => 'horizontal',
				'marginBlockStart' => 'spacing.l',
				'marginBlockEnd'   => 'spacing.l',
			),
			self::timeline_step( __( 'Tell us', 'jumpblocks' ), __( 'A short call about what you need.', 'jumpblocks' ) )
				. self::timeline_step( __( 'Plan', 'jumpblocks' ), __( 'A written plan and a price you approve.', 'jumpblocks' ) )
				. self::timeline_step( __( 'Build', 'jumpblocks' ), __( 'Work you can see as it happens.', 'jumpblocks' ) )
				. self::timeline_step( __( 'Launch', 'jumpblocks' ), __( 'Live, with support after.', 'jumpblocks' ) )
		);
	}

	/**
	 * Milestones down the page, a year on each marker (ADR-125).
	 *
	 * @return string Block markup.
	 */
	private static function timeline_milestones(): string {
		return self::block(
			'timeline',
			array(
				'markerSize'       => '56px',
				'marginBlockStart' => 'spacing.l',
				'marginBlockEnd'   => 'spacing.l',
			),
			self::timeline_step( __( 'Founded', 'jumpblocks' ), __( 'Where it started.', 'jumpblocks' ), array( 'markerText' => '2010' ) )
				. self::timeline_step( __( 'First office', 'jumpblocks' ), __( 'A team of five, and the first big client.', 'jumpblocks' ), array( 'markerText' => '2014' ) )
				. self::timeline_step( __( 'Second city', 'jumpblocks' ), __( 'Growing into a new market.', 'jumpblocks' ), array( 'markerText' => '2019' ) )
				. self::timeline_step( __( 'Today', 'jumpblocks' ), __( 'What we do now, in a sentence.', 'jumpblocks' ), array( 'markerText' => '2026' ) )
		);
	}

	/**
	 * Section overlap (proposals 2026-11-17, C4): the five values a client set by hand on four pages.
	 *
	 * The upper band takes a tilt edge in the next section's color and room at its foot; the card
	 * row is the next section, pulled up across the edge and stacked above it. On phones the pull and
	 * most of the room go, so nothing overlaps on a narrow screen. Needs no custom CSS, since an edge
	 * shape clips sideways only (C3).
	 *
	 * @return string Block markup.
	 */
	private static function section_overlap(): string {
		$band = self::block(
			'row',
			array(
				'columns'             => 1,
				'columnWidths'        => array( 100 ),
				'width'               => 'full',
				'backgroundColor'     => 'color.contrast',
				'textColor'           => 'color.base',
				'paddingBlockStart'   => 'spacing.xxl',
				'paddingBlockEnd'     => array(
					'desktop' => '280px',
					'mobile'  => 'spacing.xl',
				),
				'dividerBottomShape'  => 'tilt',
				'dividerBottomColor'  => 'color.base',
				'dividerBottomHeight' => array(
					'desktop' => '80px',
					'mobile'  => '40px',
				),
			),
			self::block(
				'column',
				array(),
				self::block(
					'text',
					array(
						'tagName' => 'h2',
						'content' => __( 'A section that hands over to the next', 'jumpblocks' ),
					)
				)
					. self::block( 'text', array( 'content' => __( 'The cards below sit across this edge, part of both sections.', 'jumpblocks' ) ) )
			)
		);

		$cards = '';
		foreach ( array(
			array( 'zap', __( 'First', 'jumpblocks' ), __( 'One point, in a sentence.', 'jumpblocks' ) ),
			array( 'shield-check', __( 'Second', 'jumpblocks' ), __( 'Another, about as long.', 'jumpblocks' ) ),
			array( 'sparkles', __( 'Third', 'jumpblocks' ), __( 'A third, so the row reads as a set.', 'jumpblocks' ) ),
		) as list( $icon, $heading, $body ) ) {
			$cards .= self::block(
				'column',
				array(
					'paddingBlockStart'  => 'spacing.m',
					'paddingBlockEnd'    => 'spacing.m',
					'paddingInlineStart' => 'spacing.m',
					'paddingInlineEnd'   => 'spacing.m',
					'backgroundColor'    => 'color.base',
					'shadowEnabled'      => true,
					'shadowY'            => '8px',
					'shadowBlur'         => '24px',
				),
				self::info_box_contents( $icon, $heading, $body )
			);
		}

		$overlap = self::block(
			'row',
			array(
				'columns'          => 3,
				'width'            => 'full',
				'collapseAt'       => 'mobile',
				'columnGap'        => 'spacing.m',
				'rowGap'           => 'spacing.m',
				'zIndex'           => '9',
				'paddingBlockEnd'  => 'spacing.xl',
				'marginBlockStart' => array(
					'desktop' => '-200px',
					'mobile'  => '0',
				),
			),
			$cards
		);

		return $band . $overlap;
	}

	/**
	 * A testimonial: quotation, portrait, name and role.
	 *
	 * The Image carries no `imageId` on purpose — see the class docblock. The editor shows the
	 * media placeholder, which asks for a picture instead of promising one.
	 *
	 * @return string Block markup.
	 */
	private static function testimonial(): string {
		return self::block(
			'row',
			array(
				'columns'            => 1,
				'width'              => 'content',
				'paddingBlockStart'  => 'spacing.xl',
				'paddingBlockEnd'    => 'spacing.xl',
				'paddingInlineStart' => 'spacing.m',
				'paddingInlineEnd'   => 'spacing.m',
			),
			self::block(
				'column',
				array(
					'textAlign'      => 'center',
					'justifyContent' => 'center',
				),
				self::block(
					'icon',
					array(
						'iconName'  => 'quote',
						'size'      => '28px',
						'color'     => 'color.neutral-500',
						'alignment' => 'center',
					)
				)
				. self::block(
					'text',
					array(
						'content'          => __( 'Put the quotation here. One or two sentences in the customer’s own words does more than a paragraph in yours.', 'jumpblocks' ),
						'tagName'          => 'p',
						'fontSize'         => 'font-size.large',
						'marginBlockStart' => 'spacing.xs',
					)
				)
				. self::block(
					'image',
					array(
						'aspectRatio'            => '1/1',
						'displayWidth'           => '72px',
						'alignment'              => 'center',
						'borderStartStartRadius' => 'radius.full',
						'borderStartEndRadius'   => 'radius.full',
						'borderEndStartRadius'   => 'radius.full',
						'borderEndEndRadius'     => 'radius.full',
					)
				)
				. self::block(
					'text',
					array(
						'content'          => __( 'Customer name', 'jumpblocks' ),
						'tagName'          => 'p',
						'fontWeight'       => '600',
						'marginBlockStart' => 'spacing.xxs',
					)
				)
				. self::block(
					'text',
					array(
						'content'   => __( 'Role, Company', 'jumpblocks' ),
						'tagName'   => 'p',
						'fontSize'  => 'font-size.small',
						'textColor' => 'color.neutral-700',
					)
				)
			)
		);
	}
}
