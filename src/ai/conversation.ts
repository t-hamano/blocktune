/**
 * External dependencies
 */
import { v4 as uuid } from 'uuid';

/**
 * Internal dependencies
 */
import type { AiActivity, AiEdit, AiMessage, AiUsage } from '../platform';

export type UserChatMessage = {
	id: string;
	role: 'user';
	text: string;
	/**
	 * What the model was told about the document with this message, fixed
	 * when it was sent. It is sent again as is with later messages, so the
	 * start of the conversation stays the same and the prompt cache covers
	 * it. Omitted when the document was not available.
	 */
	context?: string;
	/**
	 * The context with the whole document, or its outline, in place of the
	 * changes since the answer before. It is sent instead of `context` when
	 * the messages before this one are no longer sent to the model. Omitted
	 * when it is the same as `context`, or the document was not available.
	 */
	fullContext?: string;
	/**
	 * The document when the message was sent. With the context, the model
	 * has seen the whole document as it was then, with the reference IDs of
	 * its blocks. Omitted when the document was not available.
	 */
	document?: string;
};

export type AssistantChatMessage = {
	id: string;
	role: 'assistant';
	text: string;
	status: 'streaming' | 'done' | 'stopped' | 'error';
	/**
	 * What the model is doing while the answer streams and no text is
	 * arriving. `waiting` until the model starts, and again after an edit,
	 * while the model goes on to say what it changed.
	 */
	activity?: 'waiting' | AiActivity;
	/**
	 * The length of the text when the last edit was applied, or its text
	 * taken back. The model writes what it changes before its edits, so
	 * when the answer ends while it is writing them, the text after this
	 * is about edits that were never applied.
	 */
	settledText?: number;
	/**
	 * The edits that changed the document, in order.
	 */
	edits?: AiEdit[];
	/**
	 * For each edit, the reference IDs of the blocks it added, as the
	 * model was told them. Empty when the model was not told, such as when
	 * the editor fixed the markup, so the next message sends those blocks.
	 */
	editRefs?: string[][];
	/**
	 * `applied` when an edit changed the document, and `dropped` when the
	 * selection the edits were for no longer exists, for example after
	 * switching editor modes.
	 */
	editStatus?: 'applied' | 'dropped';
	/**
	 * The tokens the answer used, added up over its requests. Omitted when
	 * the host did not report them.
	 */
	usage?: AiUsage;
	error?: string;
	/**
	 * The document when the answer ended, with the answer's edits in it.
	 * The next message tells the model what changed since. Omitted when the
	 * document was not available then.
	 */
	documentAfter?: string;
};

export type ChatMessage = UserChatMessage | AssistantChatMessage;

/**
 * A conversation with the AI assistant. It lives in memory only.
 */
export type Conversation = {
	id: string;
	messages: ChatMessage[];
};

export type ConversationAction =
	| {
			type: 'START';
			text: string;
			context?: string;
			fullContext?: string;
			document?: string;
	  }
	| { type: 'APPEND_TEXT'; text: string }
	| { type: 'DISCARD_TEXT'; text: string }
	| { type: 'ACTIVITY'; activity: AiActivity }
	| { type: 'EDIT'; edit: AiEdit; applied: boolean; refs?: string[] }
	| { type: 'USAGE'; usage: AiUsage }
	| {
			type: 'FINISH';
			status: 'done' | 'stopped' | 'error';
			error?: string;
			documentAfter?: string;
	  }
	| { type: 'RESET' };

/**
 * How many tokens a conversation may use before the user is asked to start
 * a new one. Every message sends the conversation again, so each answer
 * costs more than the one before.
 */
export const CONVERSATION_TOKEN_LIMIT = 300000;

/**
 * Adds up the tokens the answers of a conversation used, input and output.
 *
 * @param messages The messages of the conversation.
 * @return The tokens used.
 */
export function getConversationTokens( messages: ChatMessage[] ): number {
	return messages.reduce(
		( total, message ) =>
			message.role === 'assistant' && message.usage
				? total + message.usage.inputTokens + message.usage.outputTokens
				: total,
		0
	);
}

export function createConversation(): Conversation {
	return { id: uuid(), messages: [] };
}

/**
 * Updates the answer being streamed, which is always the last message.
 *
 * @param conversation The conversation.
 * @param update       Changes to the answer.
 * @return The conversation with the answer updated.
 */
function updateAnswer(
	conversation: Conversation,
	update: ( message: AssistantChatMessage ) => AssistantChatMessage
): Conversation {
	const last = conversation.messages[ conversation.messages.length - 1 ];
	if ( last?.role !== 'assistant' || last.status !== 'streaming' ) {
		return conversation;
	}
	return {
		...conversation,
		messages: [ ...conversation.messages.slice( 0, -1 ), update( last ) ],
	};
}

