/**
 * WordPress dependencies
 */
import { getBlockType, type Block, type BlockType } from '@wordpress/blocks';

/**
 * Internal dependencies
 */
import type { BlockDefinition } from '../ai/edit-target';

export type BlockMetadata = BlockType & {
	parent?: string[];
	ancestor?: string[];
	allowedBlocks?: string[];
};

/**
 * Describes a block type the way its `block.json` does, with the
 * attributes that supports add. Local attributes, such as the `blob` of an
 * upload, are never saved, so they are left out.
 *
 * @param blockType The block type.
 * @return The description.
 */
export function describeBlock( blockType: BlockMetadata ): BlockDefinition {
	const attributes = Object.fromEntries(
		Object.entries( blockType.attributes ?? {} ).filter(
			( [ , schema ] ) => ( schema as { role?: string } ).role !== 'local'
		)
	);
	return {
		name: blockType.name,
		title: blockType.title,
		parent: blockType.parent,
		ancestor: blockType.ancestor,
		allowedBlocks: blockType.allowedBlocks,
		attributes,
		supports: blockType.supports,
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
			return blockType ? [ describeBlock( blockType as BlockMetadata ) ] : [];
		} );
}
