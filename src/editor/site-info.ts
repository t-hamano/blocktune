/**
 * WordPress dependencies
 */
import { store as blockEditorStore } from '@wordpress/block-editor';
import { getBlockTypes, store as blocksStore, type BlockType } from '@wordpress/blocks';
import { select } from '@wordpress/data';
import { store as richTextStore } from '@wordpress/rich-text';

/**
 * Internal dependencies
 */
import { describeBlock } from './block-definition';

type Settings = Record< string, any >;

type Preset = { slug?: string; [ key: string ]: unknown };

/**
 * The preset lists of `theme.json`, with the setting that turns off the
 * presets of WordPress in them, when there is one.
 */
const PRESETS = [
	[ 'color', 'palette', 'defaultPalette' ],
	[ 'color', 'gradients', 'defaultGradients' ],
	[ 'color', 'duotone', 'defaultDuotone' ],
	[ 'typography', 'fontSizes', 'defaultFontSizes' ],
	[ 'typography', 'fontFamilies', null ],
	[ 'spacing', 'spacingSizes', 'defaultSpacingSizes' ],
	[ 'shadow', 'presets', 'defaultPresets' ],
	[ 'dimensions', 'aspectRatios', 'defaultAspectRatios' ],
] as const;

/**
 * Where presets come from, in the order WordPress applies them: a preset
 * of a later origin replaces one of an earlier origin with the same slug.
 */
const ORIGINS = [ 'default', 'theme', 'custom' ] as const;

/**
 * Puts the presets of the origins in one list, as the editor offers them:
 * the presets of WordPress only when the setting does not turn them off,
 * and for a slug in more than one origin, the preset of the later origin.
 * A font family keeps only what a block uses it by, without its font
 * files.
 *
 * @param byOrigin      The presets by origin.
 * @param offersDefault Whether the presets of WordPress are offered.
 * @return The presets.
 */
function mergePresets(
	byOrigin: Partial< Record< ( typeof ORIGINS )[ number ], Preset[] > >,
	offersDefault: boolean
): Preset[] {
	const presets = new Map< string, Preset >();
	for ( const origin of ORIGINS ) {
		if ( origin === 'default' && ! offersDefault ) {
			continue;
		}
		for ( const { fontFace: _, ...preset } of byOrigin[ origin ] ?? [] ) {
			presets.set( preset.slug ?? JSON.stringify( preset ), preset );
		}
	}
	return [ ...presets.values() ];
}

/**
 * Turns the preset lists of one level of the settings into the presets
 * the editor offers there. A block takes each origin and setting from the
 * global settings when it has none of its own, so it gets its own list
 * only when it has presets or such a setting of its own. The settings
 * that turn off the presets of WordPress are applied, so they are left
 * out.
 *
 * @param settings The settings of the level.
 * @param global   The global settings, or `null` for the global level.
 * @return The settings with the merged lists.
 */
function mergeLevel( settings: Settings, global: Settings | null ): Settings {
	const result = { ...settings };
	for ( const [ section, list, flag ] of PRESETS ) {
		const own = settings[ section ]?.[ list ];
		const ownFlag = flag ? settings[ section ]?.[ flag ] : undefined;
		if ( own === undefined && ( ! global || ownFlag === undefined ) ) {
			continue;
		}
		const inherited = global?.[ section ]?.[ list ] ?? {};
		const byOrigin = Object.fromEntries(
			ORIGINS.map( ( origin ) => [ origin, own?.[ origin ] ?? inherited[ origin ] ] )
		);
		const offersDefault = ( ownFlag ?? ( flag && global?.[ section ]?.[ flag ] ) ) !== false;
		const { [ flag ?? '' ]: _, ...rest } = result[ section ];
		result[ section ] = {
			...rest,
			[ list ]: Array.isArray( own ) ? own : mergePresets( byOrigin, offersDefault ),
		};
	}
	return result;
}

/**
 * Leaves out of one level of the settings what only changes how the site
 * shows the blocks, not the block markup: the content and wide sizes of
 * the layout, the padding of full-width blocks, fluid font sizes, and the
 * scale the spacing presets were made from.
 *
 * @param settings The settings of the level.
 * @return The settings without them.
 */
