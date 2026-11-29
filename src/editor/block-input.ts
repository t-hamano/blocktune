/**
 * WordPress dependencies
 */
import { createBlock, getBlockType, parse, serialize, type Block } from '@wordpress/blocks';

/**
 * Internal dependencies
 */
import type { AiBlock } from '../platform';
import { accepts, type AttributeSchema } from './validate-markup';

/**
 * The blocks the model wrote, as block markup, or what is wrong with them.
 */
export type BlockInput = { markup: string; problems: [] } | { markup: null; problems: string[] };

/**
 * Checks one block the model wrote and its inner blocks: that each is a
 * block of the site, and that each attribute is one the block has, with a
 * value it takes. `createBlock` would drop the others without a word.
 *
 * @param input    The block.
 * @param path     Where the block is, to tell the model.
 * @param problems Collects the problems.
 */
function check( input: unknown, path: string, problems: string[] ) {
	if ( input === null || typeof input !== 'object' || Array.isArray( input ) ) {
		problems.push(
			`${ path } is not a block. Write an object with "name", "attributes", and "innerBlocks".`
		);
		return;
	}
	const { name, attributes = {}, innerBlocks = [] } = input as Record< string, unknown >;
	const blockType = typeof name === 'string' ? getBlockType( name ) : undefined;
	if ( ! blockType ) {
		problems.push(
			`${ path } is "${ String( name ) }", which is not a block of this site. Write the full block name, such as "core/paragraph".`
		);
		return;
	}
	if ( attributes === null || typeof attributes !== 'object' || Array.isArray( attributes ) ) {
		problems.push( `The "attributes" of ${ path } (${ name }) must be an object.` );
	} else {
		const schemas = ( blockType.attributes ?? {} ) as Record< string, AttributeSchema >;
		const wrong = Object.entries( attributes ).flatMap( ( [ key, value ] ) => {
			const schema = schemas[ key ];
			if ( ! schema ) {
				return [ `"${ key }" is not an attribute of the ${ name } block.` ];
			}
			if ( ! accepts( schema, value ) ) {
				const expected = Array.isArray( schema.enum )
					? `Use one of: ${ schema.enum.map( ( item ) => JSON.stringify( item ) ).join( ', ' ) }.`
					: `Use a value of type ${ [ schema.type ].flat().join( ' or ' ) }.`;
				return [
					`${ JSON.stringify( value ) } is not a value of the "${ key }" attribute of the ${ name } block. ${ expected }`,
				];
			}
			return [];
		} );
		if ( wrong.length ) {
			problems.push(
				...wrong.map( ( problem ) => `${ path }: ${ problem }` ),
				`The ${ name } block has these attributes: ${ Object.keys( schemas ).join( ', ' ) }.`
			);
		}
	}
	if ( ! Array.isArray( innerBlocks ) ) {
		problems.push( `The "innerBlocks" of ${ path } (${ name }) must be an array.` );
		return;
	}
	innerBlocks.forEach( ( inner, index ) =>
		check( inner, `${ path }.innerBlocks[${ index }]`, problems )
	);
}

/**
 * Builds the blocks the model wrote, after they were checked.
 *
 * @param input The block.
 * @return The block.
 */
function build( input: AiBlock ): Block {
	return createBlock(
		input.name,
		input.attributes ?? {},
		( input.innerBlocks ?? [] ).map( build )
	);
}

/**
 * Finds the blocks whose inner blocks were left out of the markup, since
 * their `save` does not write inner blocks.
 *
 * @param blocks The blocks the model wrote.
 * @param parsed The same blocks, read back from the markup.
 * @param path   Where the blocks are, to tell the model.
 * @return The problems.
 */
function checkInnerBlocks( blocks: AiBlock[], parsed: Block[], path: string ): string[] {
	return blocks.flatMap( ( block, index ) => {
		const at = `${ path }[${ index }]`;
		const inner = block.innerBlocks ?? [];
		const read = parsed[ index ]?.innerBlocks ?? [];
		if ( inner.length && inner.length !== read.length ) {
			return [ `${ at } (${ block.name }) takes no inner blocks, so they would be lost.` ];
		}
		return checkInnerBlocks( inner, read, `${ at }.innerBlocks` );
	} );
}

/**
 * Turns the blocks the model wrote into block markup, as each block saves
 * it, so the model does not write HTML. The markup is then checked like
 * markup the model wrote itself.
 *
 * @param blocks The blocks.
 * @return The markup, or what is wrong with the blocks.
 */
export function blocksToMarkup( blocks: unknown[] ): BlockInput {
	const problems: string[] = [];
	blocks.forEach( ( block, index ) => check( block, `blocks[${ index }]`, problems ) );
	if ( problems.length ) {
		return { markup: null, problems };
	}
	const input = blocks as AiBlock[];
	const markup = serialize( input.map( build ) );
	const lost = checkInnerBlocks( input, parse( markup ), 'blocks' );
	return lost.length ? { markup: null, problems: lost } : { markup, problems: [] };
}
