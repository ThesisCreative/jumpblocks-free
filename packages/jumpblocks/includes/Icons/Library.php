<?php
/**
 * The icon library — resolves a stored icon *name* to inline SVG at render. ADR-015.
 *
 * ## One file per icon, read on use
 *
 * Kadence `require`s a 1,009,645-byte PHP array of icons on every request, whether the page has an
 * icon or not. Here each icon is its own file and only the ones a page renders are ever read, which
 * is what makes the size of the set nearly irrelevant — and is why ADR-015 could pick a subset
 * without first measuring how many distinct icons a real site uses.
 *
 * ## Content stores the name, never the markup
 *
 * `"lucide/heart"`, not `"<svg>…</svg>"`. Markup written into a post is frozen there: a cleaner
 * `heart` next year would never reach it, and switching sets would take nothing with it. Same
 * reasoning as tokens (ADR-007) and the highlight format storing no colors.
 *
 * An unknown name renders **nothing**. A missing icon should degrade like a missing token, not
 * break the page — content outlives any particular icon set, and a set that drops a name should
 * cost a designer one gap rather than a fatal.
 *
 * ## Third-party sets
 *
 * `jumpblocks_icon_sets` maps a namespace to a directory. An agency holding a Font Awesome Pro
 * license can register it themselves, which puts the license obligation with whoever agreed to it
 * — the reason ADR-015 chose ISC/MIT Lucide for the default set rather than CC BY Font Awesome.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Icons;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves icon names to inline SVG.
 */
final class Library {

	/**
	 * Names are `set/icon`, both segments lowercase alphanumeric with dashes.
	 *
	 * This is the path-traversal boundary, not a formatting nicety: the name reaches a filesystem
	 * read, and it arrives from post content, which is attacker-controllable on a multi-author
	 * site. `..` and `/` cannot survive this pattern.
	 */
	private const NAME_PATTERN = '#^([a-z0-9-]+)/([a-z0-9-]+)$#';

	/**
	 * Icons already read this request.
	 *
	 * A page repeating one icon twenty times should read the file once. The cache is per-request,
	 * so a regenerated library is picked up on the next one without any invalidation to get wrong.
	 *
	 * @var array<string, string|null>
	 */
	private static array $cache = array();

	/**
	 * Namespace => directory holding that set's `<name>.svg` files.
	 *
	 * @return array<string, string> Registered sets.
	 */
	public static function sets(): array {
		/**
		 * Register additional icon sets.
		 *
		 * Each entry maps a namespace to a directory of per-icon SVG files containing only the
		 * icon's inner markup — no `<svg>` wrapper, which this class supplies so that size, stroke
		 * and the accessibility attributes stay under our control.
		 *
		 * @since 0.1.0
		 *
		 * @param array<string, string> $sets Namespace => absolute directory path.
		 */
		return (array) apply_filters(
			'jumpblocks_icon_sets',
			array( 'lucide' => __DIR__ . '/library/lucide' )
		);
	}

	/**
	 * The namespace uploaded icons live under. ADR-097.
	 */
	public const CUSTOM_SET = 'custom';

	/**
	 * Custom icons this request, sanitized.
	 *
	 * @var array<string, array{label: string, viewBox: string, body: string, color: bool}>|null
	 */
	private static ?array $custom = null;

	/**
	 * Uploaded icons, keyed by slug. ADR-097.
	 *
	 * Free stores none and supplies none. JumpBlocks Pro answers the filter from its Icons section
	 * of the design document. Every record goes through `Sanitizer::record()` here regardless of
	 * where it came from — a filter is third-party code, and these bodies are inlined into pages.
	 *
	 * @return array<string, array{label: string, viewBox: string, body: string, color: bool}> Icons.
	 */
	public static function custom(): array {
		if ( null !== self::$custom ) {
			return self::$custom;
		}

		/**
		 * Supply custom icons, keyed by slug, each `{ label, viewBox, body, color }`.
		 *
		 * `body` is inner SVG markup. Anything `Icons\Sanitizer` would not produce is dropped, so a
		 * record that fails the check simply does not exist.
		 *
		 * @since 0.1.0
		 *
		 * @param array<string, mixed> $icons Icons so far.
		 */
		$supplied = apply_filters( 'jumpblocks_custom_icons', array() );

		$icons = array();
		foreach ( is_array( $supplied ) ? $supplied : array() as $slug => $record ) {
			if ( ! is_string( $slug ) || ! preg_match( '/^[a-z0-9-]+$/', $slug ) ) {
				continue;
			}
			$clean = Sanitizer::record( $record );
			if ( null !== $clean ) {
				$icons[ $slug ] = $clean;
			}
		}

		self::$custom = $icons;

		return self::$custom;
	}

