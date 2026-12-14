/**
 * Header Setup's preview: report where everything went, and take the wizard's commands. ADR-129 §3.
 *
 * Runs inside the preview frame (`Content\HeaderPreview`), after the JumpBlocks runtime has had its
 * say about the header: whether Auto Detect folded it, whether the menu panel is open.
 *
 * ## The report
 *
 * Every block the generator named carries `data-jb-hs` (its List View name). For each, where it is
 * at this width: `top` (the row above the header), `bar` (the header's top bar), `panel` (the menu
 * panel: Drawer extras at any width, the whole Drawer once folded) or `hidden`, and `within`, the
 * named block it sits inside (the row above holds its own social icons). Plus the header's
 * state: folded or not, whether there is a menu button, whether the panel is open, and whether the
 * bar overflows (wraps) while unfolded, which is the wizard's "the links don't fit" warning.
 *
 * Sent to the parent window as `{ type: 'jb-header-preview', report }` after load, after the fonts,
 * and whenever the header changes size or state; also kept on `window.jbHeaderPreview.report` for
 * tests. Same origin only, both ways.
 *
 * ## Commands
 *
 * `{ type: 'jb-header-preview', action }` from the parent: `open` / `close` the menu panel (by
 * pressing the real menu button, so the runtime does what a visitor's click does), `flash` a list of
 * names for a moment, `stuck` to play a scroll (the page slides up, the header takes its stuck look,
 * both undone after a few seconds), `report` to ask again.
 */
