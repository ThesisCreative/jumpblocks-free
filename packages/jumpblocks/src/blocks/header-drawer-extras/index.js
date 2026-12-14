/**
 * Drawer extras (ADR-120): blocks that are always in the header's tray, at every width.
 *
 * Pattern B of the stress-test handoff (F44): the primary menu in the bar on a wide screen and a
 * button for the secondary pages, with the primary menu moving into the same tray, above the
 * secondary one, on a phone. The Drawer block keeps today's reflow; this, its last child, is the
 * part that is in the tray even when the bar has room.
 *
 * Opt-in on purpose (Michael, 2026-11-18): it is not in the inserter and not in any template. The
 * Drawer's "Drawer extras" switch adds it and removes it.
 */

import { registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { InnerBlocks, useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import { plus as extrasIcon } from '@wordpress/icons';

import metadata from './block.json';
import { useSchemaVersion } from '../../shared/useSchemaVersion.js';
import { useUniqueId } from '../../shared/useUniqueId.js';
import { brandedCore } from '../../shared/icons.js';

const SCHEMA_VERSION = 1;

function Edit( { attributes, setAttributes, clientId } ) {
	useSchemaVersion( { version: SCHEMA_VERSION, attributes, setAttributes } );
	useUniqueId( { clientId, attributes, setAttributes } );

	const blockProps = useBlockProps( { className: 'jb-header__extras' } );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		templateLock: false,
		template: [ [ 'jumpblocks/navigation', { label: __( 'More', 'jumpblocks' ) } ] ],
		renderAppender: InnerBlocks.ButtonBlockAppender,
	} );

	return <div { ...innerBlocksProps } />;
}

registerBlockType( metadata.name, {
	...metadata,
	icon: brandedCore( 'drawer-extras', extrasIcon ),
	edit: Edit,
	save: () => <InnerBlocks.Content />,
} );
