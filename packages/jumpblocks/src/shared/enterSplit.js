/**
 * What the Enter key means in a JumpBlocks text field.
 *
 * **It means "next", never "line break".** That is the behavior every editor a designer has ever
 * used already has — core's paragraph, heading and list all do it — and a block that instead grows a
 * `<br>` is a block that quietly disagrees with the rest of the editor. Measured before this existed:
 * Text+ produced `First<br>Second` inside one block, and a list item swallowed the key entirely
 * and produced `OneTwo`.
 *
 * Shared rather than written per block, because the behavior is not a property of any one block —
 * it is a property of *editing text*. Four blocks carry a `RichText`, and four copies of this would
 * be four chances to disagree about the most-pressed key in the product.
 *
 * ## What "next" means depends on what the block is inside
 *
 * Splitting a block always produces two blocks of the same kind, which is right for a paragraph and
 * wrong at the end of one — nobody wants a trailing empty heading. So the *continuation* is a
 * separate question from the split, and each block answers it:
 *
 * | `continues` | Enter on an empty end | Used by |
 * | --- | --- | --- |
 * | `default` | the editor's default block, ready for anything | Text+ |
 * | `self` | another of the same block | list item, button |
 * | `after` | a default block *after* this one, leaving it intact | image caption |
 *
 * `self` is not a preference for the list: a list declares `allowedBlocks: [ 'jumpblocks/list-item' ]`,
 * so a paragraph is refused outright and the continuation has to be another item. `after` exists
 * because splitting an image in half is meaningless — a caption's "next" is a new block below the
 * figure, not half a picture.
 */

import { createBlock, getDefaultBlockName } from '@wordpress/blocks';

/**
 * The `RichText` props that make Enter behave.
 *
 * @param {Object}   options                     Options.
 * @param {string}   options.name                The block's own name.
 * @param {string}   options.clientId            This block's client id.
 * @param {Object}   options.attributes          Block attributes, carried onto the second half.
 * @param {Function} [options.onReplace]         Editor-provided; absent in some contexts.
 * @param {Function} [options.insertBlocksAfter] Editor-provided.
 * @param {string}   [options.identifier]        The attribute being edited.
 * @param {string}   [options.continues]         `default` | `self` | `after`.
 * @param {string}   [options.inherit]           `none` (a clean block) or `all` (the second half
 *                                               looks like the first). `all` still excludes
 *                                               `uniqueId` and the edited attribute.
 * @return {Object} Props to spread onto `RichText`.
 */
export function enterSplit( {
	name,
	clientId,
	attributes,
	onReplace,
	insertBlocksAfter,
	identifier = 'content',
	continues = 'default',
	inherit = 'none',
} ) {
	/*
	 * A caption never splits its block. Enter puts a fresh block below the figure and leaves the
	 * image alone, which is what "next" means when the thing you are typing in is an annotation
	 * rather than the content itself.
	 */
	if ( 'after' === continues ) {
		return {
			identifier,

			/*
			 * `__unstableOnSplitAtEnd`, and the underscores are not optional.
			 *
			 * `RichText` renames it internally — `__unstableOnSplitAtEnd: onSplitAtEnd` — so the
			 * pretty name is what the *handler* reads and the ugly one is the only thing the
			 * component accepts. Passing `onSplitAtEnd` is silently ignored: measured, Enter fell
			 * through to the line-break branch and produced `Cap<br>`.
			 *
			 * Read from the shipped `block-editor.js` of WordPress 7.0.4 rather than recalled. Being
			 * an unstable name it is exactly the kind of thing that moves, so it gets rechecked when
			 * core does — and if it ever vanishes, the failure is a caption that grows line breaks,
			 * which the spec below catches.
			 */
			__unstableOnSplitAtEnd: () =>
				insertBlocksAfter?.( createBlock( getDefaultBlockName() ?? 'core/paragraph' ) ),
		};
	}

	/**
	 * What a second half inherits.
	 *
	 * **`uniqueId` never crosses**, whatever the mode. Two blocks sharing one id share one generated
	 * stylesheet rule, so the copy would silently take the original's styling and then fight it — a
	 * bug that looks like a rendering glitch and is actually a duplicated identity.
	 *
	 * @return {Object} Attributes for the new block.
	 */
	const inherited = () => {
		if ( 'all' !== inherit ) {
			return {};
		}

		const { uniqueId, [ identifier ]: edited, ...rest } = attributes;

		return rest;
	};

	return {
		identifier,
		onReplace,

		/*
		 * `onRemove` is what makes Backspace on an empty block delete it rather than trap you in it.
		 * It arrives with splitting because it is the same idea running backwards, and a block that
		 * can be created by Enter and not removed by Backspace is a one-way door.
		 */
		onRemove: onReplace ? () => onReplace( [] ) : undefined,

		onSplit: ( value, isOriginal ) => {
			let block;

			if ( isOriginal || value ) {
				block = createBlock( name, { ...inherited(), [ identifier ]: value } );
			} else {
				// The empty tail. `self` where a sibling is the only legal thing — inside a list,
				// a paragraph is refused by `allowedBlocks` and the Enter would do nothing at all.
				block =
					'self' === continues
						? createBlock( name, inherited() )
						: createBlock( getDefaultBlockName() ?? name );
			}

			/*
			 * The original keeps its client id, which is what tells the editor this is the *same*
			 * block continuing rather than two new ones. Without it the selection jumps and undo
			 * records a replacement where the user performed a split.
			 */
			if ( isOriginal ) {
				block.clientId = clientId;
			}

			return block;
		},
	};
}

export default enterSplit;
