/**
 * One canvas per section — **context, not composition.**
 *
 * A single artboard showing everything works at four sections and breaks at twelve: every new
 * section would need a slot, and you would mostly be looking at things you are not editing.
 *
 * The rule each canvas obeys: *what is the least I can draw and still let someone judge this?*
 * Colors need nothing — the swatch is the subject. A link color is a contrast decision and is
 * meaningless without body text. A width is only visible as a constraint on something.
 *
 * Two guardrails, or every canvas drifts back into a composition:
 *
 * 1. **Context is never editable and never another section's job.** The paragraph behind the Links
 *    preview uses the *theme's* type. If a Typography section is registered later, that section owns
 *    the type sample and Links still just borrows text to sit in.
 * 2. **A section with no sensible preview is a legitimate state** — a plain canvas naming what
 *    changes, rather than a fabricated sample or an unexplained blank.
 *
 * Each entry takes the section's **pending** values, so the canvas shows the edit in front of you
 * rather than the last saved state.
 */

import { createBlock } from '@wordpress/blocks';

import { EXTRA_COLORS, toCss } from '@jumpblocks/controls';
import { __ } from '@wordpress/i18n';

import { nameFor } from './easy/helpers.js';

/**
 * Effective values for a section: what is set, else what the field declares.
 *
 * Not the stored values alone. An unset field is `null` so the *control* reads unset, but a preview
 * built from nulls would show a button with no padding and no radius, which is not what anyone gets.
 *
 * @param {Object} section Section declaration.
 * @param {Object} values  Pending values.
 * @return {Object} Effective values.
 */
export function effective( section, values ) {
	const out = { presets: {} };
	const fields = section.fields ?? [];
	const axesOf = ( field ) => field.scope ?? section.groups?.[ field.group ]?.scope ?? [];
	// A button's shipped corner, as `BaseLayer::preset_default_rules()` prints it (ADR-142).
	const shippedAt = ( field, preset ) => {
		const shipped = field.presets?.[ preset ];
		const corner = { radiusStartStart: 'ss', radiusStartEnd: 'se', radiusEndStart: 'es', radiusEndEnd: 'ee' }[ field.key ];
		return corner && shipped ? `var(--jb--button-theme-radius-${ corner },${ toCss( shipped ) })` : shipped;
	};

	/*
	 * The all-types level.
	 *
	 * A **shared** field lives here as well as under each type — `sanitize()` and `resolve()` make
	 * the same exception in PHP, and the canvas has to make it too or a value set at Type: All has
	 * nowhere to be read from. That is the whole of why typography, icon, padding and motion stopped
	 * showing in the canvas the moment the audit made every field type-scoped: they were stored,
	 * emitted and correct on the page, and the preview simply never looked.
	 */
	fields.forEach( ( field ) => {
		const axes = axesOf( field );
		if ( axes.includes( 'preset' ) && ! field.shared ) {
			return;
		}

		/*
		 * A state-scoped field keeps its envelope. Everything else is taken as it is.
		 *
		 * `atRest()` used to run here and was wrong in both directions: it exists to unwrap
		 * `{ default, hover, focus }`, so applying it to a state-scoped field threw the hover away
		 * before the preview could ask for it, and applying it to a `map` ate the object whole —
		 * which is how every custom color name read as `undefined` on the Colors canvas.
		 */
		out[ field.key ] = values?.[ field.key ];
	} );

	/*
	 * The per-type level, resolved through the **same four layers the page uses** (ADR-044):
	 *
	 *     the user's type  →  the user's all-types  →  the type's shipped default  →  the declared default
	 *
	 * Ordering is the point. The shipped per-type defaults used to sit directly under the user's own
	 * type value, so a background set at Type: All lost to a default nobody chose — which is the bug
	 * `preset_default_rules()` fixes in the emitted CSS. The canvas has to resolve it the same way or
	 * it disagrees with the page about which of two values wins, and Principle 5 says the canvas is
	 * the one that has to be right.
	 */
	Object.keys( section.scopes?.presets ?? {} ).forEach( ( preset ) => {
		out.presets[ preset ] = {};

		fields.forEach( ( field ) => {
			if ( ! axesOf( field ).includes( 'preset' ) ) {
				return;
			}

			out.presets[ preset ][ field.key ] =
				values?.presets?.[ preset ]?.[ field.key ] ??
				values?.[ field.key ] ??
				shippedAt( field, preset ) ??
				field.default ??
				undefined;
		} );
	} );

	// The declared default is the floor for anything the loop above did not resolve per type.
	fields.forEach( ( field ) => {
		out[ field.key ] = out[ field.key ] ?? field.default ?? undefined;
	} );

	return out;
}

