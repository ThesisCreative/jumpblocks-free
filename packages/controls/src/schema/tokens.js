/**
 * Token identifiers and their resolution to CSS custom properties.
 *
 * This is one half of a pair. The PHP half is `JumpBlocks\Styles\Tokens::to_css_var()`, and
 * both are asserted against the same fixture file (`src/schema/__fixtures__/tokens.json`).
 * Two implementations that can silently disagree is how generated CSS and editor preview
 * drift apart.
 *
 * See docs/schema/tokens.md §7.
 */

/**
 * Token group → generated custom property prefix.
 *
 * These are JumpBlocks' own properties, not WordPress preset properties (ADR-007). The plugin
 * ships the values and emits them itself, so a block renders identically whatever theme is
 * active — including no theme of ours at all, which is the whole premise of Product 1.
 *
 * Until 2026-07-27 these resolved to `--wp--preset--*`, which only existed because our theme
 * declared them. Under Twenty Twenty-Five the spacing slugs are `20…80`, so every declaration
 * became invalid and padding silently collapsed to zero. See docs/validation/theme-independence.md.
 *
 * The mapping is uniform now — `--jb--{group}--{slug}`. It used to carry one exception, because
 * `radius` had to become `--wp--preset--border-radius--*` to match core's name. Owning the
 * namespace is what removed the special case.
 */
export const TOKEN_GROUPS = Object.freeze( {
	spacing: '--jb--spacing--',
	'font-size': '--jb--font-size--',
	'font-family': '--jb--font-family--',
	color: '--jb--color--',
	radius: '--jb--radius--',
	breakpoint: '--jb--breakpoint--',
} );

/**
 * A token id is `{group}.{slug}`.
 *
 * The group must begin with a letter. That is what lets a bare string be unambiguously either
 * a token id or a CSS value: `1.5rem` cannot match, because it starts with a digit.
 *
 * See docs/schema/attributes.md §3.2.
 */
export const TOKEN_ID_PATTERN = /^[a-z][a-z-]*\.[a-z0-9-]+$/;

/**
 * The token scales, mirroring theme.json.
 *
 * Slugs are the CSS absolute-size keywords (ADR-004), except spacing (ADR-103). Every slug is
 * kebab-stable — core rewrites digit-leading slugs when generating custom properties, so `2xl`
 * would become `2-xl` and the token id would stop matching its own variable.
 *
 * ## Spacing (ADR-103)
 *
 * `none` (0), then nine fixed steps on a 4px grid: 4, 8, 16, 24, 32, 48, 64, 96, 128. Nine sizes do
 * not fit the eight CSS size keywords, and reusing a keyword with a new value would silently
 * restyle every saved page that names it — so the steps take short names that share no spelling
 * with the old ones. A stored `spacing.medium` is therefore unambiguously the old scale.
 *
 * This is the **picker** order. The old slugs live on in `LEGACY` below: still valid, still emitted
 * at their old values, never offered.
 */
export const SCALES = Object.freeze( {
	spacing: Object.freeze( [ 'none', 'xxxs', 'xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl', 'xxxl' ] ),
	'font-size': Object.freeze( [
		'small',
		'medium',
		'large',
		'x-large',
		'xx-large',
		'xxx-large',
	] ),
	'font-family': Object.freeze( [ 'body', 'heading', 'mono' ] ),
	color: Object.freeze( [
		'base',
		'contrast',
		'primary',
		'secondary',
		'accent',
		'neutral-100',
		'neutral-300',
		'neutral-500',
		'neutral-700',
		'neutral-900',
	] ),
	radius: Object.freeze( [ 'none', 'small', 'medium', 'large', 'x-large', 'full' ] ),
	breakpoint: Object.freeze( [ 'tablet', 'mobile' ] ),
} );

/**
 * Slugs that resolve and render but are no longer offered. ADR-103.
 *
 * Saved content written before the spacing scale changed names these. They keep their old values
 * (`DEFAULTS`) so no published page moves; pickers show them as "old scale" until someone picks a
 * current step.
 */
