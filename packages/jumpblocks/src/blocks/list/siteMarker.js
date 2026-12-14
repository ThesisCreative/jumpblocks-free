/**
 * The marker an unset List+ shows: Styles › Content › Lists › Marker, or a disc when that is
 * unset. The server ships it as `jumpBlocksDesign.lists.marker`, read by the renderer the same way
 * (`ListDefaults::marker()`), so the canvas and the page agree.
 *
 * @return {string} Marker style.
 */
export const siteMarker = () => window.jumpBlocksDesign?.lists?.marker ?? 'disc';