/**
 * A value at one state, whether or not it carries a state envelope.
 *
 * @param {*}      held  Stored value, bare or `{ default, hover, focus }`.
 * @param {string} state State id.
 * @return {*} The value at that state, falling back to the resting one.
 */
function stateOf( held, state ) {
	if ( held && 'object' === typeof held && ! Array.isArray( held ) ) {
		return held[ state ] ?? held.default;
	}

	return held;
}

/**
 * The server's palette groups, with Pro's accents (ADR-109) as a group right after the first.
 *
 * @param {Array}  groups  `{ id, label, slugs: [ { slug } ] }`.
 * @param {Object} palette Live palette.
 * @return {Array} Groups.
 */
function withAccents( groups, palette ) {
	const extras = EXTRA_COLORS.filter( ( slug ) => palette?.[ slug ] );
	if ( ! extras.length ) {
		return groups;
	}
	const accents = { id: 'accents', label: __( 'Accents', 'jumpblocks' ), slugs: extras.map( ( slug ) => ( { slug } ) ) };
	return [ ...groups.slice( 0, 1 ), accents, ...groups.slice( 1 ) ];
}

/**
 * What a button carries so the canvas draws the section's pending values rather than the saved ones.
 *
 * The block reads globals through CSS custom properties it cannot see across an iframe boundary
 * until they are saved, so the preview passes them as **block attributes**. Visually identical — an
 * instance value and a global resolve through the same declarations.
 *
 * @param {Object} values Effective section values.
 * @param {string} preset Preset id.
 * @param {string} state  State id.
 * @return {Object} Attributes.
 */