export const LEGACY = Object.freeze( {
	spacing: Object.freeze( [
		'xx-small',
		'x-small',
		'small',
		'medium',
		'large',
		'x-large',
		'xx-large',
		'xxx-large',
	] ),
} );

/**
 * The current step nearest each old spacing slug, at desktop. ADR-103.
 *
 * Exact where one exists (4, 8, 16). `small` (12px) sits between 8 and 16 and goes up; the four
 * fluid steps go to the step matching their desktop maximum, except `xxx-large` (160px), which the
 * new scale tops out below.
 *
 * Used to place the slider on an old value, to start a canvas drag from one, and as the mapping
 * for re-pointing shipped content.
 */
export const LEGACY_NEAREST = Object.freeze( {
	spacing: Object.freeze( {
		'xx-small': 'xxxs',
		'x-small': 'xxs',
		small: 'xs',
		medium: 'xs',
		large: 'm',
		'x-large': 'xl',
		'xx-large': 'xxl',
		'xxx-large': 'xxxl',
	} ),
} );

/**
 * Is this a legacy token id — valid, rendered, but no longer offered?
 *
 * @param {string} tokenId Token id.
 * @return {boolean} True for an old-scale slug.
 */
export function isLegacyToken( tokenId ) {
	const parsed = parseTokenId( tokenId );
	return !! parsed && ( LEGACY[ parsed.group ]?.includes( parsed.slug ) ?? false );
}

/**
 * The current token nearest a legacy one, or the id unchanged when it is not legacy.
 *
 * @param {string} tokenId Token id.
 * @return {string} Current-scale token id.
 */
export function currentTokenFor( tokenId ) {
	const parsed = parseTokenId( tokenId );
	const next = parsed ? LEGACY_NEAREST[ parsed.group ]?.[ parsed.slug ] : undefined;
	return next ? `${ parsed.group }.${ next }` : tokenId;
}

/**
 * The five colors a user actually chooses. Everything else in the palette is derived or fixed.
 *
 * ADR-011: setup asks for these, not for all ten. Hand-picking five harmonious grays before you
 * have seen a page is a poor first five minutes, and the answer will be worse than a generated
 * one.
 */
export const PALETTE_SEEDS = Object.freeze( [
	'base',
	'contrast',
	'primary',
	'secondary',
	'accent',
] );

/**
 * Pro's Accents (ADR-109): six more brand colors. Mirrors `Tokens::EXTRA_COLORS` — always emitted,
 * an unset one being Primary, so content pointing at a removed accent still renders.
 */
export const EXTRA_COLORS = Object.freeze( [ 'extra-1', 'extra-2', 'extra-3', 'extra-4', 'extra-5', 'extra-6' ] );

/**
 * How far each neutral step sits between `base` and `contrast`, as a percentage.
 *
 * Generated rather than fixed so the ramp is tinted by the brand — a warm brand gets warm grays,
 * which reads better than a pure gray ramp sitting next to it (ADR-011). The ratios reproduce the
 * previously hand-authored scale almost exactly, so this is a change of mechanism, not of look.
 *
 * Sparsely numbered on purpose: an intermediate step can be added later without renaming
 * anything that already exists in content.
 */
export const NEUTRAL_MIX = Object.freeze( {
	'neutral-100': 4,
	'neutral-300': 14,
	'neutral-500': 43,
	'neutral-700': 76,
	'neutral-900': 94,
} );

/**
 * Shipped token values.
 *
 * The plugin owns these (ADR-007). `color` holds only the seeds — the neutral steps are produced
 * by `generateNeutrals()`, so there is one definition of the ramp rather than two that can drift.
 *
 * The type scale carries its own `clamp()` values. It used to rely on core's fluid-typography
 * engine, which only processes `theme.json` presets — now that these are our own custom
 * properties, core never sees them, so the fluidity has to be authored here or it silently
 * disappears. Each clamp runs from its minimum at a 320px viewport to its maximum at 1400px.
 */
