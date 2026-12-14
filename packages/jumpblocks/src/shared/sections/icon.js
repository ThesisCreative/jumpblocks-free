/**
 * The icon controls, shared by every block that can carry an icon. ADR-023.
 *
 * ## Why this exists
 *
 * Same reason as `typography.js`: the *field components* were always shared, but the
 * **arrangement** — which controls, in what order, with which labels and keywords — was not, and
 * that is the part a designer actually learns. Two arrangements of one control set is the failure
 * mode the Buttons direction names explicitly: *the same components, not copies.*
 *
 * ## Why flags rather than one list
 *
 * Text+ and the Button+ do not want the same icon section, and pretending otherwise would be
 * the worse lie — it would give a button a badge background inside a box that already is one. Each
 * flag below exists for a stated reason rather than to make the sharing arithmetic work:
 *
 * - **`verticalAlign`** — only meaningful when the icon sits in a *line of text* and has a baseline
 *   to align to. A button centers its content by layout; the control would do nothing.
 * - **`badge`** — the icon's own background box, radius and padding. Text+ needs it because an
 *   icon inside a paragraph has no box of its own. A button already is a box; a badge inside it is
 *   a box in a box.
 * - **`hoverRows`** — a *separate* `iconHoverColor` row exists only for blocks with **no state
 *   axis**. Where there is one, hover is the state scope's job, and a second spelling of the same
 *   value would be two places to set one thing — with nothing deciding which wins.
 *
 * The order is Text+'s, and the flags insert at the points that keep it byte-for-byte. A block
 * taking the subset gets a strictly shorter list, never a resequenced one.
 *
 * ## Accessors
 *
 * As in `typography.js`, a `read`/`write` pair keeps this module ignorant of whether the calling
 * block has an interaction-state axis. The Button+ binds them to the active state, so an icon
 * can take a different color on hover; Text+ leaves them at plain attribute access.
 *
 * **The accessors apply to style values only.** `iconName`, `iconPosition` and `iconTitle` are
 * *markup* — which glyph, which side of the text, what a screen reader says — and a state layer that
 * emits CSS cannot swap an SVG or reorder two elements on hover. Routing them through the state
 * scope would offer a hover value that silently never renders, which is Principle 5's failure
 * exactly. This is not the special case the typography module rules out: the line is the same one
 * that keeps the Layout tab out of the scope, drawn between style and structure rather than around
 * one inconvenient control.
 *
 * The badge's padding is a second exception, for a duller reason — it goes through
 * `partValues`/`partWriter` directly, because a four-part box control has a different shape from a
 * scalar. That is sound only while `badge` and a state axis do not meet, which is true today and is
 * why the constraint is written down here rather than discovered later.
 */

import { __ } from '@wordpress/i18n';

import { UI } from '@jumpblocks/controls';

import { ICON_CATEGORIES, ICON_SET } from '../icon-index.js';
import { pickerCategories, pickerIcons } from '../IconMark.js';
import { ICON_PADDING_SIDES } from '../boxAttributes.js';
import { boxSetting, colorSetting, lengthSetting, plainRead, plainWrite, textSetting, trackSetting } from '../ui.js';

/** Where an icon sits against the text: unset applies our optical correction; Baseline is plain CSS. */
export const VERTICAL_ALIGNS = [
	{ value: 'baseline', label: __( 'Baseline', 'jumpblocks' ) },
	{ value: 'top', label: __( 'Top', 'jumpblocks' ) },
	{ value: 'middle', label: __( 'Middle', 'jumpblocks' ) },
	{ value: 'bottom', label: __( 'Bottom', 'jumpblocks' ) },
];

/** The icon's four background corners (Text v2 split `iconRadius` into these). */
const ICON_RADIUS_CORNERS = {
	'top-left': 'iconRadiusStartStart',
	'top-right': 'iconRadiusStartEnd',
	'bottom-right': 'iconRadiusEndEnd',
	'bottom-left': 'iconRadiusEndStart',
};

/** Icon size steps, stored as the plain px they stand for (as line height's are). */
export const ICON_SIZE_STEPS = [
	{ value: '16px', label: 'S' },
	{ value: '24px', label: 'M' },
	{ value: '32px', label: 'L' },
	{ value: '48px', label: 'XL' },
];

/** Gap steps: ADR-103's small spacing steps, stored as plain px. */
export const GAP_STEPS = [ 4, 8, 12, 16, 24 ].map( ( px ) => ( { value: `${ px }px`, label: String( px ) } ) );

/**
 * The icon set (BRIEF-ROUND-DECISIONS §1): Icon, Size, Position, Wrapping, Vertical alignment,
 * colors, Background with its corners and padding (only once a background is set), Gap and the
 * accessible name. Every row is a library setting; stored attributes are unchanged.
 *
 * @param {Object}   options               Options.
 * @param {Object}   options.themeColors   Our palette.
 * @param {Function} options.read          Accessor (state-scoped blocks).
 * @param {Function} options.write         Accessor.
 * @param {boolean}  options.verticalAlign Offer vertical alignment.
 * @param {?string}  options.defaultColor  Color token given to the first icon picked, or null.
 * @param {boolean}  options.badge         Offer a background (badge).
 * @param {boolean}  options.hoverRows     Offer the "… on hover" colors.
 * @param {boolean}  options.layout        Offer Wrapping (Inline · Beside).
 * @param {boolean}  options.above         Offer Above text (Button+).
 * @return {Object[]} Control descriptors.
 */
