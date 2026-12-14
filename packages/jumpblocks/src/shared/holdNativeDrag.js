/**
 * Keep the editor's block drag off a canvas handle while it is pressed.
 *
 * WordPress 7.1 makes a selected block's wrapper `draggable`, so it can be moved by its body. A
 * handle inside it — the Row's padding grips, its gutter — is inside that draggable element, and a
 * real mouse press-and-move on the handle started a native drag of the whole block instead:
 *
 * - the browser cancelled the pointer stream, so the handle never saw its release;
 * - the block followed the mouse until something was clicked;
 * - the drop then put everything back.
 *
 * `preventDefault()` on `pointerdown` does not stop that; only cancelling `dragstart` does. This
 * listens on the handle's document, in the capture phase so it runs before the editor's own
 * handler, for as long as the press lasts.
 *
 * @param {Element} node The pressed handle.
 * @return {Function} Call on release to stop holding.
 */
export function holdNativeDrag( node ) {
	const doc = node.ownerDocument;
	const cancel = ( event ) => {
		event.preventDefault();
		event.stopPropagation();
	};
	doc.addEventListener( 'dragstart', cancel, true );
	return () => doc.removeEventListener( 'dragstart', cancel, true );
}

export default holdNativeDrag;