function buttonAttributes( values, preset, state = null ) {
	const own = values.presets?.[ preset ] ?? {};
	// A preset-scoped field first, then the shared one. Shadow is scoped both ways; the lift is
	// state-only and so never appears under a preset.
	const pick = ( key ) => own[ key ] ?? values[ key ];

	/*
	 * `state: null` means **keep the envelopes**, and it is what the live demo asks for.
	 *
	 * A static cell needs one state flattened onto a resting button, because `BlockPreview` cannot
	 * be hovered. The live demo needs the opposite: `{ default, hover, focus }` left intact, so
	 * `buttonStyle()` can be called three times over the same attributes and produce three real CSS
	 * rules. One mapping either way — only the collapsing differs.
	 */
	/*
	 * Focus looks like Hover plus the ring (Phase 2, Michael 2026-11-19), so the Focus cell reads the
	 * Hover values; the ring is added below. It used to read Focus's own (unset), so it showed the
	 * resting button with a ring, and Hover edits never reached it (QA 2026-11-20).
	 */
	const looks = 'focus' === state ? 'hover' : state;
	const at = null === state ? pick : ( key ) => stateOf( pick( key ), looks );

	// The ring belongs to the live demo, in every state — see the note below. (And to a Focus cell,
	// which the table no longer draws.)
	const ringed = null === state || 'focus' === state;

	return {
		preset,
		backgroundColor: at( 'backgroundColor' ),
		textColor: at( 'textColor' ),
		backgroundType: at( 'backgroundType' ),
		backgroundGradientFrom: at( 'gradientFrom' ),
		backgroundGradientTo: at( 'gradientTo' ),
		backgroundGradientFromPosition: at( 'gradientFromPosition' ),
		backgroundGradientToPosition: at( 'gradientToPosition' ),
		backgroundGradientAngle: at( 'gradientAngle' ),
		borderWidth: at( 'borderWidth' ),
		borderStyle: at( 'borderStyle' ),
		borderColor: at( 'borderColor' ),
		// Four corners since the v2 settings split — one value fanned out was the shape that made
		// the hub unable to express a single rounded corner.
		borderStartStartRadius: at( 'radiusStartStart' ),
		borderStartEndRadius: at( 'radiusStartEnd' ),
		borderEndStartRadius: at( 'radiusEndStart' ),
		borderEndEndRadius: at( 'radiusEndEnd' ),
		// Through the type first, then all types: these were read at all types only, so a value set
		// on Primary (now where "Show all" opens, 2026-11-16) never reached the Primary samples.
		fontFamily: pick( 'fontFamily' ),
		fontSize: pick( 'fontSize' ),
		fontWeight: pick( 'fontWeight' ),
		lineHeight: pick( 'lineHeight' ),
		letterSpacing: pick( 'letterSpacing' ),
		textTransform: pick( 'textTransform' ),
		fontStyle: pick( 'fontStyle' ),
		textDecoration: pick( 'textDecoration' ),
		// Per state since the padding group took the state axis: read like every other state value
		// (QA 2026-11-20 — read as one value, an Initial padding never reached the samples).
		paddingBlockStart: at( 'paddingBlockStart' ),
		paddingBlockEnd: at( 'paddingBlockEnd' ),
		paddingInlineStart: at( 'paddingInlineStart' ),
		paddingInlineEnd: at( 'paddingInlineEnd' ),
		minHeight: pick( 'minHeight' ),
		iconName: pick( 'iconName' ),
		iconPosition: pick( 'iconPosition' ),
		iconSize: pick( 'iconSize' ),
		iconGap: pick( 'iconGap' ),
		iconColor: pick( 'iconColor' ),

		/*
		 * The shadow and the lift, read at this row's state. A hover row that showed the resting
		 * shadow would be the same defect the Focus row was added to fix: a setting configured and
		 * invisible.
		 */
		shadowX: at( 'shadowX' ),
		shadowY: at( 'shadowY' ),
		shadowBlur: at( 'shadowBlur' ),
		shadowSpread: at( 'shadowSpread' ),
		shadowColor: at( 'shadowColor' ),
		// Through the type first, as everything else: a Lift set on Primary was read at All types
		// only, so it never moved a sample (QA 2026-11-20).
		translateY: at( 'translateY' ),
		scale: at( 'scale' ),

		/*
		 * The focus ring, drawn on the Focus cell and on the live demo.
		 *
		 * It carries no state axis — it *is* the focus state (ADR-026 §1) — so the cell it belongs
		 * to is chosen here rather than by a state lookup, and it is read with `pick` rather than
		 * `at`: asking a stateless value for its hover returns `undefined` and would quietly erase
		 * the ring.
		 *
		 * A static preview cannot trigger `:focus-visible`, so on the Focus cell the ring is drawn
		 * as a border-like ring and the cell is labeled to say what it is showing. The live demo
		 * needs the values present at every state for the opposite reason — it *can* be focused, so
		 * `:focus-visible` has to find them.
		 */
		outlineColor: ringed ? pick( 'outlineColor' ) : undefined,
		outlineWidth: ringed ? pick( 'outlineWidth' ) : undefined,
		outlineStyle: ringed ? pick( 'outlineStyle' ) : undefined,
		outlineOffset: ringed ? pick( 'outlineOffset' ) : undefined,
	};
}

