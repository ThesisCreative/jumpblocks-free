/**
 * Editor entry point for plugin-level UI (not blocks — each block has its own entry).
 */

import { registerPlugin } from '@wordpress/plugins';

import { registerBlockCollection } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';

import { DesignSidebar } from './design/DesignSidebar.js';
import { jumpstarterMark } from './shared/icons.js';
import './design/style.css';

/*
 * The device frame around the canvas at Tablet and Mobile (see `editor/deviceFrame.js`). Imported
 * here rather than given its own entry because it is editor *chrome* — it styles the page around
 * the iframe, which is exactly what this bundle already does — and `editor/canvas` is the entry for
 * the other side of that boundary.
 */
import './editor/deviceFrame.js';
import './editor/freshBaseStyles.js';
import './editor/themeStyles.js';
import './editor/proTeaser.js';
import './editor/deviceFrame.css';
import './editor/burgerChooser.css';

// Marks a block in the canvas when it will not always be there (ADR-054), and mirrors custom CSS
// into it (ADR-094).
import './shared/conditionalBadge.js';
import './shared/headerPlacement.js';
import './shared/customCssPreview.js';
// Header Setup in the block editor: tier 1 (ADR-129).
import './header-setup/index.js';

// The shared controls stylesheet. Imported here, once, rather than from the controls package —
// each block is a separate webpack entry, so importing it there would bundle three copies of the
// same editor-only CSS.
//
// It had never been imported at all. Every `.jb-*` control style shipped in Milestone 1 was dead:
// the responsive control's breakpoint row, the token control's layout, all of it. Nothing failed,
// because unstyled controls still function — they just look like a stack of unrelated fields,
// which is exactly the complaint that led here. Second time a declared-but-unimported stylesheet
// has silently done nothing; `styles.spec.js` now guards both.
import '@jumpblocks/controls/src/style.css';
// The UI kit (ADR-104) — after style.css on purpose: it is the last word on the look. Named
// `style.css` so it lands in `style-index.css`, the file the Styles hub enqueues too.
import '@jumpblocks/controls/src/kit/style.css';

/**
 * Group every `jumpblocks/*` block under one titled, badged section in the inserter.
 *
 * Core's own mechanism for exactly this, so the inserter, the list view and search all
 * understand it without us styling anything. Together with the blue block icons it answers
 * "which of these are mine?" at a glance — which matters because ours and core's look similar
 * but do not behave the same: ours carry per-breakpoint values and token references.
 */
registerBlockCollection( 'jumpblocks', {
	title: __( 'JumpBlocks', 'jumpblocks' ),
	icon: jumpstarterMark,
} );

registerPlugin( 'jumpblocks-design', {
	render: DesignSidebar,
} );
