<?php
/**
 * The block markup validator (ADR-115). The PHP half of `src/shared/validator.mjs`, rule for rule.
 *
 * WordPress saves block markup without checking attributes: a misspelled attribute saves and is
 * ignored, a `uniqueId` that is not six characters gets no instance CSS, and content with no
 * `schemaVersion` is read as v1 and re-migrated. This reports all of that before it is saved.
 *
 * Pure: `check( $markup, $manifest )` returns findings and touches nothing. The shared fixtures in
 * `tests/fixtures/validator.json` hold this and the JS to identical findings.
 *
 * JSON is decoded to objects (`stdClass`), not arrays, so `{}` and `[]` stay distinct, as they are
 * in JS. The tokenizer is core's block grammar (`WP_Block_Parser`, WordPress 7.1.4), used directly
 * rather than through `parse_blocks()` so that both languages split a page the same way.
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Schema;

use stdClass;

defined( 'ABSPATH' ) || exit;

/**
 * Validates serialized blocks against a manifest.
 */
final class Validator {

	public const BREAKPOINTS = array( 'desktop', 'tablet', 'mobile' );
	public const STATES      = array( 'default', 'hover', 'focus', 'active', 'disabled', 'sticky', 'transparent' );

	private const TOKEN     = '/^[a-z][a-z-]*\.[a-z0-9-]+$/';
	private const UNIQUE_ID = '/^[a-z0-9]{6}$/';
	private const HEX       = '/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i';
	private const COLOR     = '/(?:^c|C)olor$/';
	private const DATE_TIME = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/';
	public const TOKENIZER  = '/<!--\s+(\/)?wp:([a-z][a-z0-9_-]*\/)?([a-z][a-z0-9_-]*)\s+({(?:(?:[^}]+|}+(?=})|(?!}\s+\/?-->).)*+)?}\s+)?(\/)?-->/s';

	/**
	 * Findings so far.
	 *
	 * @var array<int, array<string, string|null>>
	 */
	private array $findings = array();

	/**
	 * Unique ids seen so far.
	 *
	 * @var array<string, true>
	 */
	private array $seen = array();

	/**
	 * The markerType of each Timeline+ the walk is inside, innermost last (disco-adv blkai-08).
	 *
	 * @var array<int, string>
	 */
	private array $timeline = array();

	/**
	 * Loop+ uniqueIds on this page, and the Query Filters+ targets that must name one (disco-adv proai-06).
	 *
	 * @var array{loops: array<string, true>, targets: array<int, array{0: string, 1: string}>}
	 */
	private array $query = array(
		'loops'   => array(),
		'targets' => array(),
	);

	/**
	 * Known token ids, or null to skip the check.
	 *
	 * @var array<int, string>|null
	 */
	private ?array $tokens;

	/**
	 * Known icon names, or null to skip the check.
	 *
	 * @var array<int, string>|null
	 */
	private ?array $icons;

	/**
	 * Hold markup to a manifest.
	 *
	 * @param array<string, mixed> $manifest From `Manifest::build()`, or decoded fixture JSON.
	 */
	private function __construct( private array $manifest ) {
		$this->tokens = isset( $manifest['tokens'] ) && is_array( $manifest['tokens'] ) ? $manifest['tokens'] : null;
		$this->icons  = isset( $manifest['icons'] ) && is_array( $manifest['icons'] ) ? $manifest['icons'] : null;
	}

	/**
	 * Validate block markup.
	 *
	 * @param string               $markup   Serialized blocks.
	 * @param array<string, mixed> $manifest Manifest.
	 * @param array<int, string>   $context  The blocks the markup sits inside, outermost first: a
	 *                                       `wp_navigation` post's items sit inside `jumpblocks/navigation`.
	 * @return array<int, array{severity: string, code: string, block: string, path: string, attribute: string|null}> Findings in document order.
	 */
	public static function check( string $markup, array $manifest, array $context = array() ): array {
		$run    = new self( $manifest );
		$parsed = self::parse( $markup );
		foreach ( $parsed['problems'] as $problem ) {
			$run->add( 'error', $problem['code'], $problem['name'], '' );
		}
		$run->walk( $parsed['blocks'], array_values( $context ), '' );
		// A Query Filters+ target must be the uniqueId of a Loop+ on the page, or its row never renders.
		// A warning, not an error: a fragment (insert-section) may target a Loop+ elsewhere on the page.
		foreach ( $run->query['targets'] as list( $path, $target ) ) {
			if ( ! isset( $run->query['loops'][ $target ] ) ) {
				$run->add( 'warning', 'unknown-target', 'jumpblocks/query-filters', $path, 'target' );
			}
		}
		return $run->findings;
	}

