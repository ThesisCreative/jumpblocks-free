/**
 * Buttons+ — one or more Buttons+ arranged together. ADR-023.
 *
 * Named for its children rather than for the container, the way `core/buttons` is: what a designer
 * is looking for in the inserter is "a button", and "Buttons+" is where that lives. Renamed from
 * "Button Group" on 2026-08-09 with the same change that made it the only entry point.
 *
 * **The Group owns arrangement and nothing else.** No background, no border, no shadow, and so no
 * Styles tab. A group that needs a surface nests inside a Row. That boundary is what makes the two
 * panels legible: anything visual is on the button, anything about placement is here.
 *
 * **Every Button+ lives here, and this is the only way to insert one.** *Amended 2026-08-09 —
 * ADR-023 originally allowed a standalone button.* The button declares `parent`, matching Column
 * inside Row (ADR-020) and `core/button` inside `core/buttons`, so the plugin has one containment
 * rule rather than two a designer has to memorize per block.
 *
 * A single-button *variation* briefly existed so "Button+" stayed in the inserter. It was
 * removed on the same day: two entries producing the same structure is the duplication this change
 * set out to delete, and one entry named for what it holds is clearer than two named for how many.
 */

import { registerBlockType, createBlock } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { ToolbarButton } from '@wordpress/components';
import { row, stack } from '@wordpress/icons';

import { InspectorShell, toCss, resolve, setAt, useBreakpoint } from '@jumpblocks/controls';

import metadata from './block.json';
import { StyleClipboardMenu } from '../../shared/StyleClipboardMenu.js';
import { BreakpointBadge, ToolbarAdd, ToolbarChoice, ToolbarGroup, addText, toolbarIcon } from '../../shared/toolbar/index.js';
import { buttonsPanels } from './panels.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { buttonGroupIcon } from '../../shared/icons.js';
import './style.css';

const SCHEMA_VERSION = 1;

/**
 * A new group starts with **one** button.
 *
 * It started with two, on the reasoning that "one button is not a group". That held while a lone
 * Button+ was separately insertable; once this block became the *only* way to reach a button
 * (2026-08-09), a two-button default made the common case — a single call to action — start with a
 * deletion. Adding the second button is one click; removing an unwanted one is a click plus
 * noticing it is there.
 *
 * `core/buttons` does the same, and its template is `[ [ 'core/button' ] ]` — read from
 * `wp-includes/js/dist/block-library.min.js` in WordPress 7.0.3 rather than assumed.
 */
// No seeded text: the button's own "Add text…" placeholder shows, and typing replaces it. A seeded
// "Button" put the caret mid-word and saved "ButBook nowton" (disco blk-08).
const TEMPLATE = [ [ 'jumpblocks/button' ] ];

