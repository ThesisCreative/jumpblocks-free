/**
 * Header Setup, shared by JumpBlocks (the block editor, tier 1) and Jumpstarter (the Header tab and
 * site setup, tiers 2 and 3). ADR-129 §5. Bundled at build time into each; neither depends on the
 * other at runtime.
 *
 * rules.js    Where everything goes at each size: the approved prototype's rules, and the oracle
 *             the rendered header is held to.
 * state.js    The recipe as the wizard's state, presets, and the page lists it is edited through.
 * Frame.js    One size of the site-rendered preview, two frames taking turns.
 * Preview.js  The live preview pane: sizes, menu toggle, notes, warnings, Where everything goes.
 * Gallery.js  The starting points, and Review's three sizes.
 * Wizard.js   The wizard: steps, questions, Review, Create (the shell supplies Done).
 * site.js     The site's pages and menus, for the questions.
 *
 * The settings UI library's stylesheet is the shell's to load: JumpBlocks has it already
 * (`jumpblocks-ui`); Jumpstarter imports `@jumpblocks/controls/src/library/style.css`.
 */

export * from './rules.js';
export * from './state.js';
export { Wizard } from './Wizard.js';
export { Preview, usePreviewUrl } from './Preview.js';
export { useSiteData } from './site.js';