export function conversationReducer(
	conversation: Conversation,
	action: ConversationAction
): Conversation {
	switch ( action.type ) {
		case 'START':
			return {
				...conversation,
				messages: [
					...conversation.messages,
					{
						id: uuid(),
						role: 'user',
						text: action.text,
						...( action.context === undefined ? {} : { context: action.context } ),
						...( action.fullContext === undefined || action.fullContext === action.context
							? {}
							: { fullContext: action.fullContext } ),
						...( action.document === undefined ? {} : { document: action.document } ),
					},
					{
						id: uuid(),
						role: 'assistant',
						text: '',
						status: 'streaming',
						activity: 'waiting',
					},
				],
			};
		case 'APPEND_TEXT':
			return updateAnswer( conversation, ( message ) => ( {
				...message,
				text: message.text + action.text,
				activity: undefined,
			} ) );
		case 'DISCARD_TEXT':
			// The text taken back is at the end of the answer.
			return updateAnswer( conversation, ( message ) =>
				message.text.endsWith( action.text )
					? {
							...message,
							text: message.text.slice( 0, message.text.length - action.text.length ),
							settledText: message.text.length - action.text.length,
							activity: message.activity ?? 'waiting',
						}
					: message
			);
		case 'ACTIVITY':
			return updateAnswer( conversation, ( message ) => ( {
				...message,
				activity: action.activity,
			} ) );
		case 'EDIT':
			return updateAnswer( conversation, ( message ) => ( {
				...message,
				...( action.applied
					? {
							edits: [ ...( message.edits ?? [] ), action.edit ],
							editRefs: [ ...( message.editRefs ?? [] ), action.refs ?? [] ],
							editStatus: 'applied',
						}
					: { editStatus: message.editStatus ?? 'dropped' } ),
				settledText: message.text.length,
				activity: 'waiting',
			} ) );
		case 'USAGE':
			return updateAnswer( conversation, ( message ) => {
				const cached =
					message.usage?.cachedInputTokens === undefined &&
					action.usage.cachedInputTokens === undefined
						? undefined
						: ( message.usage?.cachedInputTokens ?? 0 ) + ( action.usage.cachedInputTokens ?? 0 );
				return {
					...message,
					usage: {
						inputTokens: ( message.usage?.inputTokens ?? 0 ) + action.usage.inputTokens,
						...( cached === undefined ? {} : { cachedInputTokens: cached } ),
						outputTokens: ( message.usage?.outputTokens ?? 0 ) + action.usage.outputTokens,
					},
				};
			} );
		case 'FINISH':
			return updateAnswer( conversation, ( message ) => ( {
				...message,
				// Stopped or failed while the model wrote its edits: take back
				// what it said about them.
				...( action.status !== 'done' && message.activity === 'editing'
					? { text: message.text.slice( 0, message.settledText ?? 0 ) }
					: {} ),
				status: action.status,
				activity: undefined,
				error: action.error,
				...( action.documentAfter === undefined ? {} : { documentAfter: action.documentAfter } ),
			} ) );
		case 'RESET':
			return createConversation();
		default:
			return conversation;
	}
}

/**
 * Joins the context of the document and the user's message into the text
 * sent to the model.
 *
 * @param text    The user's message.
 * @param context The context of the document, when there is one.
 * @return The text for the model.
 */
export function toUserText( text: string, context?: string ): string {
	return context === undefined ? text : `${ context }\n\n${ text }`;
}

/**
 * What the model knows about the document after the last exchange still
 * sent to the model.
 */
export type SeenDocument = {
	/**
	 * The document when the answer ended, with the answer's edits in it.
	 */
	known: string;
	/**
	 * The document when the message was sent. The model has seen the
	 * reference IDs in it, but not those of the blocks its edits added in
	 * earlier answers.
	 */
	shown: string;
	/**
	 * The reference IDs of the blocks the answer's edits added, which the
	 * model was told.
	 */
	added: string[];
};

/**
 * Returns the document as the model last saw it: when the answer to the
 * last message still sent to the model ended. `null` when the model has
 * not seen the document, or the answer ended without it.
 *
 * @param messages The conversation's messages.
 * @return The document, or `null`.
 */
