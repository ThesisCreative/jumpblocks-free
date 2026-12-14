/**
 * An `icons` field: the site's own icons, uploaded as SVG. ADR-097.
 *
 * Drawn only when a section declares an `icons` field, which JumpBlocks Pro does. Free has the field
 * type, the sanitizer and the renderer, so a document carrying icons validates and travels the same
 * on a site without Pro; it just has no section to show them in.
 *
 * ## Upload goes through the server's check first
 *
 * The file is read in the browser and sent to `/jumpblocks/v1/icons/check`, which runs
 * `Icons\Sanitizer` and returns either the clean record or the reasons it refused. The reasons are
 * shown as they come back ("the element <script>", "a fill value that is not safe to draw"), because
 * a refusal that does not say what to change in the export is a dead end. Only a clean record is
 * written into the document, and the save runs the sanitizer again regardless.
 *
 * ## "Use text color" is chosen at upload
 *
 * It rewrites the file's fills and strokes to `currentColor`, which cannot be undone later without
 * the original file. So it is a checkbox beside the upload button, not a toggle on each row.
 */

import { useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { Button, CheckboxControl, Notice } from '@wordpress/components';
import { Icon, NEXT_CONTROL_PROPS } from '@jumpblocks/controls';

/**
 * A storage slug from a file name: lowercase, dashes, unique among the existing keys.
 *
 * @param {string} fileName The uploaded file's name.
 * @param {Object} existing Current icons, keyed by slug.
 * @return {string} Slug.
 */
export function slugFor( fileName, existing ) {
	const base =
		String( fileName )
			.replace( /\.svg$/i, '' )
			.toLowerCase()
			.replace( /[^a-z0-9]+/g, '-' )
			.replace( /^-+|-+$/g, '' ) || 'icon';

	let slug = base;
	for ( let n = 2; Object.hasOwn( existing, slug ); n++ ) {
		slug = `${ base }-${ n }`;
	}
	return slug;
}

/**
 * @param {Object}   props          Component props.
 * @param {Object}   props.field    Field declaration.
 * @param {Object}   [props.value]  Icons, keyed by slug.
 * @param {Function} props.onChange Receives the next map.
 * @return {Element} The library.
 */
export function IconLibraryField( { field, value = {}, onChange } ) {
	const input = useRef( null );
	const [ textColor, setTextColor ] = useState( true );
	const [ problem, setProblem ] = useState( null );
	const [ busy, setBusy ] = useState( false );

	const upload = async ( file ) => {
		setProblem( null );
		if ( ! file ) {
			return;
		}

		setBusy( true );
		try {
			const svg = await file.text();
			const result = await apiFetch( {
				path: '/jumpblocks/v1/icons/check',
				method: 'POST',
				data: { svg, color: textColor },
			} );

			if ( ! result.ok ) {
				setProblem( { file: file.name, reasons: result.refused ?? [] } );
				return;
			}

			const slug = slugFor( file.name, value );
			onChange( {
				...value,
				[ slug ]: {
					label: file.name.replace( /\.svg$/i, '' ),
					viewBox: result.viewBox,
					body: result.body,
					color: textColor,
				},
			} );
		} catch ( error ) {
			setProblem( { file: file.name, reasons: [ error?.message ?? String( error ) ] } );
		} finally {
			setBusy( false );
			if ( input.current ) {
				input.current.value = '';
			}
		}
	};

	const rename = ( slug, label ) =>
		onChange( { ...value, [ slug ]: { ...value[ slug ], label } } );

	const remove = ( slug ) => {
		const next = { ...value };
		delete next[ slug ];
		onChange( next );
	};

	const slugs = Object.keys( value );

	return (
		<div className="jumpblocks-hub__icons" data-field={ field.key }>
			{ slugs.length ? (
				<ul className="jumpblocks-hub__icon-list">
					{ slugs.map( ( slug ) => (
						<li key={ slug } className="jumpblocks-hub__icon-item" data-icon={ `custom/${ slug }` }>
							<span className="jumpblocks-hub__icon-preview">
								<Icon
									body={ value[ slug ].body }
									viewBox={ value[ slug ].viewBox }
									color={ value[ slug ].color }
									size={ 28 }
								/>
							</span>
							<input
								className="jumpblocks-hub__row-label jumpblocks-hub__row-label--editable"
								value={ value[ slug ].label ?? '' }
								placeholder={ slug }
								aria-label={ sprintf(
									/* translators: %s: icon slug. */
									__( 'Name for icon %s', 'jumpblocks' ),
									slug,
								) }
								onChange={ ( event ) => rename( slug, event.target.value ) }
							/>
							<span className="jumpblocks-hub__icon-color">
								{ value[ slug ].color
									? __( 'Text color', 'jumpblocks' )
									: __( 'Own colors', 'jumpblocks' ) }
							</span>
							<Button
								variant="tertiary"
								isDestructive
								size="small"
								onClick={ () => remove( slug ) }
								aria-label={ sprintf(
									/* translators: %s: icon name. */
									__( 'Delete icon %s', 'jumpblocks' ),
									value[ slug ].label || slug,
								) }
							>
								{ __( 'Delete', 'jumpblocks' ) }
							</Button>
						</li>
					) ) }
				</ul>
			) : (
				<p className="jumpblocks-hub__icons-empty">
					{ __(
						'No icons yet. Upload an SVG and it appears in every icon picker, under “custom”.',
						'jumpblocks',
					) }
				</p>
			) }

			<div className="jumpblocks-hub__icon-upload">
				<input
					ref={ input }
					type="file"
					accept=".svg,image/svg+xml"
					hidden
					onChange={ ( event ) => upload( event.target.files?.[ 0 ] ) }
				/>
				<Button
					variant="secondary"
					isBusy={ busy }
					disabled={ busy }
					onClick={ () => input.current?.click() }
				>
					{ __( 'Upload SVG', 'jumpblocks' ) }
				</Button>
				<CheckboxControl
					{ ...NEXT_CONTROL_PROPS }
					label={ __( 'Use text color', 'jumpblocks' ) }
					help={ __( 'Off keeps the file’s own colors, for a multicolor mark.', 'jumpblocks' ) }
					checked={ textColor }
					onChange={ setTextColor }
				/>
			</div>

			{ problem && (
				<Notice status="error" isDismissible onRemove={ () => setProblem( null ) }>
					<p>
						{ sprintf(
							/* translators: %s: file name. */
							__( '%s was not added. It contains:', 'jumpblocks' ),
							problem.file,
						) }
					</p>
					<ul>
						{ problem.reasons.map( ( reason ) => (
							<li key={ reason }>{ reason }</li>
						) ) }
					</ul>
					<p>
						{ __(
							'Icons may contain only shapes (paths, circles, rectangles, lines, polygons). From Illustrator, export with “Styling: Presentation Attributes”; Figma’s default SVG export works as is.',
							'jumpblocks',
						) }
					</p>
				</Notice>
			) }
		</div>
	);
}

export default IconLibraryField;
