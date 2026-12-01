/**
 * External dependencies
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal dependencies
 */
import { createAnthropicPlatform } from '../providers/anthropic';
import { createFallbackPlatform } from '../providers/fallback';
import { GEMINI_DEFAULT_MODEL, createGeminiPlatform } from '../providers/gemini';
import { OPENAI_DEFAULT_MODEL, createOpenAiPlatform } from '../providers/openai';
import {
	PROVIDERS,
	createAutoPlatform,
	isUnavailableChoice,
	listProviderOptions,
	selectPlatform,
} from '../select';

vi.mock( '../providers/anthropic', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	createAnthropicPlatform: vi.fn( () => ( { name: 'anthropic' } ) ),
} ) );
vi.mock( '../providers/openai', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	createOpenAiPlatform: vi.fn( () => ( { name: 'openai' } ) ),
} ) );
vi.mock( '../providers/gemini', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	createGeminiPlatform: vi.fn( () => ( { name: 'google' } ) ),
} ) );
vi.mock( '../providers/fallback', () => ( {
	createFallbackPlatform: vi.fn( () => ( { name: 'fallback' } ) ),
} ) );

const [ , openai, google ] = PROVIDERS;

/**
 * Sets the providers that had an API key when the editor loaded.
 *
 * @param providers The provider IDs.
 */
function connect( ...providers: string[] ) {
	vi.stubGlobal( 'window', { blocktune: { providers } } );
}

beforeEach( () => {
	vi.clearAllMocks();
} );

describe( 'PROVIDERS', () => {
	it( 'lists each model once', () => {
		for ( const provider of PROVIDERS ) {
			const ids = provider.models.map( ( model ) => model.id );
			expect( new Set( ids ).size ).toBe( ids.length );
		}
	} );

	it( 'has one default model for each provider', () => {
		for ( const provider of PROVIDERS ) {
			expect( provider.models.filter( ( model ) => model.isDefault ) ).toHaveLength( 1 );
		}
	} );

	it( 'leaves out preview models', () => {
		for ( const provider of PROVIDERS ) {
			for ( const model of provider.models ) {
				expect( model.id ).not.toMatch( /preview/ );
			}
		}
	} );
} );

describe( 'selectPlatform', () => {
	it( 'chooses providers in order, skipping the ones without a key', async () => {
		connect( 'openai', 'google' );

		expect( await selectPlatform() ).toEqual( { name: 'openai' } );
		expect( createOpenAiPlatform ).toHaveBeenCalledWith( OPENAI_DEFAULT_MODEL );
		expect( createAnthropicPlatform ).not.toHaveBeenCalled();
		expect( createGeminiPlatform ).not.toHaveBeenCalled();
	} );

	it( 'uses the provider and model the user chose', async () => {
		connect( 'anthropic', 'openai' );

		expect( await selectPlatform( { provider: 'openai', model: openai.models[ 1 ].id } ) ).toEqual(
			{
				name: 'openai',
			}
		);
		expect( createOpenAiPlatform ).toHaveBeenCalledWith( openai.models[ 1 ].id );
		expect( createAnthropicPlatform ).not.toHaveBeenCalled();
	} );

	it( 'asks the user to choose another model when the chosen one is no longer listed', async () => {
		connect( 'anthropic', 'openai' );

		await expect( selectPlatform( { provider: 'openai', model: 'gpt-5' } ) ).rejects.toThrow(
			'The model gpt-5 is no longer available.'
		);
		expect( createOpenAiPlatform ).not.toHaveBeenCalled();
		expect( createAnthropicPlatform ).not.toHaveBeenCalled();
	} );

	it( 'chooses automatically when the chosen provider has no key', async () => {
		connect( 'google' );

		expect( await selectPlatform( { provider: 'anthropic', model: 'claude-sonnet-4-5' } ) ).toEqual(
			{
				name: 'google',
			}
		);
		expect( createGeminiPlatform ).toHaveBeenCalledWith( GEMINI_DEFAULT_MODEL );
	} );

	it( 'falls back to the AI Client without a key, with the default models first', async () => {
		connect();

		expect( await selectPlatform() ).toEqual( { name: 'fallback' } );
		const preferences = vi.mocked( createFallbackPlatform ).mock.calls[ 0 ][ 0 ]!;
		expect( preferences ).toHaveLength(
			PROVIDERS.reduce( ( count, provider ) => count + provider.models.length, 0 )
		);
		for ( const provider of PROVIDERS ) {
			const ids = preferences
				.filter( ( [ id ] ) => id === provider.id )
				.map( ( [ , model ] ) => model );
			expect( ids[ 0 ] ).toBe( provider.models.find( ( model ) => model.isDefault )!.id );
		}
		expect( preferences.map( ( [ id ] ) => id ) ).toEqual(
			PROVIDERS.flatMap( ( provider ) => provider.models.map( () => provider.id ) )
		);
	} );
} );

