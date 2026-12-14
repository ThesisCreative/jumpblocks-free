/**
 * The settings UI library (Settings UI grammar, Nov 19 2026). Every settings panel in JumpBlocks and
 * Jumpstarter is built from these parts and nothing else (Michael, 2026-11-19: "never creating
 * anything from scratch unless you ask permission").
 *
 * readings.js   What a control says its value is: step sliders, color names (no JSX)
 * colorFormat.js The color picker's color math: HEX, RGB and HSL (no JSX)
 * structure.js  Section, Group heading, Nest (approved exception), Row (the label row), dot, reset
 * inputs.js     Field, Field + unit, Dropdown, Track, Toggle buttons, Cells, Tiles, Color chip,
 *               Switch, Stepper, mode tracks
 * popovers.js   Color picker, Step slider, Slider, font family and weight menus
 * compounds.js  Box, Border, Shadow, Angle, Gradient, Duration, Easing, Time length, Media,
 *               Background type, State track
 * settings.js   The shared settings, by name (grammar §6)
 * checklist.js  The page checklist: pick, order and name pages (ADR-129, the one new composite)
 * pro.js        The compact Pro teaser row (R12; moved from Jumpstarter, ADR-129)
 * brand.js      The setup surfaces' brand pieces: mark, tip, brand notice, picture tiles (ADR-148)
 */

import './style.css';

export * from './readings.js';
export * from './structure.js';
export * from './inputs.js';
export * from './popovers.js';
export * from './compounds.js';
export * from './settings.js';
export * from './fields.js';
export * from './checklist.js';
export * from './pro.js';
export * from './brand.js';