export const DEFAULTS = Object.freeze( {
	spacing: Object.freeze( {
		// The scale (ADR-103): fixed, rem, a 4px grid at the default root size.
		none: '0',
		xxxs: '0.25rem',
		xxs: '0.5rem',
		xs: '1rem',
		s: '1.5rem',
		m: '2rem',
		l: '3rem',
		xl: '4rem',
		xxl: '6rem',
		xxxl: '8rem',
		// Legacy (ADR-103): kept at their old values so saved content renders unchanged.
		'xx-small': '0.25rem',
		'x-small': '0.5rem',
		small: '0.75rem',
		medium: '1rem',
		large: 'clamp(1.5rem, 1.357rem + 0.714vw, 2rem)',
		'x-large': 'clamp(2.5rem, 2.071rem + 2.143vw, 4rem)',
		'xx-large': 'clamp(4rem, 3.429rem + 2.857vw, 6rem)',
		'xxx-large': 'clamp(6rem, 4.857rem + 5.714vw, 10rem)',
	} ),
	'font-size': Object.freeze( {
		small: '0.8125rem',
		medium: '1.125rem',
		large: 'clamp(1.5rem, 1.426rem + 0.37vw, 1.75rem)',
		'x-large': 'clamp(1.875rem, 1.764rem + 0.556vw, 2.25rem)',
		'xx-large': 'clamp(2.25rem, 2.028rem + 1.111vw, 3rem)',
		'xxx-large': 'clamp(3rem, 2.556rem + 2.222vw, 4.5rem)',
	} ),
	'font-family': Object.freeze( {
		body: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
		heading:
			'-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
		mono: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
	} ),
	color: Object.freeze( {
		base: '#ffffff',
		contrast: '#14161a',
		primary: '#1f4ed8',
		secondary: '#0f766e',
		accent: '#c2410c',
	} ),
	radius: Object.freeze( {
		none: '0',
		small: '0.25rem',
		medium: '0.5rem',
		large: '1rem',
		'x-large': '1.5rem',
		full: '9999px',
	} ),
	breakpoint: Object.freeze( {
		tablet: '1024px',
		mobile: '767px',
	} ),
} );

/**
 * Parse `#rgb` or `#rrggbb` into channels.
 *
 * @param {string} hex Hex color.
 * @return {{r: number, g: number, b: number}|null} Channels, or null when unparseable.
 */
export function parseHex( hex ) {
	if ( typeof hex !== 'string' ) {
		return null;
	}
	const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec( hex.trim() );
	if ( ! match ) {
		return null;
	}
	const digits =
		match[ 1 ].length === 3
			? match[ 1 ]
				.split( '' )
				.map( ( c ) => c + c )
				.join( '' )
			: match[ 1 ];
	return {
		r: parseInt( digits.slice( 0, 2 ), 16 ),
		g: parseInt( digits.slice( 2, 4 ), 16 ),
		b: parseInt( digits.slice( 4, 6 ), 16 ),
	};
}

/**
 * Mix two hex colors by a percentage, rounding half away from zero.
 *
 * Rounding is stated explicitly because the PHP mirror has to match byte for byte — PHP's
 * `round()` is half-away-from-zero while JavaScript's `Math.round()` is half-up, and the two
 * disagree on negative halves. There are none here (channels are 0–255), but relying on that
 * silently is how the pair drifts later.
 *
 * @param {string} from    Hex color at 0%.
 * @param {string} to      Hex color at 100%.
 * @param {number} percent How far toward `to`, 0–100.
 * @return {string|null} `#rrggbb`, or null when either input is unparseable.
 */
export function mixHex( from, to, percent ) {
	const a = parseHex( from );
	const b = parseHex( to );
	if ( ! a || ! b ) {
		return null;
	}
	const ratio = Math.min( 100, Math.max( 0, percent ) ) / 100;
	const channel = ( x, y ) =>
		Math.floor( x + ( ( y - x ) * ratio ) + 0.5 )
			.toString( 16 )
			.padStart( 2, '0' );
	return `#${ channel( a.r, b.r ) }${ channel( a.g, b.g ) }${ channel( a.b, b.b ) }`;
}