function leaveOutRendering( settings: Settings ): Settings {
	const { useRootPaddingAwareAlignments: _, ...result } = settings;
	if ( result.layout && typeof result.layout === 'object' ) {
		const { contentSize: __, wideSize: ___, ...layout } = result.layout;
		if ( Object.keys( layout ).length ) {
			result.layout = layout;
		} else {
			delete result.layout;
		}
	}
	if ( result.typography && typeof result.typography === 'object' ) {
		const { fluid: __, ...typography } = result.typography;
		if ( Array.isArray( typography.fontSizes ) ) {
			typography.fontSizes = typography.fontSizes.map(
				( { fluid: ___, ...size }: Preset ) => size
			);
		}
		result.typography = typography;
	}
	if ( result.spacing && typeof result.spacing === 'object' ) {
		const { spacingScale: __, ...spacing } = result.spacing;
		result.spacing = spacing;
	}
	return result;
}

/**
 * Gives the model the `theme.json` settings with each preset list as the
 * presets the editor offers, at the top level and in the settings of each
 * block. The block markup refers to a preset only by its slug, so where
 * it comes from does not matter. What only changes how the site shows the
 * blocks is left out.
 *
 * @param settings The settings, as the editor has them.
 * @return The settings for the model.
 */
function mergeSettings( settings: Settings ): Settings {
	const result = leaveOutRendering( mergeLevel( settings, null ) );
	if ( settings.blocks && typeof settings.blocks === 'object' ) {
		result.blocks = Object.fromEntries(
			Object.entries( settings.blocks as Record< string, Settings > ).map(
				( [ name, blockSettings ] ) => [
					name,
					leaveOutRendering( mergeLevel( blockSettings, settings ) ),
				]
			)
		);
	}
	return result;
}

/**
 * Describes the inline formats users can apply to text by what they save:
 * the element, the class, and the HTML attributes of their attributes.
 * Any format can be unregistered or added, so core formats are described
 * like the others. `core/unknown` only keeps HTML that no other format
 * matches, so it is left out.
 *
 * @return The formats.
 */
function getFormats(): Record< string, unknown >[] {
	return [ ...select( richTextStore ).getFormatTypes() ]
		.filter( ( { name } ) => name !== 'core/unknown' )
		.sort( ( a, b ) => a.name.localeCompare( b.name ) )
		.map( ( { name, title, tagName, className, attributes } ) => ( {
			name,
			title,
			tagName,
			...( className ? { className } : {} ),
			...( attributes && Object.keys( attributes ).length ? { attributes } : {} ),
		} ) );
}

/**
 * Describes the site for the model: the blocks users can insert, their
 * block styles, the inline formats, and the `theme.json` settings with the
 * presets the editor offers.
 * Core blocks are the same on every site and known to the model, so they
 * are listed by name. The skill explains how to read the rest.
 *
 * @return The site information.
 */
export function getSiteInfo(): string {
	const settings = select( blockEditorStore ).getSettings();
	const allowedBlockTypes = settings.allowedBlockTypes;
	const blockTypes = getBlockTypes()
		.filter( ( blockType ) => blockType.supports?.inserter !== false )
		.filter(
			( blockType ) =>
				allowedBlockTypes !== false &&
				( ! Array.isArray( allowedBlockTypes ) || allowedBlockTypes.includes( blockType.name ) )
		)
		.sort( ( a, b ) => a.name.localeCompare( b.name ) );

	const isCore = ( blockType: BlockType ) => blockType.name.startsWith( 'core/' );
	const { getBlockStyles } = select( blocksStore );
	const styles = Object.fromEntries(
		blockTypes.flatMap( ( { name } ) => {
			const names = ( getBlockStyles( name ) ?? [] ).map( ( style ) => style.name );
			return names.length ? [ [ name, names ] ] : [];
		} )
	);
	const core = blockTypes.filter( isCore ).map( ( { name } ) => name.slice( 'core/'.length ) );
	const plugins = blockTypes.filter( ( blockType ) => ! isCore( blockType ) ).map( describeBlock );

	return [
		'## Core blocks',
		'',
		core.join( ', ' ),
		'',
		'## Blocks from plugins',
		'',
		JSON.stringify( plugins ),
		'',
		'## Block styles',
		'',
		JSON.stringify( styles ),
		'',
		'## Formats',
		'',
		JSON.stringify( getFormats() ),
		'',
		'## theme.json settings',
		'',
		JSON.stringify( mergeSettings( ( settings.__experimentalFeatures ?? {} ) as Settings ) ),
	].join( '\n' );
}