/** Justify on the toolbar, with the sidebar's drawings (ADR-157). */
const TOOLBAR_JUSTIFY = [
	{ value: 'start', label: __( 'Left', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignLeft' ) },
	{ value: 'center', label: __( 'Center', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignCenter' ) },
	{ value: 'end', label: __( 'Right', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignRight' ) },
	{ value: 'space-between', label: __( 'Spread', 'jumpblocks' ), icon: toolbarIcon( 'kit:alignSpread' ) },
];

/**
 * The editor preview, mirroring what `render.php` and `Styles\Flow` emit.
 *
 * Inline properties on the block's own wrapper, which is the rule that keeps the canvas honest: a
 * per-child declaration would exist on the page and nowhere here (Principle 5).
 *
 * @param {Object} attributes Block attributes.
 * @param {string} breakpoint Active breakpoint.
 * @return {Object} Inline style.
 */
function previewStyle( attributes, breakpoint ) {
	const at = ( key ) => toCss( resolve( attributes[ key ], breakpoint ) );
	const direction = resolve( attributes.direction, breakpoint ) ?? 'row';
	const axis = 'stack' === direction ? 'column' : 'row';

	return {
		flexDirection: attributes.reverse ? `${ axis }-reverse` : axis,
		justifyContent: at( 'justifyContent' ),
		alignItems: at( 'alignItems' ),
		columnGap: at( 'columnGap' ),
		rowGap: at( 'rowGap' ),
		paddingBlockStart: at( 'paddingBlockStart' ),
		paddingBlockEnd: at( 'paddingBlockEnd' ),
		paddingInlineStart: at( 'paddingInlineStart' ),
		paddingInlineEnd: at( 'paddingInlineEnd' ),
		marginBlockStart: at( 'marginBlockStart' ),
		marginBlockEnd: at( 'marginBlockEnd' ),
		marginInlineStart: at( 'marginInlineStart' ),
		marginInlineEnd: at( 'marginInlineEnd' ),
	};
}

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @param {string}   props.clientId      Block client id.
 * @return {Element} The editor UI.
 */
function Edit( { attributes, setAttributes, clientId } ) {
	useUniqueId( { clientId, attributes, setAttributes } );
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );

	const [ breakpoint ] = useBreakpoint();

	const children = useSelect(
		( select ) => select( 'core/block-editor' ).getBlocks( clientId ),
		[ clientId ],
	);
	const isEmpty = 0 === children.length;

	const { insertBlock } = useDispatch( 'core/block-editor' );

	/**
	 * Add a button by **duplicating the last one**, not by inserting a default.
	 *
	 * A second call to action is nearly always a sibling of the first — same size, same treatment,
	 * different words. Inserting a pristine button means re-doing that styling by hand and, worse,
	 * getting it subtly wrong. Copying carries every attribute across, so the only thing left to
	 * change is the label, which is the thing you actually wanted to change.
	 *
	 * `uniqueId` is deliberately dropped: it scopes the instance's generated CSS, so two buttons
	 * sharing one would share a stylesheet and the second would silently take the first's styling
	 * forever after. `useUniqueId()` mints a fresh one on mount.
	 */
	const addButton = () => {
		const last = children[ children.length - 1 ];
		const { uniqueId: _drop, ...inherited } = last?.attributes ?? {};

		insertBlock(
			createBlock( 'jumpblocks/button', last ? inherited : {} ),
			children.length,
			clientId,
			false,
		);
	};

	const stacked = 'stack' === resolve( attributes.direction, breakpoint );

	const blockProps = useBlockProps( {
		className: `jb-buttons-block${ isEmpty ? ' is-empty' : '' }`,
		style: previewStyle( attributes, breakpoint ),
	} );

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		allowedBlocks: [ 'jumpblocks/button' ],
		template: TEMPLATE,
		renderAppender: isEmpty
			? InnerBlocks.ButtonBlockAppender
			: InnerBlocks.DefaultBlockAppender,
	} );

	return (
		<>
			<BlockControls>
				{ /* Both write at the active breakpoint, as the sidebar does. */ }
				<ToolbarGroup>
					<ToolbarChoice
						label={ __( 'Justify', 'jumpblocks' ) }
						responsive
						options={ TOOLBAR_JUSTIFY }
						value={ resolve( attributes.justifyContent, breakpoint ) }
						fallback="start"
						onChange={ ( next ) => setAttributes( { justifyContent: setAt( attributes.justifyContent, breakpoint, next ) } ) }
					/>
					{ /* One button whose icon is the current direction (core's Row and Stack); a click flips it. */ }
					<ToolbarButton
						className="jb-toolbar-button jb-tb-button"
						icon={ stacked ? stack : row }
						label={ stacked ? __( 'Stacked', 'jumpblocks' ) : __( 'Side by side', 'jumpblocks' ) }
						showTooltip
						onClick={ () => setAttributes( { direction: setAt( attributes.direction, breakpoint, stacked ? 'row' : 'stack' ) } ) }
					>
						<BreakpointBadge responsive />
					</ToolbarButton>
				</ToolbarGroup>

				<ToolbarGroup>
					{ /*
					 * On the group rather than on the button, because "add another" is a statement
					 * about the set. Reached from the child too — selecting a button shows its
					 * parent's toolbar one level up, which is core's own behavior.
					 */ }
					<ToolbarAdd
						label={ __( 'Add button', 'jumpblocks' ) }
						text={ addText( __( 'Button', 'jumpblocks' ) ) }
						onClick={ addButton }
					/>
				</ToolbarGroup>

				<StyleClipboardMenu
					blockName={ metadata.name }
					blockTitle={ metadata.title }
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</BlockControls>

			<InspectorControls>
				{ /*
				 * The Group holds nothing visual, so `buttonsPanels()` declares no `styles` section
				 * and the Styles tab simply has nothing in it. That is honest rather than unfinished
				 * (ADR-023) — an empty tab invites filling it, and the line between the two panels
				 * is what makes them legible.
				 */ }
				<InspectorShell
					panels={ buttonsPanels( { breakpoint } ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attributeSchema={ metadata.attributes }
					clientId={ clientId }
				/>
			</InspectorControls>

			<div { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata.name, {
	...metadata,
	icon: buttonGroupIcon,
	edit: Edit,
	save: () => <InnerBlocks.Content />,

	transforms: {
		from: [
			{
				type: 'block',
				blocks: [ 'jumpblocks/button' ],
				isMultiBlock: true,
				/**
				 * Wrap loose buttons into a group, keeping every attribute.
				 *
				 * @param {Object[]} buttons Selected buttons.
				 * @return {Object} The group.
				 */
				transform: ( buttons ) =>
					createBlock(
						metadata.name,
						{},
						buttons.map( ( button ) => createBlock( 'jumpblocks/button', button ) ),
					),
			},
		],
	},
} );
