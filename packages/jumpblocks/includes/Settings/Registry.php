<?php
/**
 * The global settings registry — what the Styles hub is made of (ADR-022).
 *
 * ## Why a registry rather than a screen
 *
 * The hub is a *framework blocks register into*, not a settings page that grows a new branch every
 * time a block needs a global. Without that, each block invents somewhere to put its defaults and
 * the reconciliation bill arrives later, all at once. A section declares itself here and everything
 * else follows: storage shape, sanitization, REST payload, and the controls the UI renders.
 *
 * That declaration is the *only* place a section is described. `Settings\Design` iterates what is
 * registered; it does not know what a palette or a link setting is. Adding widths, spacing or button
 * defaults is a `register()` call, not an edit to the storage layer, the controller and the sidebar.
 *
 * ## Why sanitization is derived from the field type
 *
 * Every field declares a type, and the type decides how a stored value is validated. Hand-written
 * per-section sanitizers are how a settings layer accumulates three subtly different ideas of what
 * a color is. The same lesson arrived from the other direction while building the Row: three
 * controls that *looked* live and wrote nothing, each one hand-wired past the helper that knew the
 * contract. One boundary, declared once.
 *
 * Invalid values are **dropped, never corrected** (ADR-012). An absent value falls back to a
 * documented default; a corrected one is a value nobody chose.
 *
 * ## Why PHP owns the declaration
 *
 * Three consumers need it — the editor UI, the REST boundary and the front-end render — and only
 * PHP is present for all three. The UI receives a serialization of this registry rather than
 * keeping a second copy that can drift.
 *
 * @see docs/decisions/022-the-styles-hub.md
 * @see docs/decisions/012-settings-storage.md
 *
 * @package JumpBlocks
 */

declare( strict_types = 1 );

namespace JumpBlocks\Settings;

use JumpBlocks\Icons\Sanitizer;
use JumpBlocks\Styles\Tokens;
use JumpBlocks\Styles\Value;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and sanitizes the sections of the design document.
 */
final class Registry {

	/**
	 * Registered sections, keyed by id.
	 *
	 * @var array<string, array<string, mixed>>
	 */
	private static array $sections = array();

	/**
	 * Whether the built-in sections have been registered.
	 *
	 * @var boolean
	 */
	private static bool $booted = false;

	/**
	 * Field types this registry knows how to validate.
	 *
	 * A closed set on purpose. A section that needs a shape not listed here is a signal to add the
	 * shape deliberately — with a validator everything shares — rather than to smuggle a bespoke
	 * sanitizer in behind a section that happens to need it.
	 */
	public const TYPES = array( 'color', 'enum', 'boolean', 'length', 'angle', 'number', 'duration', 'text', 'font', 'map', 'icons' );

	/**
	 * Register a section.
	 *
	 * A section maps to one top-level key in the design document, and its fields map to keys inside
	 * it. Registering the same id twice replaces the earlier declaration, so a later caller can
	 * refine a built-in section rather than being blocked by it.
	 *
	 * @param string               $id      Section id — the storage key. Stable, semantic, never renamed.
	 * @param array<string, mixed> $section Declaration: `title`, `description`, `priority`, `fields`.
	 * @return void
	 */
	public static function register( string $id, array $section ): void {
		if ( '' === $id || ! isset( $section['fields'] ) || ! is_array( $section['fields'] ) ) {
			return;
		}

		$fields = array();
		foreach ( $section['fields'] as $key => $field ) {
			if ( ! is_string( $key ) || ! is_array( $field ) ) {
				continue;
			}
			$type = $field['type'] ?? null;
			if ( ! is_string( $type ) || ! in_array( $type, self::TYPES, true ) ) {
				continue;
			}
			$fields[ $key ] = $field;
		}

		if ( array() === $fields ) {
			return;
		}

		/*
		 * Groups are presentation, not storage.
		 *
		 * A field's `group` changes where it sits in the hub and nothing else — the storage key is
		 * still `sections[ id ][ key ]`, so regrouping a field is free where renaming one is a
		 * migration. That separation is the whole reason the group lives beside the field rather
		 * than nesting the fields inside groups: a nested shape would make the group part of the
		 * path, and a purely visual decision would start breaking saved documents.
		 *
		 * Declared order wins, and fields naming no group fall into an unlabeled leading run, so a
		 * section that never asks for groups renders exactly as it did before.
		 */
		/*
		 * A group is `key => label`, or `key => array( 'label' => …, 'scope' => array( … ) )`.
		 *
		 * `scope` names the axes the group's fields vary along — `preset`, `state`, or both. It is a
		 * *storage* fact, not a display one: a scoped field stores a nested value, so unlike `group`
		 * this cannot be rearranged for free.
		 *
		 * Two optional companions, and the distinction between them and `scope` is the whole point:
		 *
		 * - `shared` keeps a preset-scoped key at the top level **as well**, as the value every
		 *   preset falls back to. Storage again, and the one exception to "a preset-scoped field
		 *   lives under `presets`, never at the top level".
		 * - `showAt` is **display only**. It pins the group to one value of a scope track without
		 *   changing where anything is stored.
		 */
		$groups = array();
		foreach ( ( $section['groups'] ?? array() ) as $key => $group ) {
			if ( ! is_string( $key ) ) {
				continue;
			}
			if ( is_string( $group ) ) {
				$groups[ $key ] = array(
					'label' => $group,
					'scope' => array(),
				);
				continue;
			}
			if ( is_array( $group ) && isset( $group['label'] ) && is_string( $group['label'] ) ) {
				$scope = array_values(
					array_intersect(
						is_array( $group['scope'] ?? null ) ? $group['scope'] : array(),
						array( 'preset', 'state' )
					)
				);

				/*
				 * A **display** condition on the scope tracks: `array( 'state' => 'focus' )` shows
				 * the group only while that state is selected. Deliberately not a storage axis — the
				 * focus ring is stored once per preset because it *is* the focus state (ADR-026 §1),
				 * and it is only worth looking at in the one place it means anything.
				 *
				 * Filtered to the two axes that exist, like `scope` above, so a typo names nothing
				 * rather than pinning a group out of existence.
				 */
				$show_at = array();
				foreach ( is_array( $group['showAt'] ?? null ) ? $group['showAt'] : array() as $axis => $value ) {
					if ( ! in_array( $axis, array( 'preset', 'state' ), true ) ) {
						continue;
					}

					// A list as readily as a single value: Colors & Border belongs to Normal *and*
					// Hover, and writing that as two groups would be two headings for one decision.
					$allowed = array_values( array_filter( (array) $value, 'is_string' ) );
					if ( array() !== $allowed ) {
						$show_at[ $axis ] = $allowed;
					}
				}

				$groups[ $key ] = array(
					'label' => $group['label'],
					'scope' => $scope,
				);

				// Both are optional and both are absent far more often than present, so they are
				// added rather than always written — a group map full of `false` teaches nothing.
				if ( ! empty( $group['shared'] ) ) {
					$groups[ $key ]['shared'] = true;
				}
				if ( array() !== $show_at ) {
					$groups[ $key ]['showAt'] = $show_at;
				}
			}
		}

		/*
		 * The axes themselves: ordered maps of id => label.
		 *
		 * Exactly two kinds are understood, `presets` and `states`, because those are the two that
		 * exist (ADR-024). A general n-axis mechanism would be a speculative generalisation whose
		 * only user is this section, and every axis multiplies the stored shape.
		 */
		$scopes = array();
		foreach ( array( 'presets', 'states' ) as $axis ) {
			$declared = $section['scopes'][ $axis ] ?? null;
			if ( ! is_array( $declared ) ) {
				continue;
			}
			foreach ( $declared as $key => $label ) {
				if ( is_string( $key ) && is_string( $label ) ) {
					$scopes[ $axis ][ $key ] = $label;
				}
			}
		}

		/*
		 * Which preset the panel opens on.
		 *
		 * Not simply the first, because display order and the sensible starting point are different
		 * questions. Typography lists H1 first — the tray reads as a document outline — and opens on
		 * Body, which is the layer every unset heading falls back to and the one most people came to
		 * change.
		 */
		$default_preset = isset( $section['defaultPreset'] ) && is_string( $section['defaultPreset'] )
			&& isset( $scopes['presets'][ $section['defaultPreset'] ] )
				? $section['defaultPreset']
				: null;

		self::$sections[ $id ] = array(
			'title'         => isset( $section['title'] ) && is_string( $section['title'] ) ? $section['title'] : $id,
			'description'   => isset( $section['description'] ) && is_string( $section['description'] ) ? $section['description'] : '',
			'priority'      => isset( $section['priority'] ) && is_int( $section['priority'] ) ? $section['priority'] : 50,
			'defaultPreset' => $default_preset,
			'groups'        => $groups,
			'scopes'        => $scopes,
			'fields'        => $fields,
		);
	}

	/**
	 * Every registered section, in priority order.
	 *
	 * Ordering is explicit rather than registration-order so a late-registering block cannot change
	 * where existing sections appear in the hub. Ties fall back to id, so the result is stable
	 * regardless of the order plugins happened to load — the same determinism rule the style layer
	 * follows.
	 *
	 * @return array<string, array<string, mixed>> Sections keyed by id.
	 */
	public static function sections(): array {
		self::boot();

		$sections = self::$sections;
		uksort(
			$sections,
			static function ( string $a, string $b ) use ( $sections ): int {
				return array( $sections[ $a ]['priority'], $a ) <=> array( $sections[ $b ]['priority'], $b );
			}
		);

		return $sections;
	}

