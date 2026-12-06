// @vitest-environment jsdom

/**
 * External dependencies
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * WordPress dependencies
 */
import { createRoot, flushSync } from '@wordpress/element';

/**
 * Internal dependencies
 */
import { getSiteInfo } from '../../editor/site-info';
import type { EditTarget } from '../edit-target';
import type { AiChatRequest, AiPlatform } from '../../platform';
import { useAiChat, type AiChat } from '../use-ai-chat';

vi.mock( '../../editor/site-info', () => ( { getSiteInfo: vi.fn() } ) );

const DOCUMENT = '<!-- wp:paragraph -->\n<p>Hello</p>\n<!-- /wp:paragraph -->';

describe( 'useAiChat', () => {
	let container: HTMLDivElement;
	let root: ReturnType< typeof createRoot >;
	let chat: AiChat;
	let requests: AiChatRequest[];

	const ai: AiPlatform = {
		chat: ( request ) => {
			requests.push( request );
			return Promise.resolve();
		},
	};
	const target: EditTarget = {
		getContext: () => ( { document: DOCUMENT, selection: '' } ),
		getDocument: () => DOCUMENT,
		markRead: () => {},
		apply: () => ( { status: 'dropped' } ),
	};
	const createTarget = () => target;

	function Chat() {
		chat = useAiChat( { ai, createTarget } );
		return null;
	}

	// Sends a message, and waits for the answer to end.
	async function send( text: string ) {
		flushSync( () => chat.sendMessage( text ) );
		await new Promise( ( resolve ) => setTimeout( resolve ) );
	}

	beforeEach( () => {
		requests = [];
		vi.mocked( getSiteInfo ).mockReset();
		container = document.createElement( 'div' );
		document.body.appendChild( container );
		root = createRoot( container );
		flushSync( () => root.render( <Chat /> ) );
	} );

	afterEach( () => {
		root.unmount();
		container.remove();
	} );

	it( 'keeps the site info of the first message through the conversation', async () => {
		vi.mocked( getSiteInfo ).mockReturnValue( 'Site info 1' );
		await send( 'First' );
		vi.mocked( getSiteInfo ).mockReturnValue( 'Site info 2' );
		await send( 'Second' );

		expect( requests ).toHaveLength( 2 );
		expect( requests[ 0 ].system ).toContain( 'Site info 1' );
		expect( requests[ 1 ].system ).toBe( requests[ 0 ].system );
	} );

	it( 'reads the site info again for a new conversation', async () => {
		vi.mocked( getSiteInfo ).mockReturnValue( 'Site info 1' );
		await send( 'First' );
		flushSync( () => chat.startNewConversation() );
		vi.mocked( getSiteInfo ).mockReturnValue( 'Site info 2' );
		await send( 'Second' );

		expect( requests ).toHaveLength( 2 );
		expect( requests[ 1 ].system ).toContain( 'Site info 2' );
		expect( requests[ 1 ].system ).not.toContain( 'Site info 1' );
	} );
} );
