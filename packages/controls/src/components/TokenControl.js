/**
 * The shared base for every design-value control: a token picker, with custom entry behind a
 * disclosure.
 *
 * Principle 3 in one component. Tokens are the default surface — a constrained set of named
 * choices, no typing required. Custom entry is one click away, because no agency adopts a stack
 * that cannot do 23px when the comp says 23px. But it is the second surface, never the first.
 *
 * When a user moves a token-backed value to a custom one, the token id is retained (Locked
 * Decision 6). That is what makes "reset to token" meaningful, and what a later re-tokenization
 * pass — or the Figma importer — reads to snap values back to the system.
 */

import { createPortal, useContext, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, Flex, FlexBlock, FlexItem, SelectControl } from '@wordpress/components';

import { abbreviateSlug, figureFor, nameForSlug } from './BoxSpacingControl.js';
import { ModeTrack } from './ModeTrack.js';
import { RowToolsSlot } from './ControlRow.js';

import {
	UnitControl,
	ToggleGroupControl,
	ToggleGroupControlOption,
	NEXT_CONTROL_PROPS,
	NEXT_SIZE_PROPS,
} from './wp.js';

import { DEFAULTS, isLegacyToken, tokenIdsFor } from '../schema/tokens.js';
import {
	DEFAULT_UNIT,
	UNITS,
	isValidCustom,
	parseCustom,
	resetToToken,
	setCustom,
	tokenOrigin,
} from '../schema/values.js';

/**
 * @param {Object}   props
 * @param {string}   props.group         Token group, e.g. `spacing`.
 * @param {string}   props.unitGroup     Key into UNITS for custom validation. Defaults to group.
 * @param {*}        props.value         Token-reference value.
 * @param {Function} props.onChange      Receives the new value.
 * @param {string}   [props.label]       Label for the picker.
 * @param {Function} [props.renderToken] Optional swatch/preview renderer for a token id.
 * @param {boolean}  [props.segmented]   Render the steps as a segmented button group rather than a
 *                                       dropdown, for short scales a designer picks from often.
 * @return {Element} The control.
 */