	/**
	 * The registry as the UI sees it.
	 *
	 * A *description* of what controls to render, not a copy of the validator. `keys` predicates and
	 * anything else callable are dropped — they are the server's boundary and cannot cross to JSON
	 * anyway. The UI gets type, label and options; if it renders something the server then refuses,
	 * that is a bug in the field declaration rather than a disagreement between two validators,
	 * because there is only ever one.
	 *
	 * @return array<int, array<string, mixed>> Sections, in display order.
	 */
	public static function to_json(): array {
		$out = array();

		foreach ( self::sections() as $id => $section ) {
			$fields = array();
			foreach ( $section['fields'] as $key => $field ) {
				$entry = array(
					'key'   => $key,
					'type'  => $field['type'],
					'label' => isset( $field['label'] ) && is_string( $field['label'] ) ? $field['label'] : $key,
				);
				if ( 'enum' === $field['type'] && isset( $field['options'] ) && is_array( $field['options'] ) ) {
					$entry['options'] = array_values( $field['options'] );

					// Optional display names, keyed by stored value. The value is the contract and
					// never changes; what a designer reads is presentation — the same split ADR-011
					// applies to color slugs and their labels.
					if ( isset( $field['labels'] ) && is_array( $field['labels'] ) ) {
						$entry['labels'] = (object) array_filter( $field['labels'], 'is_string' );
					}
				}
				if ( 'map' === $field['type'] ) {
					$entry['values'] = isset( $field['values'] ) && is_string( $field['values'] ) ? $field['values'] : 'text';

					// The key list crosses only when it *is* a list. A predicate stays server-side —
					// the UI has no business holding a second opinion about what a valid key is.
					if ( isset( $field['keys'] ) && is_array( $field['keys'] ) ) {
						$entry['keys'] = array_values( $field['keys'] );
					}
					if ( isset( $field['labelsFrom'] ) && is_string( $field['labelsFrom'] ) ) {
						$entry['labelsFrom'] = $field['labelsFrom'];
					}
				}
				if ( ! empty( $field['hidden'] ) ) {
					$entry['hidden'] = true;
				}
				/*
				 * Presentation hints that make the hub draw what the block inspector draws (ADR-027).
				 *
				 * None of them touch storage. `control` names the inspector's own field component, so
				 * the two surfaces render the *same* widget rather than two widgets of the same type;
				 * `composite` folds a run of fields into one control — a border is one `BorderBar`,
				 * not three rows — and `half` pairs two narrow controls onto a single line.
				 *
				 * They sit beside the field for the same reason `group` does: a purely visual
				 * decision has to stay free to change, and nesting it into the stored path would turn
				 * a layout tweak into a migration.
				 */
				// How a `range` control is configured: unit or unit group, bounds, and whether it
				// offers the slider/type toggle. Presentation, like the hints below it.
				if ( isset( $field['range'] ) && is_array( $field['range'] ) ) {
					$entry['range'] = (object) $field['range'];
				}
				foreach ( array( 'control', 'composite' ) as $hint ) {
					if ( isset( $field[ $hint ] ) && is_string( $field[ $hint ] ) ) {
						$entry[ $hint ] = $field[ $hint ];
					}
				}
				if ( ! empty( $field['half'] ) ) {
					$entry['half'] = true;
				}
				/*
				 * Whether the control rides in the row's trailing cluster or gets a line of its own.
				 *
				 * Colors default to the trailing cluster — a swatch needs no line — but the block
				 * draws only the *gradient stops* that way. Background and text color are full rows
				 * there, with the swatch and its "Not set" caption, so they say so here.
				 */
				if ( array_key_exists( 'inline', $field ) ) {
					$entry['inline'] = (bool) $field['inline'];
				}
				/*
				 * A visibility condition: `field key => required value`.
				 *
				 * The gradient stops are meaningless while the background is solid, and the block
				 * inspector has always hidden them rather than graying them out — an absent control
				 * is honest, a disabled one invites clicking at something inert. Hiding rather than
				 * clearing, so switching type and back **keeps** what was set.
				 */
				if ( isset( $field['requires'] ) && is_array( $field['requires'] ) ) {
					$entry['requires'] = (object) $field['requires'];
				}
				if ( isset( $field['help'] ) && is_string( $field['help'] ) ) {
					$entry['help'] = $field['help'];
				}
				if ( isset( $field['group'] ) && is_string( $field['group'] ) ) {
					$entry['group'] = $field['group'];

					/*
					 * A field's **own** scope wins over its group's, and this used to not read it at
					 * all — the group's scope was assigned unconditionally and every narrower
					 * declaration was thrown away on the way to the client.
					 *
					 * Six fields declare one, and it went wrong in both directions:
					 *
					 * - `translateY` and `scale` declared `state` inside a group that declared
					 *   nothing, so they shipped **global** while everything downstream read them
					 *   per state. A hover lift set in the hub was stored bare and could never be
					 *   found again. Those two fields have since been retired, but the shape of the
					 *   bug is the reason this line reads the field first.
					 * - `backgroundType`, `gradientType` and the four radii declare `preset`. Their
					 *   groups carry both axes, so they shipped `preset + state` and offered a
					 *   per-state control for a value that cannot vary by state — exactly the
					 *   "control that silently does nothing" their own comments rule out.
					 *
					 * The JS honors `field.scope ?? group.scope` already; that branch was simply
					 * unreachable because nothing ever sent a different one.
					 */
					$jumpblocks_group = $section['groups'][ $field['group'] ] ?? null;
					$entry['scope']   = $field['scope']
						?? ( is_array( $jumpblocks_group ) ? ( $jumpblocks_group['scope'] ?? array() ) : array() );

					// Editable at the shared level as well as per preset. See `is_shared()`.
					if ( self::is_shared( $section, $field ) ) {
						$entry['shared'] = true;
					}

					/*
					 * A **display** condition on the scope tracks, which is not the same thing as a
					 * storage axis and must not become one. The focus ring is stored once per preset
					 * — it *is* the focus state (ADR-026 §1), so a state axis would offer "focus ring
					 * at hover" — and it is only worth looking at while the Focus state is selected.
					 */
					$jumpblocks_show = $field['showAt']
						?? ( is_array( $jumpblocks_group ) ? ( $jumpblocks_group['showAt'] ?? null ) : null );
					if ( is_array( $jumpblocks_show ) ) {
						$entry['showAt'] = (object) $jumpblocks_show;
					}
				}
				// Per-preset shipped defaults, so an unset control's placeholder names what *this*
				// preset falls back to rather than what a preset-less button would get.
				if ( isset( $field['presets'] ) && is_array( $field['presets'] ) ) {
					$entry['presets'] = (object) $field['presets'];
				}
				// The UI shows this as the placeholder on an empty control, so a designer can see
				// what clearing a value gets them without having to clear it first.
				if ( array_key_exists( 'default', $field ) ) {
					$entry['default'] = $field['default'];
				}
				$fields[] = $entry;
			}

			$out[] = array(
				'id'            => $id,
				'title'         => $section['title'],
				'description'   => $section['description'],
				// Ordered map of group key => label. The hub renders in this order; a field naming
				// a group nobody declared falls back to the ungrouped run rather than vanishing.
				'groups'        => (object) array_map(
					static fn( array $group ): array => $group,
					$section['groups'] ?? array()
				),
				'scopes'        => (object) array_map(
					static fn( array $axis ): object => (object) $axis,
					$section['scopes'] ?? array()
				),
				// Null unless declared, so the panel falls back to "the first one" on its own.
				'defaultPreset' => $section['defaultPreset'] ?? null,
				'fields'        => $fields,
			);
		}

		return $out;
	}

	/**
	 * One section's declaration, or null.
	 *
	 * @param string $id Section id.
	 * @return array<string, mixed>|null Declaration.
	 */
	public static function section( string $id ): ?array {
		self::boot();

		return self::$sections[ $id ] ?? null;
	}

	/**
	 * A section's values with shipped defaults applied.
	 *
	 * The distinction from `hydrate()` matters and is easy to collapse by accident:
	 *
	 * - `hydrate()` answers **"what did the user set?"** — unset comes back null, because the hub
	 *   has to show an empty control rather than pre-filling it with a default the user never chose.
	 * - `resolve()` answers **"what value applies?"** — unset falls back to the shipped default,
	 *   because the renderer needs a real value and there is no such thing as rendering null.
	 *
	 * Conflating them is how a settings panel starts lying: pre-filled controls make a default look
	 * like a decision, and then clearing it has no visible effect (Principle 5).
	 *
	 * @param string $id     Section id.
	 * @param mixed  $stored Already-sanitized section data.
	 * @return array<string, mixed> Effective values.
	 */
	public static function resolve( string $id, mixed $stored ): array {
		$section = self::section( $id );
		if ( null === $section ) {
			return array();
		}

		$stored = is_array( $stored ) ? $stored : array();
		$out    = array();

		foreach ( $section['fields'] as $key => $field ) {
			if ( in_array( 'preset', self::axes_for( $section, $field ), true )
				&& ! self::is_shared( $section, $field ) ) {
				continue;
			}
			if ( isset( $stored[ $key ] ) && null !== $stored[ $key ] ) {
				$out[ $key ] = $stored[ $key ];
				continue;
			}
			if ( array_key_exists( 'default', $field ) ) {
				$out[ $key ] = $field['default'];
			}
		}

		/*
		 * A preset's defaults come from the field's `presets` map, keyed by preset id — not from its
		 * `default`, which is what an *unpresetted* button gets. "Outline has no background" and
		 * "a button with no preset has no background" are different statements, and collapsing them
		 * would make every preset start life identical.
		 */
		foreach ( self::preset_ids( $section ) as $preset ) {
			foreach ( $section['fields'] as $key => $field ) {
				if ( ! in_array( 'preset', self::axes_for( $section, $field ), true ) ) {
					continue;
				}

				$value = $stored['presets'][ $preset ][ $key ] ?? null;
				if ( null === $value ) {
					$value = $field['presets'][ $preset ] ?? null;
				}
				if ( null !== $value ) {
					$out['presets'][ $preset ][ $key ] = $value;
				}
			}
		}

		return $out;
	}

