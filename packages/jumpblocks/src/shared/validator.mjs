/**
 * The block markup validator (ADR-115): what a machine writer — or a person pasting markup — gets told
 * before WordPress silently drops it.
 *
 * WordPress saves block markup without checking attributes. A misspelled attribute (`min_height` for
 * `minHeight`) saves without error and is ignored at render; a `uniqueId` that is not six characters gets
 * no instance CSS; content with no `schemaVersion` is read as v1 and re-migrated. Every AI path in the
 * roadmap (ADR-114) ends here.
 *
 * Pure: `validate( markup, manifest )` returns findings and touches nothing. The manifest comes from the
 * live block registry (`Schema\Manifest::build()` in PHP), so JumpBlocks Pro's attributes count when Pro
 * is active. `includes/Schema/Validator.php` is the same code in PHP; the shared fixtures in
 * `tests/fixtures/validator.json` hold the two to identical findings.
 *
 * The tokenizer is core's block grammar (`WP_Block_Parser`, WordPress 7.1.4), ported rather than
 * imported, and used by both languages, so a page splits into the same blocks on both sides.
 */

export const BREAKPOINTS = [ 'desktop', 'tablet', 'mobile' ];
export const STATES = [ 'default', 'hover', 'focus', 'active', 'disabled', 'sticky', 'transparent' ];
export const TOKEN_PATTERN = /^[a-z][a-z-]*\.[a-z0-9-]+$/;
export const UNIQUE_ID_PATTERN = /^[a-z0-9]{6}$/;

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const COLOR_NAME = /(?:^c|C)olor$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/;
const TOKENIZER =
	/<!--\s+(\/)?wp:([a-z][a-z0-9_-]*\/)?([a-z][a-z0-9_-]*)\s+({(?:(?:[^}]+|}+(?=})|(?!}\s+\/?-->)[^])*)?}\s+)?(\/)?-->/g;

/**
 * Split markup into a block tree: names, attributes and children only.
 *
 * @param {string} markup Serialized blocks.
 * @return {{blocks: Array, problems: Array}} The tree, and grammar problems found on the way.
 */
export function parse( markup ) {
	const root = { children: [] };
	const stack = [ root ];
	const problems = [];
	for ( const match of markup.matchAll( TOKENIZER ) ) {
		const [ , closer, namespace, slug, json, isVoid ] = match;
		const name = ( namespace || 'core/' ) + slug;
		const top = stack.at( -1 );
		if ( closer ) {
			if ( stack.length > 1 && top.name === name ) {
				stack.pop();
			} else {
				problems.push( { code: 'unbalanced-markup', name } );
			}
			continue;
		}
		let attrs = {};
		if ( json ) {
			try {
				attrs = JSON.parse( json );
			} catch {
				problems.push( { code: 'invalid-json', name } );
				attrs = {};
			}
		}
		const block = { name, attrs: attrs && 'object' === typeof attrs && ! Array.isArray( attrs ) ? attrs : {}, children: [] };
		top.children.push( block );
		if ( ! isVoid ) {
			stack.push( block );
		}
	}
	for ( const open of stack.slice( 1 ) ) {
		problems.push( { code: 'unclosed-block', name: open.name } );
	}
	return { blocks: root.children, problems };
}

/**
 * The JSON type of a value, in block.json's vocabulary.
 *
 * @param {*} value Any parsed JSON value.
 * @return {string} string, number, boolean, array, object or null.
 */
export function jsonType( value ) {
	if ( null === value ) {
		return 'null';
	}
	if ( Array.isArray( value ) ) {
		return 'array';
	}
	return typeof value;
}

const isPlainObject = ( value ) => 'object' === jsonType( value );
const subsetOf = ( keys, allowed ) => keys.length > 0 && keys.every( ( key ) => allowed.includes( key ) );

/**
 * Whether a value's JSON type is one the declaration allows.
 *
 * @param {*}        value Value.
 * @param {string[]} types Declared types.
 * @return {boolean} Allowed.
 */
function typeAllowed( value, types ) {
	const type = jsonType( value );
	if ( types.includes( type ) ) {
		return true;
	}
	return 'number' === type && Number.isInteger( value ) && types.includes( 'integer' );
}

/**
 * Validate block markup against a manifest.
 *
 * @param {string}   markup            Serialized blocks.
 * @param {Object}   manifest          From `Schema\Manifest::build()`.
 * @param {Object}   [options]         Options.
 * @param {string[]} [options.context] The blocks the markup sits inside, outermost first: a
 *                                     `wp_navigation` post's items sit inside `jumpblocks/navigation`.
 * @return {Array<{severity: string, code: string, block: string, path: string, attribute: (string|null)}>} Findings in document order.
 */