export function TokenControl( {
	group,
	unitGroup = group,
	value,
	onChange,
	label,
	renderToken,
	segmented = false,
} ) {
	const origin = tokenOrigin( value );
	const custom = typeof value === 'object' && value !== null ? value.custom : undefined;
	const [ showCustom, setShowCustom ] = useState( !! custom );
	const toolsSlot = useContext( RowToolsSlot );

	/**
	 * "M · 32px": the step and what it measures. A scale with no measurable values (font family)
	 * keeps the bare slug.
	 *
	 * @param {string} id Token id.
	 * @return {string} Option label.
	 */
	const optionLabel = ( id ) => {
		const slug = id.slice( group.length + 1 );
		const figure = figureFor( DEFAULTS[ group ]?.[ slug ] ?? '' );
		const name = isLegacyToken( id )
			? sprintf(
				/* translators: %s: an old spacing step's name, e.g. Large. */
				__( '%s (old scale)', 'jumpblocks' ),
				nameForSlug( slug ),
			)
			: nameForSlug( slug );
		return /px$/.test( figure ) ? `${ name } · ${ figure }` : name;
	};

	const options = [
		{ label: __( '— Default —', 'jumpblocks' ), value: '' },
		...tokenIdsFor( group ).map( ( id ) => ( { label: optionLabel( id ), value: id } ) ),
		/*
		 * An old-scale step (ADR-103) is listed while it is the value, so the picker shows what the
		 * page uses rather than falling back to "Default" over a set value. Picking anything else
		 * drops it from the list.
		 */
		...( origin && isLegacyToken( origin ) ? [ { label: optionLabel( origin ), value: origin } ] : [] ),
	];

	const parsed = parseCustom( custom ?? '' );
	const units = ( UNITS[ unitGroup ] ?? [] ).map( ( u ) => ( { value: u, label: u } ) );

	const onCustomChange = ( next ) => {
		if ( next === undefined || next === '' ) {
			// Falling back to the origin token, not to nothing — the value came from
			// somewhere and that is what "clear the override" means.
			onChange( resetToToken( value ) );
			return;
		}
		if ( isValidCustom( next, unitGroup ) ) {
			onChange( setCustom( value, next ) );
		}
	};

	/*
	 * Steps and custom entry are **alternatives, not neighbors**.
	 *
	 * Showing both at once meant the disabled select sat above a live field explaining that it had
	 * been overridden — a control whose only job was to say it was not the control. One mode at a
	 * time, with a link back, is shorter and has no state that needs explaining.
	 */
	const steps = segmented ? (
		<ToggleGroupControl
			className="jb-token-control__steps"
			label={ label }
			hideLabelFromVision
			value={ origin ?? '' }
			onChange={ ( next ) => onChange( next === '' ? undefined : next ) }
			isBlock
			{ ...NEXT_CONTROL_PROPS }
			{ ...NEXT_SIZE_PROPS }
		>
			{ tokenIdsFor( group ).map( ( id ) => {
				const slug = id.slice( group.length + 1 );
				return (
					<ToggleGroupControlOption
						key={ id }
						value={ id }
						label={ abbreviateSlug( slug ) }
						aria-label={ slug }
					/>
				);
			} ) }
		</ToggleGroupControl>
	) : (
		<SelectControl
			label={ label }
			// The row above has already said this. Kept for screen readers and hidden from sight,
			// the same way the segmented branch does it a few lines up.
			hideLabelFromVision
			value={ origin ?? '' }
			options={ options }
			onChange={ ( next ) => onChange( next === '' ? undefined : next ) }
			{ ...NEXT_CONTROL_PROPS }
		/>
	);

	/*
	 * Steps | Custom, both shown (R2 as amended, UI rules §1). On a settings row it is drawn into the
	 * label row's tools slot, after the reserved reset, like every other row's mode track; anywhere
	 * else it stays beside the steps.
	 */
	const track = (
		<ModeTrack
			label={ __( 'Value type', 'jumpblocks' ) }
			value={ showCustom ? 'custom' : 'steps' }
			onChange={ ( next ) => {
				if ( 'steps' === next ) {
					onChange( resetToToken( value ) );
				}
				setShowCustom( 'custom' === next );
			} }
			options={ [
				{ value: 'steps', label: __( 'Preset steps', 'jumpblocks' ), icon: 'presetSteps' },
				{ value: 'custom', label: __( 'Custom value', 'jumpblocks' ), icon: 'customValue' },
			] }
		/>
	);
	const modeTrack = toolsSlot ? createPortal( track, toolsSlot ) : track;

	return (
		<div className="jb-token-control">
			{ /*
			  * Steps and the mode button share one row, the way Kadence puts its custom-size
			  * toggle at the end of the size buttons. Two lines for one control is a line of
			  * vertical space per size control, and this panel has several.
			  */ }
			{ segmented ? (
				<div className="jb-token-control__row">
					{ ! showCustom && steps }

					{ showCustom && (
						<UnitControl
							className="jb-token-control__custom-inline"
							label={ __( 'Custom', 'jumpblocks' ) }
							hideLabelFromVision
							value={ custom ?? '' }
							units={ units }
							onChange={ onCustomChange }
							placeholder={ parsed ? undefined : `0${ DEFAULT_UNIT }` }
							{ ...NEXT_SIZE_PROPS }
						/>
					) }

					{ modeTrack }
				</div>
			) : (
				steps
			) }

			{ renderToken && origin && ! custom && ! showCustom && (
				<div className="jb-token-control__preview">{ renderToken( origin ) }</div>
			) }

			{ showCustom && ! segmented && (
				<Flex className="jb-token-control__custom" align="flex-end" gap={ 2 }>
					<FlexBlock>
						<UnitControl
							label={ __( 'Custom', 'jumpblocks' ) }
							value={ custom ?? '' }
							units={ units }
							onChange={ onCustomChange }
							placeholder={ parsed ? undefined : `0${ DEFAULT_UNIT }` }
							{ ...NEXT_SIZE_PROPS }
						/>
					</FlexBlock>
					<FlexItem>
						<Button
							size="small"
							variant="tertiary"
							onClick={ () => {
								onChange( resetToToken( value ) );
								setShowCustom( false );
							} }
							disabled={ ! custom }
						>
							{ origin
								? __( 'Reset to token', 'jumpblocks' )
								: __( 'Clear', 'jumpblocks' ) }
						</Button>
					</FlexItem>
				</Flex>
			) }

			{ /*
			  * One link, both directions. Sits tight under the field — the gap it used to carry
			  * made the pair read as two unrelated controls rather than one with two modes.
			  */ }
			{ ! segmented && (
				<Button
					size="small"
					variant="link"
					onClick={ () => {
						if ( showCustom ) {
							onChange( resetToToken( value ) );
						}
						setShowCustom( ! showCustom );
					} }
					className="jb-token-control__disclosure"
				>
					{ showCustom
						? __( 'Use a preset step', 'jumpblocks' )
						: __( 'Use a custom value', 'jumpblocks' ) }
				</Button>
			) }
		</div>
	);
}

export default TokenControl;
