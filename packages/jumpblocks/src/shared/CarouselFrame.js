/**
 * The carousel in the canvas, as `Runtime\\Carousel::wrap()` and `root_attributes()` draw it on the page.
 *
 * The controls are drawn because their height is part of the layout, and are inert: the runtime is a front-end
 * script, and a carousel moving in the canvas would fight the block selection it sits in (the Gallery's reasons).
 */

/**
 * The wrapper's look gates. The page's `data-jb-carousel` is left out, since it is what starts the runtime.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} arrowState The arrow state being edited.
 * @return {Object} Data attributes.
 */
export function carouselRoot( attributes, arrowState ) {
	const gate = ( name, values ) => ( values.includes( attributes[ name ] ) ? attributes[ name ] : undefined );
	return {
		'data-arrows': gate( 'arrows', [ 'outside', 'none' ] ),
		'data-arrow-icon': gate( 'arrowIcon', [ 'arrow' ] ),
		'data-arrow-shape': gate( 'arrowShape', [ 'square', 'none' ] ),
		'data-dot-style': gate( 'dotStyle', [ 'bars' ] ),
		'data-peek': attributes.peek ? '' : undefined,
		'data-jb-preview-state': 'hover' === arrowState ? 'hover' : undefined,
	};
}

/**
 * @param {Object}  props            Component props.
 * @param {boolean} props.on         Whether this is a carousel; otherwise the slides are returned alone.
 * @param {Object}  props.attributes Block attributes.
 * @param {number}  props.total      How many slides there are.
 * @param {Element} props.track      The scroller itself, when the slides need their own element (Loop's list).
 * @param {Element} props.children   The slides.
 * @return {Element} The slides, framed when it is a carousel.
 */
export function CarouselFrame( { on, attributes, total, track = null, children } ) {
	if ( ! on ) {
		return track ?? children;
	}
	return (
		<>
			<div className="jb-carousel__viewport">
				{ track ?? <div className="jb-carousel__track">{ children }</div> }
				{ 'none' !== ( attributes.arrows ?? 'over' ) && total > 1 && (
					<>
						<span aria-hidden="true" className="jb-carousel__arrow is-prev" />
						<span aria-hidden="true" className="jb-carousel__arrow is-next" />
					</>
				) }
			</div>
			{ 'none' !== ( attributes.pagination ?? 'dots' ) && total > 1 && (
				<div aria-hidden="true" className="jb-carousel__dots">
					{ Array.from( { length: total }, ( _, at ) => (
						<span key={ at } className={ `jb-carousel__dot${ 0 === at ? ' is-active' : '' }` } />
					) ) }
				</div>
			) }
		</>
	);
}
