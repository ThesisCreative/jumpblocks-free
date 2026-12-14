/**
 * Copy and paste styles between blocks of the same type.
 *
 * Rebuilding a heading's typography, color and spacing by hand on the next section is the most
 * repetitive thing in a page build, and the one most likely to drift — three headings that were
 * meant to match, each off by one step.
 *
 * **Same block type only.** Pasting a text block's styles onto a container is not a partial match
 * to be salvaged; the attributes mean different things, and quietly applying the overlap would
 * produce a block styled by coincidence. Refusing is the honest behavior and it is why the paste
 * action reports what is on the clipboard rather than simply disabling itself.
 *
 * Stored in `localStorage` rather than in a store, so a copy survives a reload and works between
 * tabs — copying in one post and pasting in another is the case this exists for.
 *
 * Named `styleTransfer` rather than `styleClipboard`, which is what it was called: `plugin-check`
 * matches a file ending in `clipboard.js` against the copy of clipboard.js that ships in WordPress
 * core and reports it as a bundled library. A false positive — this is our own code, and `src/` is
 * not in the distributed zip at all — but an error that has to be explained on every run is an
 * error people learn to scroll past.
 */

const KEY = 'jumpblocks/style-clipboard';

/**
 * Attributes that are **not** styles.
 *
 * Explicit rather than inferred. Content and identity are obvious; `tagName` is the interesting
 * one — it changes appearance a great deal but it is *semantic*, and pasting an H2's styles onto
 * an H3 must not silently promote it to an H2. Structure is the author's decision; this feature
 * copies looks.
 */
export const NON_STYLE_ATTRIBUTES = Object.freeze( [
	'schemaVersion',
	'uniqueId',
	'anchor',
	'content',
	'tagName',
	'text',
	'url',
	'linkTarget',
	'rel',

	/*
	 * Added when the feature was extended past the eight blocks it first shipped on.
	 *
	 * `rows` is a Table+'s entire grid, and `caption` is the sentence under a table or an image:
	 * both would have been treated as styles and pasted straight over the target's own content. The
	 * image group is the same class of thing — `imageUrl` and its companions are *the picture*, and
	 * "copy styles" that replaces the photograph is not what anyone means by it.
	 *
	 * `title` and `initiallyOpen` belong to a Tab and an Accordion Pane. Neither offers this control
	 * — they have no styles of their own — but the list is the one place the distinction is written
	 * down, and a child block that gains a style later should not have to rediscover it.
	 */
	'rows',
	'caption',
	'imageId',
	'imageUrl',
	'alt',
	'altFollowsLibrary',
	'sizeSlug',
	'linkUrl',
	'title',
	'initiallyOpen',

	/*
	 * The Pro Map and the Pro Modal, added after this list was last read.
	 *
	 * `location` is the address — the `imageUrl` case exactly, and the whole of what a map *is*.
	 * `triggerLabel` is the words on the button and `label` is the dialog's accessible name; both
	 * are the `text` case wearing different names.
	 *
	 * `closeOnScrim` is behavior rather than appearance, and follows `initiallyOpen`: pasting a
	 * look must not change whether a modal can be dismissed. `showClose` stays a style on purpose —
	 * it decides whether a visible element exists at all, which is the same kind of decision as a
	 * divider's line.
	 */
	'location',
	'triggerLabel',
	'closeOnScrim',

	/*
	 * `label` is three blocks at once: the Pro Modal's accessible name, the Navigation's, and a
	 * Nav Item's visible text. None of the three is a look, so the exclusion is unconditional.
	 */
	'label',
] );

/**
 * The style-only subset of a block's attributes.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Style attributes.
 */
export function styleAttributes( attributes ) {
	return Object.fromEntries(
		Object.entries( attributes ?? {} ).filter(
			( [ key, value ] ) => ! NON_STYLE_ATTRIBUTES.includes( key ) && value !== undefined,
		),
	);
}

