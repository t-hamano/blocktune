/**
 * Internal dependencies
 */
import type { AiEdit, AiEditResult } from '../platform';

/**
 * Wraps the selection in the context sent to the model with each message.
 */
export const SELECTION_START = '<selection>';
export const SELECTION_END = '</selection>';

/**
 * A block type, described the way its `block.json` does.
 */
export type BlockDefinition = { name: string; [ key: string ]: unknown };

/**
 * What the AI assistant sends to the model about the document.
 */
export type EditContext = {
	/**
	 * The whole document as block markup.
	 */
	document: string;
	/**
	 * The selection as block markup, or for a text range inside one block,
	 * as inline HTML. Empty when nothing is selected.
	 */
	selection: string;
	/**
	 * The reference ID of the block when the selection is a text range
	 * inside it.
	 */
	textIn?: string;
	/**
	 * The core block types of the selected blocks and their inner blocks.
	 * Omitted when there are none, such as for a text range.
	 */
	blockTypes?: BlockDefinition[];
	/**
	 * The title of the post, which is not part of the document. Omitted
	 * when the post has no title of its own, such as a template.
	 */
	title?: string;
};

/**
 * The selection the AI assistant edits, captured when the user sends a
 * message. Each editor mode provides its own.
 */
export type EditTarget = {
	getContext: () => EditContext;
	/**
	 * The whole document as it is now, in the same form as the context's
	 * `document`.
	 */
	getDocument: () => string;
	/**
	 * Keeps the blocks the model read as it now knows them, so that it can
	 * edit the blocks the user changed while the answer streams.
	 */
	markRead: ( refs: string[] ) => void;
	/**
	 * Applies the model's edit, as one undo step: to the captured
	 * selection, or for `replace_text`, to the text it names. Changes
	 * nothing, and returns `dropped` when the selection no longer exists,
	 * or `failed` when the text to replace is not in the document, or is
	 * in more than one place, or when the user changed the blocks to
	 * replace since the model last read them.
	 */
	apply: ( edit: AiEdit ) => AiEditResult;
};
