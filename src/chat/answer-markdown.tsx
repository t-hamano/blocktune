/**
 * External dependencies
 */
import type { ReactNode } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * WordPress dependencies
 */
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { Link, Text } from '@wordpress/ui';

/**
 * Internal dependencies
 */
import { getClientIdByRef } from '../editor/block-refs';
import { BLOCK_REF_PROPERTY, remarkBlockRefs } from './remark-block-refs';

const remarkPlugins = [ remarkGfm, remarkBlockRefs ];

/**
 * Shows a reference ID in the answer as "Block 12", with the number of the
 * ID, so that each block the answer names reads differently. While the
 * block is in the editor, it is a button that selects the block, which
 * scrolls the editor to it and keeps the focus in the chat.
 *
 * An ID that no block ever had is shown as it was written, since it may be
 * other text.
 *
 * @param props          Component props.
 * @param props.refId    The reference ID.
 * @param props.children The ID as it was written.
 */
function BlockRefLink( { refId, children }: { refId: string; children: ReactNode } ) {
	const clientId = getClientIdByRef( refId );
	const exists = useSelect(
		( select ) => !! clientId && !! select( blockEditorStore ).getBlockName( clientId ),
		[ clientId ]
	);
	const { selectBlock } = useDispatch( blockEditorStore );

	if ( ! clientId ) {
		return <>{ children }</>;
	}
	const label = sprintf(
		/* translators: %d: The number that tells the block apart from the others in the AI's answer. */
		__( 'Block %d', 'blocktune' ),
		parseInt( refId.slice( 1 ), 10 )
	);
	if ( ! exists ) {
		return <>{ label }</>;
	}
	return (
		<Link
			className="blocktune-chat__block-link"
			render={ <button type="button" /> }
			onClick={ () => selectBlock( clientId, null ) }
		>
			{ label }
		</Link>
	);
}

const components: Components = {
	a: ( { node, href, children } ) => {
		const ref = node?.properties[ BLOCK_REF_PROPERTY ];
		if ( typeof ref === 'string' ) {
			return <BlockRefLink refId={ ref }>{ children }</BlockRefLink>;
		}
		return href ? (
			<Link href={ href } openInNewTab>
				{ children }
			</Link>
		) : (
			<>{ children }</>
		);
	},
	// An answer could point an image at any URL, which would load as soon as
	// it shows. Only the alt text is shown.
	img: ( { alt } ) => <>{ alt }</>,
};

/**
 * Shows the text of an answer with its Markdown formatting, such as bold
 * text, lists, and code. A reference ID of a block written in the answer
 * shows as "Block 12", a button that selects the block.
 *
 * The Markdown becomes React elements, never HTML strings. HTML written in
 * the answer is not rendered, and links with unsafe URLs, such as
 * `javascript:`, lose their URL.
 *
 * @param props           Component props.
 * @param props.children  The Markdown text of the answer.
 * @param props.isPending Whether the text tells about edits that are not
 *                        applied yet, so it is shown faded.
 */
export function AnswerMarkdown( {
	children,
	isPending = false,
}: {
	children: string;
	isPending?: boolean;
} ) {
	return (
		<Text
			className={ isPending ? 'blocktune-chat__markdown is-pending' : 'blocktune-chat__markdown' }
			render={ <div /> }
		>
			<Markdown remarkPlugins={ remarkPlugins } components={ components }>
				{ children }
			</Markdown>
		</Text>
	);
}
