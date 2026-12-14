/**
 * Tab — one section of a Tabs+ block. ADR-038.
 *
 * A tab decides nothing about how it looks. Every design setting lives on the parent, the same
 * arrangement `accordion-pane` and `list-item` use and for the same reason: a six-tab block should
 * not cost six copies of a design.
 *
 * ## The canvas switches exactly as the page does
 *
 * `name` is emitted here as well as on the page, so the *browser* enforces one-open-at-a-time in
 * the editor too, from the same attribute, with no second implementation to disagree with the
 * first. Clicking a tab label in the canvas switches tabs because that is what clicking a
 * `<summary>` in a named group does — not because anything here listens for it.
 *
 * The single exception is below: clicking the tab that is *already* open is refused, or the block
 * ends up showing no content at all. That is the one thing `<details>` gets wrong for tabs, and it
 * is the reason the block now ships a small front-end runtime (ADR-038, amended).
 *
 * **One forced difference, and it is narrower than it first looks.** A tab holding the *selection
 * inside it* is held open, so that clicking into its content does not close the thing being edited.
 * A tab that is merely selected itself is **not** — and that distinction is the whole bug found
 * while building this.
 *
 * Clicking a label does two things at once: it selects the tab and it toggles the disclosure. When
 * selection also forced the tab open, the two raced — selection opened it, the click's own
 * activation closed it again, and React went on believing `open` was still true, so it never
 * corrected the DOM. Measured: clicking any label left *every* tab closed, a row of labels above
 * nothing.
 *
 * Dropping `isSelected` from the condition removes the race. Nothing is lost by it: content can
 * only be clicked into when it is already visible, so a tab whose inner blocks are being edited is
 * a tab that was open anyway.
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

import { InspectorShell, useBreakpoint } from '@jumpblocks/controls';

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
 * @param {Object}   props.context       Context published by the parent tabs block.
 * @param {Function} props.onReplace     Editor-provided; Enter makes the next tab with it.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId, context, onReplace } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const requested = context[ 'jumpblocks/tabsTitleTag' ] ?? 'h3';
	const TitleTag = TITLE_TAGS.includes( requested ) ? requested : 'h3';

	/*
	 * Editing *inside* this tab holds it open — not merely having it selected, which would race the
	 * click that selected it. `hasSelectedInnerBlock( …, true )` is the deep form, so the tab stays
	 * open while the caret is in a paragraph three levels inside it rather than snapping shut the
	 * moment focus leaves the label.
	 */
	const editing = useSelect(
		( select ) => select( blockEditorStore ).hasSelectedInnerBlock( clientId, true ),
		[ clientId ],
	);

	/*
	 * Is the previewed width one where this block stacks, and is it set to behave like an accordion
	 * there? The page answers this by reading `--jb-tabs-stacked`, which the media queries set; the
	 * canvas cannot, because the canvas is showing a *simulated* width rather than sitting at one.
	 * So the same two facts are read from block context and compared against the previewed
	 * breakpoint instead — the collapse point is a named breakpoint, not a number, on both sides.
	 */
	const [ breakpoint ] = useBreakpoint();
	const collapse = context[ 'jumpblocks/tabsCollapse' ] ?? 'mobile';
	const stacked =
		( 'mobile' === collapse && 'mobile' === breakpoint ) ||
		( 'tablet' === collapse && ( 'tablet' === breakpoint || 'mobile' === breakpoint ) );
	const accordion = stacked && false !== context[ 'jumpblocks/tabsStackedAccordion' ];

	/*
	 * Stacked and accordion: nothing is open to begin with, exactly as the page renders it.
	 *
	 * Principle 5 — a designer who switches the preview to mobile is told the truth about what a
	 * visitor meets there. The block stays workable because reaching *into* a tab still holds it
	 * open, which is the rule below and predates this.
	 */
	const initial = ! accordion && !! attributes.initiallyOpen;

	/*
	 * One piece of state drives `open`, and every change to the DOM writes back to it.
	 *
	 * The earlier version computed `open` as `editing || toggled`, which let the element and React
	 * disagree: the browser would close a tab the render function still considered open, and React
	 * — seeing no prop change — never put it back. A single source that `onToggle` always updates
	 * cannot drift, because the element's own state is what feeds it.
	 *
	 * Local, because switching tabs in the canvas is not a stored setting. Clicking a label here
	 * should behave like clicking it on the page, not rewrite `initiallyOpen` — that attribute is
	 * set from the parent's picker, and writing it on a click would make previewing a tab silently
	 * change which one a visitor lands on.
	 */
	const [ shown, setShown ] = useState( initial );

	// Follow the stored value when it changes underneath us — the picker on the parent writes it.
	useEffect( () => setShown( initial ), [ initial ] );

	// Reaching into a tab's content opens it, once, rather than overriding the render forever.
	useEffect( () => {
		if ( editing ) {
			setShown( true );
		}
	}, [ editing ] );

	const group = String( context[ 'jumpblocks/tabsGroup' ] ?? '' );

	const { getBlockIndex, getBlockOrder, getBlockRootClientId } = useSelect( blockEditorStore );
	const { insertBlock, updateBlockAttributes } = useDispatch( blockEditorStore );

	/*
	 * The same writes as the tabs block's "Open on load" list: one tab open, or none on purpose.
	 * On makes this the one. Off is the list's "None" where the tabs stack as an accordion; where
	 * they never do, the list has no "None", so the first other tab takes over instead.
	 */
	const setDefault = ( next ) => {
		const parent = getBlockRootClientId( clientId );
		const tabs = getBlockOrder( parent );
		const stacks =
			[ 'tablet', 'mobile' ].includes( collapse ) && false !== context[ 'jumpblocks/tabsStackedAccordion' ];
		const chosen = next ? clientId : ! stacks && tabs.find( ( id ) => id !== clientId );
		if ( ! next && ! stacks && ! chosen ) {
			return; // The only tab stays open.
		}
		updateBlockAttributes( parent, { startClosed: chosen ? undefined : true } );
		updateBlockAttributes( tabs, { initiallyOpen: false } );
		if ( chosen ) {
			updateBlockAttributes( chosen, { initiallyOpen: true } );
		}
	};

	const addAfter = () =>
		insertBlock(
			createBlock( metadata.name, { title: '' } ),
			getBlockIndex( clientId ) + 1,
			getBlockRootClientId( clientId ),
		);

	const blockProps = useBlockProps( {
		className: 'jb-tabs__pane',
		...( '' !== group ? { name: `jb-tabs-${ group.replace( /[^a-z0-9]/g, '' ) }` } : {} ),
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'jb-tabs__content' },
		{ template: [ [ 'jumpblocks/text', { content: '' } ] ] },
	);

	/*
	 * A real `<details>` rather than a div pretending to be one, so the canvas inherits the same
	 * box model, the same grid placement and the same `[open]` styling the page gets. Only the
	 * disclosure is forced, and only while this tab is being edited.
	 */
	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarSwitch
						label={ __( 'Open by default', 'jumpblocks' ) }
						icon={ seen }
						checked={ !! attributes.initiallyOpen && ! context[ 'jumpblocks/tabsStartClosed' ] }
						onChange={ setDefault }
					/>
					<ToolbarAdd label={ __( 'Add tab after', 'jumpblocks' ) } onClick={ addAfter } />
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
				 * `onToggle` rather than a click handler: the browser owns the state change and this
				 * only records what it did. Reading it back from the event keeps the two in step even
				 * when the group's `name` closes this tab because a sibling was opened — which is how
				 * exclusivity reaches the canvas without a line of code enforcing it.
				 *
				 * Never conditional. An ignored toggle is a toggle React does not know happened, and the
				 * element and the render function are then describing different tabs.
				 */
				onToggle={ ( event ) => setShown( event.currentTarget.open ) }
			>
				<summary
					className="jb-tabs__trigger"
					/*
					 * The canvas refuses to close the open tab, exactly as the front-end runtime does.
					 *
					 * On the `<summary>` rather than the `<details>`: the summary is the element that is
					 * activated, and Enter on it dispatches a real click — measured — so this one handler
					 * covers the pointer and the keyboard together. Selection still happens, because that
					 * is `mousedown`, so clicking the current tab focuses it and changes nothing else.
					 *
					 * Not shared with the runtime, because the two answer different questions: that is a
					 * document listener finding the tab from an arbitrary click; this is a component that
					 * already knows whether it is the open one.
					 */
					onClick={ ( event ) => {
						// …except when stacked as an accordion, where closing the last one is the
						// point. The front-end runtime asks the same question of the same two facts.
						if ( shown && ! accordion ) {
							event.preventDefault();
						}
					} }
				>
					<PaneTitleIcon attributes={ attributes } at="before" />
					<RichText
						tagName={ TitleTag }
						className="jb-tabs__title"
						value={ attributes.title ?? '' }
						onChange={ ( title ) => setAttributes( { title } ) }
						placeholder={ __( 'Tab label', 'jumpblocks' ) }
						allowedFormats={ [] }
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
				</summary>

				<div { ...innerBlocksProps } />
			</details>
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'tab-pane', paneIcon ),
	edit: Edit,
	/*
	 * `InnerBlocks.Content`, not `null` — the children are stored in the parent's serialized markup,
	 * and a `null` save drops them.
	 */
	save: () => <InnerBlocks.Content />,
} );
