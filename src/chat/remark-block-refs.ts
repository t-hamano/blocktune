/**
 * External dependencies
 */
import type { InlineCode, Link, Parent, Root, RootContent, Text } from 'mdast';

/**
 * Matches a reference ID of a block, such as `b12`, in the text of an
 * answer.
 */
const REF = /\bb[1-9][0-9]*\b/g;

/**
 * The property of a link that this plugin added for a reference ID, as the
 * link's element has it. Its value is the reference ID.
 */
export const BLOCK_REF_PROPERTY = 'dataBlocktuneRef';

/**
 * Wraps a reference ID in a link, which shows the block instead of the ID.
 *
 * @param ref  The reference ID.
 * @param node The text or code that is the ID, shown when the block is
 *             not found.
 * @return The link.
 */
function createRefLink( ref: string, node: Text | InlineCode ): Link {
	return {
		type: 'link',
		url: '',
		children: [ node ],
		data: { hProperties: { [ BLOCK_REF_PROPERTY ]: ref } },
	};
}

/**
 * Splits a text at the reference IDs in it.
 *
 * @param node The text.
 * @return The text, with each reference ID in a link.
 */
function splitText( node: Text ): Array< Text | Link > {
	const nodes: Array< Text | Link > = [];
	let cursor = 0;
	for ( const match of node.value.matchAll( REF ) ) {
		if ( match.index > cursor ) {
			nodes.push( { type: 'text', value: node.value.slice( cursor, match.index ) } );
		}
		nodes.push( createRefLink( match[ 0 ], { type: 'text', value: match[ 0 ] } ) );
		cursor = match.index + match[ 0 ].length;
	}
	if ( ! cursor ) {
		return [ node ];
	}
	if ( cursor < node.value.length ) {
		nodes.push( { type: 'text', value: node.value.slice( cursor ) } );
	}
	return nodes;
}

/**
 * Puts each reference ID in the children of the node in a link.
 *
 * @param parent The node.
 */
function linkRefs( parent: Parent ) {
	parent.children = parent.children.flatMap( ( node ): RootContent[] => {
		if ( node.type === 'text' ) {
			return splitText( node );
		}
		if ( node.type === 'inlineCode' ) {
			return node.value.match( REF )?.[ 0 ] === node.value
				? [ createRefLink( node.value, node ) ]
				: [ node ];
		}
		// A link already points somewhere.
		if ( node.type !== 'link' && node.type !== 'linkReference' && 'children' in node ) {
			linkRefs( node );
		}
		return [ node ];
	} );
}

/**
 * A remark plugin that puts each reference ID of a block written in the
 * answer, such as `b12`, in a link, so that the block can be shown in
 * place of the ID. The model is told not to write the IDs, since the user
 * does not see them, but it sometimes does.
 *
 * Text in code blocks is left as it is. Code that is only an ID, such as
 * `` `b12` ``, is put in a link too.
 *
 * @return The transform.
 */
export function remarkBlockRefs() {
	return ( tree: Root ) => linkRefs( tree );
}
