<?php
/**
 * The design document — a user's brand kit.
 *
 * One versioned JSON document in one option (ADR-012). Not scattered per-value options, because
 * this document is meant to be **portable**: an agency's real workflow is "apply our house style
 * to client site #40", and that is a copy-paste when the brand kit is one self-contained
 * document and a bespoke exporter forever when it is not.
 *
 * Stored separately from plugin configuration (license, feature flags) — the split is by *kind*,
 * not by domain. Design data travels between sites; configuration must not.
 *
 * Shape:
 *
 *     {
 *       "schemaVersion": 1,
 *       "palette": {
 *         "colors": { "primary": "#1f4ed8", … },   // overrides only; unset = shipped default
 *         "labels": { "primary": "Brand Blue", … } // display only, never appears in content
 *       }
 *     }
 *
 * `palette` is nested so typography and spacing have an obvious home later rather than each
 * spawning a new option.
 *
 * @see docs/decisions/012-settings-storage.md
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Settings;

use JumpBlocks\Migrations\Migrator;
use JumpBlocks\Styles\Tokens;

defined( 'ABSPATH' ) || exit;

/**
 * Reads, migrates and writes the design document.
 */
final class Design {

	/**
	 * Option name.
	 */
	public const OPTION = 'jumpblocks_design';

	/**
	 * Migration subject identifier.
	 */
	public const SUBJECT = 'jumpblocks/design';

	/**
	 * Schema version this build writes.
	 */
	public const VERSION = 2;

	/**
	 * Per-request cache. Read by the style layer on every render.
	 *
	 * @var array<string, mixed>|null
	 */
	private static ?array $cache = null;

	/**
	 * The stored document, migrated forward and normalized.
	 *
	 * Migration happens **on read**, not on a plugin-upgrade hook. Upgrade hooks miss the cases
	 * that actually bite: a site restored from an old backup, a staging clone, a multisite where
	 * the hook never fired for every site, a database rolled back. Reading is the only moment we
	 * are guaranteed to be present. The version check is an integer compare, so the cost is
	 * nothing, and the migrated form is persisted opportunistically on the next save rather than
	 * writing during a read.
	 *
	 * @return array{schemaVersion: int, palette: array{colors: array<string, string>, labels: array<string, string>}} Document.
	 */
	public static function get(): array {
		if ( null !== self::$cache ) {
			return self::$cache;
		}

		$stored = get_option( self::OPTION, array() );
		$stored = is_array( $stored ) ? $stored : array();

		if ( ! isset( $stored['schemaVersion'] ) ) {
			$stored['schemaVersion'] = self::VERSION;
		}

		$stored = Migrator::apply( self::SUBJECT, $stored );

		$document = array(
			'schemaVersion' => is_int( $stored['schemaVersion'] ) ? $stored['schemaVersion'] : self::VERSION,
		);

		// Every section comes from the registry. This class deliberately knows nothing about what a
		// palette or a link setting *is* — adding widths or button defaults is a `Registry::register()`
		// call, not an edit here (ADR-022).
		foreach ( array_keys( Registry::sections() ) as $id ) {
			$document[ $id ] = Registry::hydrate( $id, Registry::sanitize( $id, $stored[ $id ] ?? array() ) );
		}

		self::$cache = $document;

		return self::$cache;
	}

	/**
	 * Palette color overrides — what `Tokens::resolve_palette()` expects.
	 *
	 * Filterable so a developer can drive the palette from elsewhere entirely: a design-token
	 * pipeline, a version-controlled file, a network-wide brand. That is Principle 3's documented
	 * escape hatch, and it is a *deliberate* override rather than the silent theme substitution
	 * ADR-007 rules out.
	 *
	 * @return array<string, string> Slug => hex.
	 */
	public static function colors(): array {
		/**
		 * Filters the stored palette color overrides.
		 *
		 * @param array<string, string> $colors Slug => hex.
		 */
		$colors = apply_filters( 'jumpblocks_palette_colors', self::get()['palette']['colors'] );

		// Re-sanitized after the filter, not before: a filter is arbitrary third-party code and its
		// output reaches CSS. Trusting it because the stored value was clean would make the escape
		// hatch a way around the boundary.
		$clean = Registry::sanitize( 'palette', array( 'colors' => $colors ) )['colors'] ?? array();

		// file > database, per slug (ADR-022). A theme pinning `primary` leaves the rest editable.
		return array_merge( $clean, Portable::section( 'palette' )['colors'] ?? array() );
	}

