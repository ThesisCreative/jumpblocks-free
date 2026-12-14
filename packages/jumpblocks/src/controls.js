/**
 * The shared controls framework, built once (handle `jumpblocks-controls`).
 *
 * Imported by its file path, not the package name: the package name is what every other bundle
 * turns into the external `window.jumpBlocksControls` (packages/controls/webpack-shared.cjs), and
 * this is the one bundle that has to contain it.
 */

import * as controls from '../../controls/src/index.js';

window.jumpBlocksControls = controls;