	/**
	 * Split markup into a block tree: names, attributes and children only.
	 *
	 * @param string $markup Serialized blocks.
	 * @return array{blocks: array<int, array<string, mixed>>, problems: array<int, array<string, string>>} Tree and grammar problems.
	 */
	public static function parse( string $markup ): array {
		$root     = array( 'children' => array() );
		$stack    = array( &$root );
		$problems = array();
		preg_match_all( self::TOKENIZER, $markup, $matches, PREG_SET_ORDER );
		foreach ( $matches as $match ) {
			$closer  = '' !== ( $match[1] ?? '' );
			$name    = ( '' !== ( $match[2] ?? '' ) ? $match[2] : 'core/' ) . $match[3];
			$json    = $match[4] ?? '';
			$is_void = '' !== ( $match[5] ?? '' );
			$depth   = count( $stack ) - 1;
			if ( $closer ) {
				if ( $depth > 0 && ( $stack[ $depth ]['name'] ?? null ) === $name ) {
					array_pop( $stack );
				} else {
					$problems[] = array(
						'code' => 'unbalanced-markup',
						'name' => $name,
					);
				}
				continue;
			}
			$attrs = new stdClass();
			if ( '' !== $json ) {
				$decoded = json_decode( $json );
				if ( JSON_ERROR_NONE !== json_last_error() ) {
					$problems[] = array(
						'code' => 'invalid-json',
						'name' => $name,
					);
				} elseif ( $decoded instanceof stdClass ) {
					$attrs = $decoded;
				}
			}
			$stack[ $depth ]['children'][] = array(
				'name'     => $name,
				'attrs'    => $attrs,
				'children' => array(),
			);
			if ( ! $is_void ) {
				$last    = array_key_last( $stack[ $depth ]['children'] );
				$stack[] = &$stack[ $depth ]['children'][ $last ];
			}
		}
		$count = count( $stack );
		for ( $i = 1; $i < $count; $i++ ) {
			$problems[] = array(
				'code' => 'unclosed-block',
				'name' => $stack[ $i ]['name'],
			);
		}
		return array(
			'blocks'   => $root['children'],
			'problems' => $problems,
		);
	}

	/**
	 * The JSON type of a decoded value, in block.json's vocabulary.
	 *
	 * @param mixed $value Decoded value.
	 * @return string string, number, boolean, array, object or null.
	 */
	public static function json_type( mixed $value ): string {
		return match ( true ) {
			null === $value              => 'null',
			is_array( $value )           => 'array',
			$value instanceof stdClass   => 'object',
			is_bool( $value )            => 'boolean',
			is_int( $value ), is_float( $value ) => 'number',
			default                      => 'string',
		};
	}

	/**
	 * Record a finding.
	 *
	 * @param string      $severity  Either error or warning.
	 * @param string      $code      Finding code.
	 * @param string      $block     Block name.
	 * @param string      $path      Index path, e.g. `0.2.1`.
	 * @param string|null $attribute Attribute, if one.
	 * @return void
	 */
	private function add( string $severity, string $code, string $block, string $path, ?string $attribute = null ): void {
		$this->findings[] = array(
			'severity'  => $severity,
			'code'      => $code,
			'block'     => $block,
			'path'      => $path,
			'attribute' => $attribute,
		);
	}

	/**
	 * Keys of a decoded object.
	 *
	 * @param stdClass $value Object.
	 * @return array<int, string> Keys.
	 */
	private static function keys( stdClass $value ): array {
		return array_map( 'strval', array_keys( get_object_vars( $value ) ) );
	}

	/**
	 * A non-empty key list, all of them allowed.
	 *
	 * @param array<int, string> $keys    Keys.
	 * @param array<int, string> $allowed Allowed keys.
	 * @return boolean Subset.
	 */
	private static function subset_of( array $keys, array $allowed ): bool {
		return array() !== $keys && array() === array_diff( $keys, $allowed );
	}