describe( 'isUnavailableChoice', () => {
	it( 'is true only for a model the connected provider no longer lists', () => {
		connect( 'openai' );

		expect( isUnavailableChoice( null ) ).toBe( false );
		expect( isUnavailableChoice( { provider: 'openai', model: openai.models[ 0 ].id } ) ).toBe(
			false
		);
		expect( isUnavailableChoice( { provider: 'openai', model: 'gpt-5' } ) ).toBe( true );
		expect( isUnavailableChoice( { provider: 'anthropic', model: 'claude-sonnet-4-5' } ) ).toBe(
			false
		);
	} );
} );

describe( 'listProviderOptions', () => {
	it( 'lists the providers with a key, in order, with their models', () => {
		connect( 'google', 'openai' );

		expect( listProviderOptions() ).toEqual( [
			{ id: 'openai', name: 'OpenAI', usageUrl: openai.usageUrl, models: openai.models },
			{ id: 'google', name: 'Google', usageUrl: google.usageUrl, models: google.models },
		] );
	} );
} );

describe( 'createAutoPlatform', () => {
	it( 'chooses once, when the first message is sent', async () => {
		const chat = vi.fn();
		vi.mocked( createGeminiPlatform ).mockReturnValue( { chat } );
		connect( 'google' );

		const ai = createAutoPlatform();

		const request = {} as Parameters< typeof chat >[ 0 ];
		await ai.chat( request );
		await ai.chat( request );

		expect( chat ).toHaveBeenCalledTimes( 2 );
		expect( chat ).toHaveBeenCalledWith( request );
		expect( createGeminiPlatform ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'chooses again when the user chooses another model', async () => {
		const chat = vi.fn();
		vi.mocked( createOpenAiPlatform ).mockReturnValue( { chat } );
		connect( 'openai' );

		let choice = { provider: 'openai', model: openai.models[ 0 ].id };
		const ai = createAutoPlatform( () => choice );
		const request = {} as Parameters< typeof chat >[ 0 ];
		await ai.chat( request );
		await ai.chat( request );
		choice = { provider: 'openai', model: openai.models[ 1 ].id };
		await ai.chat( request );

		expect( vi.mocked( createOpenAiPlatform ).mock.calls ).toEqual( [
			[ openai.models[ 0 ].id ],
			[ openai.models[ 1 ].id ],
		] );
	} );

	it( 'chooses again when the choice could not be made', async () => {
		const chat = vi.fn();
		vi.mocked( createGeminiPlatform ).mockReturnValue( { chat } );
		connect( 'google' );

		const ai = createAutoPlatform( () => ( { provider: 'google', model: 'gemini-2.5-pro' } ) );
		const request = {} as Parameters< typeof chat >[ 0 ];
		await expect( ai.chat( request ) ).rejects.toThrow( 'gemini-2.5-pro' );

		google.models.push( { id: 'gemini-2.5-pro' } );
		try {
			await ai.chat( request );
		} finally {
			google.models.pop();
		}

		expect( chat ).toHaveBeenCalledWith( request );
	} );
} );