export function iconControls( { themeColors, read = plainRead, write = plainWrite, verticalAlign = false, badge = false, hoverRows = false, layout = false, above = false, defaultColor = null } = {} ) {
	const hasBackground = ( attributes ) => Boolean( read( attributes, 'iconBackgroundColor' ) );
	return [
		{
			id: 'iconName',
			library: true,
			label: __( 'Icon', 'jumpblocks' ),
			keywords: 'icon symbol glyph svg lucide',
			render: ( ctx ) => (
				<UI.Row label={ __( 'Icon', 'jumpblocks' ) } state={ ctx.state } onReset={ ctx.reset }>
					<UI.IconField
						value={ ctx.attributes.iconName }
						onChange={ ( next ) =>
							ctx.setAttributes( {
								iconName: next,
								// The first icon picked starts in the brand color, stored so it shows as set and
								// can be changed or reset (Michael, QA 2026-12-04). A color already chosen stays.
								...( defaultColor && next && ! ctx.attributes.iconName && ! ctx.attributes.iconColor
									? { iconColor: defaultColor }
									: {} ),
							} )
						}
						icons={ pickerIcons() }
						categories={ pickerCategories( ICON_CATEGORIES ) }
						set={ ICON_SET }
						state={ ctx.state }
					/>
				</UI.Row>
			),
		},
		lengthSetting( { id: 'iconSize', label: __( 'Size', 'jumpblocks' ), keywords: 'icon size scale big small', steps: ICON_SIZE_STEPS, units: [ 'px', 'em', 'rem' ], read, write } ),
		trackSetting( {
			id: 'iconPosition',
			label: __( 'Position', 'jumpblocks' ),
			keywords: 'icon before after left right position above top stacked',
			defaultValue: 'before',
			options: [
				{ value: 'before', label: __( 'Before text', 'jumpblocks' ) },
				{ value: 'after', label: __( 'After text', 'jumpblocks' ) },
				// Button+ only: a paragraph's icon has no box to stack in (disco-adv button-01).
				...( above ? [ { value: 'top', label: __( 'Above text', 'jumpblocks' ) } ] : [] ),
			],
			// "Before" is the default and was never stored.
			write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'before' === value ? undefined : value } ),
		} ),
		...( layout
			? [
				trackSetting( {
					id: 'iconLayout',
					label: __( 'Wrapping', 'jumpblocks' ),
					keywords: 'icon layout inline beside hanging wrap list checklist',
					defaultValue: 'inline',
					options: [
						{ value: 'inline', label: __( 'Inline', 'jumpblocks' ) },
						{ value: 'beside', label: __( 'Beside', 'jumpblocks' ) },
					],
					write: ( setAttributes ) => ( name, value ) => setAttributes( { [ name ]: 'beside' === value ? 'beside' : undefined } ),
				} ),
			]
			: [] ),
		...( verticalAlign
			? [ trackSetting( { id: 'iconVerticalAlign', label: __( 'Vertical alignment', 'jumpblocks' ), keywords: 'icon vertical align baseline center middle top bottom', options: VERTICAL_ALIGNS, read, write,
				// Baseline alignment needs a line of text; Beside centers on the first line by layout (QA 2026-12-04).
				when: ( attributes ) => 'beside' !== read( attributes, 'iconLayout' ) } ) ]
			: [] ),
		colorSetting( { id: 'iconColor', label: __( 'Color', 'jumpblocks' ), keywords: 'icon', themeColors, read, write } ),
		...( hoverRows ? [ colorSetting( { id: 'iconHoverColor', label: __( 'Color on hover', 'jumpblocks' ), keywords: 'icon hover', themeColors, read, write } ) ] : [] ),
		...( badge
			? [
				colorSetting( { id: 'iconBackgroundColor', label: __( 'Background', 'jumpblocks' ), keywords: 'icon background badge circle fill', themeColors, read, write } ),
				...( hoverRows ? [ colorSetting( { id: 'iconBackgroundHoverColor', label: __( 'Background on hover', 'jumpblocks' ), keywords: 'icon background hover badge', themeColors, read, write } ) ] : [] ),
				boxSetting( { id: 'iconRadius', label: __( 'Background corners', 'jumpblocks' ), keywords: 'icon radius rounded circle square badge shape', map: ICON_RADIUS_CORNERS, kind: 'corners', steps: UI.RADIUS_STEPS, when: hasBackground } ),
				boxSetting( { id: 'iconPadding', label: __( 'Background padding', 'jumpblocks' ), keywords: 'icon padding badge size space around', map: ICON_PADDING_SIDES, steps: UI.SPACING_STEPS, when: hasBackground } ),
			]
			: [] ),
		lengthSetting( { id: 'iconGap', label: __( 'Gap', 'jumpblocks' ), keywords: 'icon gap space between text', steps: GAP_STEPS, units: [ 'px', 'em', 'rem' ], read, write } ),
		textSetting( { id: 'iconTitle', label: __( 'Label', 'jumpblocks' ), keywords: 'icon accessible name label alt screen reader aria title decorative', placeholder: __( 'Decorative', 'jumpblocks' ) } ),
	];
}
