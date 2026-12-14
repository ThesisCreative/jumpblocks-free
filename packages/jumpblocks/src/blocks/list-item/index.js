/**
 * List Item+ — one item, and nothing else. ADR-028.
 *
 * It has no inspector and no styling of its own: every design setting lives on the list and applies
 * to all items. That is what keeps a fifty-item list cheap, and it is why this file is short.
 *
 * **Editing behavior comes from core**, not from here. `supports.splitting` gives Enter-makes-an-item,
 * Backspace-at-the-start merges, and Tab/Shift+Tab indent and outdent — six modules of core's that
 * would each be a place to get selection handling subtly wrong (Principle 2).
 */

import { registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import {
	InnerBlocks,
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import { listItem as listItemIcon } from '@wordpress/icons';

import { InspectorShell } from '@jumpblocks/controls';

import metadata from './block.json';
import { fallbackSave, withFallback } from '../../shared/fallbackSave.js';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { enterSplit } from '../../shared/enterSplit.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { IconMark, findIcon } from '../../shared/IconMark.js';
import { brandedCore } from '../../shared/icons.js';

const SCHEMA_VERSION = 1;

/**
 * The only inspector these panes have, and it holds one section.
 *
 * They were left out of the visibility rollout because they have no panel to hang a section on
 * (CLAUDE.md, Milestone 5 item 3). That is now the reason they get one: a pane a designer cannot
 * hide on a phone is a pane they have to delete, and the parent's own Visibility section hides the
 * whole block rather than one of its children.
 *
 * @return {Array} Panel definitions for `InspectorShell`.
 */
function panePanels() {
	return [ visibilitySection(), customCssSection() ];
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @param {Object}   props.context       Context published by the parent list.
 * @param {Function} props.onReplace     Editor-provided; Enter makes the next item with it.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId, context, onReplace } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const ordered = 'ordered' === ( context[ 'jumpblocks/listType' ] ?? 'unordered' );
	const icon =
		! ordered && 'icon' === context[ 'jumpblocks/listMarker' ]
			? findIcon( context[ 'jumpblocks/listIcon' ] )
			: undefined;

	const blockProps = useBlockProps( { className: 'jb-list__item' } );

	return (
		<>
			<InspectorControls>
				<InspectorShell
					attributes={ attributes }
					setAttributes={ setAttributes }
					panels={ panePanels() }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<li { ...blockProps }>
				{ /*
				   * Drawn from the same context `render.php` reads, so the canvas and the page cannot
				   * disagree about which marker this item has — and decorative in both, because a marker
				   * repeating down a list says nothing its text does not.
				   */ }
				{ icon && (
					<span className="jb-list__marker" aria-hidden="true">
						<IconMark body={ icon.body }
							viewBox={ icon.viewBox }
							color={ icon.color } />
					</span>
				) }

				<RichText
					tagName="span"
					className="jb-list__text"
					value={ attributes.content ?? '' }
					onChange={ ( content ) => setAttributes( { content } ) }
					placeholder={ __( 'List item', 'jumpblocks' ) }
					/*
					 * Enter makes the next item. `self` rather than the default block because a list
					 * declares `allowedBlocks: [ 'jumpblocks/list-item' ]` — a paragraph is refused
					 * outright, so anything else would make Enter do nothing at all, which is exactly
					 * what it did before this.
					 */
					{ ...enterSplit( {
						name: metadata.name,
						clientId,
						attributes,
						onReplace,
						continues: 'self',
					} ) }
				/>

				{ /*
				   * A nested list is a child of the *item*, not of the list — core's own model, verified
				   * in its source. `renderAppender={ false }` because a nested list is created by
				   * indenting an item, never by an appender inside one.
				   */ }
				<InnerBlocks renderAppender={ false } />
			</li>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'list-item', listItemIcon ),
	edit: Edit,
	save: fallbackSave( 'jumpblocks/list-item', true ),
	deprecated: withFallback( metadata ),
} );
