/**
 * WordPress dependencies
 */
import { __, sprintf } from '@wordpress/i18n';

/**
 * Internal dependencies
 */
import type { AiModel, AiPlatform } from '.';
import { ANTHROPIC_MODELS, createAnthropicPlatform } from './providers/anthropic';
import { createFallbackPlatform } from './providers/fallback';
import { GEMINI_MODELS, createGeminiPlatform } from './providers/gemini';
import { OPENAI_MODELS, createOpenAiPlatform } from './providers/openai';

/**
 * A provider the plugin streams answers from.
 */
type Provider = {
	/**
	 * The provider ID, as the AI Client and the relay name it.
	 */
	id: string;
	/**
	 * The provider's name, shown to the user.
	 */
	name: string;
	/**
	 * The provider's page that shows the usage it bills for.
	 */
	usageUrl: string;
	/**
	 * The models the user can choose from. The default one is used when the
	 * user chose none.
	 */
	models: AiModel[];
	create: ( model: string ) => AiPlatform;
};

/**
 * The providers in the order they are chosen in.
 */
export const PROVIDERS: Provider[] = [
	{
		id: 'anthropic',
		name: 'Anthropic',
		usageUrl: 'https://platform.claude.com/usage',
		models: ANTHROPIC_MODELS,
		create: createAnthropicPlatform,
	},
	{
		id: 'openai',
		name: 'OpenAI',
		usageUrl: 'https://platform.openai.com/usage',
		models: OPENAI_MODELS,
		create: createOpenAiPlatform,
	},
	{
		id: 'google',
		name: 'Google',
		usageUrl: 'https://aistudio.google.com/usage',
		models: GEMINI_MODELS,
		create: createGeminiPlatform,
	},
];

/**
 * A provider and model the user chose to answer with, instead of the ones
 * `selectPlatform()` chooses.
 */
export type ModelChoice = { provider: string; model: string };

/**
 * A provider the user can choose, with the models it can chat with.
 */
export type ProviderOption = {
	id: string;
	name: string;
	usageUrl: string;
	models: AiModel[];
};

/**
 * Whether a provider had an API key when the editor loaded.
 *
 * @param provider The provider ID.
 * @return Whether it has a key.
 */
function isConnected( provider: string ): boolean {
	return window.blocktune.providers.includes( provider );
}

/**
 * Finds the model that answers when the user chose none.
 *
 * @param models The provider's models.
 * @return The model ID.
 */
export function getDefaultModel( models: AiModel[] ): string {
	return models.find( ( model ) => model.isDefault )!.id;
}

/**
 * Whether a model is one of the provider's models.
 *
 * @param models The provider's models.
 * @param id     The model ID.
 * @return Whether it is listed.
 */
export function hasModel( models: AiModel[], id: string ): boolean {
	return models.some( ( model ) => model.id === id );
}

/**
 * Lists the providers that have an API key, in the order they are chosen
 * in, with the models the user can choose from.
 *
 * @return The providers.
 */
export function listProviderOptions(): ProviderOption[] {
	return PROVIDERS.filter( ( provider ) => isConnected( provider.id ) ).map(
		( { id, name, usageUrl, models } ) => ( { id, name, usageUrl, models } )
	);
}

/**
 * Whether the model the user chose is no longer one the user can choose,
 * because an update of the plugin took it out of the provider's models.
 *
 * @param choice The provider and model the user chose, if any.
 * @return Whether the model can no longer be used.
 */
export function isUnavailableChoice( choice?: ModelChoice | null ): boolean {
	const chosen = choice && PROVIDERS.find( ( provider ) => provider.id === choice.provider );
	return !! chosen && isConnected( chosen.id ) && ! hasModel( chosen.models, choice!.model );
}

/**
 * Chooses how the assistant answers. The provider and model the user chose
 * come first, while the provider has an API key. When the model is no longer
 * one the user can choose, no other model is used in its place: the user is
 * asked to choose another one.
 *
 * Otherwise, the answer comes from the first provider in `PROVIDERS` that has
 * an API key, with its default model. Without any of them, the answer comes
 * through the AI Client, which is given the same models to choose from.
 *
 * @param  choice The provider and model the user chose, if any.
 * @return The connection.
 * @throws {Error} When the model the user chose can no longer be used.
 */
export async function selectPlatform( choice?: ModelChoice | null ): Promise< AiPlatform > {
	if ( isUnavailableChoice( choice ) ) {
		throw new Error(
			sprintf(
				/* translators: %s: The model ID. */
				__(
					'The model %s is no longer available. Choose another model in the Chat settings.',
					'blocktune'
				),
				choice!.model
			)
		);
	}
	const chosen = choice && PROVIDERS.find( ( provider ) => provider.id === choice.provider );
	if ( chosen && isConnected( chosen.id ) ) {
		return chosen.create( choice!.model );
	}
	const provider = PROVIDERS.find( ( { id } ) => isConnected( id ) );
	if ( provider ) {
		return provider.create( getDefaultModel( provider.models ) );
	}
	return createFallbackPlatform(
		PROVIDERS.flatMap( ( { id, models } ) =>
			models.map( ( model ): [ string, string ] => [ id, model.id ] )
		)
	);
}

/**
 * Connects the AI assistant to the provider and model `selectPlatform()`
 * chooses. The choice is made when the first message is sent, and kept
 * until the user chooses another provider or model. When it could not be
 * made, the next message tries again.
 *
 * @param getChoice Returns the provider and model the user chose, if any.
 * @return The connection.
 */
export function createAutoPlatform( getChoice: () => ModelChoice | null = () => null ): AiPlatform {
	let platform: Promise< AiPlatform > | undefined;
	let platformChoice: string | undefined;
	return {
		async chat( request ) {
			const choice = getChoice();
			const key = JSON.stringify( choice );
			if ( key !== platformChoice ) {
				platform = undefined;
				platformChoice = key;
			}
			platform ??= selectPlatform( choice ).catch( ( error ) => {
				platform = undefined;
				throw error;
			} );
			return ( await platform ).chat( request );
		},
	};
}