	/**
	 * Forget this request's custom icons, after they change.
	 *
	 * @return void
	 */
	public static function flush_cache(): void {
		self::$custom = null;
		self::$cache  = array();
	}

	/**
	 * Every name `exists()` accepts, sorted: each set's files, then the custom icons. For the schema
	 * manifest, so a machine writer can tell `lucide/heart` from a bare `heart` (disco blkai-01).
	 *
	 * @return array<int, string> Names.
	 */
	public static function names(): array {
		$names = array();
		foreach ( self::sets() as $set => $dir ) {
			if ( ! is_string( $set ) || ! preg_match( '/^[a-z0-9-]+$/', $set ) ) {
				continue;
			}
			foreach ( glob( rtrim( (string) $dir, '/' ) . '/*.svg' ) ?: array() as $file ) {
				$names[] = $set . '/' . basename( $file, '.svg' );
			}
		}
		sort( $names );
		foreach ( array_keys( self::custom() ) as $slug ) {
			$names[] = self::CUSTOM_SET . '/' . $slug;
		}
		return $names;
	}

	/**
	 * Is this a name we can render?
	 *
	 * @param mixed $name Stored attribute value.
	 * @return boolean True when the icon exists in a registered set.
	 */
	public static function exists( mixed $name ): bool {
		return null !== self::custom_record( $name ) || null !== self::body( $name );
	}

	/**
	 * The record for a `custom/<slug>` name, or null.
	 *
	 * @param mixed $name Stored attribute value.
	 * @return array{label: string, viewBox: string, body: string, color: bool}|null Record.
	 */
	private static function custom_record( mixed $name ): ?array {
		if ( ! is_string( $name ) || ! str_starts_with( $name, self::CUSTOM_SET . '/' ) ) {
			return null;
		}
		return self::custom()[ substr( $name, strlen( self::CUSTOM_SET ) + 1 ) ] ?? null;
	}

	/**
	 * The icon's inner markup, or null when it is unknown.
	 *
	 * @param mixed $name Stored attribute value.
	 * @return string|null Inner SVG markup.
	 */
	private static function body( mixed $name ): ?string {
		if ( ! is_string( $name ) || ! preg_match( self::NAME_PATTERN, $name, $matches ) ) {
			return null;
		}

		if ( array_key_exists( $name, self::$cache ) ) {
			return self::$cache[ $name ];
		}

		$sets = self::sets();
		$dir  = $sets[ $matches[1] ] ?? null;
		$file = null === $dir ? null : rtrim( $dir, '/' ) . '/' . $matches[2] . '.svg';

		self::$cache[ $name ] = ( null !== $file && is_readable( $file ) )
			? trim( (string) file_get_contents( $file ) ) // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file, not a remote request.
			: null;

		return self::$cache[ $name ];
	}

