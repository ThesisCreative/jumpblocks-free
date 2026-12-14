/**
 * Header Setup in the block editor: tier 1, JumpBlocks on any theme. ADR-129 §5–6.
 *
 * The wizard opens from the Header block, so it already knows which header to fill: Create replaces
 * that block, and nothing else, in one step the editor's Undo reverts. There is no "active" header
 * and nothing is set aside here; that is Jumpstarter's (tiers 2 and 3).
 *
 * - **An empty Header block** (still exactly its template: a Drawer holding an empty Navigation,
 *   with no settings on any of them) shows a placeholder instead: Jumpstart your header · Choose a pattern · Start blank.
 * - **A filled one** offers "Run Header Setup" in its toolbar and a Header Setup panel in the
 *   sidebar.
 * - **Choose a header** (core's template part start screen, block themes) lists a "Jumpstart your
 *   header" pattern (`Content\Patterns`): an empty Header block, whose placeholder opens the wizard.
 *   One click more than opening it on insert, accepted (Michael, 2026-11-22).
 *
 * Wording: "menu button" and "menu panel"; Conditional headers are never mentioned in tier 1.
 */

import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState, useSyncExternalStore } from '@wordpress/element';
import { registerPlugin } from '@wordpress/plugins';
import { getBlockType, parse, serialize } from '@wordpress/blocks';
import apiFetch from '@wordpress/api-fetch';
import {
	BlockControls,
	store as blockEditorStore,
	useBlockEditContext,
	useBlockProps,
} from '@wordpress/block-editor';
import { Button, Modal, Placeholder, Spinner, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { store as noticesStore } from '@wordpress/notices';
import { __, sprintf } from '@wordpress/i18n';

import { BlockPatternsList, UI } from '@jumpblocks/controls';
import { Wizard, useSiteData } from '@jumpblocks/header-setup';

import './editor.css';
import './switch.js';
import './launch.js';

/** Header blocks the editor was told to leave blank ("Start blank"), for this session. */
const blank = new Set();

/*
 * Which Header block the wizard is open for. Outside any block on purpose: Create replaces the
 * block it was opened from, and a modal owned by that block would close with it before Done shows.
 * `WizardHost` (a registered plugin, so it is in both the post and site editors) renders it.
 */
let wizardFor = null;
const listeners = new Set();
const openWizard = ( next ) => {
	wizardFor = next;
	listeners.forEach( ( listener ) => listener() );
};
const subscribe = ( listener ) => {
	listeners.add( listener );
	return () => listeners.delete( listener );
};

/** Attributes an untouched block gets too: ours at insert, and core's note of its pattern or name. */
const BOOKKEEPING = [ 'uniqueId', 'schemaVersion', 'metadata' ];

/**
 * Is every setting on this block still its default?
 *
 * @param {Object} block            A block.
 * @param {string} block.name       Its name.
 * @param {Object} block.attributes Its attributes.
 * @return {boolean} True when nothing has been set.
 */
const isUnset = ( { name, attributes } ) => {
	const schema = getBlockType( name )?.attributes ?? {};
	return Object.entries( attributes ).every(
		( [ key, value ] ) =>
			BOOKKEEPING.includes( key ) || undefined === value || JSON.stringify( value ) === JSON.stringify( schema[ key ]?.default ),
	);
};

/**
 * Is this Header block still exactly its template: a Drawer holding an empty Navigation, none of
 * them with a setting? The placeholder replaces the block's own edit, so over a header that has
 * settings it would hide them.
 *
 * @param {Object|null} header The Header block.
 * @return {boolean} True when there is nothing in it yet.
 */
const isEmptyHeader = ( header ) => {
	const [ drawer, ...rest ] = header?.innerBlocks ?? [];
	return (
		'jumpblocks/header-drawer' === drawer?.name &&
		0 === rest.length &&
		drawer.innerBlocks.length <= 1 &&
		drawer.innerBlocks.every( ( block ) => 'jumpblocks/navigation' === block.name && 0 === block.innerBlocks.length ) &&
		[ header, drawer, ...drawer.innerBlocks ].every( isUnset )
	);
};

/**
 * The wizard, full screen over the editor.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.clientId The Header block it fills.
 * @param {boolean}  props.filled   Whether that block already has a header in it.
 * @param {Function} props.onClose  Close it.
 * @return {Element} The modal.
 */
function WizardModal( { clientId, filled: startsFilled, onClose } ) {
	const site = useSiteData();
	// What Create replaces. After the first run, that is everything the run made: its header and any
	// row above it. Nothing can be edited between runs, so that row is never someone's own.
	const [ targets, setTargets ] = useState( [ clientId ] );
	const [ filled, setFilled ] = useState( startsFilled );
	// Orange sticky, decided (Michael, 2026-11-22): Review warns, and can save the header being
	// replaced as a pattern first, since Undo is lost once the page is saved and reloaded.
	// On by default (SPEC.md, 2 Dec 2026): the header being replaced is kept unless switched off.
	const [ saveOld, setSaveOld ] = useState( true );
	const current = useSelect( ( select ) => select( blockEditorStore ).getBlocksByClientId( targets ), [ targets ] );
	const { replaceBlocks, selectBlock } = useDispatch( blockEditorStore );
	const { createSuccessNotice } = useDispatch( noticesStore );
	const { undo } = useDispatch( 'core/editor' );
	const urls = window.jumpBlocksDesign?.headerSetup ?? {};

	const create = async ( recipe ) => {
		// `replaceBlocks()` does nothing, and reports nothing, when a block is gone.
		if ( ! current.every( Boolean ) ) {
			throw new Error( __( 'The Header block is no longer on the page. Close Header Setup, select a Header block and try again.', 'jumpblocks' ) );
		}
		let saved = '';
		if ( filled && saveOld ) {
			saved = sprintf(
				/* translators: %s: today's date, e.g. Nov 22. */
				__( 'Header before Header Setup, %s', 'jumpblocks' ),
				new Date().toLocaleDateString( undefined, { month: 'short', day: 'numeric' } ),
			);
			// An unsynced pattern: inserting it later copies the old header back in, nothing linked.
			await apiFetch( { path: '/wp/v2/blocks', method: 'POST', data: { title: saved, content: serialize( current ), status: 'publish', meta: { wp_pattern_sync_status: 'unsynced' } } } );
		}
		const built = await apiFetch( { path: '/jumpblocks/v1/header-recipe/build', method: 'POST', data: { recipe } } );
		const blocks = parse( built.markup );
		// The row above the header (if any) and the header, in place of what was there.
		replaceBlocks( targets, blocks );
		setTargets( blocks.map( ( block ) => block.clientId ) );
		setFilled( true );
		// The next run starts with it on again (SPEC.md: on by default).
		setSaveOld( true );
		const header = blocks.find( ( block ) => 'jumpblocks/header' === block.name );
		return { header: header?.clientId, notices: built.notices ?? [], saved };
	};

	const backToEditor = ( done ) => {
		onClose();
		if ( done.header ) {
			selectBlock( done.header );
		}
		createSuccessNotice( __( 'Header built with Header Setup.', 'jumpblocks' ), {
			type: 'snackbar',
			actions: [ { label: __( 'Undo', 'jumpblocks' ), onClick: () => undo?.() } ],
		} );
	};

	return (
		<Modal title={ __( 'Header Setup', 'jumpblocks' ) } onRequestClose={ onClose } isFullScreen className="jb-hs-modal">
			{ site.loaded ? (
				<Wizard
					surface="editor"
					sitePages={ site.pages }
					menus={ site.menus }
					pro={ { mega: !! urls.pro?.mega } }
					urls={ { jumpblocksPro: urls.jumpblocksPro, addPage: urls.addPage } }
					notice={
						filled
							? __( 'This replaces the header you are editing. Undo in the editor puts it back, but only until the page is saved and reloaded.', 'jumpblocks' )
							: __( 'This fills the Header block you are editing.', 'jumpblocks' )
					}
					reviewExtra={
						filled && (
							<UI.Row label={ __( 'Save the current header as a pattern first', 'jumpblocks' ) } layout="inline" state="set">
								<UI.Switch label={ __( 'Save the current header as a pattern first', 'jumpblocks' ) } checked={ saveOld } onChange={ setSaveOld } state="set" />
							</UI.Row>
						)
					}
					onCreate={ create }
					onExit={ onClose }
					exitLabel={ __( 'Back to the editor', 'jumpblocks' ) }
					renderDone={ ( done, { runAgain } ) => (
						<div className="jb-hs-done">
							<h2 className="jb-hs-title" tabIndex={ -1 } ref={ ( el ) => el?.focus() }>
								{ __( 'Your header is ready', 'jumpblocks' ) }
							</h2>
							<p>{ __( 'The Header block you were editing now holds it. Everything in it is an ordinary block you can change.', 'jumpblocks' ) }</p>
							{ done.saved && (
								<p className="jb-hs-notice">
									{ sprintf(
										/* translators: %s: a pattern's name. */
										__( 'The old header is saved as the pattern “%s”. Insert it from Patterns in the block inserter to bring it back.', 'jumpblocks' ),
										done.saved,
									) }
								</p>
							) }
							{ done.notices.map( ( text ) => (
								<p key={ text } className="jb-hs-help">
									{ text }
								</p>
							) ) }
							<p className="jb-hs-done__actions">
								<Button variant="primary" onClick={ () => backToEditor( done ) }>
									{ __( 'Back to the editor', 'jumpblocks' ) }
								</Button>
								<Button variant="secondary" onClick={ runAgain }>
									{ __( 'Run the wizard again', 'jumpblocks' ) }
								</Button>
							</p>
						</div>
					) }
				/>
			) : (
				<Spinner />
			) }
		</Modal>
	);
}

/**
 * JumpBlocks' own header patterns, to choose from in place of the wizard.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.clientId The Header block.
 * @param {Function} props.onClose  Close it.
 * @return {Element} The modal.
 */
function PatternModal( { clientId, onClose } ) {
	const patterns = useSelect(
		( select ) =>
			( select( blockEditorStore ).getPatternsByBlockTypes( 'core/template-part/header' ) ?? [] ).filter(
				( pattern ) => pattern.name.startsWith( 'jumpblocks/header-' ) && 'jumpblocks/header-setup' !== pattern.name,
			),
		[],
	);
	const { replaceBlocks } = useDispatch( blockEditorStore );
	return (
		<Modal title={ __( 'Choose a header pattern', 'jumpblocks' ) } onRequestClose={ onClose } size="large">
			<BlockPatternsList
				blockPatterns={ patterns }
				shownPatterns={ patterns }
				onClickPattern={ ( pattern, blocks ) => {
					replaceBlocks( clientId, blocks );
					onClose();
				} }
				label={ __( 'Header patterns', 'jumpblocks' ) }
			/>
		</Modal>
	);
}

/**
 * The placeholder an empty Header block shows. Its own component, so `useBlockProps` runs only for
 * it: the Header block's own Edit calls it otherwise, and a block may call it once.
 *
 * @param {Object}   props         Props.
 * @param {Function} props.onOpen  `( 'wizard' | 'patterns' ) => void`.
 * @param {Function} props.onBlank Start blank.
 * @param {Element}  props.modals  The modals, rendered beside it.
 * @return {Element} The placeholder.
 */
function EmptyHeader( { onOpen, onBlank, modals } ) {
	const blockProps = useBlockProps( { className: 'jb-hs-placeholder-host' } );
	return (
		<div { ...blockProps }>
			<Placeholder
				label={ __( 'Header', 'jumpblocks' ) }
				instructions={ __( 'Answer a dozen questions and JumpBlocks builds this header for you, with a live preview. Or start from a pattern.', 'jumpblocks' ) }
				className="jb-hs-placeholder"
			>
				<Button variant="primary" onClick={ () => onOpen( 'wizard' ) }>
					{ __( 'Jumpstart your header', 'jumpblocks' ) }
				</Button>
				<Button variant="secondary" onClick={ () => onOpen( 'patterns' ) }>
					{ __( 'Choose a pattern', 'jumpblocks' ) }
				</Button>
				<Button variant="tertiary" onClick={ onBlank }>
					{ __( 'Start blank', 'jumpblocks' ) }
				</Button>
			</Placeholder>
			{ modals }
		</div>
	);
}

/**
 * The Header block's edit, with Header Setup around it.
 *
 * @param {Object}   props           Block edit props.
 * @param {Function} props.BlockEdit The block's own edit.
 * @return {Element} The edit.
 */
function HeaderWithSetup( { BlockEdit, ...props } ) {
	const { clientId, isSelected } = props;
	const empty = useSelect( ( select ) => isEmptyHeader( select( blockEditorStore ).getBlock( clientId ) ), [ clientId ] );
	const [ open, setOpen ] = useState( null );
	const [ , rerender ] = useState( 0 );

	const modals = (
		<>
			{ 'patterns' === open && <PatternModal clientId={ clientId } onClose={ () => setOpen( null ) } /> }
		</>
	);

	if ( empty && ! blank.has( clientId ) ) {
		return (
			<EmptyHeader
				onOpen={ ( which ) => ( 'wizard' === which ? openWizard( { clientId, filled: false } ) : setOpen( which ) ) }
				onBlank={ () => {
					blank.add( clientId );
					rerender( ( n ) => n + 1 );
				} }
				modals={ modals }
			/>
		);
	}

	return (
		<>
			<BlockEdit { ...props } />
			{ isSelected && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton onClick={ () => openWizard( { clientId, filled: ! empty } ) }>{ __( 'Run Header Setup', 'jumpblocks' ) }</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
			{ modals }
		</>
	);
}

const withHeaderSetup = createHigherOrderComponent(
	( BlockEdit ) => ( props ) => ( 'jumpblocks/header' === props.name ? <HeaderWithSetup { ...props } BlockEdit={ BlockEdit } /> : <BlockEdit { ...props } /> ),
	'withHeaderSetup',
);

addFilter( 'editor.BlockEdit', 'jumpblocks/header-setup', withHeaderSetup );

/**
 * The Header Setup section's one row: a line and a button. Reads its block from the edit context,
 * since a section descriptor is built once per block name.
 *
 * @return {Element} The row.
 */
function SetupRow() {
	const { clientId } = useBlockEditContext();
	const empty = useSelect( ( select ) => isEmptyHeader( select( blockEditorStore ).getBlock( clientId ) ), [ clientId ] );
	return (
		<div className="jb-hs-panel">
			<p className="jb-hs-panel__text">
				{ empty
					? __( 'Answer a dozen questions to build this header.', 'jumpblocks' )
					: __( 'Replace this header with one built from a dozen questions. Undo puts this one back.', 'jumpblocks' ) }
			</p>
			<Button variant="secondary" onClick={ () => openWizard( { clientId, filled: ! empty } ) }>
				{ empty ? __( 'Jumpstart your header', 'jumpblocks' ) : __( 'Run Header Setup', 'jumpblocks' ) }
			</Button>
		</div>
	);
}

/*
 * The sidebar's Header Setup section: first in the Layout tab, so it is the first thing a selected
 * header offers (the prototype's sidebar), not a panel below every Layout section.
 */
addFilter( 'jumpblocks.panelSections', 'jumpblocks/header-setup', ( panels, blockName ) =>
	'jumpblocks/header' === blockName
		? [
			{
				id: 'headerSetup',
				tab: 'layout',
				title: __( 'Header Setup', 'jumpblocks' ),
				controls: [ { id: 'headerSetup', attributes: [], library: true, label: __( 'Header Setup', 'jumpblocks' ), keywords: 'header setup wizard jumpstart rebuild', render: () => <SetupRow /> } ],
			},
			...panels,
		]
		: panels,
);

/**
 * Renders the wizard for whichever Header block asked.
 *
 * @return {Element|null} The modal, or nothing.
 */
function WizardHost() {
	const current = useSyncExternalStore( subscribe, () => wizardFor );
	return current ? <WizardModal clientId={ current.clientId } filled={ current.filled } onClose={ () => openWizard( null ) } /> : null;
}

registerPlugin( 'jumpblocks-header-setup', { render: WizardHost } );
