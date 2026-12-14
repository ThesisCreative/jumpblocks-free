/**
 * Entry point for canvas-only styles.
 *
 * Carries no behavior: it exists so `canvas.css` becomes its own built stylesheet, separate from
 * the editor chrome bundle, and can be enqueued into the iframe on its own.
 */

import './canvas.css';