	/**
	 * Whether a preset-scoped field is **also** editable as one shared default.
	 *
	 * The storage invariant everywhere else is "a preset-scoped field lives under `presets`, never at
	 * the top level, so one read never has to ask which shape a key is in." That is worth keeping for
	 * anything that is genuinely per-preset — a background color has no sensible shared value, since
	 * every preset ships its own.
	 *
	 * Padding is the case it does not fit. A Link button wants less of it than a filled one, so it has
	 * to vary by preset; and four sets of padding to keep in step is exactly what ADR-024 refused, so
	 * there has to be one value that sets them all. `shared` is that: the key lives at the top level
	 * *and* under any preset that overrides it, and the read falls back from the second to the first.
	 *
	 * @param array<string, mixed> $section Section declaration.
	 * @param array<string, mixed> $field   Field declaration.
	 * @return boolean Whether the shared level is editable too.
	 */
	private static function is_shared( array $section, array $field ): bool {
		if ( array_key_exists( 'shared', $field ) ) {
			return (bool) $field['shared'];
		}

		$group = $field['group'] ?? null;
		if ( ! is_string( $group ) ) {
			return false;
		}
		$declared = $section['groups'][ $group ] ?? null;

		return is_array( $declared ) && ! empty( $declared['shared'] );
	}

	/**
	 * The axes a field varies along, from its group's declaration.
	 *
	 * @param array<string, mixed> $section Section declaration.
	 * @param array<string, mixed> $field   Field declaration.
	 * @return string[] Some of `preset`, `state`.
	 */
	private static function axes_for( array $section, array $field ): array {
		// A field may narrow its group's axes. `radius` is the case that needs it: per preset, since
		// a Link preset has no meaningful corner, but never per state — a button that changes shape
		// on hover is the jarring effect the block already refuses to offer.
		if ( isset( $field['scope'] ) && is_array( $field['scope'] ) ) {
			return array_values( array_intersect( $field['scope'], array( 'preset', 'state' ) ) );
		}

		$group = $field['group'] ?? null;

		return is_string( $group ) ? ( $section['groups'][ $group ]['scope'] ?? array() ) : array();
	}

	/**
	 * Presets declared by a section, or an empty list.
	 *
	 * @param array<string, mixed> $section Section declaration.
	 * @return string[] Preset ids.
	 */
	private static function preset_ids( array $section ): array {
		return array_keys( $section['scopes']['presets'] ?? array() );
	}

	/**
	 * States declared by a section, or an empty list.
	 *
	 * @param array<string, mixed> $section Section declaration.
	 * @return string[] State ids.
	 */
	private static function state_ids( array $section ): array {
		return array_keys( $section['scopes']['states'] ?? array() );
	}

	/**
	 * Sanitize one field's value, unwrapping a state envelope when the field takes one.
	 *
	 * A state-scoped field stores `array( state => value )`. A bare value is read as the default
	 * state rather than refused, which is the same forgiveness the block's state envelope extends —
	 * it is what a document written before the axis existed looks like.
	 *
	 * **And the same forgiveness runs the other way**, which it did not until 2026-10-20. A field
	 * with no state axis handed `array( 'default' => 'none' )` had the whole envelope passed to the
	 * validator, which judged it as the value and refused it — so `backgroundType` on the Outline
	 * and Link presets was dropped on every write through this endpoint, and every Link-preset
	 * button rendered with the default background. Found on a real client build; it never showed on
	 * the test site because that writes the option directly and never passes through here.
	 *
	 * Being lenient in one direction and strict in the other is a difference no caller can predict,
	 * and the asymmetry was the bug rather than either half of it.
	 *
	 * A non-default state on such a field is **discarded, not stored**: the field has no hover, so
	 * there is nowhere for a hover value to go and nothing would ever read it. Keeping the default
	 * is the whole of what the writer can have meant.
	 *
	 * @param array<string, mixed> $section Section declaration.
	 * @param array<string, mixed> $field   Field declaration.
	 * @param mixed                $value   Candidate.
	 * @return mixed Clean value, or null.
	 */
	private static function sanitize_scoped( array $section, array $field, mixed $value ): mixed {
		if ( ! in_array( 'state', self::axes_for( $section, $field ), true ) ) {
			$states = self::state_ids( $section );

			if ( is_array( $value ) && array() !== array_intersect( array_keys( $value ), $states ) ) {
				$value = $value[ $states[0] ] ?? null;
			}

			return self::sanitize_field( $field, $value );
		}

		$states = self::state_ids( $section );

		if ( ! is_array( $value ) || array() === array_intersect( array_keys( $value ), $states ) ) {
			$clean = self::sanitize_field( $field, $value );

			return null === $clean ? null : array( $states[0] => $clean );
		}

		$out = array();
		foreach ( $states as $state ) {
			if ( ! array_key_exists( $state, $value ) ) {
				continue;
			}
			$clean = self::sanitize_field( $field, $value[ $state ] );
			if ( null !== $clean ) {
				$out[ $state ] = $clean;
			}
		}

		return array() === $out ? null : $out;
	}

	/**
	 * Sanitize one section's stored data against its declaration.
	 *
	 * Unknown keys are dropped. A section that is not registered sanitizes to nothing — which is
	 * deliberate: data belonging to a section this build does not know about is *preserved* by the
	 * storage layer's read-merge-write, not laundered through a validator that cannot judge it.
	 *
	 * @param string $id  Section id.
	 * @param mixed  $raw Candidate data.
	 * @return array<string, mixed> Clean data.
	 */
	public static function sanitize( string $id, mixed $raw ): array {
		$section = self::section( $id );
		if ( null === $section || ! is_array( $raw ) ) {
			return array();
		}

		$presets = self::preset_ids( $section );

		$out = array();
		foreach ( $section['fields'] as $key => $field ) {
			// Preset-scoped fields live under `presets`, never at the top level, so that one read
			// of the section never has to ask which shape a key is in. A `shared` field is the
			// documented exception: it lives at both levels and the preset one wins.
			if ( in_array( 'preset', self::axes_for( $section, $field ), true )
				&& ! self::is_shared( $section, $field ) ) {
				continue;
			}
			if ( ! array_key_exists( $key, $raw ) ) {
				continue;
			}
			$clean = self::sanitize_scoped( $section, $field, $raw[ $key ] );
			if ( null !== $clean ) {
				$out[ $key ] = $clean;
			}
		}

		foreach ( $presets as $preset ) {
			$stored = $raw['presets'][ $preset ] ?? null;
			if ( ! is_array( $stored ) ) {
				continue;
			}

			$clean_preset = array();
			foreach ( $section['fields'] as $key => $field ) {
				if ( ! in_array( 'preset', self::axes_for( $section, $field ), true ) ) {
					continue;
				}
				if ( ! array_key_exists( $key, $stored ) ) {
					continue;
				}
				$clean = self::sanitize_scoped( $section, $field, $stored[ $key ] );
				if ( null !== $clean ) {
					$clean_preset[ $key ] = $clean;
				}
			}

			if ( array() !== $clean_preset ) {
				$out['presets'][ $preset ] = $clean_preset;
			}
		}

		return $out;
	}

	/**
	 * A section's data with every declared field present.
	 *
	 * `sanitize()` answers "what was validly stored" and omits the rest, which is what a *writer*
	 * needs. A *reader* needs the full shape: consumers destructure link settings and the editor
	 * receives the section as a JSON object, so a key that disappears when a value is unset is a
	 * shape that changes under load. Unset scalars come back as null, unset maps as empty arrays —
	 * the difference between "no value" and "no such field" stays visible.
	 *
	 * @param string $id     Section id.
	 * @param mixed  $stored Already-sanitized section data.
	 * @return array<string, mixed> Every declared field.
	 */
	public static function hydrate( string $id, mixed $stored ): array {
		$section = self::section( $id );
		if ( null === $section ) {
			return array();
		}

		$stored = is_array( $stored ) ? $stored : array();
		$out    = array();

		foreach ( $section['fields'] as $key => $field ) {
			if ( in_array( 'preset', self::axes_for( $section, $field ), true )
				&& ! self::is_shared( $section, $field ) ) {
				continue;
			}
			$empty       = in_array( $field['type'], array( 'map', 'icons' ), true ) ? array() : null;
			$out[ $key ] = $stored[ $key ] ?? $empty;
		}

		// Every declared preset comes back, present but empty when nothing is stored — the same
		// reason the flat fields do: a shape that changes under load is a shape the UI must guard.
		foreach ( self::preset_ids( $section ) as $preset ) {
			$out['presets'][ $preset ] = array();
			foreach ( $section['fields'] as $key => $field ) {
				if ( ! in_array( 'preset', self::axes_for( $section, $field ), true ) ) {
					continue;
				}
				$out['presets'][ $preset ][ $key ] = $stored['presets'][ $preset ][ $key ] ?? null;
			}
		}

		return $out;
	}