	/**
	 * Whether a value's JSON type is one the declaration allows.
	 *
	 * @param mixed              $value Value.
	 * @param array<int, string> $types Declared types.
	 * @return boolean Allowed.
	 */
	private static function type_allowed( mixed $value, array $types ): bool {
		$type = self::json_type( $value );
		if ( in_array( $type, $types, true ) ) {
			return true;
		}
		return 'number' === $type && is_int( $value ) && in_array( 'integer', $types, true );
	}

	/**
	 * Check a `{ token, custom }` value.
	 *
	 * @param stdClass                               $value Value.
	 * @param array{0: string, 1: string, 2: string} $ctx   Block, path, attribute.
	 * @return void
	 */
	private function check_token( stdClass $value, array $ctx ): void {
		// A bare fluid size, `{ min, max }`, outside the envelope: `Styles\Value` renders it, and real sites
		// store it (Michael, 2026-11-24). The same shape the envelope's `custom` accepts.
		if ( self::subset_of( self::keys( $value ), array( 'min', 'max' ) ) ) {
			return;
		}
		if ( ! self::subset_of( self::keys( $value ), array( 'token', 'custom' ) ) ) {
			$this->add( 'error', 'unknown-value-shape', ...$ctx );
			return;
		}
		$has_token  = property_exists( $value, 'token' );
		$has_custom = property_exists( $value, 'custom' );
		if ( $has_token && ( ! is_string( $value->token ) || ! preg_match( self::TOKEN, $value->token ) ) ) {
			$this->add( 'error', 'bad-token', ...$ctx );
		} elseif ( $has_token && null !== $this->tokens && ! in_array( $value->token, $this->tokens, true ) && ! $has_custom ) {
			$this->add( 'warning', 'unknown-token', ...$ctx );
		}
		if ( $has_custom ) {
			$custom = $value->custom;
			$fluid  = $custom instanceof stdClass && self::subset_of( self::keys( $custom ), array( 'min', 'max' ) );
			if ( ! $fluid && ! in_array( self::json_type( $custom ), array( 'string', 'number' ), true ) ) {
				$this->add( 'error', 'bad-custom-value', ...$ctx );
			} elseif ( is_string( $custom ) && preg_match( self::HEX, $custom ) && preg_match( self::COLOR, $ctx[2] ) ) {
				$this->add( 'warning', 'raw-color', ...$ctx );
			}
		}
	}

	/**
	 * Check one leaf value: a scalar or a token value.
	 *
	 * @param mixed                                  $value Value.
	 * @param array<string, mixed>                   $decl  Attribute declaration.
	 * @param array{0: string, 1: string, 2: string} $ctx   Block, path, attribute.
	 * @return void
	 */
	private function check_leaf( mixed $value, array $decl, array $ctx ): void {
		if ( $value instanceof stdClass ) {
			$this->check_token( $value, $ctx );
			return;
		}
		$scalar = array_values( array_filter( $decl['type'], static fn( $type ) => 'object' !== $type ) );
		if ( ! self::type_allowed( $value, $scalar ) ) {
			$this->add( 'error', 'wrong-type', ...$ctx );
			return;
		}
		$enum = isset( $decl['enum'] ) && is_array( $decl['enum'] ) ? $decl['enum'] : null;
		if ( null !== $enum && ! in_array( $value, $enum, true ) ) {
			$this->add( 'error', 'bad-enum', ...$ctx );
			return;
		}
		// `heart` or a name no set has renders nothing; the AI had no way to know (disco blkai-01).
		if ( 'icon' === ( $decl['format'] ?? null ) && is_string( $value ) && '' !== $value && null !== $this->icons && ! in_array( $value, $this->icons, true ) ) {
			$this->add( 'error', 'unknown-icon', ...$ctx );
			return;
		}
		if ( 'date-time' === ( $decl['format'] ?? null ) && is_string( $value ) && '' !== $value && ! preg_match( self::DATE_TIME, $value ) ) {
			$this->add( 'error', 'bad-date', ...$ctx );
			return;
		}
		if ( is_string( $value ) ) {
			if ( preg_match( self::HEX, $value ) && preg_match( self::COLOR, $ctx[2] ) ) {
				$this->add( 'warning', 'raw-color', ...$ctx );
			} elseif ( null !== $this->tokens && preg_match( self::TOKEN, $value ) && ! in_array( $value, $this->tokens, true ) && null === $enum ) {
				$this->add( 'warning', 'unknown-token', ...$ctx );
			}
		}
	}