	/**
	 * Display labels. The UI supplies its own defaults for anything unset.
	 *
	 * @return array<string, string> Slug => label.
	 */
	public static function labels(): array {
		return self::get()['palette']['labels'];
	}

	/**
	 * Site-wide link defaults.
	 *
	 * These are the fallback a block uses when it sets nothing of its own. The cascade is
	 * block → global → browser default, expressed entirely in CSS custom properties so no
	 * resolution logic has to run twice (see `BaseLayer`).
	 *
	 * @return array{color: ?string, hoverColor: ?string, style: ?string} Link defaults.
	 */
	public static function links(): array {
		/**
		 * Filters the site-wide link defaults.
		 *
		 * @param array<string, mixed> $links Link settings.
		 */
		$links = apply_filters( 'jumpblocks_link_settings', self::get()['links'] );

		return Registry::hydrate(
			'links',
			array_merge( Registry::sanitize( 'links', $links ), Portable::section( 'links' ) )
		);
	}

	/**
	 * One section's effective values — what the user set, with shipped defaults filling the gaps.
	 *
	 * The accessor every section added from here on uses. `colors()` and `links()` predate the
	 * registry and keep their own names and filters because they are already a shipped contract;
	 * nothing new needs a bespoke method.
	 *
	 * @param string $id Section id.
	 * @return array<string, mixed> Effective values.
	 */
	public static function values( string $id ): array {
		/**
		 * Filters one section's stored values before defaults are applied.
		 *
		 * Principle 3's escape hatch, generalized: a developer can drive any section from a
		 * design-token pipeline or a version-controlled file. Re-sanitized afterwards, because a
		 * filter is third-party code whose output reaches CSS.
		 *
		 * @param array<string, mixed> $values Stored values.
		 * @param string               $id     Section id.
		 */
		$values = apply_filters( 'jumpblocks_settings_values', self::get()[ $id ] ?? array(), $id );

		// The precedence rule, applied in the one place every consumer goes through:
		// file > database > shipped default (ADR-022). Merged per key rather than wholesale, so a
		// theme pinning only its brand colors leaves everything else editable.
		$values = array_merge(
			Registry::sanitize( $id, $values ),
			Portable::section( $id )
		);

		return Registry::resolve( $id, $values );
	}

	/**
	 * Persist link defaults, leaving the rest of the document alone.
	 *
	 * @param array<string, mixed> $links Link settings.
	 * @return boolean True when written.
	 */
	public static function save_links( array $links ): bool {
		return self::save_section( 'links', $links );
	}

	/**
	 * Persist one registered section, leaving every other section alone.
	 *
	 * Read-merge-write: the whole document is rewritten, so a caller that only knows about `palette`
	 * must not silently drop a section written by a newer build — including a section this install
	 * has never heard of, which is preserved untouched rather than validated away.
	 *
	 * @param string               $id   Section id.
	 * @param array<string, mixed> $data Section data.
	 * @return boolean True when written.
	 */
	public static function save_section( string $id, array $data ): bool {
		if ( null === Registry::section( $id ) ) {
			return false;
		}

		$stored = get_option( self::OPTION, array() );
		$stored = is_array( $stored ) ? $stored : array();

		$stored['schemaVersion'] = self::VERSION;
		$stored[ $id ]           = Registry::sanitize( $id, $data );

		self::$cache = null;

		return update_option( self::OPTION, $stored );
	}