	/**
	 * Sanitize one value against one field declaration.
	 *
	 * @param array<string, mixed> $field Field declaration.
	 * @param mixed                $value Candidate.
	 * @return mixed Clean value, or null when it cannot be trusted.
	 */
	private static function sanitize_field( array $field, mixed $value ): mixed {
		switch ( $field['type'] ) {
			case 'color':
				return self::sanitize_color( $value );

			case 'enum':
				$options = isset( $field['options'] ) && is_array( $field['options'] ) ? $field['options'] : array();
				return in_array( $value, $options, true ) ? $value : null;

			case 'boolean':
				return is_bool( $value ) ? $value : null;

			case 'length':
				// A font size may be fluid, `{ min, max }` (ADR-098). Kept as its two ends, and only
				// when it resolves: an invalid pair is dropped like any invalid value.
				if ( 'fontSize' === ( $field['control'] ?? null ) && Value::is_fluid( $value ) ) {
					return null !== Value::fluid( $value )
						? array(
							'min' => trim( $value['min'] ),
							'max' => trim( $value['max'] ),
						)
						: null;
				}
				return self::sanitize_length( $value );

			case 'number':
				return self::sanitize_number( $field, $value );

			case 'duration':
				return self::sanitize_duration( $value );

			case 'angle':
				return self::sanitize_angle( $value );

			case 'text':
				$clean = is_string( $value ) ? sanitize_text_field( $value ) : '';
				return '' !== $clean ? $clean : null;

			/*
			 * A font **slug**, not a CSS value.
			 *
			 * The design document stores a reference the way it stores `color.primary`, and the slug
			 * is resolved to a stack at emission by looking the family up. That is what makes an
			 * uninstalled font detectable rather than a frozen string nobody can trace.
			 */
			case 'font':
				$clean = is_string( $value ) ? sanitize_title( $value ) : '';
				return '' !== $clean ? $clean : null;

			case 'map':
				return self::sanitize_map( $field, $value );

			/*
			 * Uploaded icons, slug => `{ label, viewBox, body, color }` (ADR-097).
			 *
			 * Each record goes through `Icons\Sanitizer::record()`, which re-runs the whole SVG
			 * allow-list over the body. This is the boundary for every way the document gets
			 * written — the hub, a REST merge, a `jumpblocks.json` import — so a body is never
			 * trusted because of where it came from. A record that fails is dropped, like any
			 * invalid value.
			 */
			case 'icons':
				if ( ! is_array( $value ) ) {
					return null;
				}
				$icons = array();
				foreach ( $value as $slug => $record ) {
					if ( ! is_string( $slug ) || ! preg_match( '/^[a-z0-9-]{1,64}$/', $slug ) ) {
						continue;
					}
					$clean = Sanitizer::record( $record );
					if ( null !== $clean ) {
						$icons[ $slug ] = $clean;
					}
				}
				return $icons;
		}

		return null;
	}

	/**
	 * A unitless number, for the properties that take one.
	 *
	 * `line-height: 1.5` is the reason this type exists. It is not a length — a unit would change
	 * its meaning, and `sanitize_length()` would refuse it for not having one — so routing it
	 * through that validator would have meant either loosening the length check for everything or
	 * storing a line height nobody could set.
	 *
	 * `min` and `max` are optional and clamp nothing: a value outside them is **dropped**, like any
	 * other invalid value, because a silently corrected number is a number nobody chose.
	 *
	 * @param array<string, mixed> $field Declaration.
	 * @param mixed                $value Candidate.
	 * @return float|integer|null Number.
	 */
	private static function sanitize_number( array $field, mixed $value ): float|int|null {
		if ( is_string( $value ) && Tokens::is_token_id( $value ) ) {
			return null;
		}
		if ( ! is_numeric( $value ) ) {
			return null;
		}

		$number = 0 + $value;

		if ( isset( $field['min'] ) && is_numeric( $field['min'] ) && $number < $field['min'] ) {
			return null;
		}
		if ( isset( $field['max'] ) && is_numeric( $field['max'] ) && $number > $field['max'] ) {
			return null;
		}

		return $number;
	}

	/**
	 * A duration: a number followed by `ms` or `s`.
	 *
	 * Same argument as `number`: a transition is not a length, and admitting `ms` into the length
	 * validator would let `padding: 150ms` through everywhere else.
	 *
	 * A bare number is milliseconds, as the Button+ block's own `transition` attribute is (disco
	 * styles-03): a machine writer copying that shape had its whole write refused.
	 *
	 * @param mixed $value Candidate.
	 * @return string|null Duration.
	 */
	private static function sanitize_duration( mixed $value ): ?string {
		if ( ! is_string( $value ) && ! is_numeric( $value ) ) {
			return null;
		}

		$clean = trim( (string) $value );
		if ( 1 === preg_match( '/^\d+(\.\d+)?$/', $clean ) ) {
			return $clean . 'ms';
		}

		return preg_match( '/^\d+(\.\d+)?(ms|s)$/', $clean ) ? $clean : null;
	}

	/**
	 * An angle, for a gradient's direction (F26, stress test 2026-11-18).
	 *
	 * Gradient angles were declared as lengths, and the length validator has no `deg`, so every
	 * angle a designer set was dropped on save, including the shipped default `135deg` read back.
	 * A rotation is not a length either way: admitting `deg` there would let `padding: 45deg` through.
	 *
	 * `deg`, `turn`, `rad` and `grad`, the four CSS angle units. A bare number is degrees, which is
	 * what the slider means and what a machine writer is most likely to send.
	 *
	 * @param mixed $value Candidate.
	 * @return string|null Angle with its unit.
	 */
	private static function sanitize_angle( mixed $value ): ?string {
		if ( is_int( $value ) || is_float( $value ) ) {
			$value = (string) $value;
		}
		if ( ! is_string( $value ) ) {
			return null;
		}

		$clean = trim( $value );
		if ( 1 === preg_match( '/^-?(?:\d+\.?\d*|\.\d+)$/', $clean ) ) {
			return $clean . 'deg';
		}

		return 1 === preg_match( '/^-?(?:\d+\.?\d*|\.\d+)(?:deg|turn|rad|grad)$/', $clean ) ? $clean : null;
	}

	/**
	 * A length: a token reference, or a number with a unit.
	 *
	 * `Value::to_css()` is deliberately *not* the test here, even though it is the style layer's
	 * allow-list. That allow-list exists to stop CSS injection — it refuses `url(evil)` — but it
	 * passes any bare keyword, so `nonsense` sails through it. Correct for its job; useless as a
	 * type check. A settings field that claims to hold a width has to actually hold one, or the hub
	 * shows a control that accepted a value the renderer will ignore, which is Principle 5's failure
	 * mode wearing a validator's clothes.
	 *
	 * `0` is admitted without a unit because it is the one length that does not need one.
	 *
	 * @param mixed $value Candidate.
	 * @return string|null Length.
	 */
	private static function sanitize_length( mixed $value ): ?string {
		if ( is_int( $value ) || is_float( $value ) ) {
			$value = (string) $value;
		}
		if ( ! is_string( $value ) ) {
			return null;
		}

		$value = trim( $value );
		if ( '' === $value ) {
			return null;
		}
		if ( Tokens::is_token_id( $value ) ) {
			return $value;
		}
		if ( '0' === $value ) {
			return '0';
		}

		return 1 === preg_match( '/^-?(?:\d+\.?\d*|\.\d+)(?:px|em|rem|%|vw|vh|svw|svh|dvw|dvh|ch|ex|cm|mm|in|pt|pc)$/', $value )
			? $value
			: null;
	}

	/**
	 * A color: a token reference or a parseable hex, and nothing else.
	 *
	 * @param mixed $value Candidate.
	 * @return string|null Color.
	 */
	private static function sanitize_color( mixed $value ): ?string {
		if ( ! is_string( $value ) || '' === $value ) {
			return null;
		}
		if ( Tokens::is_token_id( $value ) ) {
			return $value;
		}

		/*
		 * Delegated to `Styles\Value`, which is the authority on what a color literal may be, rather
		 * than kept as a second opinion here.
		 *
		 * The second opinion was `parse_hex()`, which knows only opaque 3- and 6-digit hex. So the
		 * settings panel silently dropped every translucent value — `rgba()`, `hsla()`, 8-digit hex
		 * — while the block layer had accepted all three all along, and the panel's own picker runs
		 * with `enableAlpha` on. A slider that promises transparency and a save that discards it is
		 * the failure Principle 5 names.
		 *
		 * Lower-cased only when it is hex; a functional notation is left exactly as written, because
		 * lower-casing one and not the other is a difference nobody would predict.
		 */
		$literal = Value::color( $value );

		return null === $literal || ! str_starts_with( $literal, '#' ) ? $literal : strtolower( $literal );
	}

	/**
	 * An open key => value map, with both sides validated.
	 *
	 * `keys` is a callable predicate or an explicit list; `values` names one of the scalar types.
	 * This is what lets the palette — colors and labels keyed by slug — be an ordinary registered
	 * section instead of a special case the storage layer has to know about.
	 *
	 * @param array<string, mixed> $field Field declaration.
	 * @param mixed                $value Candidate map.
	 * @return array<string, mixed>|null Clean map, or null when there is nothing valid in it.
	 */
	private static function sanitize_map( array $field, mixed $value ): ?array {
		if ( ! is_array( $value ) ) {
			return null;
		}

		$keys    = $field['keys'] ?? null;
		$allowed = static function ( string $key ) use ( $keys ): bool {
			if ( is_callable( $keys ) ) {
				return (bool) $keys( $key );
			}
			if ( is_array( $keys ) ) {
				return in_array( $key, $keys, true );
			}
			return true;
		};

		$type = isset( $field['values'] ) && is_string( $field['values'] ) ? $field['values'] : 'text';

		$out = array();
		foreach ( $value as $key => $item ) {
			if ( ! is_string( $key ) || ! $allowed( $key ) ) {
				continue;
			}
			$clean = self::sanitize_field( array( 'type' => $type ), $item );
			if ( null !== $clean ) {
				$out[ $key ] = $clean;
			}
		}

		// An empty map is a real state — "every override cleared" — and must be distinguishable
		// from "this field was not sent", which is what null means to the caller.
		return $out;
	}

