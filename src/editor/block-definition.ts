/**
 * WordPress dependencies
 */
import { getBlockType, type Block, type BlockType } from '@wordpress/blocks';

/**
 * Internal dependencies
 */
import type { BlockDefinition } from '../ai/edit-target';

/**
 * Supports that only change how the editor shows or handles the block,
 * not what it saves.
 */
const EDITOR_SUPPORTS = new Set( [
	'__experimentalExposeControlsToChildren',
	'__experimentalOnEnter',
	'__experimentalOnMerge',
	'__experimentalSelector',
	'__experimentalSettings',
	'__experimentalSlashInserter',
	'__experimentalToolbar',
	'__unstablePasteTextInline',
	'html',
	'interactivity',
	'listView',
	'lock',
	'renaming',
	'reusable',
	'splitting',
] );

/**
 * Leaves out of the supports what only the editor uses: the supports in
 * `EDITOR_SUPPORTS`, and in each support, the controls the editor shows
 * by default.
 *
 * @param supports The supports of the block type.
 * @return The supports that change what the block saves.
 */
function describeSupports( supports: BlockType[ 'supports' ] ): BlockType[ 'supports' ] {
	if ( ! supports ) {
		return supports;
	}
	return Object.fromEntries(
		Object.entries( supports )
			.filter( ( [ key ] ) => ! EDITOR_SUPPORTS.has( key ) )
			.map( ( [ key, value ] ) => {
				if ( ! value || typeof value !== 'object' || Array.isArray( value ) ) {
					return [ key, value ];
				}
				const { __experimentalDefaultControls: _, ...rest } = value as Record< string, unknown >;
				return [ key, rest ];
			} )
	);
}

/**
 * Describes a block type the way its `block.json` does, with the
 * attributes that supports add. Local attributes, such as the `blob` of an
 * upload, are never saved, so they are left out, and so are the supports
 * that only the editor uses.
 *
 * @param blockType The block type.
 * @return The description.
 */
export function describeBlock( blockType: BlockType ): BlockDefinition {
	const attributes = Object.fromEntries(
		Object.entries( blockType.attributes ?? {} ).filter(
			( [ , schema ] ) => schema.role !== 'local'
		)
	);
	return {
		name: blockType.name,
		title: blockType.title,
		parent: blockType.parent,
		ancestor: blockType.ancestor,
		allowedBlocks: blockType.allowedBlocks,
		attributes,
		supports: describeSupports( blockType.supports ),
	};
}

/**
 * Describes the core block types of the blocks and their inner blocks, each
 * once, in the order they first appear. The site information describes the
 * blocks from plugins already, so they are left out.
 *
 * @param blocks The blocks.
 * @return The descriptions.
 */
export function describeCoreBlockTypes( blocks: Block[] ): BlockDefinition[] {
	const names = new Set< string >();
	const visit = ( items: Block[] ) =>
		items.forEach( ( block ) => {
			names.add( block.name );
			visit( block.innerBlocks );
		} );
	visit( blocks );
	return [ ...names ]
		.filter( ( name ) => name.startsWith( 'core/' ) )
		.flatMap( ( name ) => {
			const blockType = getBlockType( name );
			return blockType ? [ describeBlock( blockType ) ] : [];
		} );
}