	/**
	 * `wp_kses` allow-list covering post content **plus** our inline SVG.
	 *
	 * `wp_kses_post()` strips `<svg>` entirely, so a block whose content contains an icon needs a
	 * widened list rather than an unfiltered echo — the icon markup is ours, but the content around
	 * it is the user's and still has to be filtered.
	 *
	 * Only the attributes `render()` actually emits are listed. `<foreignObject>`, `<script>`,
	 * `<use>` and event handlers are all absent deliberately: this list exists to permit *our*
	 * generated markup, not SVG in general, and an SVG allow-list that is broader than its purpose
	 * is how SVG uploads become an XSS vector.
	 *
	 * @return array<string, array<string, boolean>> Allowed tags and attributes.
	 */
	public static function allowed_html(): array {
		$shape = array(
			'd'                 => true,
			'cx'                => true,
			'cy'                => true,
			'r'                 => true,
			'rx'                => true,
			'ry'                => true,
			'x'                 => true,
			'y'                 => true,
			'x1'                => true,
			'x2'                => true,
			'y1'                => true,
			'y2'                => true,
			'width'             => true,
			'height'            => true,
			'points'            => true,
			'transform'         => true,
			'fill'              => true,
			'stroke'            => true,
			'stroke-width'      => true,
			'stroke-linecap'    => true,
			'stroke-linejoin'   => true,
			'fill-rule'         => true,
			'clip-rule'         => true,
			// Numeric presentation attributes that design-tool exports carry (ADR-097). They
			// change how a shape is painted and reference nothing, so they add no surface.
			'opacity'           => true,
			'fill-opacity'      => true,
			'stroke-opacity'    => true,
			'stroke-miterlimit' => true,
			'stroke-dasharray'  => true,
		);

		return array_merge(
			wp_kses_allowed_html( 'post' ),
			array(
				'svg'      => array_merge(
					$shape,
					array(
						'xmlns'               => true,
						'viewbox'             => true,
						'class'               => true,
						'role'                => true,
						'aria-hidden'         => true,
						'aria-label'          => true,
						'focusable'           => true,
						'style'               => true,
						// A custom icon's width follows its viewBox (ADR-097).
						'data-jb-icon-fit'    => true,
						// An icon that enters on its own (JumpBlocks Pro, ADR-102).
						'data-jb-anim'        => true,
						'data-jb-anim-once'   => true,
						'data-jb-anim-offset' => true,
					)
				),
				'title'    => array(),
				'g'        => $shape,
				'path'     => $shape,
				'circle'   => $shape,
				'rect'     => $shape,
				'line'     => $shape,
				'polyline' => $shape,
				'polygon'  => $shape,
				'ellipse'  => $shape,
			)
		);
	}

	/**
	 * Render an icon as inline SVG.
	 *
	 * ## The accessibility rule, from ADR-015 §4
	 *
	 * An **empty** title means decorative: `aria-hidden="true"` and no `<title>`. A **populated**
	 * one means meaningful: `role="img"` plus a `<title>`. Never both, never neither.
	 *
	 * Both halves matter. A decorative icon left announceable makes a screen reader read "image"
	 * beside every link on the page; a meaningful one left hidden silently drops the only label a
	 * button had. The absent third case — neither attribute — is the one most libraries ship, and
	 * it is the one that behaves differently in every screen reader.
	 *
	 * @param mixed                 $name       Icon name, e.g. `lucide/heart`.
	 * @param string                $title      Accessible name. Empty means decorative.
	 * @param array<string, string> $attributes Extra attributes for the `<svg>` element.
	 * @return string Inline SVG, or an empty string when the icon is unknown.
	 */
	public static function render( mixed $name, string $title = '', array $attributes = array() ): string {
		$custom = self::custom_record( $name );
		$body   = null === $custom ? self::body( $name ) : $custom['body'];
		if ( null === $body ) {
			return '';
		}

		$title = trim( $title );

		/*
		 * A custom icon draws with its own viewBox and its own fills, and its width follows that
		 * viewBox (`data-jb-icon-fit`, which each block's CSS turns into `width: auto`). Lucide's
		 * stroke defaults would turn a filled mark into an outline. ADR-097.
		 */
		$svg = null !== $custom
			? array_filter(
				array(
					'xmlns'            => 'http://www.w3.org/2000/svg',
					'viewBox'          => $custom['viewBox'],
					'fill'             => $custom['color'] ? 'currentColor' : null,
					'focusable'        => 'false',
					'data-jb-icon-fit' => '',
				),
				static fn( mixed $value ): bool => null !== $value
			)
			: array(
				'xmlns'           => 'http://www.w3.org/2000/svg',
				'viewBox'         => '0 0 24 24',
				'fill'            => 'none',
				'stroke'          => 'currentColor',
				'stroke-width'    => '2',
				'stroke-linecap'  => 'round',
				'stroke-linejoin' => 'round',
				'focusable'       => 'false',
			);

		if ( '' === $title ) {
			$svg['aria-hidden'] = 'true';
		} else {
			$svg['role'] = 'img';
		}

		$svg = array_merge( $svg, $attributes );

		$rendered = '';
		foreach ( $svg as $key => $value ) {
			$rendered .= sprintf( ' %s="%s"', esc_attr( $key ), esc_attr( $value ) );
		}

		return sprintf(
			'<svg%s>%s%s</svg>',
			$rendered,
			'' === $title ? '' : '<title>' . esc_html( $title ) . '</title>',
			$body
		);
	}
}