/**
 * Put a block's styles on the clipboard.
 *
 * @param {string} blockName  Full block name.
 * @param {Object} attributes Block attributes.
 * @return {boolean} True when stored.
 */
export function copyStyles( blockName, attributes ) {
	try {
		window.localStorage.setItem(
			KEY,
			JSON.stringify( { blockName, attributes: styleAttributes( attributes ) } ),
		);
		return true;
	} catch {
		// Private browsing, a full quota, or a locked-down browser. Copy failing is an
		// inconvenience; an exception escaping into the editor is not.
		return false;
	}
}

/**
 * What is on the clipboard, if anything.
 *
 * @return {{blockName: string, attributes: Object}|null} Clipboard contents.
 */
export function readStyles() {
	try {
		const raw = window.localStorage.getItem( KEY );
		if ( ! raw ) {
			return null;
		}
		const parsed = JSON.parse( raw );
		if ( typeof parsed?.blockName !== 'string' || typeof parsed?.attributes !== 'object' ) {
			return null;
		}
		return parsed;
	} catch {
		return null;
	}
}

/**
 * Styles to apply to a block of this type, or null when the clipboard holds something else.
 *
 * Identity and content are stripped again on the way out, not only on the way in: a clipboard
 * entry written by an older build could carry a `uniqueId`, and pasting one would give two blocks
 * the same instance class and therefore the same generated CSS.
 *
 * @param {string} blockName Full block name of the paste target.
 * @return {Object|null} Attributes to apply.
 */
export function pasteStyles( blockName ) {
	const stored = readStyles();
	if ( ! stored || stored.blockName !== blockName ) {
		return null;
	}
	return styleAttributes( stored.attributes );
}

/**
 * What "Reset styles" and "Paste and replace" leave alone, on top of NON_STYLE_ATTRIBUTES (ADR-157).
 *
 * Paste only ever *adds* values, so the clipboard could carry these harmlessly. A reset *clears*,
 * and clearing these would empty a query, stop a countdown, drop a Row's column count out of step
 * with its columns, or switch a visibility rule off — content and behavior, not looks. Undo still
 * reverts a reset in one step.
 */
export const KEEP_ON_RESET = Object.freeze( [
	'metadata',
	'images',
	'columns',
	'columnWidths',
	'postType',
	'perPage',
	'offset',
	'orderBy',
	'orderField',
	'orderNumeric',
	'taxQuery',
	'taxonomy',
	'terms',
	'termRelation',
	'relatedTo',
	'excludeShown',
	'allowSticky',
	'target',
	'mode',
	'endsAt',
	'since',
	'duration',
	'restartAfter',
	'campaign',
	'recurTime',
	'recurDays',
	'units',
	'labels',
	'onEnd',
	'redirectUrl',
	'value',
	'goal',
	'startValue',
	'prefix',
	'suffix',
	'valuePrefix',
	'valueSuffix',
	'levels',
	'markerText',
	'markerIcon',
	'iconName',
	'iconTitle',
	'ref',
	'listType',
	'start',
	'reversed',
	'headerRow',
	'headerColumn',
	'footerRow',
	'emphasizedRows',
	'faqSchema',
	'exclusive',
	'startCollapsed',
	'allLabel',
	'moreLabel',
	'lessLabel',
	'triggerType',
	'triggerImageId',
	'zoom',
	'conditions',
	'customCss',
	'hideOnDesktop',
	'hideOnTablet',
	'hideOnMobile',
	'hideInRail',
	'hideInDrawer',
	'pushToEnd',
] );

/**
 * The attributes a reset clears: every style currently set, as `undefined`.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Attributes to apply.
 */
export function resetStyles( attributes ) {
	return Object.fromEntries(
		Object.keys( styleAttributes( attributes ) )
			.filter( ( key ) => ! KEEP_ON_RESET.includes( key ) )
			.map( ( key ) => [ key, undefined ] ),
	);
}
