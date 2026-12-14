/**
 * Where everything in a header goes, at each size: the approved prototype's rules. ADR-129 §4.
 *
 * A port of the decisions in the prototype's `layout()` (Main.dc.html), not of its drawing: when
 * the main menu folds into the menu button, when there is a menu button, where the button goes, when
 * it is stranded, what the row above does, and the "Where everything goes" lines. The geometry is
 * the real header's job now (the site renders the preview); these are the rules that header must
 * follow, and the test oracle that checks it does.
 *
 * Two oracles keep it honest:
 * - `tests/rules.test.js` runs the prototype's own `layout()` (copied verbatim into
 *   `tests/fixtures/`) beside this for every preset, size and variant, and a few hundred mixed
 *   recipes, and requires the same answers.
 * - `playwright/specs/header-setup-oracle.spec.js` requires the rendered header's report (where each
 *   named block really is) to agree with `place()`.
 *
 * ## "When it runs out of room": estimated here, measured there
 *
 * The prototype estimates widths (`linkW()`: 7.2px a character, 8 on a phone). `place()` does the
 * same when it is not told better, which is what the wizard needs to say which *other* sizes an
 * answer changes. Given `fits` (the rendered header's measurement), it uses that instead: the built
 * header measures real words in the site's real type, and the preview is the built header.
 *
 * Every name here (`Main menu`, `Button in the menu panel`…) is the generator's `metadata.name`, so
 * `where` reads exactly like the preview's report.
 */

/** The preview's sizes, as the prototype draws them. */
export const SIZES = {
	desktop: { width: 1280, label: 'Desktop' },
	tablet: { width: 820, label: 'Tablet' },
	phone: { width: 390, label: 'Phone' },
};

export const SIZE_KEYS = [ 'desktop', 'tablet', 'phone' ];

/** The row above the main bar, by name (the prototype's `LBL.topRow`). */
const TOP_ROW_LABELS = {
	'contact-strip': 'Contact strip',
	announcement: 'Announcement',
	'contact-social': 'Contact + social',
};

/**
 * A menu link's estimated width: the prototype's `linkW()`.
 *
 * @param {string}  label The link's words.
 * @param {boolean} phone Whether on a phone.
 * @return {number} Pixels.
 */
const linkWidth = ( label, phone ) => Math.round( ( label.length * ( phone ? 8 : 7.2 ) ) + 12 );

/**
 * The labels of a recipe's items, for callers that do not pass them.
 *
 * A page item without a `label` has no words here (its title lives on the site), so the wizard
 * passes `links` and `secondLinks` itself; this covers custom links and tests.
 *
 * @param {Array} items Recipe items.
 * @return {string[]} Labels.
 */
const labelsOf = ( items = [] ) => items.map( ( item ) => item.label ?? '' ).filter( ( label ) => '' !== label );

/**
 * The menu panel answers that show at a size, for comparing.
 *
 * On a phone the panel is always full width, so its shape, side and width change nothing there;
 * a full-screen panel has no side or width anywhere. Comparing the whole answer said "the menu
 * panel changed" at Phone when only the desktop panel had (the prototype's orange sticky: on the
 * Mobile step those answers must say which size they change).
 *
 * @param {Object}  panel The `menuPanel` answers.
 * @param {boolean} phone Whether on a phone.
 * @return {string} A comparable key.
 */
const panelStyle = ( panel, phone ) => {
	const shown = { coversHeader: !! panel.coversHeader, backdrop: panel.backdrop };
	if ( ! phone ) {
		shown.kind = panel.kind;
		if ( 'full-screen' !== panel.kind ) {
			shown.side = panel.side;
			shown.width = panel.width;
		}
	}
	return JSON.stringify( shown );
};

