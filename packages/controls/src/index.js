/**
 * The shared responsive controls framework (`@jumpblocks/controls`).
 *
 * Two layers:
 *
 *   schema/     pure, dependency-free implementations of docs/schema/. No React, no
 *               WordPress. This is what the block editor, the server-side style generator,
 *               and any future machine writer all have to agree on, so it is testable in
 *               isolation and asserted against fixtures shared with PHP.
 *
 *   components/ the editor UI built on top of it.
 *
 * Anything that reads or writes a JumpBlocks attribute value goes through the schema layer.
 * Nothing reimplements resolution, normalization, or token mapping locally.
 */

export {
	BREAKPOINTS,
	expand,
	inheritedFrom,
	isResponsive,
	isSetAt,
	normalize,
	resolve,
	setAt,
	setExplicitAt,
} from './schema/breakpoints.js';

export {
	DEFAULTS,
	LEGACY,
	LEGACY_NEAREST,
	currentTokenFor,
	isLegacyToken,
	NEUTRAL_MIX,
	PALETTE_SEEDS,
	EXTRA_COLORS,
	SCALES,
	TOKEN_GROUPS,
	TOKEN_ID_PATTERN,
	generateNeutrals,
	isKnownToken,
	isTokenId,
	mixHex,
	parseHex,
	parseTokenId,
	resolvePalette,
	toCssVar,
	tokenIdsFor,
	tokenValues,
} from './schema/tokens.js';

export {
	STATES,
	isStateful,
	isSetAtState,
	normalizeState,
	resolveState,
	resolveStateAt,
	setAtState,
	stateInheritedFrom,
} from './schema/states.js';

export {
	DEFAULT_UNIT,
	UNITS,
	isTokenValue,
	isValidCustom,
	normalizeValue,
	parseCustom,
	resetToToken,
	resolveValue,
	setCustom,
	setToken,
	toCss,
	tokenOrigin,
	valuesEqual,
} from './schema/values.js';
export { FLUID_RANGE, fluidClamp, isFluid } from './schema/fluid.js';
export { convertForMode } from './schema/modes.js';

export {
	BlockPatternsList,
	LinkControl,
	NumberControl,
	ToggleGroupControl,
	ToggleGroupControlOption,
	ToggleGroupControlOptionIcon,
	UnitControl,
	NEXT_CONTROL_PROPS,
	NEXT_SIZE_PROPS,
	SIDEBAR_COLOR_PROPS,
} from './components/wp.js';

export { InspectorShell, TABS } from './components/InspectorShell.js';
export { ControlRow, controlMatches, ownedAttributes } from './components/ControlRow.js';
export { CascadeDot, describeSource } from './components/CascadeDot.js';
export { BreakpointBadges } from './components/BreakpointBadge.js';
export {
	SOURCES,
	sourceOf,
	combinedSourceOf,
	isSetAnywhere,
	overriddenAt,
	countSet,
} from './schema/cascade.js';

export { ResponsiveControl } from './components/ResponsiveControl.js';
export { useBreakpoint } from './components/useBreakpoint.js';
export { BreakpointSwitcher, BREAKPOINT_LABELS } from './components/BreakpointSwitcher.js';
export {
	BoxSpacingControl,
	BoxRadiusControl,
	BoxTools,
	measureStepPx,
	partsAgree,
	abbreviateSlug,
	figureFor,
	nameForSlug,
	SIDES,
	CORNERS,
} from './components/BoxSpacingControl.js';
export { TokenControl } from './components/TokenControl.js';
export { SpacingControl } from './components/SpacingControl.js';
export {
	FontSizeField,
	FontFamilyField,
	FontWeightField,
	LineHeightField,
	LetterSpacingField,
	LetterCaseField,
	FontStyleField,
	TextDecorationField,
} from './components/TypographyControl.js';
export { ColorControl, ColorPickerFor, paletteFrom } from './components/ColorControl.js';
export { GradientBar } from './components/GradientBar.js';
export { AnglePicker } from './components/AnglePicker.js';
export { ModeTrack } from './components/ModeTrack.js';
export { ColorPickerPanel } from './components/ColorPickerPanel.js';
export { PaletteRow } from './components/PaletteRow.js';
export { StateSwitcher } from './components/StateSwitcher.js';
export { ScopePreview, usePreviewCollapsed } from './components/ScopePreview.js';
export {
	BorderControl,
	BorderBar,
	BorderWidthField,
	BorderStyleField,
} from './components/BorderControl.js';
export { IconPicker, Icon, findIcon } from './components/IconPicker.js';
export { RangeField, RangeTools } from './components/RangeField.js';
export {
	ColumnStepper,
	ColumnPresets,
	COLUMN_PRESETS,
	MIN_COLUMNS,
	MAX_COLUMNS,
	NARROW_TRACK,
	presetsFor,
	LAYOUT_CHOICES,
	defaultWidths,
	sameWidths,
} from './components/ColumnControls.js';
export { ShadowPresets, ShadowNumbers, SHADOW_PRESETS, shadowLength } from './components/ShadowControl.js';
export { ButtonPresets, buttonPresets, sampleStyle, DARK_SWATCH } from './components/ButtonPresets.js';
export { contrastWarning, contrastRatio, parseColor, AA_NORMAL } from './schema/contrast.js';
export { FontPicker, fontStacks, refreshFontLibrary, useInstalledFonts } from './components/FontPicker.js';
export { SizeField } from './components/SizeField.js';
export { KitIcon, KIT_ICON_NAMES } from './components/kitIcons.js';

// The settings UI library (Settings UI grammar, Nov 19 2026): every settings panel is built from it.
export * as UI from './library/index.js';