export const PREVIEWS = {
	/**
	 * Colors need no context — the swatch *is* the subject — so this is the one preview that draws no
	 * blocks at all.
	 *
	 * It used to build a stack of Text blocks with their backgrounds set, which put ten colors through
	 * a block, an iframe and a layout engine to end up as ten rectangles. A swatch is not a block, and
	 * pretending it is cost a `BlockPreview` per section for no fidelity anyone could see.
	 *
	 * ## Three groups, because the flat list was three different things
	 *
	 * `Tokens::color_groups()` owns the split and the server sends it, because it is token knowledge:
	 * **Brand** is chosen, **Surface** is chosen *and* seeds the ramp, and **Neutrals** are generated
	 * by mixing the two. Ten flat rows made `neutral-100 … neutral-900` read as five unrelated colors
	 * rather than one scale, and hid the fact that editing Base moves five other tokens.
	 *
	 * The hex sits **inside** the swatch, its text flipped to whichever of white or ink actually reads
	 * on that color. One line saved per tile, and the label can never disagree with the color it names
	 * because it is drawn on it.
	 *
	 * @param {Object} values          Effective values.
	 * @param {Object} context         Render context.
	 * @param {Object} context.palette Resolved palette.
	 * @param {Object} context.meta    `{ groups, uses }` from the server.
	 * @return {Object} `{ type: 'swatches', groups }`.
	 */
	palette: ( values, { palette, meta } ) => ( {
		type: 'swatches',
		groups: withAccents( meta?.groups ?? [], palette ).map( ( group ) => ( {
			id: group.id,
			label: group.label,
			cells: ( group.slugs ?? [] )
				.filter( ( entry ) => palette?.[ entry.slug ] )
				.map( ( entry ) => ( {
					id: entry.slug,
					value: palette[ entry.slug ],
					// The user's own name for it when they have set one; the slug is the contract and
					// never the thing on screen (ADR-011).
					label: values.labels?.[ entry.slug ] || ( EXTRA_COLORS.includes( entry.slug ) ? nameFor( entry.slug ) : entry.slug ),
					usedFor: meta?.uses?.[ entry.slug ]?.short,
					usedForFull: meta?.uses?.[ entry.slug ]?.full,
				} ) ),
		} ) ),
	} ),

	/**
	 * A specimen of the three type roles, in whatever fonts are pending.
	 *
	 * Every other canvas answers "does this look right"; this one answers "what *is* this font",
	 * which needs enough text to have a texture rather than one word in a box. Two sizes per role,
	 * because a typeface that reads well at 32px and badly at 15px is the commonest way a font choice
	 * turns out wrong, and one sample cannot show it.
	 *
	 * The stack is resolved here from the **pending** slug rather than read from
	 * `var( --jb--font-family--body )`, which is the saved value until the page is reloaded.
	 *
	 * @param {Object} values          Effective values.
	 * @param {Object} context         Render context.
	 * @param {Object} context.fonts   Installed families, slug => CSS stack.
	 * @param {Object} context.section Section declaration, for the roles' display names.
	 * @return {Object} `{ type: 'specimen', rows }`.
	 */
	typography: ( values, { fonts, section } ) => {
		/*
		 * Reading order, not cascade order: H1, its body copy, H2, its body copy, then the smaller
		 * levels and the code sample. Type is judged in company — a heading is too heavy *next to a
		 * paragraph*, never on its own — so real body copy sits between the headings.
		 *
		 * The second paragraph carries no gutter tag. It is more body copy, not a second Body role,
		 * and tagging it twice would claim otherwise.
		 */
		const BODY_LONG = __(
			'Memberships open in March. The pool is staffed by certified lifeguards seven days a week, and the swim team practices weekday mornings — 0123456789.',
			'jumpblocks',
		);
		const BODY_SHORT = __(
			'Memberships open in March. The pool is staffed by certified lifeguards seven days a week.',
			'jumpblocks',
		);

		const PAGE = [
			{ id: 'h1', tag: 'h1', text: __( 'The quick brown fox', 'jumpblocks' ) },
			{ id: 'body', tag: 'p', text: BODY_LONG },
			{ id: 'h2', tag: 'h2', text: __( 'Jumps over the lazy dog', 'jumpblocks' ) },
			{ id: 'body', tag: 'p', text: BODY_SHORT, continuation: true },
			{ id: 'h3', tag: 'h3', text: __( 'Pack my box with five dozen jugs', 'jumpblocks' ) },
			{ id: 'h4', tag: 'h4', text: __( 'How vexingly quick daft zebras jump', 'jumpblocks' ) },
			{ id: 'h5', tag: 'h5', text: __( 'Sphinx of black quartz, judge my vow', 'jumpblocks' ) },
			{ id: 'h6', tag: 'h6', text: __( 'Two driven jocks help fax my big quiz', 'jumpblocks' ) },
			{ id: 'mono', tag: 'pre', text: 'const total = items.reduce( ( sum, n ) => sum + n, 0 );' },
		];

		const labels = section?.scopes?.presets ?? {};
		const roles = values.presets ?? {};
		const body = roles.body ?? {};

		/**
		 * One role's style, with Body underneath it — the same two steps the emitted CSS takes, so
		 * the canvas and the page agree by construction rather than by luck.
		 *
		 * Nothing is invented for an unset property: it is left `undefined` so the browser decides,
		 * exactly as the theme decides on a real page.
		 *
		 * @param {string} id Role id.
		 * @return {Object} `{ style, set }`.
		 */
		const resolve = ( id ) => {
			const own = roles[ id ] ?? {};
			const at = ( key ) => own[ key ] ?? ( 'body' === id ? undefined : body[ key ] );

			/*
			 * Every value goes through `toCss()`, which is the step this canvas was missing.
			 *
			 * Half the controls here store a **token id** — the size steps store `font-size.x-large`,
			 * the color picker stores `color.neutral-300` — and a token id is not a CSS value. Passed
			 * to the DOM it is silently discarded, so the property never appeared in the style
			 * attribute at all and the setting looked broken while the *page* rendered it correctly
			 * from `var( --jb--font-size--x-large )`.
			 *
			 * The one exception is the font, which stores a family slug rather than a token and is
			 * resolved through the installed families instead.
			 *
			 * `toCss()` is the same function the block's own `edit()` uses. The buttons canvas never
			 * had this bug because it goes through `buttonStyle()`, which goes through `toCss()`.
			 */
			const css = ( key ) => toCss( at( key ) ) ?? undefined;
			const slug = at( 'fontFamily' );

			return {
				set: Object.values( own ).some( ( value ) => undefined !== value && null !== value ),
				style: {
					fontFamily: slug ? fonts?.[ slug ] : undefined,
					fontSize: css( 'fontSize' ),
					fontWeight: css( 'fontWeight' ),
					lineHeight: css( 'lineHeight' ),
					letterSpacing: css( 'letterSpacing' ),
					textTransform: css( 'textTransform' ),
					color: css( 'textColor' ),
				},
			};
		};

		return {
			type: 'specimen',
			rows: PAGE.map( ( row, index ) => {
				const resolved = resolve( row.id );

				return {
					// Body appears twice, so the key has to carry the position as well as the role.
					id: `${ row.id }-${ index }`,
					tag: row.tag,
					text: row.text,
					label: row.continuation ? null : labels[ row.id ] ?? row.id.toUpperCase(),
					role: row.id,
					set: resolved.set,
					style: resolved.style,
				};
			} ),
		};
	},

	/**
	 * A link color is a contrast judgment, so it needs surrounding text. The paragraph is the
	 * *theme's* type, deliberately — if a Typography section arrives, it owns the type sample.
	 *
	 * @return {Object[]} Blocks.
	 */
	links: () => [
		createBlock( 'jumpblocks/text', {
			uniqueId: 'hublnk',
			content: __(
				// Short, so the canvas never has to shrink it on a narrow screen (Michael, 2026-12-10). Two links, still.
				'Join the <a href="#">swim team</a> or <a href="#">book a lane</a>.',
				'jumpblocks',
			),
		} ),
	],

	/**
	 * Motion is the one section whose subject cannot be photographed, so its canvas moves.
	 *
	 * The descriptor carries **effective** values with the shipped defaults filled in, because the
	 * canvas has to show what a visitor gets rather than what the user has typed. An unset duration
	 * reads `null` in the control — correctly, it is unset — and a sample built from `null` would
	 * animate over no time at all and look like a bug in the setting.
	 *
	 * The defaults here are the same numbers the stylesheets carry as their last `var()` fallback.
	 * That is two places holding one value, which is worth saying out loud: the alternative is
	 * emitting them from PHP so the canvas can read them back, and then the CSS fallback becomes
	 * unreachable and a page with no stored settings depends on the option existing. Three specs
	 * pin the pairing — see `motion-settings.spec.js`.
	 *
	 * @param {Object} values Effective values.
	 * @return {Object} `{ type: 'motion', transition, animation }`.
	 */
	motion: ( values ) => ( {
		type: 'motion',
		transition: {
			duration: values.transitionDuration ?? '150ms',
			easing: values.transitionEasing ?? 'ease',
		},
		// Scroll animation is JumpBlocks Pro's (ADR-091): its fields are only there when Pro is.
		animation: Object.prototype.hasOwnProperty.call( values, 'animationDuration' )
			? {
				duration: values.animationDuration ?? '600ms',
				delay: values.animationDelay ?? '0ms',
				easing: values.animationEasing ?? 'ease-out',
				replay: Boolean( values.animationReplay ),
				// Pro's Effect: what "Site default" plays. Fade up when unset.
				effect: values.animationEffect ?? 'fade-up',
			}
			: null,
	} ),

	/**
	 * A width is only visible as a constraint on something, so the canvas draws something inside it.
	 *
	 * @param {Object} values Effective values.
	 * @return {Object[]} Blocks.
	 */
	widths: ( values ) => [
		createBlock( 'jumpblocks/row', { uniqueId: 'hubwid', columns: 1, width: 'wide' }, [
			createBlock( 'jumpblocks/column', { uniqueId: 'hubwcl' }, [
				createBlock( 'jumpblocks/text', {
					uniqueId: 'hubwhd',
					tagName: 'h3',
					content: __( 'A heading sits here', 'jumpblocks' ),
					maxWidth: values.content,
				} ),
				createBlock( 'jumpblocks/text', {
					uniqueId: 'hubwbd',
					content: __(
						'And body copy runs to the content width, which is the only way a width setting can be judged — as a constraint on something rather than as a number.',
						'jumpblocks',
					),
					maxWidth: values.content,
				} ),
			] ),
		] ),
	],

	/**
	 * One group per preset: its three states, then the same button for real.
	 *
	 * A shared change moves every group; a preset-scoped change visibly moves one — the case a single
	 * sample button cannot show, and the reason all four presets are drawn rather than one.
	 *
	 * **Focus used to be omitted**, on the argument that a third sample of the same button teaches
	 * less than two. That was wrong in the way Principle 5 names: the panel offers a Focus tab, so a
	 * user could configure a focus ring and see nothing change anywhere in the product. A state you
	 * can set is a state the preview has to show.
	 *
	 * The cells are **labeled** for the same reason. Three near-identical buttons with no captions are
	 * a puzzle, not a preview — and Normal and Hover are *identical* until a hover value is set, which
	 * reads as a bug rather than as "nothing set yet".
	 *
	 * ## The one cell that is not a simulation
	 *
	 * The first three are the section's values *pinned* — one state's values drawn at rest, which is
	 * how three states appear at once. They answer "what did I configure?" and they cannot answer
	 * "does it actually work?", because nothing in a pinned sample ever enters a state.
	 *
	 * The fourth answers the second question: real `:hover`, real `:focus-visible` on Tab. Both are
	 * needed and neither replaces the other.
	 *
	 * ## Why this preview returns no blocks
	 *
	 * Every other section's preview hands back blocks for `BlockPreview` to render in an iframe. This
	 * one hands back **samples**, drawn in the page's own document, and the reason is measured rather
	 * than stylistic: our spacing tokens are fluid, `vw` resolves against the containing document, and
	 * an iframe sized to a preview cell renders every fluid token at its phone value. See
	 * `ButtonSample.js` for the measurement.
	 *
	 * Labels are canvas chrome rather than content — they describe the sample instead of being part of
	 * it — so they are returned for the hub to draw and never built into the sample.
	 *
	 * @param {Object} values          Effective values.
	 * @param {Object} context         `{ section }`.
	 * @param {Object} context.section Render context member.
	 * @return {Object} `{ groups }`.
	 */
	buttons: ( values, { section } ) => {
		const presets = section.scopes?.presets ?? {};
		/*
		 * No Focus column (Michael, 2026-11-23): it was Hover plus a ring, so it said little the Hover
		 * cell did not, and the live demo shows the real ring when clicked. Focus stays a state the
		 * settings store; only the column goes.
		 */
		const states = Object.fromEntries( Object.entries( section.scopes?.states ?? {} ).filter( ( [ id ] ) => 'focus' !== id ) );

		return {
			type: 'samples',
			// The column headings, named once for the whole table rather than repeated per preset.
			columns: [ ...Object.values( states ), __( 'Live demo', 'jumpblocks' ) ],
			groups: Object.keys( presets ).map( ( preset ) => ( {
				id: preset,
				label: presets[ preset ],
				cells: [
					...Object.keys( states ).map( ( state ) => ( {
						id: `${ preset }-${ state }`,
						label: states[ state ],
						sample: {
							id: `${ preset }-${ state }`,
							preset,
							text: presets[ preset ],
							attributes: buttonAttributes( values, preset, state ),
						},
					} ) ),
					{
						id: `${ preset }-live`,
						label: __( 'Live demo', 'jumpblocks' ),
						live: true,
						sample: {
							id: `${ preset }-live`,
							preset,
							text: presets[ preset ],
							live: true,
							// No state argument: the envelopes stay whole so all three rules can be built.
							attributes: buttonAttributes( values, preset ),
						},
					},
				],
			} ) ),
		};
	},
};

export default PREVIEWS;