	/**
	 * Register the built-in sections, once.
	 *
	 * Late rather than at file load so the `jumpblocks_register_settings` action fires after blocks
	 * are registered, and so tests can register their own sections before anything reads them.
	 *
	 * @return void
	 */
	private static function boot(): void {
		if ( self::$booted ) {
			return;
		}
		self::$booted = true;

		self::register(
			'palette',
			array(
				'title'       => __( 'Colors', 'jumpblocks' ),
				'description' => __( 'The brand kit. Every color control in every block offers these.', 'jumpblocks' ),
				'priority'    => 10,
				'fields'      => array(
					/*
					 * `keys` is the **list**, not the predicate it used to be.
					 *
					 * A callable validates and cannot enumerate, so the hub had no way to know which
					 * rows to draw and the palette needed a bespoke component that knew what a color
					 * scale was. The list validates identically — `sanitize_map()` already accepts
					 * either — and it can cross to JSON, which is what lets a `map` render generically.
					 */
					'colors' => array(
						'type'       => 'map',
						'label'      => __( 'Colors', 'jumpblocks' ),
						'keys'       => Tokens::stored_color_slugs(),
						'values'     => 'color',
						// Display names live in a sibling field, so one row can carry a swatch and an
						// editable name without either field learning about the other.
						'labelsFrom' => 'labels',
					),
					'labels' => array(
						'type'   => 'map',
						'label'  => __( 'Names', 'jumpblocks' ),
						'keys'   => Tokens::stored_color_slugs(),
						'values' => 'text',
						// Edited in place on the color row above; a second list of the same ten keys
						// would be the same data twice.
						'hidden' => true,
					),
				),
			)
		);

		self::register(
			'typography',
			array(
				'title'         => __( 'Typography', 'jumpblocks' ),
				'description'   => __( 'The type every block starts from. A block can override any of these.', 'jumpblocks' ),
				'priority'      => 15,
				/*
				 * The roles ride the **preset** axis, which is the section's existing word for "the
				 * named variants of this thing". Body and the six heading levels are exactly that,
				 * and reusing the axis means one set of seven field keys stored per role rather than
				 * forty-nine keys spelled out — plus the panel's Type track, the storage shape and
				 * the cascade all arrive already built.
				 *
				 * There is deliberately no All: a value has to belong to a role. What makes this
				 * survivable is that **an unset heading value falls back to Body in CSS** rather than
				 * needing to be set six times — see `Styles\BaseLayer::text_rules()`. That is the
				 * answer to ADR-024's objection, which this section otherwise walks straight into:
				 * six near-identical groups are six chances to drift, unless five of them are empty
				 * in the common case.
				 */
				/*
				 * Outline order — H1 first — and Body seventh, where it sits in a document rather
				 * than where it sits in the cascade.
				 *
				 * It is **Body**, not "P". The tray looks like an element list because six of its
				 * eight entries are elements, but this role is the *base every unset heading falls
				 * back to* (ADR-046), not the styling of `<p>`. Calling it P would say the opposite
				 * of what it does, and the block inspector already calls the same thing "Site body
				 * font".
				 */
				'defaultPreset' => 'body',
				'scopes'        => array(
					'presets' => array(
						'h1'   => __( 'H1', 'jumpblocks' ),
						'h2'   => __( 'H2', 'jumpblocks' ),
						'h3'   => __( 'H3', 'jumpblocks' ),
						'h4'   => __( 'H4', 'jumpblocks' ),
						'h5'   => __( 'H5', 'jumpblocks' ),
						'h6'   => __( 'H6', 'jumpblocks' ),
						'body' => __( 'Body', 'jumpblocks' ),
						'mono' => __( 'Mono', 'jumpblocks' ),
					),
				),
				'groups'        => array(
					/*
					 * `%s` is the selected role. One group, retitled by the tray, so the heading
					 * under it always says which of the eight you are editing — "H2 Settings",
					 * "Body Settings" — rather than a static word that is true of all of them.
					 */
					'type'      => array(
						/* translators: %s: the selected type role, e.g. "H2" or "Body". */
						'label' => __( '%s Settings', 'jumpblocks' ),
						'scope' => array( 'preset' ),
					),
					// Site-wide, not per role: the scale tool and the line-wrap switches.
					'scale'     => array(
						'label' => __( 'Scale and line wrapping', 'jumpblocks' ),
					),
					// Highlight+'s one site style (Michael, 2026-11-20): not one per role.
					'highlight' => array(
						'label' => __( 'Highlight', 'jumpblocks' ),
					),
				),
				'fields'        => array(
					'fontFamily'             => array(
						'type'    => 'font',
						'control' => 'font',
						'group'   => 'type',
						'label'   => __( 'Font', 'jumpblocks' ),
					),
					'fontSize'               => array(
						'control' => 'fontSize',
						'type'    => 'length',
						'group'   => 'type',
						'label'   => __( 'Size', 'jumpblocks' ),
					),
					'fontWeight'             => array(
						'control' => 'fontWeight',
						'type'    => 'enum',
						'group'   => 'type',
						'label'   => __( 'Weight', 'jumpblocks' ),
						'options' => array( '300', '400', '500', '600', '650', '700', '800' ),
					),
					'lineHeight'             => array(
						'control' => 'lineHeight',
						'type'    => 'number',
						'group'   => 'type',
						'label'   => __( 'Line height', 'jumpblocks' ),
					),
					'letterSpacing'          => array(
						'control' => 'letterSpacing',
						'type'    => 'length',
						'group'   => 'type',
						'label'   => __( 'Letter spacing', 'jumpblocks' ),
					),
					/*
					 * Italic, which the Buttons section and the Text block both have and this one did not.
					 * A design naming an italic H3 had to set it on every H3 by hand — the exact per-block
					 * override this section exists to remove.
					 *
					 * No `scope` of its own: the `type` group already declares `preset`, like its six
					 * siblings.
					 */
					'fontStyle'              => array(
						'type'    => 'enum',
						'control' => 'segmented',
						'group'   => 'type',
						'label'   => __( 'Italic', 'jumpblocks' ),
						'options' => array( 'normal', 'italic' ),
					),
					'textTransform'          => array(
						'type'    => 'enum',
						'control' => 'segmented',
						'group'   => 'type',
						'label'   => __( 'Letter case', 'jumpblocks' ),
						'options' => array( 'none', 'uppercase', 'lowercase', 'capitalize' ),
					),
					'textColor'              => array(
						'type'  => 'color',
						'group' => 'type',
						'label' => __( 'Color', 'jumpblocks' ),
					),
					// The space under a block of this role (STYLES-PAGE-SPEC §4.3, all settings).
					'spaceAfter'             => array(
						'type'  => 'length',
						'group' => 'type',
						'label' => __( 'Space after', 'jumpblocks' ),
					),

					/*
					 * The heading scale (ADR-109): an optional tool. Picking a ratio or a body size
					 * writes sizes into the roles above; until someone does, today's sizes stand and
					 * nothing on an existing site moves. The ratio and base are kept so the tool can
					 * show what it last wrote.
					 */
					'scaleRatio'             => array(
						'type'  => 'number',
						'group' => 'scale',
						'label' => __( 'Heading scale', 'jumpblocks' ),
					),
					'scaleBase'              => array(
						'type'  => 'number',
						'group' => 'scale',
						'label' => __( 'Body size', 'jumpblocks' ),
					),
					'scaleShrink'            => array(
						'type'    => 'boolean',
						'group'   => 'scale',
						'label'   => __( 'Shrink headings on small screens', 'jumpblocks' ),
						'default' => true,
					),
					// `text-wrap: balance` on headings and `pretty` on paragraphs: off until someone turns them on.
					'balanceHeadings'        => array(
						'type'  => 'boolean',
						'group' => 'scale',
						'label' => __( 'Balance heading lines', 'jumpblocks' ),
					),
					'prettyParagraphs'       => array(
						'type'  => 'boolean',
						'group' => 'scale',
						'label' => __( 'No lonely last words', 'jumpblocks' ),
					),
					/*
					 * What a highlight looks like when it sets none of these itself (2026-11-20). Emitted as
					 * `--jb--highlight-*`, read by Text's `.jb-highlight` after the block's own value.
					 */
					'highlightColor'         => array(
						'type'  => 'color',
						'group' => 'highlight',
						'label' => __( 'Text color', 'jumpblocks' ),
					),
					'highlightBackground'    => array(
						'type'  => 'color',
						'group' => 'highlight',
						'label' => __( 'Background', 'jumpblocks' ),
					),
					'highlightFontWeight'    => array(
						'type'    => 'enum',
						'control' => 'fontWeight',
						'group'   => 'highlight',
						'label'   => __( 'Weight', 'jumpblocks' ),
						'options' => array( '300', '400', '500', '600', '650', '700', '800' ),
					),
					'highlightTextTransform' => array(
						'type'    => 'enum',
						'control' => 'segmented',
						'group'   => 'highlight',
						'label'   => __( 'Letter case', 'jumpblocks' ),
						'options' => array( 'none', 'uppercase', 'lowercase', 'capitalize' ),
					),
				),
			)
		);

		self::register(
			'widths',
			array(
				'title'       => __( 'Widths', 'jumpblocks' ),
				'description' => __( 'Reading, Layout, Wide and Full: the widths Rows and text are set to (ADR-123).', 'jumpblocks' ),
				'priority'    => 20,
				'fields'      => array(
					'content'     => array(
						'type'    => 'length',
						'label'   => __( 'Reading width', 'jumpblocks' ),
						'help'    => __( 'A comfortable line length, for a Text set to Reading.', 'jumpblocks' ),
						'default' => '42rem',
					),
					'wide'        => array(
						'type'    => 'length',
						'label'   => __( 'Wide width', 'jumpblocks' ),
						'help'    => __( 'For a Row set to wide.', 'jumpblocks' ),
						'default' => '80rem',
					),
					// Between Text and Wide (UI-RULES-widths §1): a Row option of its own.
					'medium'      => array(
						'type'    => 'length',
						'label'   => __( 'Layout width', 'jumpblocks' ),
						'help'    => __( 'The box every Row\'s columns sit in, whatever the Row\'s width.', 'jumpblocks' ),
						'default' => '64rem',
					),
					// What a Row on Default is (ADR-123). Unset: Layout.
					'rowDefault'  => array(
						'type'    => 'enum',
						'label'   => __( 'Row default', 'jumpblocks' ),
						'options' => array( 'medium', 'wide', 'full' ),
						'labels'  => array(
							'medium' => __( 'Layout', 'jumpblocks' ),
							'wide'   => __( 'Wide', 'jumpblocks' ),
							'full'   => __( 'Full', 'jumpblocks' ),
						),
					),
					// The space at the sides of the page. Unset, Rows keep their own 30px.
					'sidePadding' => array(
						'type'  => 'length',
						'label' => __( 'Side padding', 'jumpblocks' ),
					),
				),
			)
		);

		self::register(
			'buttons',
			array(
				'title'       => __( 'Buttons', 'jumpblocks' ),
				'description' => __( 'What every button starts from. A button that sets nothing follows these.', 'jumpblocks' ),
				'priority'    => 40,
				/*
				 * Two scopes, and they are storage rather than presentation (ADR-024).
				 *
				 * A preset is what the *site* means by "Primary"; a button marked Primary follows it
				 * rather than carrying a copy. States are the same three the block's own envelope
				 * uses, so a hover value set here and a hover value set on a block are the same idea
				 * at two scales.
				 */
				'scopes'      => array(
					'presets' => array(
						'primary'   => __( 'Primary', 'jumpblocks' ),
						'secondary' => __( 'Secondary', 'jumpblocks' ),
						'outline'   => __( 'Outline', 'jumpblocks' ),
						// An outline in the light color, for dark panels (disco-adv site-11, client review 12).
						'ghost'     => __( 'Ghost', 'jumpblocks' ),
						// Link stays last in every list of presets (Michael, disco feedback JB-12).
						'link'      => __( 'Link', 'jumpblocks' ),
					),
					'states'  => array(
						'default' => __( 'Initial', 'jumpblocks' ),
						'hover'   => __( 'Hover', 'jumpblocks' ),
						'focus'   => __( 'Focus', 'jumpblocks' ),
					),
				),
				/*
				 * Only color and border vary by preset. A design system's variants differ in fill
				 * and edge and agree on everything else, and offering per-preset padding invites
				 * four sets of padding nobody wants to keep in step (ADR-024).
				 */
				/*
				 * **Group order mirrors the block inspector's section order, exactly** (ADR-027).
				 *
				 * The two surfaces are one design system at two scales, so a designer who learns the
				 * button panel on a page should find the same things in the same order on the screen
				 * that sets the defaults. Order here is the hub's half of that contract; the other
				 * half is `buttonPanels()`, and a spec walks both and fails when they diverge.
				 */
				'groups'      => array(
					/*
					 * Colors, border and shadow are **one group**. They were three, and the split was
					 * an implementation detail wearing a heading: a designer changing how a button
					 * looks at rest changes its fill, its edge and its lift together, and three
					 * collapsed headers made that one decision into three errands.
					 *
					 * `showAt` keeps it off the Focus view. At Focus the only thing worth editing is
					 * the ring; offering a background color there invites the reading that it applies
					 * to the focused state alone, which is not how any of this is stored.
					 */
					'color'      => array(
						'label'  => __( 'Colors & Border', 'jumpblocks' ),
						'scope'  => array( 'preset', 'state' ),
						'shared' => true,
						'showAt' => array( 'state' => array( 'default', 'hover' ) ),
					),
					'focus'      => array(
						'label'  => __( 'Focus ring', 'jumpblocks' ),
						'scope'  => array( 'preset', 'state' ),
						'shared' => true,
						// The ring *is* the focus state, so it is the only thing Focus shows.
						'showAt' => array( 'state' => 'focus' ),
					),
					/*
					 * How long a state change takes and how it accelerates. Both describe the
					 * *transition between* states rather than a state, so they are set once, at
					 * Normal — a per-hover duration would be asking how fast the hover hovers.
					 */
					'motion'     => array(
						'label'  => __( 'Motion', 'jumpblocks' ),
						'scope'  => array( 'preset', 'state' ),
						'shared' => true,
						'showAt' => array( 'state' => 'default' ),
					),
					'typography' => array(
						'label'  => __( 'Typography', 'jumpblocks' ),
						'scope'  => array( 'preset', 'state' ),
						'shared' => true,
						'showAt' => array( 'state' => 'default' ),
					),
					/*
					 * Not in the audit that produced this shape, and kept anyway: five working
					 * settings should not be deleted on an omission. Filed with Typography, since an
					 * icon is part of what the button *is* rather than something it does on hover.
					 */
					'icon'       => array(
						'label'  => __( 'Icon', 'jumpblocks' ),
						'scope'  => array( 'preset', 'state' ),
						'shared' => true,
						'showAt' => array( 'state' => 'default' ),
					),
					// Renamed from "Spacing", which promised a margin it never offered.
					'padding'    => array(
						'label'  => __( 'Padding', 'jumpblocks' ),
						'scope'  => array( 'preset', 'state' ),
						'shared' => true,
						'showAt' => array( 'state' => array( 'default', 'hover' ) ),
					),
				),
				'fields'      => array(
					/*
					 * `hoverBackground` and `hoverTextColor` are gone: they are the `hover` state of
					 * these two. Two fields describing one value at two states was the shape the
					 * state axis exists to replace.
					 */
					'backgroundType'       => array(
						/*
						 * A gate, not a value — it decides *which* layer paints the button, and CSS
						 * cannot rewrite an attribute. So this is a **default** the block resolves
						 * when its own attribute is unset, in `render.php` and in the editor alike,
						 * rather than a custom property nothing could act on.
						 */
						'css'     => false,
						// Preset, never state. Its group carries both axes, but a gate cannot change
						// on hover — that is the whole reason it is a gate rather than a value, and
						// offering a per-state one would be a control that silently does nothing.
						'scope'   => array( 'preset' ),
						'type'    => 'enum',
						'group'   => 'color',
						'label'   => __( 'Background', 'jumpblocks' ),
						'options' => array( 'solid', 'gradient', 'none' ),
						// Declared, so the segmented control shows Solid *selected* rather than
						// offering a fourth "Default" segment for the state Solid already is — and
						// so a row that depends on it can read an effective value on a fresh site.
						'default' => 'solid',
					),

					'backgroundColor'      => array(
						// A solid fill only. On a gradient the stops below say everything, and on
						// None there is nothing to color — the inspector hides it in both cases
						// rather than leaving a swatch that paints nothing.
						'requires' => array( 'backgroundType' => 'solid' ),
						'type'     => 'color',
						'group'    => 'color',
						'label'    => __( 'Background color', 'jumpblocks' ),
						'presets'  => array(
							'primary'   => 'color.primary',
							'secondary' => 'color.secondary',
						),
					),

					'gradientType'         => array(
						/*
						 * A gate, like `backgroundType`: linear and radial are different CSS
						 * functions, so the block picks a rule by attribute rather than reading a
						 * property. Resolved as a default in `render.php` and the editor.
						 */
						'css'      => false,
						'requires' => array( 'backgroundType' => 'gradient' ),
						'scope'    => array( 'preset' ),
						'type'     => 'enum',
						'group'    => 'color',
						'label'    => __( 'Gradient type', 'jumpblocks' ),
						'options'  => array( 'linear', 'radial' ),
						'default'  => 'linear',
					),

					'gradientFrom'         => array(
						'requires' => array( 'backgroundType' => 'gradient' ),
						'type'     => 'color',
						'group'    => 'color',
						'label'    => __( 'Gradient from', 'jumpblocks' ),
					),

					'gradientTo'           => array(
						'requires' => array( 'backgroundType' => 'gradient' ),
						'type'     => 'color',
						'group'    => 'color',
						'label'    => __( 'Gradient to', 'jumpblocks' ),
					),

					/*
					 * Where each stop sits, as a percentage (ADR-026 §4 addendum, 2026-11-23). Set by
					 * dragging a handle on the gradient bar, so they have no rows of their own: the
					 * bar is their control, and a percent box beside it would say the same thing twice.
					 */
					'gradientFromPosition' => array(
						'requires' => array( 'backgroundType' => 'gradient' ),
						'type'     => 'length',
						'group'    => 'color',
						'label'    => __( 'Gradient from position', 'jumpblocks' ),
						'hidden'   => true,
					),

					'gradientToPosition'   => array(
						'requires' => array( 'backgroundType' => 'gradient' ),
						'type'     => 'length',
						'group'    => 'color',
						'label'    => __( 'Gradient to position', 'jumpblocks' ),
						'hidden'   => true,
					),

					'gradientAngle'        => array(
						// Degrees on a dial, not a length in pixels. As a `length` it offered px,
						// rem, em, %, vw and vh — none of which is a rotation — so typing 45 gave
						// `45px`, which means nothing inside `linear-gradient()`.
						'control'  => 'range',
						'range'    => array(
							'unit'  => 'deg',
							'min'   => 0,
							'max'   => 360,
							'tools' => true,
						),
						'requires' => array(
							'backgroundType' => 'gradient',
							// A radial gradient has no angle, so the control goes rather than
							// sitting there inert, and returns with one click on Linear.
							'gradientType'   => array( 'linear' ),
						),
						'type'     => 'angle',
						'group'    => 'color',
						'label'    => __( 'Angle', 'jumpblocks' ),
					),

					'textColor'            => array(
						'type'    => 'color',
						'group'   => 'color',
						'label'   => __( 'Text color', 'jumpblocks' ),
						'presets' => array(
							'primary'   => 'color.base',
							'secondary' => 'color.base',
							'outline'   => 'color.primary',
							'link'      => 'color.primary',
							'ghost'     => 'color.base',
						),
					),

					/*
					 * The design-system subset of the block's gradient (ADR-026 §4): type, the From and
					 * To stops with their positions, and the angle. The middle stop stays per-block.
					 * Positions were per-block too until Michael asked for them here (2026-11-23):
					 * the Styles bar drew handles that could not move.
					 *
					 * The stops carry state so a gradient can shift on hover. The *type* is a gate on
					 * the block rather than a value, because CSS cannot rewrite an attribute.
					 */

					'borderWidth'          => array(
						'composite' => 'border',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Width', 'jumpblocks' ),
						'presets'   => array( 'outline' => '1px', 'ghost' => '1px' ),
					),

					'borderStyle'          => array(
						'composite' => 'border',
						'type'      => 'enum',
						'group'     => 'color',
						'label'     => __( 'Style', 'jumpblocks' ),
						'options'   => array( 'none', 'solid', 'dashed', 'dotted', 'double' ),
						'presets'   => array( 'outline' => 'solid', 'ghost' => 'solid' ),
					),

					'borderColor'          => array(
						'composite' => 'border',
						'type'      => 'color',
						'group'     => 'color',
						'label'     => __( 'Color', 'jumpblocks' ),
						'presets'   => array( 'outline' => 'color.primary', 'ghost' => 'color.base' ),
					),
					/*
					 * Four corners rather than one value (ADR-026 §5). A single rounded corner and a
					 * pill-on-one-end are real design-system decisions, and the linked control still
					 * writes all four at once for the common case.
					 *
					 * Per preset, never per state — a button that changes shape on hover is the
					 * jarring effect the block already refuses to offer. See `axes_for()`.
					 */

					'radiusStartStart'     => array(
						'composite' => 'radius',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Radius top left', 'jumpblocks' ),
						'presets'   => array(
							'primary'   => 'radius.medium',
							'secondary' => 'radius.medium',
							'outline'   => 'radius.medium',
							'ghost'     => 'radius.medium',
						),
					),

					'radiusStartEnd'       => array(
						'composite' => 'radius',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Radius top right', 'jumpblocks' ),
						'presets'   => array(
							'primary'   => 'radius.medium',
							'secondary' => 'radius.medium',
							'outline'   => 'radius.medium',
							'ghost'     => 'radius.medium',
						),
					),

					'radiusEndStart'       => array(
						'composite' => 'radius',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Radius bottom left', 'jumpblocks' ),
						'presets'   => array(
							'primary'   => 'radius.medium',
							'secondary' => 'radius.medium',
							'outline'   => 'radius.medium',
							'ghost'     => 'radius.medium',
						),
					),

					'radiusEndEnd'         => array(
						'composite' => 'radius',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Radius bottom right', 'jumpblocks' ),
						'presets'   => array(
							'primary'   => 'radius.medium',
							'secondary' => 'radius.medium',
							'outline'   => 'radius.medium',
							'ghost'     => 'radius.medium',
						),
					),

					'shadowX'              => array(
						'composite' => 'shadow',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Offset X', 'jumpblocks' ),
					),

					'shadowY'              => array(
						'composite' => 'shadow',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Offset Y', 'jumpblocks' ),
					),

					'shadowBlur'           => array(
						'composite' => 'shadow',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Blur', 'jumpblocks' ),
					),

					'shadowSpread'         => array(
						'composite' => 'shadow',
						'type'      => 'length',
						'group'     => 'color',
						'label'     => __( 'Spread', 'jumpblocks' ),
					),

					'shadowColor'          => array(
						'inline' => true,
						'type'   => 'color',
						'group'  => 'color',
						'label'  => __( 'Color', 'jumpblocks' ),
					),

					/*
					 * The focus ring — preset-scoped, never state-scoped (ADR-026 §1).
					 *
					 * Every other state-scoped field answers "what does this look like *at* focus".
					 * The ring has no such question: it **is** the focus state. A state axis here
					 * would offer "focus ring at hover", which means nothing, and would turn four
					 * fields into twelve to express one idea.
					 *
					 * It keeps the preset axis because an Outline button legitimately needs a
					 * different ring color from a filled Primary.
					 */

					'outlineColor'         => array(
						'inline'  => true,
						'type'    => 'color',
						'group'   => 'focus',
						'label'   => __( 'Ring color', 'jumpblocks' ),
						// Two screens set the ring (disco styles-09): say which one wins, the way the CSS does.
						'help'    => __( 'Set for one button type, the ring beats Styles › Focus. Set for all types, it applies only until Styles › Focus sets the ring.', 'jumpblocks' ),
						/*
						 * `color.contrast`, matching what `style.css` has always actually drawn.
						 *
						 * This said `color.primary` and never reached CSS, because the focus group
						 * was preset-scoped and nothing filled the shared level — so the panel's
						 * placeholder named one color and the page drew another. Making the group
						 * shared surfaced the disagreement by letting the registry's value win.
						 *
						 * Contrast is the right one of the two: the ring draws *outside* the button
						 * against the page, and `color.contrast` is the only token whose schema
						 * requires it to pass AA against `color.base` (ADR-026 §1).
						 */
						'default' => 'color.contrast',
					),

					'outlineWidth'         => array(
						'type'    => 'length',
						'group'   => 'focus',
						'label'   => __( 'Ring thickness', 'jumpblocks' ),
						'default' => '2px',
					),

					'outlineOffset'        => array(
						'type'    => 'length',
						'group'   => 'focus',
						'label'   => __( 'Ring gap', 'jumpblocks' ),
						'default' => '2px',
					),

					'outlineStyle'         => array(
						'type'    => 'enum',
						'group'   => 'focus',
						'label'   => __( 'Ring style', 'jumpblocks' ),
						'options' => array( 'solid', 'dashed', 'dotted', 'double' ),
					),

					/*
					 * Named for what they do rather than for the CSS they emit. "Transition" and
					 * "Easing" are the property names; Speed and Curve are the question a designer
					 * is actually asking, and the group stopped needing a glossary when they changed.
					 */
					'transition'           => array(
						'type'  => 'duration',
						'group' => 'motion',
						'label' => __( 'Speed', 'jumpblocks' ),
						'help'  => __( 'How long hover and focus take. Ignored for anyone who has asked for reduced motion.', 'jumpblocks' ),
					),

					'easing'               => array(
						'type'    => 'enum',
						'group'   => 'motion',
						'label'   => __( 'Curve', 'jumpblocks' ),
						'help'    => __( 'How the change accelerates between Normal and Hover.', 'jumpblocks' ),
						'options' => array( 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear' ),
					),

					/*
					 * Lift and scale, which the Button+ block has always had and this section never did —
					 * so a hover gesture every button shares had to be set on every button, one at a time.
					 *
					 * The stylesheet was already waiting for them:
					 * `translateY( var( --jb-button-translate-y, var( --jb--button-translate-y, 0 ) ) )`
					 * reads a site-level property that nothing ever emitted. The CSS was written for a
					 * setting that was never added.
					 */
					'translateY'           => array(
						'type'  => 'length',
						'group' => 'motion',
						'label' => __( 'Lift', 'jumpblocks' ),
						'help'  => __( 'How far the button rises on hover. Stored as a negative translate (up).', 'jumpblocks' ),
						'scope' => array( 'preset', 'state' ),
					),

					'scale'                => array(
						'type'  => 'number',
						'group' => 'motion',
						'label' => __( 'Scale', 'jumpblocks' ),
						'help'  => __( '1 is unchanged. 1.02 is a nudge; much more reads as a bounce.', 'jumpblocks' ),
						'scope' => array( 'preset', 'state' ),
					),

					/*
					 * Shadow. Names identical to Image+, character for character (ADR-026 §2) —
					 * a second spelling of one concept is how a schema starts needing a translation
					 * table, and this schema is a public API.
					 */

					/*
					 * A font **picker**, like the Typography section's — not a text field.
					 *
					 * It was `type: text` with a hand-typed stack, and that could never work in either
					 * direction: a slug emitted `font-family: bricolage-grotesque`, which is not a
					 * stack, and a real stack was refused by `Styles\Value`, whose allow-list has no
					 * shape for quotes and commas. So this setting stored fine, showed fine, and
					 * changed nothing on any button — the failure Principle 5 exists to forbid.
					 *
					 * Now it stores a slug and `BaseLayer::design_value()` resolves it through the
					 * font library, which is what the Typography section had been doing all along.
					 */
					'fontFamily'           => array(
						'control' => 'font',
						'type'    => 'font',
						'group'   => 'typography',
						'label'   => __( 'Font family', 'jumpblocks' ),
					),

					'fontSize'             => array(
						'control' => 'fontSize',
						'type'    => 'length',
						'group'   => 'typography',
						'label'   => __( 'Font size', 'jumpblocks' ),
						'default' => 'font-size.small',
					),

					'fontWeight'           => array(
						'control' => 'fontWeight',
						'type'    => 'enum',
						'group'   => 'typography',
						'label'   => __( 'Font weight', 'jumpblocks' ),
						'options' => array( '300', '400', '500', '600', '700', '800' ),
					),

					'lineHeight'           => array(
						'control' => 'lineHeight',
						'half'    => true,
						'type'    => 'number',
						'group'   => 'typography',
						'label'   => __( 'Line height', 'jumpblocks' ),
						'min'     => 0.5,
						'max'     => 4,
					),

					'letterSpacing'        => array(
						'control' => 'letterSpacing',
						'half'    => true,
						'type'    => 'length',
						'group'   => 'typography',
						'label'   => __( 'Letter spacing', 'jumpblocks' ),
					),

					'textTransform'        => array(
						'control' => 'segmented',
						'type'    => 'enum',
						'group'   => 'typography',
						'label'   => __( 'Letter case', 'jumpblocks' ),
						'options' => array( 'none', 'uppercase', 'lowercase', 'capitalize' ),
					),

					'fontStyle'            => array(
						'control' => 'segmented',
						'type'    => 'enum',
						'group'   => 'typography',
						'label'   => __( 'Style', 'jumpblocks' ),
						'options' => array( 'normal', 'italic' ),
					),

					'textDecoration'       => array(
						'control' => 'segmented',
						'type'    => 'enum',
						'group'   => 'typography',
						'label'   => __( 'Decoration', 'jumpblocks' ),
						'options' => array( 'none', 'underline', 'line-through' ),
					),

					/*
					 * One value, two declarations. `style.css` reads `--jb--button-align` into both
					 * `align-self` (where an auto-width button sits in its column) and `text-align`
					 * (where the label sits inside a full or fixed-width one), each with its own
					 * fallback. A site that wants every button's label left-aligned says so once.
					 */
					'alignment'            => array(
						'type'    => 'enum',
						'group'   => 'typography',
						'label'   => __( 'Alignment', 'jumpblocks' ),
						'help'    => __(
							'Where the label sits in a full or fixed-width button, and where an auto-width button sits in its column.',
							'jumpblocks'
						),
						'options' => array( 'start', 'center', 'end' ),
					),

					/*
					 * Four sides rather than two pairs (ADR-026 §5). Asymmetric button padding is a
					 * thing design systems specify — an icon button that is tighter on the icon side,
					 * a link-style button with no inline padding at all — and the pair could not say
					 * it. Renamed from `paddingBlock`/`paddingInline`, which is why the settings
					 * document is at version 2.
					 */

					'iconName'             => array(
						// In the row header beside its label, not on a line of its own. The picker's
						// whole resting state is one small button, so a full row leaves a band of
						// empty space between the label and the next setting — and the block has
						// always drawn it inline.
						'inline'  => true,
						'control' => 'icon',
						'css'     => false,
						'type'    => 'text',
						'group'   => 'icon',
						// Per preset, never per state. The group is state-scoped for the icon's
						// color, but which icon a button shows is markup, and render reads one name:
						// a `{ default: … }` envelope here reached `Icons::render()` as an array and
						// drew nothing (client site, 2026-11-14). A stored envelope is unwrapped on read.
						'scope'   => array( 'preset' ),
						'label'   => __( 'Default icon', 'jumpblocks' ),
						'help'    => __( 'The icon a new button starts with. Any button can change or clear it.', 'jumpblocks' ),
					),

					'iconSize'             => array(
						// A slider with a unit selector and the type/slider toggle, as the block
						// draws it. The slider is faster for "a bit bigger"; the number is the only
						// way to hit the value a comp specifies, so both are reachable.
						'control' => 'range',
						'range'   => array(
							'group' => 'sizing',
							'tools' => true,
						),
						'type'    => 'length',
						'group'   => 'icon',
						'label'   => __( 'Size', 'jumpblocks' ),
						'help'    => __( 'Left unset, an icon matches the button’s text size.', 'jumpblocks' ),
					),

					'iconPosition'         => array(
						'css'     => false,
						'scope'   => array( 'preset' ),
						'type'    => 'enum',
						'group'   => 'icon',
						'label'   => __( 'Position', 'jumpblocks' ),
						// `top`: icon above the label, for phone action bars (disco-adv button-01, client review JB-3).
						'options' => array( 'before', 'after', 'top' ),
						// Short words keep the hub's row a track like the block's (a label over 9 letters makes it a dropdown).
						'labels'  => array(
							'before' => __( 'Before', 'jumpblocks' ),
							'after'  => __( 'After', 'jumpblocks' ),
							'top'    => __( 'Above', 'jumpblocks' ),
						),
					),

					'iconColor'            => array(
						'type'  => 'color',
						'group' => 'icon',
						'label' => __( 'Color', 'jumpblocks' ),
						'help'  => __( 'Left unset, an icon takes the button’s text color.', 'jumpblocks' ),
					),

					/*
					 * Not CSS, and marked so. These reach the *editor* through `jumpBlocksDesign`
					 * and decide what a newly inserted button starts with — there is no declaration
					 * to emit, and a custom property nothing reads is a lie the parity gate rightly
					 * refuses to let pass.
					 */

					'iconGap'              => array(
						// A plain slider — no unit selector and no toggle, matching the block. A gap
						// is a small number of pixels and nobody reaches for `vh` to express it.
						'control' => 'range',
						'range'   => array(
							'min' => 0,
							'max' => 48,
						),
						'type'    => 'length',
						'group'   => 'icon',
						'label'   => __( 'Gap', 'jumpblocks' ),
					),

					'paddingBlockStart'    => array(
						'composite' => 'padding',
						'type'      => 'length',
						'group'     => 'padding',
						'label'     => __( 'Padding top', 'jumpblocks' ),
						'default'   => 'spacing.xxs',
					),

					'paddingBlockEnd'      => array(
						'composite' => 'padding',
						'type'      => 'length',
						'group'     => 'padding',
						'label'     => __( 'Padding bottom', 'jumpblocks' ),
						'default'   => 'spacing.xxs',
					),

					'paddingInlineStart'   => array(
						'composite' => 'padding',
						'type'      => 'length',
						'group'     => 'padding',
						'label'     => __( 'Padding left', 'jumpblocks' ),
						'default'   => 'spacing.s',
					),

					'paddingInlineEnd'     => array(
						'composite' => 'padding',
						'type'      => 'length',
						'group'     => 'padding',
						'label'     => __( 'Padding right', 'jumpblocks' ),
						'default'   => 'spacing.s',
					),

				),
			)
		);

		self::register(
			'links',
			array(
				'title'       => __( 'Links', 'jumpblocks' ),
				'description' => __( 'The default for every link on the site. A block can override any of these.', 'jumpblocks' ),
				'priority'    => 30,
				'fields'      => array(
					'color'      => array(
						'type'  => 'color',
						'label' => __( 'Link', 'jumpblocks' ),
					),
					'hoverColor' => array(
						'type'  => 'color',
						'label' => __( 'Link hover', 'jumpblocks' ),
					),
					'style'      => array(
						'type'    => 'enum',
						'label'   => __( 'Underline', 'jumpblocks' ),
						// Always · On hover · Never (ADR-109 added On hover).
						'options' => array( 'underline', 'hover', 'none' ),
						'labels'  => array(
							'underline' => __( 'Always', 'jumpblocks' ),
							'hover'     => __( 'On hover', 'jumpblocks' ),
							'none'      => __( 'Never', 'jumpblocks' ),
						),
					),
					// Underline thickness and distance from the text (all settings, ADR-109).
					'thickness'  => array(
						'type'  => 'length',
						'label' => __( 'Underline thickness', 'jumpblocks' ),
					),
					'offset'     => array(
						'type'  => 'length',
						'label' => __( 'Underline distance', 'jumpblocks' ),
					),
				),
			)
		);

		/*
		 * Motion. ADR-057.
		 *
		 * Two groups, because a site has two kinds of movement and they are not the same mechanism.
		 * A **transition** is CSS `transition`: it runs when a state changes, runs every time, and
		 * runs both ways. A **scroll animation** is CSS `animation`: it plays once as the element
		 * enters the viewport. They share a vocabulary — a duration and a curve — which is why they
		 * belong on one screen, and they are kept apart on it because setting one never means the
		 * other.
		 *
		 * Free declares the transition half. JumpBlocks Pro adds the scroll animation group to this
		 * same section, through `jumpblocks_register_settings` (ADR-091), so it stays one screen.
		 *
		 * Priority 35 puts it between Links and Buttons, which is also where it sits conceptually:
		 * after the small site-wide defaults, before the section that overrides them for one block.
		 *
		 * **There is no "default animation" field, and its absence is the design.** Offering one
		 * would mean every block on the site animated because of a value set on a screen where no
		 * block is visible — output changing invisibly, which is exactly what Principle 5 forbids.
		 * Choosing *that a block animates* stays on the block; this decides how it feels when it
		 * does.
		 */
		self::register(
			'motion',
			array(
				'title'       => __( 'Motion', 'jumpblocks' ),
				'description' => __( 'How this site moves. Any block can override any of it.', 'jumpblocks' ),
				'priority'    => 35,
				'groups'      => array(
					'transition' => array(
						'label' => __( 'Transitions', 'jumpblocks' ),
					),
				),
				'fields'      => array(
					'transitionDuration' => array(
						'type'  => 'duration',
						'group' => 'transition',
						'label' => __( 'Speed', 'jumpblocks' ),
						'help'  => __( 'How long a hover or focus change takes. Skipped entirely for anyone who has asked for reduced motion.', 'jumpblocks' ),
					),
					'transitionEasing'   => array(
						'type'    => 'enum',
						'group'   => 'transition',
						'label'   => __( 'Curve', 'jumpblocks' ),
						'help'    => __( 'How the change accelerates.', 'jumpblocks' ),
						// `spring` (ADR-109) overshoots a little and settles; emitted as a cubic-bezier.
						'options' => array( 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear', 'spring' ),
					),
				),
			)
		);

		/**
		 * Register global settings sections.
		 *
		 * The extension point of ADR-022: a block declares the globals it needs and the hub renders
		 * them. Public and documented from the first use rather than extracted from our own code
		 * later, per Principle 3.
		 */
		// Gradients, Spacing, Shape, Content and Focus (ADR-109).
		StylesSections::register();

		do_action( 'jumpblocks_register_settings' );
	}

	/**
	 * Drop every registration. Tests only.
	 *
	 * @return void
	 */
	public static function reset(): void {
		self::$sections = array();
		self::$booted   = false;
	}
}