/**
 * Produce the neutral ramp from the two structural colors.
 *
 * Deterministic: the same base and contrast always produce the same ramp, so regenerating a
 * palette can never silently shift a live site.
 *
 * @param {string} base     Page background color.
 * @param {string} contrast Body text color.
 * @return {Object<string, string>} Neutral slug → hex. Empty when either input is unparseable.
 */
export function generateNeutrals( base, contrast ) {
	const out = {};
	for ( const [ slug, percent ] of Object.entries( NEUTRAL_MIX ) ) {
		const mixed = mixHex( base, contrast, percent );
		if ( mixed ) {
			out[ slug ] = mixed;
		}
	}
	return out;
}

/**
 * Resolve stored palette settings into the full ten-color palette.
 *
 * Precedence, highest first: an explicit user override for that exact slug, then the generated
 * neutral, then the shipped default. A user who has edited `neutral-500` keeps their value when
 * the brand colors change — regeneration must never clobber a deliberate choice (ADR-011).
 *
 * @param {Object<string, string>} [overrides] Stored color overrides, slug → hex.
 * @return {Object<string, string>} Complete palette, slug → value.
 */
export function resolvePalette( overrides = {} ) {
	// An unparseable override falls back to the shipped default rather than being passed through.
	// The guarantee this function exists to provide is that every color token has a value: a
	// junk `base` must not be able to take the whole neutral ramp down with it, because a
	// `var()` with no definition invalidates the declaration and the block renders untouched.
	const seeds = {};
	for ( const slug of PALETTE_SEEDS ) {
		const candidate = overrides[ slug ];
		seeds[ slug ] = parseHex( candidate ) ? candidate : DEFAULTS.color[ slug ];
	}

	const neutrals = generateNeutrals( seeds.base, seeds.contrast );
	const palette = { ...seeds };
	for ( const slug of Object.keys( NEUTRAL_MIX ) ) {
		const candidate = overrides[ slug ];
		palette[ slug ] = parseHex( candidate ) ? candidate : neutrals[ slug ];
	}
	// Accents only when set: pickers list the ones that exist.
	for ( const slug of EXTRA_COLORS ) {
		if ( parseHex( overrides[ slug ] ) ) {
			palette[ slug ] = overrides[ slug ];
		}
	}

	return palette;
}

/**
 * Every shipped token value, flattened to `{group}.{slug}` → value.
 *
 * This is what the CSS base layer is generated from, in both languages.
 *
 * @param {Object<string, string>} [colorOverrides] Stored color overrides.
 * @return {Object<string, string>} Token id → value.
 */
export function tokenValues( colorOverrides = {} ) {
	const out = {};
	for ( const group of Object.keys( SCALES ) ) {
		const values = group === 'color' ? resolvePalette( colorOverrides ) : DEFAULTS[ group ];
		// Legacy slugs are emitted too — that is what keeps old content rendering (ADR-103).
		for ( const slug of [ ...SCALES[ group ], ...( LEGACY[ group ] ?? [] ) ] ) {
			if ( values[ slug ] !== undefined ) {
				out[ `${ group }.${ slug }` ] = values[ slug ];
			}
		}
		if ( group === 'color' ) {
			for ( const slug of EXTRA_COLORS ) {
				out[ `color.${ slug }` ] = values[ slug ] ?? values.primary;
			}
		}
	}
	return out;
}

/**
 * Is this string a syntactically valid token id?
 *
 * Syntax only — it does not check that the token exists. Use `isKnownToken` for that.
 *
 * @param {unknown} value Candidate.
 * @return {boolean} True when the string parses as a token id.
 */
export function isTokenId( value ) {
	return typeof value === 'string' && TOKEN_ID_PATTERN.test( value );
}

