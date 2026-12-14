/**
 * Writes a block makes for itself: its `uniqueId`, its schema version, a new Row's spacing.
 *
 * Not through the block's `setAttributes`: with several blocks selected, core sends that to all of
 * them, so one block's id, version or padding landed on every other.
 *
 * Not in the undo history either. A recorded write comes back as soon as it is undone, as a new step
 * that drops Redo, so Undo could never get past it.
 *
 * Written in a microtask, as core does for inner block templates. The editor reads "is this change
 * in the history" once per notification, so a write inside an open batch, or before the editor has
 * heard the last change, would take the user's edit out of the history with it. By a microtask every
 * batch is closed and heard. Each write reads the store again first, because it may have moved on.
 *
 * No imports, so `npm test` can run it.
 */

/* global queueMicrotask */

const STORE = 'core/block-editor';

/**
 * What a block with controlled inner blocks shows, so two views of one saved entity can be matched.
 *
 * @param {Object} registry Data registry.
 * @param {string} clientId The controlling block.
 * @return {string} The entity, or the block's own id when nothing says what it shows.
 */
function entityOf( registry, clientId ) {
	const { getBlockName, getBlockAttributes } = registry.select( STORE );
	const { ref, slug, theme } = getBlockAttributes( clientId ) ?? {};

	switch ( getBlockName( clientId ) ) {
		// Menus and synced patterns are posts, and post ids are unique across types.
		case 'core/block':
		case 'core/navigation':
		case 'jumpblocks/navigation':
			return ref ? `post:${ ref }` : clientId;
		case 'core/template-part':
			return `part:${ theme ?? registry.select( 'core' ).getCurrentTheme()?.stylesheet }//${ slug }`;
		case 'core/post-content':
			// Editable only for the post being edited; inside a query loop core renders it read-only.
			return 'post-content';
	}
	return clientId;
}

const scans = new WeakMap();

/**
 * The editor's blocks, walked at most once per store change however many blocks ask.
 *
 * Document order decides, never load order: the first block with an id owns it, and the first view of
 * an entity speaks for the others. Later views are the same blocks again, so they own nothing and are
 * never written; the first view's write reaches them through the entity.
 *
 * @param {Object} registry Data registry. Each has its own scan, so a preview never sees the editor's.
 * @return {{owners: Map<string, string>, writable: Set<string>}} Who owns each id, and every block
 *                                                                outside a repeated view.
 */
function scanBlocks( registry ) {
	if ( ! scans.has( registry ) ) {
		// Subscribed before any block that asks, so a block told of a change never reads the old scan.
		registry.subscribe( () => scans.set( registry, null ), STORE );
	}
	const cached = scans.get( registry );
	if ( cached ) {
		return cached;
	}

	const { getBlockOrder, getBlockAttributes, areInnerBlocksControlled } = registry.select( STORE );
	const owners = new Map();
	const writable = new Set();
	const entities = new Set();

	const visit = ( rootClientId, isRepeat ) => {
		for ( const clientId of getBlockOrder( rootClientId ) ) {
			if ( ! isRepeat ) {
				const { uniqueId } = getBlockAttributes( clientId ) ?? {};
				writable.add( clientId );
				if ( uniqueId && ! owners.has( uniqueId ) ) {
					owners.set( uniqueId, clientId );
				}
			}
			if ( areInnerBlocksControlled( clientId ) ) {
				const entity = entityOf( registry, clientId );
				visit( clientId, entities.has( entity ) || ( isRepeat && entity === clientId ) );
				entities.add( entity );
			} else {
				visit( clientId, isRepeat );
			}
		}
	};
	visit( '', false );

	const scan = { owners, writable };
	scans.set( registry, scan );
	return scan;
}

/**
 * Whether a block may be written automatically: it is in the editor, and not in a repeated view.
 *
 * @param {Object} registry Data registry.
 * @param {string} clientId Block client id.
 * @return {boolean} True when it may.
 */
export function canWriteAutomatically( registry, clientId ) {
	return scanBlocks( registry ).writable.has( clientId );
}

/**
 * What is wrong with a block's id, if anything.
 *
 * @param {Object} registry Data registry.
 * @param {string} clientId Block client id.
 * @return {string|null} `missing`, `duplicate`, or null.
 */
export function idProblem( registry, clientId ) {
	// Read every time, never cached: this is also what subscribes `useSelect` to the store.
	const uniqueId = registry.select( STORE ).getBlockAttributes( clientId )?.uniqueId;

	if ( ! canWriteAutomatically( registry, clientId ) ) {
		return null;
	}
	if ( ! uniqueId ) {
		return 'missing';
	}
	return scanBlocks( registry ).owners.get( uniqueId ) === clientId ? null : 'duplicate';
}

/**
 * Keep the next change, and only that one, out of the undo history. Dispatch it on the next line.
 *
 * `ignore` rather than the default `merge`: on a page with no history yet, a merged change becomes an
 * undo step of its own. A WordPress without the option (checked: 7.1.5 has it) merges.
 *
 * @param {Object} registry Data registry.
 */
export function markNextChangeAutomatic( registry ) {
	registry.dispatch( STORE ).__unstableMarkNextChangeAsNotPersistent( { history: 'ignore' } );
}

const queues = new WeakMap();

/**
 * Write attributes to one block, outside the undo history.
 *
 * Every write asked for in the same tick goes out as one change, so opening a long page is one store
 * update and one scan rather than one for each block.
 *
 * @param {Object}   registry   Data registry.
 * @param {string}   clientId   The block to write to.
 * @param {Function} getChanges Given the block's attributes when written, returns what to change, or
 *                              null when nothing still needs changing.
 */
export function writeAutomatically( registry, clientId, getChanges ) {
	const queued = queues.get( registry );
	if ( queued ) {
		queued.push( [ clientId, getChanges ] );
		return;
	}

	const queue = [ [ clientId, getChanges ] ];
	queues.set( registry, queue );
	queueMicrotask( () => {
		queues.delete( registry );

		const { getBlockAttributes } = registry.select( STORE );
		const changes = {};
		for ( const [ id, getChangesFor ] of queue ) {
			const next = canWriteAutomatically( registry, id ) && getChangesFor( getBlockAttributes( id ) );
			if ( next ) {
				changes[ id ] = { ...changes[ id ], ...next };
			}
		}

		if ( Object.keys( changes ).length ) {
			markNextChangeAutomatic( registry );
			registry
				.dispatch( STORE )
				.updateBlockAttributes( Object.keys( changes ), changes, { uniqueByBlock: true } );
		}
	} );
}