	/**
	 * Check one attribute's value against its declaration.
	 *
	 * @param mixed                                  $value Value.
	 * @param array<string, mixed>                   $decl  Attribute declaration.
	 * @param array{0: string, 1: string, 2: string} $ctx   Block, path, attribute.
	 * @return void
	 */
	private function check_value( mixed $value, array $decl, array $ctx ): void {
		if ( ! isset( $decl['type'] ) || ! is_array( $decl['type'] ) ) {
			return; // No declared type (a sourced attribute): nothing to hold it to.
		}
		if ( ! self::type_allowed( $value, $decl['type'] ) ) {
			$this->add( 'error', 'wrong-type', ...$ctx );
			return;
		}
		if ( ! $value instanceof stdClass ) {
			if ( ! is_array( $value ) ) {
				$this->check_leaf( $value, $decl, $ctx );
			} elseif ( isset( $decl['items'] ) ) {
				foreach ( $value as $item ) {
					if ( ! self::type_allowed( $item, $decl['items'] ) ) {
						$this->add( 'error', 'wrong-type', ...$ctx );
						return;
					}
				}
			}
			// On an array, `enum` lists the values each item may take (disco proai-03).
			if ( is_array( $value ) && isset( $decl['enum'] ) && is_array( $decl['enum'] ) ) {
				foreach ( $value as $item ) {
					if ( ! in_array( $item, $decl['enum'], true ) ) {
						$this->add( 'error', 'bad-enum', ...$ctx );
						return;
					}
				}
			}
			return;
		}
		$keys = self::keys( $value );
		if ( array() === $keys ) {
			$this->add( 'error', 'empty-object', ...$ctx );
			return;
		}
		$value_shaped = array() !== array_diff( $decl['type'], array( 'object', 'array' ) );
		if ( ! $value_shaped ) {
			return; // Structured data (links, conditions, …): its own block checks it.
		}
		// Breakpoints and states nest either way round (attributes.md §4).
		if ( self::subset_of( $keys, self::BREAKPOINTS ) ) {
			$inner = self::STATES;
		} elseif ( self::subset_of( $keys, self::STATES ) ) {
			$inner = self::BREAKPOINTS;
		} else {
			$this->check_leaf( $value, $decl, $ctx );
			return;
		}
		foreach ( get_object_vars( $value ) as $sub ) {
			if ( $sub instanceof stdClass && self::subset_of( self::keys( $sub ), $inner ) ) {
				foreach ( get_object_vars( $sub ) as $leaf ) {
					$this->check_leaf( $leaf, $decl, $ctx );
				}
			} else {
				$this->check_leaf( $sub, $decl, $ctx );
			}
		}
	}

	/**
	 * Walk a list of blocks.
	 *
	 * @param array<int, array<string, mixed>> $blocks       Blocks.
	 * @param array<int, string>               $parent_names Names of the blocks above, outermost first.
	 * @param string                           $prefix       Path of the parent.
	 * @return void
	 */
	private function walk( array $blocks, array $parent_names, string $prefix ): void {
		foreach ( $blocks as $index => $block ) {
			$path  = '' === $prefix ? (string) $index : $prefix . '.' . $index;
			$name  = $block['name'];
			$attrs = $block['attrs'];
			$spec  = $this->manifest['blocks'][ $name ] ?? null;
			if ( str_starts_with( $name, 'jumpblocks/' ) && null === $spec ) {
				$this->add( 'error', 'unknown-block', $name, $path );
			}
			if ( is_array( $spec ) ) {
				$this->check_block( $name, $attrs, $spec, $parent_names, $path );
			}
			// A step's own marker shows nothing under a dot Timeline (disco-adv blkai-08); the panel hides it.
			if ( 'jumpblocks/timeline-step' === $name && 'dot' === end( $this->timeline ) ) {
				foreach ( array( 'markerText', 'markerIcon' ) as $marker ) {
					if ( '' !== trim( (string) ( $attrs->$marker ?? '' ) ) ) {
						$this->add( 'warning', 'no-effect', $name, $path, $marker );
					}
				}
			}
			$is_timeline = 'jumpblocks/timeline' === $name;
			if ( $is_timeline ) {
				$this->timeline[] = (string) ( $attrs->markerType ?? 'number' );
			}
			$this->walk( $block['children'], array_merge( $parent_names, array( $name ) ), $path );
			if ( $is_timeline ) {
				array_pop( $this->timeline );
			}
		}
	}

