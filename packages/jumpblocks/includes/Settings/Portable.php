<?php
/**
 * The brand kit as a portable document: export, import, and a file that outranks the database.
 *
 * ## Why this exists
 *
 * The strongest argument against a plugin-owned settings hub is that agencies cannot version-control
 * a database. They deliberately choose `theme.json` workflows so design decisions live in git, get
 * reviewed in a pull request, and deploy with the code. That objection is real and it comes from the
 * people we most want as buyers, so ADR-022 answers it rather than arguing with it: designers get the
 * UI, developers get a tracked file.
 *
 * ADR-012 already predicted export — "the storage shape makes this a small feature rather than a
 * project" — because the document is one self-contained versioned blob. This is that feature,
 * plus the file override, which is new.
 *
 * ## The precedence rule, defined once
 *
 *     file  >  database  >  shipped default
 *
 * Written down here and applied everywhere. Three consumers read settings — the editor, the REST
 * boundary and the front-end render — and a precedence rule each of them infers separately is three
 * rules that agree until they don't.
 *
 * **A governed value is not editable, and the UI must say so.** A control that accepts a change
 * which then does nothing is the Principle 5 failure in miniature: the panel would be claiming an
 * authority it does not have. `governed()` exists so the hub can disable, explain, and show the value
 * actually in force rather than pretend.
 *
 * @see docs/decisions/022-the-styles-hub.md
 * @see docs/decisions/012-settings-storage.md
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Export, import, and the file override.
 */
final class Portable {

	/**
	 * The file a theme may ship to take ownership of design settings.
	 */
	public const FILENAME = 'jumpblocks.json';

	/**
	 * Per-request cache of the parsed file. `false` means "looked, found nothing".
	 *
	 * @var array<string, mixed>|false|null
	 */
	private static array|false|null $file = null;

	/**
	 * The document a theme (or a filter) supplies, or null.
	 *
	 * Child theme first, then parent: the same order WordPress resolves everything else, so a child
	 * can override a parent's brand kit without copying the whole file.
	 *
	 * @return array<string, mixed>|null Document.
	 */
	public static function file(): ?array {
		if ( null !== self::$file ) {
			return false === self::$file ? null : self::$file;
		}

		$document = null;

		foreach ( array( get_stylesheet_directory(), get_template_directory() ) as $dir ) {
			$path = trailingslashit( $dir ) . self::FILENAME;
			if ( ! is_readable( $path ) ) {
				continue;
			}
			$raw = file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Reading a local theme file, not a remote resource.
			if ( ! is_string( $raw ) ) {
				continue;
			}
			$parsed = json_decode( $raw, true );
			if ( is_array( $parsed ) ) {
				$document = $parsed;
				break;
			}
			// Malformed JSON is ignored rather than fatal: a typo in a theme file must not take the
			// site down, and the database still holds a usable brand kit.
			break;
		}

		/**
		 * Filters the file-supplied design document.
		 *
		 * The programmatic half of the same escape hatch — a design-token pipeline or a network-wide
		 * brand can supply the document without a file existing at all.
		 *
		 * @param array<string, mixed>|null $document Parsed document, or null when there is no file.
		 */
		$document = apply_filters( 'jumpblocks_design_file', $document );

		self::$file = is_array( $document ) ? $document : false;

		return false === self::$file ? null : self::$file;
	}

	/**
	 * Whether a file (or filter) is supplying settings at all.
	 *
	 * @return boolean True when one is present.
	 */
	public static function is_governed(): bool {
		return null !== self::file();
	}

	/**
	 * What the file governs, as `[ section => [ key => effective value ] ]`.
	 *
	 * Governance is **per key, not per document**: a theme that pins only the palette leaves widths
	 * and links editable. Anything else would make the file an all-or-nothing switch, and a team that
	 * wanted to fix their brand colors would lose the hub entirely.
	 *
	 * The **value** travels with the key, and that is not decoration. A governed control showing an
	 * empty field would advertise its declared default through the placeholder while the file
	 * enforces something else — the panel displaying a number the site will not render, which is the
	 * Principle 5 failure this whole feature exists to avoid.
	 *
	 * Only sanitized values appear here: a key the file names but fills with something unusable is
	 * *not* governed, because the database still decides it.
	 *
	 * @return array<string, array<string, mixed>> Governed keys and their values.
	 */
	public static function governed(): array {
		$file = self::file();
		if ( null === $file ) {
			return array();
		}

		$out = array();
		foreach ( array_keys( Registry::sections() ) as $id ) {
			$values = self::section( $id );
			if ( array() !== $values ) {
				$out[ $id ] = $values;
			}
		}

		return $out;
	}