/**
 * Where everything goes at one size.
 *
 * @param {Object}   recipe                A full recipe (docs/schema/header-recipe.md).
 * @param {string}   size                  `desktop`, `tablet` or `phone`.
 * @param {Object}   [options]             Options.
 * @param {string[]} [options.links]       The main menu's labels, in order.
 * @param {string[]} [options.secondLinks] The second menu's labels.
 * @param {boolean}  [options.fits]        Measured: whether logo, links and the end of the bar fit
 *                                         in one line here. Estimated when absent.
 * @param {string}   [options.variant]     `default`, `transparent` or `minimal`.
 * @return {Object} The placement.
 */
export function place( recipe, size, options = {} ) {
	const phone = 'phone' === size;
	const desktop = 'desktop' === size;
	const width = SIZES[ size ].width;
	const PADDING = { desktop: 40, tablet: 28, phone: 16 };
	const pad = PADDING[ size ];
	const variant = options.variant ?? 'default';
	const minimal = 'minimal' === variant;

	const source = recipe.mainMenu?.source ?? 'pages';
	let links = 'empty' === source ? [] : options.links ?? labelsOf( recipe.mainMenu?.items );
	let more = recipe.secondMenu?.isShown ? options.secondLinks ?? labelsOf( recipe.secondMenu?.items ) : [];
	let topRow = recipe.topRow ?? 'none';
	if ( minimal ) {
		links = [];
		more = [];
		topRow = 'none';
	}

	const showTop = 'none' !== topRow && ( ! phone || 'announcement' === topRow );
	const logoWidth = phone ? 104 : 144;

	const button = recipe.button ?? {};
	const ctaOn = !! button.isShown;
	const onPhone = button.onPhone ?? 'menu-panel';
	const ctaFull = ctaOn ? Math.round( ( Math.max( 4, ( button.label ?? '' ).trim().length ) * 7.4 ) + 44 ) : 0;
	const ctaInBar = ctaOn && ( ! phone || 'top-bar' === onPhone );
	const ctaWidth = phone ? Math.min( ctaFull, 124 ) : ctaFull;

	const widths = links.map( ( label ) => linkWidth( label, phone ) );
	const linksWidth = widths.reduce( ( sum, w ) => sum + w, 0 ) + ( Math.max( 0, links.length - 1 ) * 28 );
	// The switch alone draws the button (bug 6, SPEC.md): pages are required before Create, and the real
	// header fills an empty second menu with default pages anyway (`HeaderRecipe::second_items()`).
	const secondButton = ! minimal && !! recipe.secondMenu?.isShown;
	const endWidth = ( ctaInBar ? ctaWidth + 24 : 0 ) + ( secondButton ? 60 : 0 );
	// Split (2026-11-23): the first half of the links before the logo, the rest and the end after.
	const half = Math.ceil( widths.length / 2 );
	const halfWidth = ( list ) => list.reduce( ( sum, w ) => sum + w, 0 ) + ( Math.max( 0, list.length - 1 ) * 28 );
	let need = ( pad * 2 ) + logoWidth + 48 + linksWidth + endWidth;
	if ( 'center' === recipe.logoPosition ) {
		need = ( pad * 2 ) + logoWidth + 96 + ( 2 * Math.max( linksWidth, endWidth ) );
	} else if ( 'stacked' === recipe.logoPosition ) {
		// The menu has a row of its own; the logo's row holds the logo and the end side (2026-11-24).
		need = ( pad * 2 ) + Math.max( logoWidth + 96 + ( 2 * endWidth ), linksWidth );
	} else if ( 'split' === recipe.logoPosition ) {
		need = ( pad * 2 ) + logoWidth + 96 + ( 2 * Math.max( halfWidth( widths.slice( 0, half ) ), halfWidth( widths.slice( half ) ) + endWidth ) );
	}
	const estimated = need <= width;
	const fits = undefined === options.fits ? estimated : !! options.fits;

	const folds = recipe.menuFolds ?? 'out-of-room';
	const fold =
		links.length > 0 &&
		( 'always' === folds ||
			( 'phone' === folds && phone ) ||
			( 'tablet-and-phone' === folds && ! desktop ) ||
			// Decided 2026-11-23, past the prototype: "When it runs out of room" also folds on
			// every phone, because the menu panel is where the rest of a phone header lives.
			( 'out-of-room' === folds && ( phone || ! fits ) ) );
	const menuButton = fold || secondButton;
	const overflow = ! fold && links.length > 0 && ! fits;

	let buttonPlace = 'none';
	if ( ctaOn ) {
		if ( ctaInBar ) {
			buttonPlace = 'bar';
		} else {
			buttonPlace = phone && 'menu-panel' === onPhone && menuButton ? 'panel' : 'hidden';
		}
	}
	const stranded = ctaOn && phone && 'menu-panel' === onPhone && ! menuButton;

	const social = !! recipe.panelContent?.hasSocialIcons;
	const contact = !! recipe.panelContent?.hasContactDetails;

	/*
	 * Where each named block is, as the preview reports it. Panel contents exist only where a menu
	 * button could open them (a main menu or a second menu); the generator builds nothing else.
	 */
	const where = {};
	const panelExists = links.length > 0 || more.length > 0;
	if ( 'none' !== topRow ) {
		where[ 'Top row' ] = showTop ? 'top' : 'hidden';
	}
	if ( links.length ) {
		where[ 'Main menu' ] = fold ? 'panel' : 'bar';
	}
	if ( more.length ) {
		where[ 'Second menu' ] = 'panel';
	}
	if ( panelExists && social ) {
		where[ 'Social icons' ] = menuButton ? 'panel' : 'hidden';
	}
	if ( panelExists && contact ) {
		where[ 'Contact details' ] = menuButton ? 'panel' : 'hidden';
	}
	if ( ctaOn ) {
		where.Button = ctaInBar ? 'bar' : 'hidden';
		if ( panelExists && 'menu-panel' === onPhone ) {
			where[ 'Button in the menu panel' ] = 'panel' === buttonPlace ? 'panel' : 'hidden';
		}
	}

	// Search (2026-12-05): the panel's box, and a bar search with no button of its own to ride with.
	const searchStyle = minimal ? 'none' : recipe.search?.style ?? 'none';
	if ( 'none' !== searchStyle && panelExists ) {
		where.Search = menuButton ? 'panel' : 'hidden';
	}
	if ( [ 'icon', 'box', 'takeover', 'full', 'dropdown' ].includes( searchStyle ) && ! ctaOn ) {
		where[ 'Search in the bar' ] = fold ? 'hidden' : 'bar';
	}

	let rowState = 'none';
	if ( 'none' !== topRow ) {
		rowState = showTop ? 'shown' : 'hidden';
	}

	// "Where everything goes", word for word as the prototype has it.
	const bar = [ 'Logo' ];
	if ( ! fold && links.length ) {
		bar.push( links.length + ' menu link' + ( links.length > 1 ? 's' : '' ) );
	}
	// Search (2026-12-05): in the bar while the menu is open, first in the panel once it folds.
	const search = minimal ? 'none' : recipe.search?.style ?? 'none';
	const searchInBar = 'none' !== search && 'top-row' !== search && ! ( fold && menuButton );
	if ( searchInBar ) {
		bar.push( 'Search' );
	}
	if ( 'bar' === buttonPlace ) {
		bar.push( 'Button' );
	}
	if ( menuButton ) {
		bar.push( 'Menu button' );
	}
	const panel = [];
	if ( menuButton ) {
		if ( 'none' !== search && panelExists ) {
			panel.push( 'Search' );
		}
		if ( fold ) {
			panel.push( 'Main menu (' + links.length + ')' );
		}
		if ( more.length ) {
			panel.push( 'Second menu (' + more.length + ')' );
		}
		if ( social ) {
			panel.push( 'Social icons' );
		}
		if ( 'panel' === buttonPlace ) {
			panel.push( 'Button, pinned at the bottom' );
		}
		if ( contact ) {
			panel.push( 'Contact details at the bottom' );
		}
	}
	let above = '';
	if ( showTop ) {
		above = TOP_ROW_LABELS[ topRow ] + ' row above';
	} else if ( 'none' !== topRow && phone ) {
		above = TOP_ROW_LABELS[ topRow ] + ' row hidden';
	}

	return {
		size,
		fits,
		estimatedFits: estimated,
		fold,
		menuButton,
		overflow,
		button: buttonPlace,
		stranded,
		topRow: rowState,
		where,
		bar,
		panel,
		above,
		// What else can move the drawing without moving a block between places, for `describeChange()`.
		logo: recipe.logoPosition ?? 'start',
		alignment: recipe.menuAlignment ?? 'beside-logo',
		links: links.join( '|' ),
		panelStyle: panelStyle( recipe.menuPanel ?? {}, phone ),
	};
}

