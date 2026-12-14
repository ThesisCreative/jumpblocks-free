/**
 * The wizard's state: a recipe, plus the page list it is edited through. ADR-129.
 *
 * The recipe (docs/schema/header-recipe.md) is the state, not a copy of it: the preview, Review and
 * Create all read the same object. The one thing the recipe cannot hold is the site's whole page
 * list with its order and ticks (a recipe lists only the pages in the menu), so `pages` sits beside
 * it and `withPages()` writes it back into the recipe.
 */

import data from '../../jumpblocks/includes/Content/header-recipe-presets.json';

export const PRESETS = data.order.map( ( id ) => ( { id, ...data.presets[ id ] } ) );
export const DEFAULTS = data.defaults;
const DEFAULT_PAGES = data.defaultPages;

/**
 * Deep merge for recipes: maps merge key by key, lists and scalars replace (as `HeaderRecipe`).
 *
 * @param {Object} base Defaults.
 * @param {Object} over Overrides.
 * @return {Object} Merged.
 */
export const merge = ( base, over = {} ) => {
	const out = { ...base };
	for ( const [ key, value ] of Object.entries( over ) ) {
		const map = value && 'object' === typeof value && ! Array.isArray( value );
		out[ key ] = map && base[ key ] && 'object' === typeof base[ key ] && ! Array.isArray( base[ key ] ) ? merge( base[ key ], value ) : value;
	}
	return out;
};

/**
 * A preset as a full recipe.
 *
 * @param {string} id Preset id.
 * @return {Object} Recipe.
 */
export const presetRecipe = ( id ) => {
	const preset = data.presets[ id ];
	return { ...merge( DEFAULTS, preset ? preset.recipe : {} ), preset: preset ? id : 'scratch' };
};

/**
 * The site's pages as checklist rows, the default main menu ticked in the defaults' order.
 *
 * Top-level published pages only: a page with children gets a dropdown of them (open question 4),
 * so children are not menu items of their own. The front page is left out of the default ticks.
 *
 * @param {Array}  sitePages `{ id, title, slug, parent }` from REST.
 * @param {Object} [recipe]  A recipe whose page items should be ticked instead.
 * @return {Array} `{ key, pageId, title, slug, checked, label }`.
 */
export const pageRows = ( sitePages, recipe ) => {
	const top = sitePages.filter( ( page ) => ! page.parent );
	const chosen = recipe?.mainMenu?.items?.filter( ( item ) => item.pageId ) ?? [];
	const ticked = chosen.length
		? chosen.map( ( item ) => item.pageId )
		: DEFAULT_PAGES.mainMenu.map( ( slug ) => top.find( ( page ) => page.slug === slug )?.id ).filter( Boolean );
	// Nothing matched the default slugs: the first five pages, as the generator would choose.
	const fallback = ticked.length ? ticked : top.slice( 0, 5 ).map( ( page ) => page.id );
	const labels = Object.fromEntries( chosen.map( ( item ) => [ item.pageId, item.label ?? '' ] ) );

	const rows = top.map( ( page ) => ( {
		key: String( page.id ),
		pageId: page.id,
		title: page.title,
		slug: page.slug,
		checked: fallback.includes( page.id ),
		label: labels[ page.id ] ?? '',
	} ) );
	// Ticked pages first, in their menu order; the rest after, as the site lists them.
	const order = ( row ) => ( row.checked ? fallback.indexOf( row.pageId ) : fallback.length + rows.indexOf( row ) );
	return rows.sort( ( a, b ) => order( a ) - order( b ) );
};

/**
 * The second menu's default ticks: the preset slugs that exist.
 *
 * @param {Array} sitePages Pages from REST.
 * @return {number[]} Page IDs.
 */
export const defaultSecond = ( sitePages ) =>
	DEFAULT_PAGES.secondMenu.map( ( slug ) => sitePages.find( ( page ) => page.slug === slug )?.id ).filter( Boolean );

/**
 * Write the checklist back into the recipe.
 *
 * @param {Object} recipe The recipe.
 * @param {Array}  rows   `pageRows()` rows.
 * @return {Object} The recipe, its main menu items set.
 */
export const withPages = ( recipe, rows ) => ( {
	...recipe,
	mainMenu: {
		...recipe.mainMenu,
		items: rows
			.filter( ( row ) => row.checked )
			.map( ( row ) => ( row.label && row.label !== row.title ? { pageId: row.pageId, label: row.label } : { pageId: row.pageId } ) ),
	},
} );

/**
 * With the main menu coming from a saved menu, the one it uses: the one chosen, or the first when
 * none has been chosen or that one no longer exists. With no menus the recipe is left as it is, so
 * a choice is kept while they load.
 *
 * shortcut: `menus` holds at most 100 (`useSiteData`), so a chosen menu past those looks missing. Load
 * them all before a shell passes a recipe that names a menu; none does yet.
 *
 * @param {Object} recipe The recipe.
 * @param {Array}  menus  `{ id, title, labels }` saved menus.
 * @return {Object} The recipe, its `menuId` the menu shown as selected.
 */
export const withMenu = ( recipe, menus ) => {
	const { source, menuId } = recipe.mainMenu;
	if ( 'menu' !== source || ! menus.length || menus.some( ( menu ) => menu.id === menuId ) ) {
		return recipe;
	}
	return { ...recipe, mainMenu: { ...recipe.mainMenu, menuId: menus[ 0 ].id } };
};

/**
 * The main menu's words, for the rules' width estimate: each item's label, or its page's title.
 *
 * @param {Object} recipe    The recipe.
 * @param {Array}  sitePages Pages from REST.
 * @param {Array}  menus     `{ id, title, count, labels }` saved menus.
 * @return {string[]} Labels.
 */
export const mainLabels = ( recipe, sitePages, menus = [] ) => {
	const menu = recipe.mainMenu;
	if ( 'empty' === menu.source ) {
		return [];
	}
	if ( 'menu' === menu.source ) {
		return menus.find( ( m ) => m.id === menu.menuId )?.labels ?? [];
	}
	if ( ! menu.items.length && menu.hasPlaceholders ) {
		return [ 'Link one', 'Link two', 'Link three', 'Link four' ];
	}
	return menu.items.map( ( item ) => item.label ?? sitePages.find( ( page ) => page.id === item.pageId )?.title ?? '' ).filter( Boolean );
};

/**
 * The second menu's words.
 *
 * @param {Object} recipe    The recipe.
 * @param {Array}  sitePages Pages from REST.
 * @return {string[]} Labels.
 */
export const secondLabels = ( recipe, sitePages ) =>
	recipe.secondMenu.items.map( ( item ) => item.label ?? sitePages.find( ( page ) => page.id === item.pageId )?.title ?? '' ).filter( Boolean );