	/**
	 * The file's values for one section, sanitized.
	 *
	 * Sanitized exactly like anything else: a theme file is not more trusted than the database. It is
	 * checked into someone's repository, not written by us, and its values reach CSS.
	 *
	 * @param string $id Section id.
	 * @return array<string, mixed> Values.
	 */
	public static function section( string $id ): array {
		$file = self::file();
		if ( null === $file || ! isset( $file[ $id ] ) ) {
			return array();
		}

		return Registry::sanitize( $id, $file[ $id ] );
	}

	/**
	 * The whole design document, ready to write to a file or hand to another site.
	 *
	 * The **stored** document, not the resolved one. Exporting resolved values would bake today's
	 * defaults into the file, so a later change to a shipped default would silently not reach a site
	 * that had exported and re-imported — the export would have quietly become an override of
	 * everything.
	 *
	 * @return array<string, mixed> Document.
	 */
	public static function export(): array {
		$document = array( 'schemaVersion' => Design::VERSION );

		foreach ( array_keys( Registry::sections() ) as $id ) {
			$values = self::prune( Registry::hydrate( $id, Design::get()[ $id ] ?? array() ) );
			if ( array() !== $values ) {
				$document[ $id ] = $values;
			}
		}

		return $document;
	}

	/**
	 * Drop every unset leaf, at any depth.
	 *
	 * `hydrate()` fills unset fields with null so the *UI* can tell "no value" from "no such field".
	 * A document carrying those would import as **explicitly unset**, which is a different statement
	 * from "not mentioned" — and import replaces rather than merges, so the difference is the whole
	 * brand kit on the receiving site.
	 *
	 * Recursive, because a one-level filter was enough only while every value was a scalar. Preset
	 * scopes nest two deep (ADR-024), so `presets` is a non-empty array of arrays of nulls: it
	 * survived the old filter and dragged forty nulls into every export.
	 *
	 * @param array<string, mixed> $values Hydrated values.
	 * @return array<string, mixed> Only what is set.
	 */
	private static function prune( array $values ): array {
		$out = array();

		foreach ( $values as $key => $value ) {
			if ( is_array( $value ) ) {
				$nested = self::prune( $value );
				if ( array() !== $nested ) {
					$out[ $key ] = $nested;
				}
				continue;
			}
			if ( null !== $value ) {
				$out[ $key ] = $value;
			}
		}

		return $out;
	}

	/**
	 * Replace the stored document with an imported one.
	 *
	 * A **replace**, not a merge. "Apply our house style to client site #40" means the result matches
	 * the house style — a merge would leave whatever the client had set in sections the file did not
	 * mention, which is the opposite of what was asked for and impossible to notice.
	 *
	 * Sections the import does not mention are cleared for the same reason. Sections this build does
	 * not recognize are ignored rather than stored, since nothing could ever read them back.
	 *
	 * @param mixed $document Candidate document.
	 * @return array{imported: array<int, string>, skipped: array<int, string>}|null Result, or null when unusable.
	 */
	public static function import( mixed $document ): ?array {
		if ( is_string( $document ) ) {
			$document = json_decode( $document, true );
		}
		if ( ! is_array( $document ) ) {
			return null;
		}

		$imported = array();
		$skipped  = array();

		foreach ( array_keys( $document ) as $key ) {
			if ( 'schemaVersion' === $key ) {
				continue;
			}
			if ( null === Registry::section( (string) $key ) ) {
				$skipped[] = (string) $key;
			}
		}

		foreach ( array_keys( Registry::sections() ) as $id ) {
			$values = isset( $document[ $id ] ) && is_array( $document[ $id ] ) ? $document[ $id ] : array();
			Design::save_section( $id, $values );
			if ( array() !== $values ) {
				$imported[] = $id;
			}
		}

		Design::flush_cache();

		return array(
			'imported' => $imported,
			'skipped'  => $skipped,
		);
	}

	/**
	 * Reset. Tests only.
	 *
	 * @return void
	 */
	public static function flush_cache(): void {
		self::$file = null;
	}
}