/**
 * Every size at once.
 *
 * @param {Object} recipe    A full recipe.
 * @param {Object} [options] As `place()`; `fits` may be an object by size.
 * @return {Object} Placement by size.
 */
export function placeAll( recipe, options = {} ) {
	const out = {};
	SIZE_KEYS.forEach( ( size ) => {
		const fits = options.fits && 'object' === typeof options.fits ? options.fits[ size ] : options.fits;
		out[ size ] = place( recipe, size, { ...options, fits } );
	} );
	return out;
}

/**
 * What changed between two placements, and the one line that says so: the prototype's
 * `diffLayouts()`, in the same order of precedence.
 *
 * @param {Object} before A `place()` result.
 * @param {Object} after  A `place()` result at the same size.
 * @return {{changed: boolean, intoPanel: boolean, moved: string[], note: string}} The change.
 */
export function describeChange( before, after ) {
	const names = new Set( [ ...Object.keys( before.where ), ...Object.keys( after.where ) ] );
	const moved = [ ...names ].filter( ( name ) => before.where[ name ] !== after.where[ name ] );
	if ( before.menuButton !== after.menuButton ) {
		moved.push( 'Menu button' );
	}
	const intoPanel = moved.some( ( name ) => 'panel' === after.where[ name ] && 'panel' !== before.where[ name ] );

	const other =
		before.logo !== after.logo ||
		before.alignment !== after.alignment ||
		before.links !== after.links ||
		before.panelStyle !== after.panelStyle ||
		before.above !== after.above ||
		before.bar.join() !== after.bar.join() ||
		before.panel.join() !== after.panel.join();

	let note = '';
	if ( before.button !== after.button ) {
		if ( 'panel' === after.button ) {
			note = 'The button moved into the menu panel.';
		} else if ( 'bar' === after.button ) {
			note = 'The button is back in the top bar.';
		} else {
			note = 'The button is hidden at this size.';
		}
	} else if ( before.fold !== after.fold ) {
		note = after.fold ? 'The main menu moved into the menu panel.' : 'The main menu is back in the top bar.';
	} else if ( before.menuButton !== after.menuButton ) {
		note = after.menuButton ? 'A menu button was added.' : 'The menu button was removed.';
	} else if ( before.where[ 'Second menu' ] !== after.where[ 'Second menu' ] ) {
		note = 'The second menu changed.';
	} else if ( before.above !== after.above || before.where[ 'Top row' ] !== after.where[ 'Top row' ] ) {
		note = 'The row above the main bar changed.';
	} else if ( before.logo !== after.logo ) {
		note = 'The logo moved.';
	} else if ( before.links !== after.links || before.alignment !== after.alignment ) {
		note = 'The menu links changed.';
	} else if ( before.panelStyle !== after.panelStyle || moved.length ) {
		note = 'The menu panel changed.';
	} else if ( other ) {
		note = 'Preview updated.';
	}

	return { changed: '' !== note, intoPanel, moved, note };
}

/**
 * The sizes an answer changes, for "Nothing changes at Phone size; this affects Tablet".
 *
 * @param {Object} before    The recipe before.
 * @param {Object} after     The recipe after.
 * @param {Object} [options] As `place()`.
 * @return {string[]} Size keys where something changed.
 */
export function sizesChanged( before, after, options = {} ) {
	return SIZE_KEYS.filter( ( size ) => describeChange( place( before, size, options ), place( after, size, options ) ).changed );
}
