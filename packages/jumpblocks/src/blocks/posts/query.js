/**
 * The editor's half of the query. ADR-047.
 *
 * **The other half is `includes/Blocks/Posts/Query.php`, and these two must agree.** The block has
 * two query implementations with no way to share code: the page runs `WP_Query`, the canvas asks the
 * REST API. If they disagree, the editor shows a section that the page will not — Principle 5's
 * failure at the scale of a whole block rather than one property.
 *
 * Nothing here can enforce that. What can is a spec that renders both for the same attributes and
 * compares the post ids, which is why one exists. This file's job is to keep the mapping short
 * enough to read beside its counterpart.
 */

/**
 * The sorts the control offers. Mirrors `Query::SORTS`.
 *
 * One stored string rather than two attributes, because "Newest to Oldest" is one decision — and two
 * attributes would let content hold a combination the control cannot produce.
 */
const SORTS = {
	'date-desc': { orderby: 'date', order: 'desc' },
	'date-asc': { orderby: 'date', order: 'asc' },
	'title-asc': { orderby: 'title', order: 'asc' },
	'title-desc': { orderby: 'title', order: 'desc' },
	'menu-order': { orderby: 'menu_order', order: 'asc' },
	// REST has no `rand`. The editor shows the newest instead rather than failing the request: a
	// random preview could not be compared with the page anyway, and a broken panel teaches less
	// than a stable one that is honest about being a sample.
	random: { orderby: 'date', order: 'desc' },
};

/**
 * REST query arguments for a set of block attributes.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Arguments for `getEntityRecords`.
 */
export function restArgs( attributes ) {
	const sort = SORTS[ attributes.orderBy ] ?? SORTS[ 'date-desc' ];

	const args = {
		per_page: Math.max( 1, Math.min( 100, attributes.perPage ?? 6 ) ),
		offset: Math.max( 0, attributes.offset ?? 0 ),
		orderby: sort.orderby,
		order: sort.order,
		status: 'publish',
		// The card needs the featured image, the author's name and the terms, and each is a separate
		// request without this.
		_embed: true,
	};

	const terms = ( attributes.terms ?? [] ).map( Number ).filter( Boolean );
	if ( terms.length ) {
		/*
		 * REST names the two built-in taxonomies as their own parameters and everything else by its
		 * rest base. Only the two are handled: the control offers only those, and inventing a
		 * parameter name for a taxonomy the picker cannot select would be code with no caller.
		 */
		const key = 'post_tag' === attributes.taxonomy ? 'tags' : 'categories';
		args[ 'exclude' === attributes.termRelation ? `${ key }_exclude` : key ] = terms;
	}

	if ( ! attributes.allowSticky ) {
		args.sticky = false;
	}

	return args;
}

/**
 * Whether the preview can be trusted to match the page exactly.
 *
 * Two settings cannot be mirrored in the editor: a random sort has no REST equivalent, and "show
 * unique" depends on what other blocks rendered first, which the canvas cannot know. Rather than
 * quietly showing something different, the block says so where the person who set it is looking.
 *
 * @param {Object} attributes Block attributes.
 * @return {string|null} A reason, or null when the preview is exact.
 */
export function previewCaveat( attributes ) {
	if ( 'random' === attributes.orderBy ) {
		return 'random';
	}
	if ( attributes.excludeShown ) {
		return 'unique';
	}

	return null;
}

export default restArgs;
