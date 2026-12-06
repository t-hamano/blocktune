/**
 * WordPress dependencies
 */
import { getBlockType, type Block, type BlockType } from '@wordpress/blocks';

/**
 * Internal dependencies
 */
import type { BlockDefinition } from '../ai/edit-target';
import { omitPaths, type OmitPath } from './omit-paths';

/**
 * The supports that only change how the editor shows or handles the
 * block, not what it saves, such as the controls it shows by default.
 */
const OMITTED_SUPPORTS: OmitPath[] = [
	[ '*', '__experimentalDefaultControls' ],
	[ '__experimentalExposeControlsToChildren' ],
	[ '__experimentalOnEnter' ],
	[ '__experimentalOnMerge' ],
	[ '__experimentalSelector' ],
	[ '__experimentalSettings' ],
	[ '__experimentalSlashInserter' ],
	[ '__experimentalToolbar' ],
	[ '__unstablePasteTextInline' ],
	[ 'html' ],
	[ 'interactivity' ],
	[ 'listView' ],
	[ 'lock' ],
	[ 'renaming' ],
	[ 'reusable' ],
	[ 'splitting' ],
];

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
		supports: omitPaths( blockType.supports, OMITTED_SUPPORTS ),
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