	/**
	 * Merge changes into registered sections, leaving everything not named alone.
	 *
	 * Merge-patch semantics (RFC 7396, ADR-095): a value replaces, an object recurses, and null removes
	 * the key so the shipped default applies again.
	 *
	 * All or nothing. Nothing is written if any path would fail to store, because a half-applied brand
	 * change is harder to notice than a refused one.
	 *
	 * @param array<string, mixed> $sections Section id => changes.
	 * @return array<int, string> Dotted paths that were refused. Empty means the write happened.
	 */
	public static function patch( array $sections ): array {
		$next     = array();
		$rejected = array();

		foreach ( $sections as $id => $changes ) {
			$id = (string) $id;

			if ( null === Registry::section( $id ) || ! is_array( $changes ) ) {
				$rejected[] = $id;
				continue;
			}

			$current     = Registry::sanitize( $id, self::get()[ $id ] ?? array() );
			$next[ $id ] = Registry::sanitize( $id, self::merge( $current, $changes ) );
			$rejected    = array_merge( $rejected, self::refused( $changes, $next[ $id ], $id ) );
		}

		if ( array() !== $rejected ) {
			return $rejected;
		}

		foreach ( $next as $id => $values ) {
			self::save_section( $id, $values );
		}

		return array();
	}

	/**
	 * Apply one merge patch.
	 *
	 * @param array<string, mixed> $base    Current values.
	 * @param array<string, mixed> $changes Changes.
	 * @return array<string, mixed> Merged values.
	 */
	private static function merge( array $base, array $changes ): array {
		foreach ( $changes as $key => $value ) {
			if ( null === $value ) {
				unset( $base[ $key ] );
			} elseif ( is_array( $value ) ) {
				$base[ $key ] = self::merge( is_array( $base[ $key ] ?? null ) ? $base[ $key ] : array(), $value );
			} else {
				$base[ $key ] = $value;
			}
		}

		return $base;
	}

	/**
	 * Which requested values the sanitizer dropped.
	 *
	 * A null asked for removal, so it is never refused. A bare value on a stateful field comes back
	 * wrapped in its state envelope, so arriving as an array still counts as stored.
	 *
	 * **And the reverse**: an envelope sent to a field with no state axis is stored as its default
	 * value (`Registry::sanitize_scoped`), so a scalar kept where an array was sent counts as stored
	 * too. Without this the endpoint refused what the sanitizer had deliberately accepted, which is
	 * the asymmetry that sanitizer's own docblock records as a bug.
	 *
	 * @param array<string, mixed> $changes Changes.
	 * @param mixed                $clean   What sanitizing kept at this level.
	 * @param string               $path    Dotted path so far.
	 * @return array<int, string> Refused paths.
	 */
	private static function refused( array $changes, mixed $clean, string $path ): array {
		$refused = array();

		foreach ( $changes as $key => $value ) {
			$at   = "{$path}.{$key}";
			$kept = is_array( $clean ) ? ( $clean[ $key ] ?? null ) : null;

			if ( is_array( $value ) && null !== $kept && ! is_array( $kept ) ) {
				continue;
			}

			if ( is_array( $value ) ) {
				$refused = array_merge( $refused, self::refused( $value, $kept, $at ) );
			} elseif ( null !== $value && null === $kept ) {
				$refused[] = $at;
			}
		}

		return $refused;
	}

