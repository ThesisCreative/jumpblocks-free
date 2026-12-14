/**
 * The Jumpstarter brand pieces of the setup surfaces (docs/handoff/SPEC.md, "Components"): the real mark,
 * the Jumpstarter tip, the brand notice and the picture tiles. Styles: `setup-ui.css`.
 *
 * The mark is `docs/handoff/assets/jumpstarter-mark.svg` (viewBox `55 45 215 235`), drawn as React so
 * each copy gets its own gradient ids: two marks on one page must not share them.
 */

import { useId } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/* Gradients and paths of `jumpstarter-mark.svg`, unchanged. */
const GRADIENTS = [
	[ 'radialGradient', 'radial-gradient', { cx: '168.799', cy: '165.335', fx: '168.799', fy: '165.335', r: '104.895', gradientUnits: 'userSpaceOnUse' }, [ [ '0', '#ebf0f5' ], [ '.168', '#dae3eb' ], [ '.434', '#c8d4e0' ], [ '.708', '#bccad9' ], [ '1', '#b9c8d7' ] ] ],
	[ 'linearGradient', 'linear-gradient', { x1: '111.278', y1: '270.792', x2: '213.358', y2: '83.046', gradientUnits: 'userSpaceOnUse' }, [ [ '0', '#43c4ee' ], [ '.92', '#005b97' ] ] ],
	[ 'linearGradient', 'linear-gradient-2', { x1: '130.76', y1: '277.456', x2: '105.351', y2: '208.564', gradientUnits: 'userSpaceOnUse' }, [ [ '.258', '#005b97' ], [ '.433', '#0464a0' ], [ '.722', '#107db9' ], [ '1', '#1e9cd7' ] ] ],
	[ 'linearGradient', 'linear-gradient-3', { x1: '187.708', y1: '90.453', x2: '258.986', y2: '90.453', gradientUnits: 'userSpaceOnUse' }, [ [ '0', '#ebf0f5' ], [ '.332', '#e7edf3' ], [ '.582', '#dee5ed' ], [ '.804', '#ced9e3' ], [ '1', '#b9c8d7' ] ] ],
];

const PATHS = [
	[ 'radial-gradient', 'M126.26,192.165c-27.907,5.975-62.676,30.966-44.619,56.497,15.093,21.356,68.591,43.888,68.591-3.467v-58.045S141.509,188.901,126.26,192.165ZM161.438,267.871c-27.487,14.013-58.693,6.911-76.042-14.086-20.9-25.279-21.38-60.636-3.6-80.001,17.793-19.364,68.484-26.563,68.484-26.563v-41.992s-.42-26.683,22.172-41.128c2.471-1.572,5.219-3.012,8.17-4.26,4.475-1.895,9.442-3.371,14.685-4.307-1.943,1.284-3.671,3.06-4.547,5.135-1.307,3.096-3.191,9.131-3.191,13.966,0,13.809.192,65.232.192,65.232,0,0,8.818-1.692,24.019-5.615,27.631-7.115,61.513-37.421,40.805-60.841-.288-.324-.756-.96-1.524-1.848.54.54,1.068,1.116,1.596,1.692,27.259,30.066,14.841,69.971-2.964,84.344-17.36,14.038-61.812,20.744-61.812,20.744l.084,42.449S188.913,253.869,161.438,267.871Z' ],
	[ 'linear-gradient', 'M172.012,64.077c14.518-9.899,28.243-10.666,28.243-10.666-6.023,1.211-12.55,6.802-12.55,25.147,0,12.01.264,142.198.264,142.198,0,0,1.608,32.382-26.827,47.559-13.569,7.234-40.432,13.101-65.148-4.451.624.192,14.77,4.691,27.067.887,14.074-4.343,26.935-18.08,26.935-38.308,0-20.673-.156-121.238-.156-121.238C149.84,105.205,150.068,79.05,172.012,64.077Z' ],
	[ 'linear-gradient-2', 'M117.678,194.53s-27.469,21.301-7.913,43.225c9.31,10.437,24.903,7.545,32.65,1.66,7.545-5.732,7.565-17.661,7.594-17.661v5.118c0,31.22-34.091,53.249-55.935,35.595-11.631-9.401-17.59-19.062-17.59-28.438,0-8.678,4.618-19.106,19.051-28.826C105.31,198.62,117.678,194.53,117.678,194.53Z' ],
	[ 'linear-gradient-3', 'M252.616,106.951c8.58-12.49,8.839-24.277-1.346-35.21-11.091-11.905-27.101-18.833-43.759-18.833-2.637,0-4.721.076-7.254.498-5.463.91-12.549,6.186-12.549,25.155,0,18.579.022,32,.022,32,1.945-23.492,29.163-30.214,40.993-18.612,7.318,7.175,10.199,25.59-1.129,36.048C227.594,127.997,243.581,120.104,252.616,106.951Z' ],
];

/**
 * The Jumpstarter mark. Decorative: whatever it sits in names it.
 *
 * @param {Object} props             Props.
 * @param {number} [props.size]      Height in px.
 * @param {string} [props.className] Class.
 * @return {Element} SVG.
 */