	/**
	 * Check one JumpBlocks block's placement, version, id and attributes.
	 *
	 * @param string               $name         Block name.
	 * @param stdClass             $attrs        Attributes.
	 * @param array<string, mixed> $spec         Its manifest entry.
	 * @param array<int, string>   $parent_names Names above it.
	 * @param string               $path         Its path.
	 * @return void
	 */
	private function check_block( string $name, stdClass $attrs, array $spec, array $parent_names, string $path ): void {
		$parent = array() === $parent_names ? null : $parent_names[ count( $parent_names ) - 1 ];
		if ( is_array( $spec['parent'] ?? null ) && ! in_array( $parent, $spec['parent'], true ) ) {
			$this->add( 'error', 'wrong-parent', $name, $path );
		}
		if ( isset( $spec['retired'] ) ) {
			$this->add( 'warning', 'retired-block', $name, $path );
		}
		if ( is_array( $spec['ancestor'] ?? null ) && array() === array_intersect( $spec['ancestor'], $parent_names ) ) {
			$this->add( 'error', 'wrong-parent', $name, $path );
		}

		$current = (int) ( $spec['current'] ?? 1 );
		$vars    = get_object_vars( $attrs );
		if ( ! property_exists( $attrs, 'schemaVersion' ) ) {
			// Read as v1. Harmless at v1; past it, v1 migrations would run over current-shaped data.
			if ( $current > 1 ) {
				$this->add( 'error', 'missing-schema-version', $name, $path, 'schemaVersion' );
			}
		} else {
			$version = $vars['schemaVersion'];
			if ( ! is_int( $version ) || $version < 1 || $version > $current ) {
				$this->add( 'error', 'bad-schema-version', $name, $path, 'schemaVersion' );
			} elseif ( $version < $current ) {
				$this->add( 'warning', 'old-schema-version', $name, $path, 'schemaVersion' );
			}
		}

		// A block with no instance CSS (Pro's Loop Card, Countdown End) declares no uniqueId.
		if ( isset( $spec['attributes']['uniqueId'] ) ) {
			$this->check_unique_id( $vars, $name, $path );
		}
		if ( 'jumpblocks/loop' === $name && is_string( $vars['uniqueId'] ?? null ) ) {
			$this->query['loops'][ $vars['uniqueId'] ] = true;
		}
		if ( 'jumpblocks/query-filters' === $name && is_string( $vars['target'] ?? null ) && '' !== $vars['target'] ) {
			$this->query['targets'][] = array( $path, $vars['target'] );
		}

		foreach ( get_object_vars( $attrs ) as $attribute => $value ) {
			$attribute = (string) $attribute;
			if ( 'schemaVersion' === $attribute || 'uniqueId' === $attribute ) {
				continue;
			}
			$decl = $spec['attributes'][ $attribute ] ?? null;
			if ( ! is_array( $decl ) ) {
				$this->add( 'error', 'unknown-attribute', $name, $path, $attribute );
				continue;
			}
			if ( isset( $decl['moved'] ) ) {
				$this->add( 'warning', 'moved-attribute', $name, $path, $attribute );
			}
			if ( isset( $decl['unused'] ) ) {
				$this->add( 'warning', 'unused-attribute', $name, $path, $attribute );
			}
			$this->check_value( $value, $decl, array( $name, $path, $attribute ) );
		}
	}

	/**
	 * Check a block's uniqueId: present, six characters, not seen before on this page.
	 *
	 * @param array<string, mixed> $vars Its attributes.
	 * @param string               $name Block name.
	 * @param string               $path Its path.
	 * @return void
	 */
	private function check_unique_id( array $vars, string $name, string $path ): void {
		if ( ! array_key_exists( 'uniqueId', $vars ) ) {
			$this->add( 'error', 'missing-unique-id', $name, $path, 'uniqueId' );
		} elseif ( ! is_string( $vars['uniqueId'] ) || ! preg_match( self::UNIQUE_ID, $vars['uniqueId'] ) ) {
			$this->add( 'error', 'bad-unique-id', $name, $path, 'uniqueId' );
		} elseif ( isset( $this->seen[ $vars['uniqueId'] ] ) ) {
			$this->add( 'error', 'duplicate-unique-id', $name, $path, 'uniqueId' );
		} else {
			$this->seen[ $vars['uniqueId'] ] = true;
		}
	}
}