	/**
	 * The fully resolved ten-color palette, overrides and generated neutrals applied.
	 *
	 * @return array<string, string> Slug => hex.
	 */
	/**
	 * The font a site has chosen for each font-family token.
	 *
	 * Keyed by token slug. The roles and the tokens stopped being the same list when headings split
	 * into six levels (ADR-046), so the mapping is written out below rather than assumed.
	 *
	 * Values are family slugs, not stacks. `Tokens::resolve_font_families()` turns a slug into the
	 * stack of an installed family, or falls back to the shipped one when nothing answers to it.
	 *
	 * @return array<string, string> Token slug => font family slug.
	 */
	public static function fonts(): array {
		$roles = self::get()['typography']['presets'] ?? array();

		$at = static function ( string $role ) use ( $roles ): ?string {
			$value = $roles[ $role ]['fontFamily'] ?? null;

			return is_string( $value ) && '' !== $value ? $value : null;
		};

		/*
		 * Three tokens, eight roles, so the mapping has to be stated rather than derived.
		 *
		 * `font-family.body` and `font-family.mono` are the roles of the same name. `heading` has no
		 * single role any more — ADR-046 split headings into six levels — so it follows **H1**, the
		 * most prominent of them, and falls back to Body when H1 sets nothing.
		 *
		 * The tokens still matter after that split because a *block* can choose one: the inspector
		 * offers "Site heading font", and a token that stopped tracking the site would be a control
		 * that quietly does nothing.
		 */
		$out = array(
			'body'    => $at( 'body' ),
			'heading' => $at( 'h1' ) ?? $at( 'body' ),
			'mono'    => $at( 'mono' ),
		);

		return array_filter( $out, static fn( ?string $slug ): bool => null !== $slug );
	}

	/**
	 * The fully resolved ten-color palette, overrides and generated neutrals applied.
	 *
	 * @return array<string, string> Slug => hex.
	 */
	public static function resolved_palette(): array {
		return Tokens::resolve_palette( self::colors() );
	}