export function getLastSeenDocument( messages: ChatMessage[] ): SeenDocument | null {
	for ( let index = messages.length - 1; index >= 0; index-- ) {
		const message = messages[ index ];
		if ( message.role !== 'user' ) {
			continue;
		}
		const answer = messages[ index + 1 ];
		// `toAiMessages` leaves out an exchange whose answer failed.
		if ( answer?.role === 'assistant' && answer.status === 'error' ) {
			continue;
		}
		const known = answer?.role === 'assistant' ? answer.documentAfter : undefined;
		if ( known === undefined || message.document === undefined ) {
			return null;
		}
		const added = answer?.role === 'assistant' ? ( answer.editRefs ?? [] ).flat() : [];
		return { known, shown: message.document, added };
	}
	return null;
}

/**
 * Above this many characters of earlier messages, about a quarter as many
 * tokens, the conversation sent to the model starts again from a recent
 * message. See `toAiMessages()`.
 */
export const HISTORY_LIMIT = 40000;

/**
 * How many of the last exchanges the conversation sent to the model keeps
 * when it starts again.
 */
export const KEPT_EXCHANGES = 2;

/**
 * The conversation starts again only when what it leaves out is at least
 * this many times what it sends again. The messages sent again are written
 * to the prompt cache again, which costs more than reading them, so
 * leaving out less would save less than that costs.
 */
const MIN_SAVING = 3;

/**
 * A question and its answer, as sent to the model.
 */
type Exchange = {
	/**
	 * The question and the answer, when there is one to send.
	 */
	messages: AiMessage[];
	/**
	 * The question with the whole document, for when it starts the
	 * conversation sent to the model.
	 */
	first: AiMessage;
	size: number;
	firstSize: number;
};

/**
 * Finds the exchange the conversation sent to the model starts with. The
 * conversation is sent again with every message, so it grows with each
 * one. When it grows past `HISTORY_LIMIT`, it starts again from the last
 * `KEPT_EXCHANGES` exchanges, the first of them with the whole document,
 * as the model would know the document from the exchanges left out. The
 * exchange is found by going through the messages as they were sent, so it
 * stays the same until the conversation grows past the limit again, and
 * the prompt cache covers it in the meantime.
 *
 * @param exchanges The exchanges.
 * @return The index of the first exchange to send.
 */
function findHistoryStart( exchanges: Exchange[] ): number {
	let start = 0;
	for ( let end = 1; end <= exchanges.length; end++ ) {
		const sizeFrom = ( from: number ) =>
			exchanges
				.slice( from + 1, end )
				.reduce( ( total, exchange ) => total + exchange.size, exchanges[ from ].firstSize );
		const total = sizeFrom( start );
		const next = end - KEPT_EXCHANGES;
		if ( total <= HISTORY_LIMIT || next <= start ) {
			continue;
		}
		const kept = sizeFrom( next );
		if ( total - kept >= kept * MIN_SAVING ) {
			start = next;
		}
	}
	return start;
}

/**
 * Converts the conversation into the messages sent to the model. An
 * exchange whose answer failed is left out, together with its question, and
 * only the edits that changed the document are sent. When the conversation
 * is long, only its last exchanges are sent, the first of them with the
 * whole document. See `findHistoryStart()`.
 *
 * @param messages The conversation's messages.
 * @return The messages for the model.
 */
export function toAiMessages( messages: ChatMessage[] ): AiMessage[] {
	const exchanges: Exchange[] = [];
	messages.forEach( ( message, index ) => {
		if ( message.role === 'user' ) {
			const answer = messages[ index + 1 ];
			if ( answer?.role === 'assistant' && answer.status === 'error' ) {
				return;
			}
			const question: AiMessage = {
				role: 'user',
				text: toUserText( message.text, message.context ),
			};
			const first: AiMessage =
				message.fullContext === undefined
					? question
					: { role: 'user', text: toUserText( message.text, message.fullContext ) };
			exchanges.push( { messages: [ question ], first, size: 0, firstSize: 0 } );
			return;
		}
		const exchange = exchanges.at( -1 );
		const { edits, editRefs } = message;
		// An answer stopped before it said anything has nothing to send.
		if ( ! exchange || message.status === 'error' || ( ! message.text && ! edits ) ) {
			return;
		}
		exchange.messages.push( {
			role: 'assistant',
			text: message.text,
			...( edits ? { edits } : {} ),
			...( editRefs?.some( ( refs ) => refs.length ) ? { editRefs } : {} ),
		} );
	} );
	for ( const exchange of exchanges ) {
		exchange.size = JSON.stringify( exchange.messages ).length;
		exchange.firstSize =
			exchange.size + exchange.first.text.length - exchange.messages[ 0 ].text.length;
	}
	const start = exchanges.length ? findHistoryStart( exchanges ) : 0;
	return exchanges
		.slice( start )
		.flatMap( ( exchange, index ) =>
			index === 0 && start > 0
				? [ exchange.first, ...exchange.messages.slice( 1 ) ]
				: exchange.messages
		);
}