export function JumpstarterMark( { size = 24, className } ) {
	const prefix = `js-mark-${ useId().replace( /[^a-z0-9]/gi, '' ) }-`;
	return (
		<svg className={ className } width={ Math.round( ( size * 215 ) / 235 ) } height={ size } viewBox="55 45 215 235" aria-hidden="true" focusable="false">
			<defs>
				{ GRADIENTS.map( ( [ Kind, id, attrs, stops ] ) => (
					<Kind key={ id } id={ prefix + id } { ...attrs }>
						{ stops.map( ( [ offset, color ] ) => (
							<stop key={ offset } offset={ offset } stopColor={ color } />
						) ) }
					</Kind>
				) ) }
			</defs>
			{ PATHS.map( ( [ gradient, d ] ) => (
				<path key={ gradient } d={ d } fill={ `url(#${ prefix + gradient })` } />
			) ) }
		</svg>
	);
}

/**
 * A Jumpstarter tip: the guide's voice, for advice and reassurance only, never field instructions
 * or errors. At most one per question. A control it explains points at it with `aria-describedby`.
 *
 * @param {Object}  props          Props.
 * @param {string}  [props.id]     For the control's `aria-describedby`.
 * @param {Element} props.children The advice.
 * @return {Element} The tip.
 */
export function Tip( { id, children } ) {
	return (
		<div className="js-tip" role="note" id={ id }>
			<span className="js-tip__avatar" aria-hidden="true">
				<JumpstarterMark size={ 16 } />
			</span>
			<div className="js-tip__text">
				<span className="js-tip__label">{ __( 'Jumpstarter tip', 'jumpblocks' ) }</span>
				<div className="js-tip__body">{ children }</div>
			</div>
		</div>
	);
}

/**
 * The brand notice, or hero card: the mark in a translucent tile on the brand gradient, a Space
 * Grotesk title, one line of copy and white actions. The Dashboard welcome notice, the Setup tab
 * hero, Needs JumpBlocks and the unlock banner.
 *
 * @param {Object}   props                Props.
 * @param {string}   props.title          Title.
 * @param {Element}  [props.badge]        Beside the title.
 * @param {Element}  [props.children]     The copy.
 * @param {Element}  [props.actions]      Buttons and links.
 * @param {Function} [props.onDismiss]    Show a dismiss ✕.
 * @param {string}   [props.headingLevel] `h2` (default) or `h3`.
 * @param {string}   [props.className]    Class.
 * @return {Element} The notice.
 */
export function BrandNotice( { title, badge, children, actions, onDismiss, headingLevel = 'h2', className = '' } ) {
	const Heading = headingLevel;
	return (
		<section className={ `js-brand js-on-hero ${ className }`.trim() }>
			<span className="js-brand__tile" aria-hidden="true">
				<JumpstarterMark size={ 30 } />
			</span>
			<div className="js-brand__text">
				<Heading className="js-brand__title">
					{ title }
					{ badge }
				</Heading>
				{ children && <div className="js-brand__copy">{ children }</div> }
			</div>
			{ actions && <div className="js-brand__actions">{ actions }</div> }
			{ onDismiss && (
				<button type="button" className="js-brand__dismiss" aria-label={ __( 'Dismiss this notice', 'jumpblocks' ) } onClick={ onDismiss }>
					<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
						<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
					</svg>
				</button>
			) }
		</section>
	);
}

/**
 * Picture tiles: a pick-one where a picture says it faster, or where a Track's labels would truncate.
 * Native radios in a fieldset; each tile is a white card with a 36px sketch and a label that never
 * truncates. Picked: the selection rule, and the sketch's parts turn the accent.
 *
 * @param {Object}   props               Props.
 * @param {string}   props.legend        The question.
 * @param {Array}    props.options       `{ value, label, sketch }`; `sketch` is decorative.
 * @param {string}   props.value         Picked value.
 * @param {Function} props.onChange      `( value ) => void`.
 * @param {number}   [props.columns]     2 or 3.
 * @param {string}   [props.describedBy] A tip or help that explains the question.
 * @param {Element}  [props.after]       Beside the legend (the changed dot).
 * @return {Element} The tiles.
 */
export function PictureTiles( { legend, options, value, onChange, columns = 2, describedBy, after } ) {
	const name = `js-tiles-${ useId().replace( /[^a-z0-9]/gi, '' ) }`;
	return (
		// A radio group, named by its legend, like a Track (the tiles replace Tracks).
		<fieldset className="js-tiles" role="radiogroup" aria-labelledby={ `${ name }-legend` } aria-describedby={ describedBy }>
			<legend className="js-tiles__legend" id={ `${ name }-legend` }>
				{ legend }
				{ after }
			</legend>
			<div className="js-tiles__grid" style={ { '--js-tiles-columns': columns } }>
				{ options.map( ( option ) => {
					const checked = option.value === value;
					return (
						<label key={ option.value } htmlFor={ `${ name }-${ option.value }` } className={ `js-tile js-pick is-small${ checked ? ' is-checked' : '' }` }>
							<input id={ `${ name }-${ option.value }` } type="radio" className="js-tile__input" name={ name } value={ option.value } checked={ checked } onChange={ () => onChange( option.value ) } />
							<span className="js-tile__sketch" aria-hidden="true">
								{ option.sketch }
							</span>
							<span className="js-tile__label">{ option.label }</span>
						</label>
					);
				} ) }
			</div>
		</fieldset>
	);
}