	/**
	 * What each color is for, in one short phrase per token.
	 *
	 * ## Why this is computed rather than written
	 *
	 * Someone choosing a brand color upfront should be able to see that it will become every
	 * Primary button's fill and the default focus ring *before* opening either of those panels.
	 * That is only worth showing if it is true, and a hand-written sentence stops being true the
	 * first time a preset's default changes with nobody remembering this file exists.
	 *
	 * So the **cascade half is derived** — every registry field whose shipped default or preset
	 * default names this token, read straight from `Registry::to_json()`. Add a section tomorrow
	 * that defaults to `color.accent` and accent's line grows a clause on its own.
	 *
	 * The **structural half is stated**: which colors seed the neutral ramp, and how far along that
	 * ramp a generated neutral sits. Those are architecture (ADR-011) rather than configuration —
	 * they change with an ADR, not with a setting — and the registry has no way to know them.
	 *
	 * A token with neither still says something true rather than nothing: every one of these is
	 * offered by every color control in every block, which is the whole point of the section.
	 *
	 * @return array<string, array{short: string, full: string}> Slug => phrases.
	 */
	public static function palette_uses(): array {
		$clauses = array();

		foreach ( Registry::to_json() as $section ) {
			/*
			 * Gradients' stops name palette colors as defaults, but a gradient emits nothing until
			 * someone sets it (ADR-109 §7), so those defaults drive nothing yet.
			 */
			if ( 'gradients' === $section['id'] ) {
				continue;
			}

			/*
			 * Cast at every step: `to_json()` hands `scopes` and `presets` across as `stdClass` so
			 * they survive `wp_json_encode()` as objects rather than arrays. Reading one with array
			 * syntax is a fatal, not a null — which is how this first ran.
			 */
			$scopes  = (array) ( $section['scopes'] ?? array() );
			$presets = (array) ( $scopes['presets'] ?? array() );

			foreach ( $section['fields'] as $field ) {
				// Which presets — if any — take this token as their shipped default. A field's own
				// `default` applies to all of them, and is recorded under the empty key.
				$by_token = array();

				if ( isset( $field['default'] ) && is_string( $field['default'] ) ) {
					$by_token[ $field['default'] ][] = '';
				}
				foreach ( (array) ( $field['presets'] ?? array() ) as $preset => $value ) {
					if ( is_string( $value ) ) {
						$by_token[ $value ][] = (string) ( $presets[ $preset ] ?? $preset );
					}
				}

				/*
				 * A one-word label is qualified by its group; anything longer stands alone.
				 *
				 * The icon's color field is labeled just "Color", which is right in a panel where
				 * the group heading says Icon and useless in a sentence that has no heading. Every
				 * other label already names its own subject, and prefixing those would produce
				 * "Colors background color".
				 */
				/*
				 * The **composite** first, then the group.
				 *
				 * `borderColor` is labeled "Color" inside the `border` composite, and its group used
				 * to be called Border, so the group was a fine qualifier. Merging Colors, Border and
				 * Shadow into one heading turned that into "Colors & Border color". The composite is
				 * the tighter noun and the one a designer sees on the control itself.
				 */
				$groups    = (array) ( $section['groups'] ?? array() );
				$composite = isset( $field['composite'] ) && is_string( $field['composite'] )
					? ucfirst( $field['composite'] )
					: '';
				$group     = '' !== $composite
					? $composite
					: (string) ( ( (array) ( $groups[ $field['group'] ?? '' ] ?? array() ) )['label'] ?? '' );
				$label     = (string) $field['label'];
				if ( '' !== $group && ! str_contains( trim( $label ), ' ' ) ) {
					$label = sprintf(
						/* translators: 1: group name, e.g. "Icon". 2: setting name, e.g. "color". */
						__( '%1$s %2$s', 'jumpblocks' ),
						$group,
						strtolower( $label )
					);
				}

				foreach ( $by_token as $token => $named ) {
					if ( ! str_starts_with( (string) $token, 'color.' ) ) {
						continue;
					}

					$named                            = array_values( array_filter( $named ) );
					$clauses[ substr( $token, 6 ) ][] = $named
						? sprintf(
							/* translators: 1: setting name. 2: preset names, comma separated. */
							__( '%1$s (%2$s)', 'jumpblocks' ),
							$label,
							implode( ', ', $named )
						)
						: $label;
				}
			}
		}

		/*
		 * The seeds carry an extra clause, and it is the most consequential thing on this screen:
		 * editing either of them moves five other tokens. Appended rather than replacing, because
		 * `base` is also the text color on two presets and both facts are true.
		 */
		foreach ( array( 'base', 'contrast' ) as $seed ) {
			$clauses[ $seed ] = $clauses[ $seed ] ?? array();
			// Prepended, not appended: this is the clause with five-token consequences, and the card
			// shows only the first one. `base` is also a text color on two presets, which is true and
			// smaller.
			array_unshift( $clauses[ $seed ], __( 'Mixes the neutral ramp', 'jumpblocks' ) );
		}

		$out = array();

		foreach ( Tokens::color_groups() as $group ) {
			foreach ( $group['slugs'] as $entry ) {
				$slug = $entry['slug'];

				if ( null !== $entry['mix'] ) {
					$clauses[ $slug ] = array(
						sprintf(
							/* translators: %d: percentage between the two surface colors. */
							__( '%d%% of the way from Base to Contrast', 'jumpblocks' ),
							$entry['mix']
						),
					);
				}

				$list = array_values( array_unique( $clauses[ $slug ] ?? array() ) );
				if ( array() === $list ) {
					$list = array( __( 'Offered by every color control', 'jumpblocks' ) );
				}

				/*
				 * One clause on the card, all of them in its tooltip.
				 *
				 * The line under a swatch is a phrase, not a paragraph — `primary` alone has four
				 * true clauses and they would run to five lines in a 150px column. Truncating the
				 * text would leave a sentence that reads as the whole story and is not; carrying the
				 * rest in `title` keeps every clause reachable without any of them being a lie.
				 */
				$out[ $slug ] = array(
					'short' => $list[0],
					'full'  => implode( ' · ', $list ),
				);
			}
		}

		return $out;
	}

	/**
	 * Persist the palette.
	 *
	 * Read-merge-write: the whole document is rewritten, so a caller that only knows about
	 * `palette` must not silently drop a `typography` section written by a newer build.
	 *
	 * @param array<string, string> $colors Color overrides.
	 * @param array<string, string> $labels Display labels.
	 * @return boolean True when the option was written or already matched.
	 */
	public static function save_palette( array $colors, array $labels ): bool {
		return self::save_section(
			'palette',
			array(
				'colors' => $colors,
				'labels' => $labels,
			)
		);
	}

	/**
	 * Reset. Tests only.
	 *
	 * @return void
	 */
	public static function flush_cache(): void {
		self::$cache = null;
	}
}
