/**
 * Accordion Pane — one disclosure. ADR-031.
 *
 * A pane decides nothing about how it looks. Every design setting lives on the accordion, so this
 * file has no inspector and no style of its own, the same arrangement `list-item` uses and for the
 * same reason: a twelve-pane FAQ should not cost twelve copies of a design.
 *
 * ## The canvas opens and closes exactly as the page does
 *
 * Earlier this forced every pane open, on the reasoning that a closed pane hides its inner blocks and
 * makes them uneditable. That bought editability with a canvas that lied: five panes all open in the
 * editor, one open on the page, and no way to see the difference without publishing. Principle 5 says
 * the live view always reflects reality, and a disclosure widget that never discloses is the most
 * literal violation of it available.
 *
 * So the canvas mirrors the page: `open` comes from the same `initiallyOpen` and "start all closed"
 * the renderer reads, the summary toggles on click, and `name` is emitted when the group is exclusive
 * — which means the *browser* enforces one-open-at-a-time in the editor too, from the same attribute,
 * with none of it reimplemented.
 *
 * **One exception, and it is narrower than it first looks.** A pane holding the selection *inside
 * it* is held open, so clicking into its content does not close the thing being edited. A pane that
 * is merely selected itself is not.
 *
 * That distinction was a bug for as long as this block has shipped, found while building Tabs+
 * (ADR-038). Clicking a label does two things at once — it selects the pane and it toggles the
 * disclosure — and when selection also forced the pane open the two raced. Measured in the canvas:
 * clicking a closed pane left it closed, and only a *second* click opened it, because React went on
 * believing `open` was already true and never corrected the element.
 *
 * `open` now comes from one piece of state that every `toggle` event writes back to, so the element
 * and the render function cannot describe different panes. Nothing is lost by dropping `isSelected`:
 * content can only be clicked into when it is already visible.
 */

import { createBlock, registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	RichText,
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { page as paneIcon, seen } from '@wordpress/icons';

import { InspectorShell } from '@jumpblocks/controls';

import metadata from './block.json';
import { visibilitySection } from '../../shared/sections/visibility.js';
import { PaneTitleIcon, titleIconSection } from '../../shared/sections/titleIcon.js';
import { customCssSection } from '../../shared/sections/customCss.js';
import { enterSplit } from '../../shared/enterSplit.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { brandedCore } from '../../shared/icons.js';
import { ToolbarAdd, ToolbarGroup, ToolbarSwitch } from '../../shared/toolbar/index.js';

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
	return [ titleIconSection(), visibilitySection(), customCssSection() ];
}