( () => {
	const header = document.querySelector( '.jb-hs-stage .jb-header' );
	const toggle = header ? header.querySelector( ':scope > .jb-header__bar > .jb-header__toggle' ) : null;
	const origin = window.location.origin;

	/*
	 * The preview never leaves its page (QA 2026-12-04): a followed link reloaded the frame as a plain
	 * page and lost the wizard's unsaved choices. Dropdown arrows are buttons, so they still work.
	 */
	document.addEventListener(
		'click',
		( event ) => {
			if ( event.target.closest?.( 'a[href]' ) ) {
				event.preventDefault();
			}
		},
		true,
	);
	document.addEventListener( 'submit', ( event ) => event.preventDefault(), true );

	const collapsed = () => header && '1' === getComputedStyle( header ).getPropertyValue( '--jb-header-collapsed' ).trim();
	const isOpen = () => !! header && header.classList.contains( 'is-drawer-open' );

	/*
	 * More than one row: an item starts below another item has finished. The same test as
	 * `shared/fits.js` (vertical overlap, not equal tops: a logo, a menu and a button differ in
	 * height on one line).
	 */
	const wraps = ( items ) => {
		const boxes = items.filter( ( el ) => el.checkVisibility() ).map( ( el ) => el.getBoundingClientRect() );
		if ( boxes.length < 2 ) {
			return false;
		}
		return Math.max( ...boxes.map( ( r ) => r.top ) ) >= Math.min( ...boxes.map( ( r ) => r.bottom ) ) - 1;
	};

	const overflows = () => {
		if ( ! header || collapsed() ) {
			return false;
		}
		const bar = header.querySelector( ':scope > .jb-header__bar' );
		const boxes = [ ...bar.children ]
			.flatMap( ( child ) => ( 'contents' === getComputedStyle( child ).display ? [ ...child.children ] : [ child ] ) )
			.filter( ( el ) => ! [ 'fixed', 'absolute' ].includes( getComputedStyle( el ).position ) )
			// A stacked header's menu, and a shop row's (2026-12-05), is a row of its own by design, as `shared/fits.js` has it.
			.filter( ( el ) => ! ( ( header.hasAttribute( 'data-jb-stacked' ) || bar.querySelector( ':scope > .jb-search--shop-row' ) ) && el.classList.contains( 'jb-nav' ) ) );
		const lists = [ ...bar.querySelectorAll( '.jb-nav__list' ) ].filter( ( list ) => ! list.closest( '.jb-header__extras' ) );
		return wraps( boxes ) || lists.some( ( list ) => wraps( [ ...list.children ] ) );
	};

	const where = ( el ) => {
		if ( ! el.checkVisibility() ) {
			return 'hidden';
		}
		if ( ! header || ! header.contains( el ) ) {
			return el.closest( '.jb-hs-stage' ) ? 'top' : 'hidden';
		}
		if ( el.closest( '.jb-header__extras' ) || ( collapsed() && el.closest( '.jb-header__drawer' ) ) ) {
			return 'panel';
		}
		return 'bar';
	};

	const measure = () => {
		const items = [ ...document.querySelectorAll( '.jb-hs-stage [data-jb-hs]' ) ]
			// The header and its Drawer hold things rather than being things; their contents are reported.
			.filter( ( el ) => el !== header && ! el.classList.contains( 'jb-header__drawer' ) )
			.map( ( el ) => {
				const r = el.getBoundingClientRect();
				// The named block it sits inside, if any: the row above can hold its own social icons.
				const parent = el.parentElement ? el.parentElement.closest( '[data-jb-hs]' ) : null;
				return {
					name: el.dataset.jbHs,
					within: parent && parent !== header && ! parent.classList.contains( 'jb-header__drawer' ) ? parent.dataset.jbHs : '',
					where: where( el ),
					rect: { x: Math.round( r.x ), y: Math.round( r.y ), w: Math.round( r.width ), h: Math.round( r.height ) },
				};
			} );

		// Mega menus: per main-menu link, its linked items and how many are placeholders (the Review line).
		const words = ( text ) => String( text ?? '' ).replace( /\s+/g, ' ' ).trim();
		const samples = [ ...document.querySelectorAll( '.jb-hs-stage .jb-nav__list > li' ) ]
			.map( ( li ) => {
				const linked = [ ...li.querySelectorAll( ':scope > .jb-nav__panel [data-jb-link]' ) ];
				return {
					label: words( li.querySelector( ':scope > .jb-nav__link' )?.textContent ),
					items: linked.length,
					sample: linked.filter( ( el ) => el.querySelector( '.jb-hs-sample' ) ).length,
				};
			} )
			.filter( ( link ) => link.items > 0 );

		const report = {
			width: window.innerWidth,
			samples,
			folded: collapsed(),
			menuButton: !! toggle && toggle.checkVisibility(),
			open: isOpen(),
			overflow: overflows(),
			headerHeight: header ? Math.round( header.getBoundingClientRect().height ) : 0,
			items,
		};

		window.jbHeaderPreview.report = report;
		if ( window.parent !== window ) {
			window.parent.postMessage( { type: 'jb-header-preview', report }, origin );
		}
		return report;
	};

	let pending = 0;
	const later = () => {
		cancelAnimationFrame( pending );
		pending = requestAnimationFrame( () => requestAnimationFrame( measure ) );
	};

	window.jbHeaderPreview = { report: null, measure };
	let stuckTimer = 0;

	window.addEventListener( 'message', ( event ) => {
		const data = event.data;
		if ( event.origin !== origin || ! data || 'jb-header-preview' !== data.type ) {
			return;
		}
		if ( ( 'open' === data.action && ! isOpen() ) || ( 'close' === data.action && isOpen() ) ) {
			if ( toggle && toggle.checkVisibility() ) {
				toggle.click();
			}
		}
		// One main-menu link's dropdown (or mega menu) open, by its label; an empty label closes them.
		if ( 'submenu' === data.action ) {
			document.querySelectorAll( '.jb-hs-stage .jb-nav__disclosure[aria-expanded="true"]' ).forEach( ( button ) => button.click() );
			const words = ( text ) => String( text ?? '' ).replace( /\s+/g, ' ' ).trim();
			const label = words( data.label );
			const item = label
				? [ ...document.querySelectorAll( '.jb-hs-stage .jb-nav__list > li' ) ].find( ( li ) => words( li.querySelector( ':scope > .jb-nav__link' )?.textContent ) === label )
				: null;
			const disclosure = item?.querySelector( ':scope > .jb-nav__disclosure' );
			if ( disclosure && disclosure.checkVisibility() ) {
				disclosure.click();
			}
		}
		/*
		 * A pretend scroll (Michael, 2026-12-10): the stuck look is otherwise never seen here. `is-stuck`
		 * is all the look keys on (header/style.css); the runtime's sentinel only sets it on a real
		 * scroll, so the class is set and taken back by hand, with the stand-in page slid up under it.
		 */
		if ( 'stuck' === data.action && header?.dataset.jbSticky ) {
			clearTimeout( stuckTimer );
			document.body.classList.add( 'jb-hs-scrolled' );
			header.classList.add( 'is-stuck' );
			stuckTimer = setTimeout( () => {
				header.classList.remove( 'is-stuck' );
				document.body.classList.remove( 'jb-hs-scrolled' );
			}, 2800 );
		}
		if ( 'flash' === data.action && Array.isArray( data.names ) ) {
			const marked = [ ...document.querySelectorAll( '.jb-hs-stage [data-jb-hs]' ) ].filter( ( el ) => data.names.includes( el.dataset.jbHs ) );
			marked.forEach( ( el ) => el.classList.add( 'jb-hs-flash' ) );
			setTimeout( () => marked.forEach( ( el ) => el.classList.remove( 'jb-hs-flash' ) ), 1200 );
		}
		later();
	} );

	// "Sample content" on any mega menu with a placeholder in it (SPEC.md › Placeholders), top right.
	const chip = document.body.dataset.jbHsSample;
	document.querySelectorAll( '.jb-hs-stage .jb-nav__panel' ).forEach( ( panel ) => {
		if ( chip && panel.querySelector( '.jb-hs-sample' ) ) {
			const span = document.createElement( 'span' );
			span.className = 'jb-hs-sample-chip';
			span.textContent = chip;
			panel.prepend( span );
		}
	} );

	if ( header ) {
		new ResizeObserver( later ).observe( header );
		new MutationObserver( later ).observe( header, { attributes: true, attributeFilter: [ 'class', 'style' ] } );
	}
	window.addEventListener( 'resize', later );
	window.addEventListener( 'load', later );
	if ( document.fonts ) {
		document.fonts.ready.then( later );
	}
	later();
} )();