/**
 * Split a token id into its parts.
 *
 * @param {string} tokenId Token id, e.g. `spacing.large`.
 * @return {{group: string, slug: string}|null} Parts, or null when malformed.
 */
export function parseTokenId( tokenId ) {
	if ( ! isTokenId( tokenId ) ) {
		return null;
	}
	const separator = tokenId.indexOf( '.' );
	return {
		group: tokenId.slice( 0, separator ),
		slug: tokenId.slice( separator + 1 ),
	};
}

/**
 * Does this token id name a token that actually exists in the scales?
 *
 * @param {string} tokenId Token id.
 * @return {boolean} True when the group and slug are both known.
 */
export function isKnownToken( tokenId ) {
	const parsed = parseTokenId( tokenId );
	return (
		!! parsed &&
		( ( SCALES[ parsed.group ]?.includes( parsed.slug ) ?? false ) ||
			( LEGACY[ parsed.group ]?.includes( parsed.slug ) ?? false ) )
	);
}

/**
 * Resolve a token id to a `var()` reference, carrying the shipped default as a fallback.
 *
 * An unknown group returns null rather than guessing — a missing token should be visible in
 * the snapshot diff, not papered over with a default that looks almost right
 * (docs/schema/tokens.md §7).
 *
 * ## Why the fallback (ADR-064)
 *
 * An undefined custom property invalidates the **whole declaration**, which is the mechanism behind
 * the failure Milestone 2 existed to fix. The fallback is the **shipped default**, never the
 * resolved value: resolving here would inline the answer and make the `var()` decorative. Kadence
 * emits `var( --global-palette1, #3182CE )` for the same reason, where the literal is their shipped
 * default rather than the site's current value.
 *
 * **This must stay byte-identical to `JumpBlocks\Styles\Tokens::to_css_var()`.** The generated
 * fixture (`__fixtures__/tokens.json`) is asserted by both languages, so a divergence here fails
 * `verify-blocks.php` rather than shipping an editor that disagrees with the page.
 *
 * @param {string} tokenId Token id, e.g. `spacing.large`.
 * @return {string|null} `var(--jb--spacing--large,1rem)`, or null.
 */
/**
 * The palette as shipped, memoized — the fallback source for color tokens.
 *
 * @return {Object<string,string>} Slug => hex.
 */
let shippedPaletteCache = null;
function shippedPalette() {
	if ( null === shippedPaletteCache ) {
		shippedPaletteCache = resolvePalette();
	}
	return shippedPaletteCache;
}

export function toCssVar( tokenId ) {
	const parsed = parseTokenId( tokenId );
	if ( ! parsed ) {
		return null;
	}
	const prefix = TOKEN_GROUPS[ parsed.group ];
	if ( ! prefix ) {
		return null;
	}

	/*
	 * Color reads the *resolved* shipped palette rather than `DEFAULTS.color`, because the neutral
	 * ramp is generated rather than declared — `neutral-100…900` have no entry in DEFAULTS at all.
	 * Skipping them would leave the half of the palette most likely to be undefined unprotected.
	 */
	const fallback =
		'color' === parsed.group
			? shippedPalette()[ parsed.slug ] ?? ( EXTRA_COLORS.includes( parsed.slug ) ? shippedPalette().primary : undefined )
			: DEFAULTS[ parsed.group ]?.[ parsed.slug ];

	if ( typeof fallback !== 'string' || '' === fallback ) {
		// A token with no shipped default — nothing honest to fall back to.
		return `var(${ prefix }${ parsed.slug })`;
	}

	return `var(${ prefix }${ parsed.slug },${ fallback })`;
}

/**
 * Every token id in a group, in scale order.
 *
 * Scale order — not alphabetical — because pickers must present a scale as a scale.
 *
 * @param {string} group Token group.
 * @return {string[]} Token ids.
 */
export function tokenIdsFor( group ) {
	return ( SCALES[ group ] ?? [] ).map( ( slug ) => `${ group }.${ slug }` );
}
