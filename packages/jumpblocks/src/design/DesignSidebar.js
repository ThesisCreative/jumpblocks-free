/**
 * The design sidebar — where a brand kit is created and edited.
 *
 * Lives in the block editor rather than a settings screen because changing a brand color is
 * something people do *while building a page*, and Principle 5 says the live view must reflect
 * reality. Sending someone to a separate screen to change a value and back again to see what it
 * did is the workflow that principle exists to prevent.
 *
 * Deliberately built from stable components only. `HStack`/`VStack` would read better than the
 * flex CSS below, but they are `__experimental*` exports, and the project quarantines unstable
 * core APIs to one module (M1). Layout is cheap to do in CSS; a core rename is not cheap to
 * chase across files.
 */

import { PluginSidebar, PluginSidebarMoreMenuItem } from '@wordpress/editor';
import { Button, Flex, FlexItem, Notice, PanelBody, Spinner } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { styles } from '@wordpress/icons';
import {
	ColorControl,
	NEXT_CONTROL_PROPS,
	NEXT_SIZE_PROPS,
	PALETTE_SEEDS,
	PaletteRow,
	SCALES,
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '@jumpblocks/controls';

import { usePalette } from './usePalette.js';
import { useLivePreview } from './useLivePreview.js';

/**
 * Fallback display names. A user's own label always wins (ADR-011).
 */
const DEFAULT_LABELS = {
	base: __( 'Background', 'jumpblocks' ),
	contrast: __( 'Text', 'jumpblocks' ),
	primary: __( 'Primary', 'jumpblocks' ),
	secondary: __( 'Secondary', 'jumpblocks' ),
	accent: __( 'Accent', 'jumpblocks' ),
};

const NEUTRAL_SLUGS = SCALES.color.filter( ( slug ) => ! PALETTE_SEEDS.includes( slug ) );

/**
 * @return {Element} The sidebar.
 */
export function DesignSidebar() {
	const {
		colors,
		labels,
		links,
		setLink,
		resolved,
		loading,
		loaded,
		saving,
		error,
		dirty,
		setColor,
		clearColor,
		setLabel,
		save,
	} = usePalette();

	// Preview only while there are unsaved changes. Once saved, the server-rendered base layer is
	// already correct, and leaving an override in place would mask a genuine mismatch between
	// what the editor shows and what the page renders.
	useLivePreview( resolved, dirty, links );

	const labelFor = ( slug ) => labels[ slug ] ?? DEFAULT_LABELS[ slug ] ?? slug;

	const rows = ( slugs ) =>
		slugs.map( ( slug ) => (
			<PaletteRow
				key={ slug }
				slug={ slug }
				label={ labelFor( slug ) }
				value={ resolved[ slug ] }
				isOverridden={ colors[ slug ] !== undefined }
				onChange={ setColor }
				onClear={ clearColor }
				onRelabel={ setLabel }
			/>
		) );

	return (
		<>
			<PluginSidebarMoreMenuItem target="jumpblocks-design" icon={ styles }>
				{ __( 'Design', 'jumpblocks' ) }
			</PluginSidebarMoreMenuItem>

			<PluginSidebar
				name="jumpblocks-design"
				title={ __( 'Design', 'jumpblocks' ) }
				icon={ styles }
			>
				{ loading && (
					<div className="jumpblocks-design__loading">
						<Spinner />
					</div>
				) }

				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }

				{ loaded && (
					<>
						<PanelBody title={ __( 'Brand', 'jumpblocks' ) }>
							{ rows( PALETTE_SEEDS ) }
						</PanelBody>

						<PanelBody title={ __( 'Neutrals', 'jumpblocks' ) } initialOpen={ false }>
							<p className="jumpblocks-design__hint">
								{ __(
									'Generated from your background and text colors. Edit any step to pin it — pinned steps survive a brand change.',
									'jumpblocks',
								) }
							</p>
							{ rows( NEUTRAL_SLUGS ) }
						</PanelBody>

						<PanelBody
							title={ __( 'Links', 'jumpblocks' ) }
							initialOpen={ false }
						>
							<p className="jb-panel-hint">
								{ __(
									'The default for every link on the site. A block can override any of these.',
									'jumpblocks',
								) }
							</p>
							<ColorControl
								label={ __( 'Link', 'jumpblocks' ) }
								value={ links.color ?? undefined }
								onChange={ ( next ) => setLink( 'color', next ) }
								themeColors={ resolved }
							/>
							<ColorControl
								label={ __( 'Link hover', 'jumpblocks' ) }
								value={ links.hoverColor ?? undefined }
								onChange={ ( next ) => setLink( 'hoverColor', next ) }
								themeColors={ resolved }
							/>
							<ToggleGroupControl
								label={ __( 'Underline', 'jumpblocks' ) }
								value={ links.style ?? '' }
								onChange={ ( next ) => setLink( 'style', next || undefined ) }
								isBlock
								{ ...NEXT_CONTROL_PROPS }
								{ ...NEXT_SIZE_PROPS }
							>
								{ /* "Default" is the browser's, which is underlined. Named rather
								     than left as an empty state so the three options read as a
								     choice instead of one being the absence of one. */ }
								<ToggleGroupControlOption
									value=""
									label={ __( 'Default', 'jumpblocks' ) }
								/>
								<ToggleGroupControlOption
									value="underline"
									label={ __( 'On', 'jumpblocks' ) }
								/>
								<ToggleGroupControlOption
									value="none"
									label={ __( 'Off', 'jumpblocks' ) }
								/>
							</ToggleGroupControl>
						</PanelBody>

						<div className="jumpblocks-design__footer">
							<Flex justify="space-between" align="center">
								<FlexItem>
									{ dirty && (
										<span className="jumpblocks-design__status">
											{ __( 'Unsaved changes', 'jumpblocks' ) }
										</span>
									) }
								</FlexItem>
								<FlexItem>
									<Button
										{ ...NEXT_SIZE_PROPS }
										variant="primary"
										onClick={ save }
										isBusy={ saving }
										disabled={ saving || ! dirty }
									>
										{ __( 'Save', 'jumpblocks' ) }
									</Button>
								</FlexItem>
							</Flex>
						</div>
					</>
				) }
			</PluginSidebar>
		</>
	);
}