export function validate( markup, manifest, options = {} ) {
	const findings = [];
	const { blocks, problems } = parse( markup );
	for ( const problem of problems ) {
		findings.push( { severity: 'error', code: problem.code, block: problem.name, path: '', attribute: null } );
	}
	const seenIds = new Set();
	const loops = new Set();
	const timeline = [];
	const targets = [];
	const tokens = Array.isArray( manifest.tokens ) ? manifest.tokens : null;
	const icons = Array.isArray( manifest.icons ) ? manifest.icons : null;

	const add = ( severity, code, block, path, attribute = null ) =>
		findings.push( { severity, code, block, path, attribute } );

	const checkToken = ( value, ctx ) => {
		const keys = Object.keys( value );
		// A bare fluid size, `{ min, max }`, outside the envelope: `Styles\Value` renders it, and real sites
		// store it (Michael, 2026-11-24). The same shape the envelope's `custom` accepts.
		if ( subsetOf( keys, [ 'min', 'max' ] ) ) {
			return;
		}
		if ( ! subsetOf( keys, [ 'token', 'custom' ] ) ) {
			add( 'error', 'unknown-value-shape', ...ctx );
			return;
		}
		if ( 'token' in value && ( 'string' !== typeof value.token || ! TOKEN_PATTERN.test( value.token ) ) ) {
			add( 'error', 'bad-token', ...ctx );
		} else if ( 'token' in value && tokens && ! tokens.includes( value.token ) && ! ( 'custom' in value ) ) {
			add( 'warning', 'unknown-token', ...ctx );
		}
		if ( 'custom' in value ) {
			const custom = value.custom;
			const fluid = isPlainObject( custom ) && subsetOf( Object.keys( custom ), [ 'min', 'max' ] );
			if ( ! fluid && ! [ 'string', 'number' ].includes( jsonType( custom ) ) ) {
				add( 'error', 'bad-custom-value', ...ctx );
			} else if ( 'string' === typeof custom && HEX.test( custom ) && COLOR_NAME.test( ctx[ 2 ] ) ) {
				add( 'warning', 'raw-color', ...ctx );
			}
		}
	};

	const checkLeaf = ( value, decl, ctx ) => {
		if ( isPlainObject( value ) ) {
			checkToken( value, ctx );
			return;
		}
		const scalarTypes = decl.type.filter( ( type ) => 'object' !== type );
		if ( ! typeAllowed( value, scalarTypes ) ) {
			add( 'error', 'wrong-type', ...ctx );
			return;
		}
		if ( Array.isArray( decl.enum ) && ! decl.enum.includes( value ) ) {
			add( 'error', 'bad-enum', ...ctx );
			return;
		}
		// `heart` or a name no set has renders nothing; the AI had no way to know (disco blkai-01).
		if ( 'icon' === decl.format && 'string' === typeof value && '' !== value && icons && ! icons.includes( value ) ) {
			add( 'error', 'unknown-icon', ...ctx );
			return;
		}
		// ISO 8601 with its offset, as the editor's date field stores it (disco proai-01).
		if ( 'date-time' === decl.format && 'string' === typeof value && '' !== value && ! DATE_TIME.test( value ) ) {
			add( 'error', 'bad-date', ...ctx );
			return;
		}
		if ( 'string' === typeof value ) {
			if ( HEX.test( value ) && COLOR_NAME.test( ctx[ 2 ] ) ) {
				add( 'warning', 'raw-color', ...ctx );
			} else if ( tokens && TOKEN_PATTERN.test( value ) && ! tokens.includes( value ) && ! decl.enum ) {
				add( 'warning', 'unknown-token', ...ctx );
			}
		}
	};

	const checkValue = ( value, decl, ctx ) => {
		if ( ! Array.isArray( decl.type ) ) {
			return; // No declared type (a sourced attribute): nothing to hold it to.
		}
		if ( ! typeAllowed( value, decl.type ) ) {
			add( 'error', 'wrong-type', ...ctx );
			return;
		}
		if ( ! isPlainObject( value ) ) {
			if ( 'array' !== jsonType( value ) ) {
				checkLeaf( value, decl, ctx );
			} else if ( decl.items && ! value.every( ( item ) => typeAllowed( item, decl.items ) ) ) {
				add( 'error', 'wrong-type', ...ctx );
			} else if ( Array.isArray( decl.enum ) && ! value.every( ( item ) => decl.enum.includes( item ) ) ) {
				// On an array, `enum` lists the values each item may take (disco proai-03).
				add( 'error', 'bad-enum', ...ctx );
			}
			return;
		}
		const keys = Object.keys( value );
		if ( 0 === keys.length ) {
			add( 'error', 'empty-object', ...ctx );
			return;
		}
		const valueShaped = decl.type.some( ( type ) => 'object' !== type && 'array' !== type );
		if ( ! valueShaped ) {
			return; // Structured data (links, conditions, …): its own block checks it.
		}
		// Breakpoints and states nest either way round (attributes.md §4).
		let inner;
		if ( subsetOf( keys, BREAKPOINTS ) ) {
			inner = STATES;
		} else if ( subsetOf( keys, STATES ) ) {
			inner = BREAKPOINTS;
		} else {
			checkLeaf( value, decl, ctx );
			return;
		}
		for ( const sub of Object.values( value ) ) {
			if ( isPlainObject( sub ) && subsetOf( Object.keys( sub ), inner ) ) {
				Object.values( sub ).forEach( ( leaf ) => checkLeaf( leaf, decl, ctx ) );
			} else {
				checkLeaf( sub, decl, ctx );
			}
		}
	};

	const walk = ( list, parentNames, prefix ) => {
		list.forEach( ( block, index ) => {
			const path = prefix ? `${ prefix }.${ index }` : String( index );
			const { name, attrs } = block;
			const spec = manifest.blocks[ name ];
			if ( name.startsWith( 'jumpblocks/' ) && ! spec ) {
				add( 'error', 'unknown-block', name, path );
			}
			if ( spec ) {
				const parent = parentNames.at( -1 );
				if ( Array.isArray( spec.parent ) && ! spec.parent.includes( parent ) ) {
					add( 'error', 'wrong-parent', name, path );
				}
				// Saved content still renders; a writer should use the block named in `retired` (disco-adv blkai-10).
				if ( spec.retired ) {
					add( 'warning', 'retired-block', name, path );
				}
				if ( Array.isArray( spec.ancestor ) && ! spec.ancestor.some( ( a ) => parentNames.includes( a ) ) ) {
					add( 'error', 'wrong-parent', name, path );
				}
				const version = attrs.schemaVersion;
				if ( undefined === version ) {
					// Read as v1. Harmless at v1; past it, v1 migrations would run over current-shaped data.
					if ( spec.current > 1 ) {
						add( 'error', 'missing-schema-version', name, path, 'schemaVersion' );
					}
				} else if ( ! Number.isInteger( version ) || version < 1 || version > spec.current ) {
					add( 'error', 'bad-schema-version', name, path, 'schemaVersion' );
				} else if ( version < spec.current ) {
					add( 'warning', 'old-schema-version', name, path, 'schemaVersion' );
				}
				// A block with no instance CSS (Pro's Loop Card, Countdown End) declares no uniqueId.
				if ( 'uniqueId' in spec.attributes ) {
					const id = attrs.uniqueId;
					if ( undefined === id ) {
						add( 'error', 'missing-unique-id', name, path, 'uniqueId' );
					} else if ( 'string' !== typeof id || ! UNIQUE_ID_PATTERN.test( id ) ) {
						add( 'error', 'bad-unique-id', name, path, 'uniqueId' );
					} else if ( seenIds.has( id ) ) {
						add( 'error', 'duplicate-unique-id', name, path, 'uniqueId' );
					} else {
						seenIds.add( id );
					}
				}
				if ( 'jumpblocks/loop' === name && 'string' === typeof attrs.uniqueId ) {
					loops.add( attrs.uniqueId );
				}
				if ( 'jumpblocks/query-filters' === name && 'string' === typeof attrs.target && '' !== attrs.target ) {
					targets.push( [ path, attrs.target ] );
				}
				for ( const [ attribute, value ] of Object.entries( attrs ) ) {
					if ( 'schemaVersion' === attribute || 'uniqueId' === attribute ) {
						continue;
					}
					const decl = spec.attributes[ attribute ];
					if ( ! decl ) {
						add( 'error', 'unknown-attribute', name, path, attribute );
						continue;
					}
					// Header+ settings that moved to Drawer+ (disco-adv site-ai-10); still read, so a warning.
					if ( decl.moved ) {
						add( 'warning', 'moved-attribute', name, path, attribute );
					}
					// Declared for old content, rendered by nothing (disco-adv row-05, row-06, map-02).
					if ( decl.unused ) {
						add( 'warning', 'unused-attribute', name, path, attribute );
					}
					checkValue( value, decl, [ name, path, attribute ] );
				}
			}
			// A step's own marker shows nothing under a dot Timeline (disco-adv blkai-08). Twin of the PHP.
			if ( 'jumpblocks/timeline-step' === name && 'dot' === timeline.at( -1 ) ) {
				for ( const marker of [ 'markerText', 'markerIcon' ] ) {
					if ( '' !== String( attrs[ marker ] ?? '' ).trim() ) {
						add( 'warning', 'no-effect', name, path, marker );
					}
				}
			}
			const isTimeline = 'jumpblocks/timeline' === name;
			if ( isTimeline ) {
				timeline.push( String( attrs.markerType ?? 'number' ) );
			}
			walk( block.children, [ ...parentNames, name ], path );
			if ( isTimeline ) {
				timeline.pop();
			}
		} );
	};

	walk( blocks, Array.isArray( options.context ) ? options.context : [], '' );
	// A Query Filters+ target must be a Loop+ uniqueId on the page; a warning, since a fragment may
	// target a Loop+ elsewhere (disco-adv proai-06). Twin of the PHP check.
	for ( const [ path, target ] of targets ) {
		if ( ! loops.has( target ) ) {
			add( 'warning', 'unknown-target', 'jumpblocks/query-filters', path, 'target' );
		}
	}
	return findings;
}