const TITLE_TAGS = [ 'div', 'h2', 'h3', 'h4', 'h5', 'h6' ];

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @param {Object}   props.context       Context published by the parent accordion.
 * @param {Function} props.onReplace     Editor-provided; Enter makes the next pane with it.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId, context, onReplace } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const requested = context[ 'jumpblocks/accordionTitleTag' ] ?? 'h3';
	const TitleTag = TITLE_TAGS.includes( requested ) ? requested : 'h3';
	const hasIcon = 'none' !== ( context[ 'jumpblocks/accordionIcon' ] ?? 'chevron' );

	// The parent's "start with all panes collapsed" wins, exactly as `render.php` resolves it.
	const initial =
		! context[ 'jumpblocks/accordionStartCollapsed' ] && !! attributes.initiallyOpen;

	/*
	 * Editing this pane holds it open. `hasSelectedInnerBlock( …, true )` is the deep form, so the
	 * pane stays open while the caret is in a paragraph three levels inside it rather than snapping
	 * shut the moment focus leaves the summary.
	 */
	const editing = useSelect(
		( select ) => select( blockEditorStore ).hasSelectedInnerBlock( clientId, true ),
		[ clientId ],
	);

	/*
	 * One piece of state drives `open`, and every change to the element writes back to it. Computing
	 * `open` as `editing || toggled` let the two disagree, which is the defect described above.
	 *
	 * Local, because the visitor's toggle is not a stored setting — clicking a summary in the canvas
	 * should behave like clicking it on the page, not rewrite `initiallyOpen`. That attribute is set
	 * from the accordion's picker, and a click here writing to it would make previewing a pane
	 * silently change what the page does.
	 */
	const [ shown, setShown ] = useState( initial );

	// Follow the stored value when it changes underneath us — the picker on the parent writes it.
	useEffect( () => setShown( initial ), [ initial ] );

	// Reaching into a pane's content opens it, once, rather than overriding the render forever.
	useEffect( () => {
		if ( editing ) {
			setShown( true );
		}
	}, [ editing ] );

	/*
	 * `name` in the canvas as well as on the page, so the exclusive group is enforced here by the
	 * same mechanism — opening one pane closes its siblings in the editor exactly as it will for a
	 * visitor, and there is no second implementation to disagree with the first.
	 */
	const group = context[ 'jumpblocks/accordionGroup' ] ?? '';
	const exclusive = !! context[ 'jumpblocks/accordionExclusive' ] && '' !== group;

	const { getBlockIndex, getBlockOrder, getBlockRootClientId } = useSelect( blockEditorStore );
	const { insertBlock, updateBlockAttributes } = useDispatch( blockEditorStore );

	// Same rule as the accordion's "Open on load" list: with one open at a time, opening this closes the rest.
	const setInitiallyOpen = ( next ) => {
		if ( next && !! context[ 'jumpblocks/accordionExclusive' ] ) {
			updateBlockAttributes( getBlockOrder( getBlockRootClientId( clientId ) ), { initiallyOpen: false } );
		}
		updateBlockAttributes( clientId, { initiallyOpen: next } );
	};

	const addAfter = () =>
		insertBlock(
			createBlock( metadata.name, { title: '' } ),
			getBlockIndex( clientId ) + 1,
			getBlockRootClientId( clientId ),
		);

	const blockProps = useBlockProps( {
		className: 'jb-accordion__pane',
		...( exclusive ? { name: `jb-acc-${ group.replace( /[^a-z0-9]/g, '' ) }` } : {} ),
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'jb-accordion__content' },
		{ template: [ [ 'jumpblocks/text', { content: '' } ] ] },
	);

	/*
	 * A real `<details open>` rather than a div pretending to be one, so the canvas inherits the
	 * same box model, the same summary layout and the same `[open]` icon state the page gets —
	 * only the disclosure is forced.
	 */
	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarSwitch
						label={ __( 'Open on page load', 'jumpblocks' ) }
						icon={ seen }
						checked={ !! attributes.initiallyOpen }
						onChange={ setInitiallyOpen }
					/>
					<ToolbarAdd label={ __( 'Add pane after', 'jumpblocks' ) } onClick={ addAfter } />
				</ToolbarGroup>
			</BlockControls>

			<InspectorControls>
				<InspectorShell
					attributes={ attributes }
					setAttributes={ setAttributes }
					panels={ panePanels() }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<details
				{ ...blockProps }
				open={ shown }
				/*
				 * `onToggle` rather than a click handler: the browser owns the state change, and this
				 * only records what it did. Reading it back from the event keeps the two in step even
				 * when the group's `name` closes this pane because a sibling was opened.
				 *
				 * **Ignored while editing**, because opening the pane *is* the editing exception — and
				 * the browser fires `toggle` for it just as it does for a click. Recording that as the
				 * designer's choice left a pane stuck open after it was deselected: measured, selecting
				 * pane 3 and clicking away left it open on a canvas that should have shown it closed,
				 * which is the parity this whole change exists to get.
				 */
				onToggle={ ( event ) => setShown( event.currentTarget.open ) }
			>
				<summary className="jb-accordion__trigger">
					<PaneTitleIcon attributes={ attributes } at="before" />
					<RichText
						tagName={ TitleTag }
						className="jb-accordion__title"
						value={ attributes.title ?? '' }
						onChange={ ( title ) => setAttributes( { title } ) }
						placeholder={ __( 'Pane title', 'jumpblocks' ) }
						{ ...enterSplit( {
							name: metadata.name,
							clientId,
							attributes,
							onReplace,
							identifier: 'title',
							continues: 'self',
						} ) }
					/>
					<PaneTitleIcon attributes={ attributes } at="after" />

					{ /*
					   * The badge marks *open on load*, which is no longer the same thing as being open.
					   *
					   * A pane held open because it is selected looks identical to one that opens for a
					   * visitor, so it reads `initial` rather than `open` — otherwise the badge would
					   * appear on whatever you happened to be editing and mean nothing.
					   */ }
					{ initial && (
						<span className="jb-accordion__initial" aria-hidden="true">
							{ __( 'Open on load', 'jumpblocks' ) }
						</span>
					) }

					{ hasIcon && <span className="jb-accordion__icon" aria-hidden="true" /> }
				</summary>

				<div { ...innerBlocksProps } />
			</details>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'accordion-pane', paneIcon ),
	edit: Edit,
	/*
	 * `InnerBlocks.Content`, not `null`.
	 *
	 * The block is dynamic, so it was tempting to save nothing — but the *children* are stored in
	 * the parent's serialized markup, and a `null` save drops them. Measured: an accordion built in
	 * the editor and published came back as `<div class="jb-accordion"></div>` with every pane gone.
	 * Every other block here that holds children does the same thing for the same reason.
	 */
	save: () => <InnerBlocks.Content />,
} );
