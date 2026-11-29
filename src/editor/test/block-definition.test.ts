// @vitest-environment jsdom

/**
 * External dependencies
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * WordPress dependencies
 */
import { store as blockEditorStore } from '@wordpress/block-editor';
import { registerCoreBlocks } from '@wordpress/block-library';
import { parse, registerBlockType } from '@wordpress/blocks';
import { dispatch } from '@wordpress/data';

/**
 * Internal dependencies
 */
import { describeCoreBlockTypes } from '../block-definition';
import { createBlockTarget } from '../block-target';

const MARKUP = [
	'<!-- wp:group {"layout":{"type":"constrained"}} -->',
	'<div class="wp-block-group"><!-- wp:heading -->',
	'<h2 class="wp-block-heading">Title</h2>',
	'<!-- /wp:heading -->',
	'',
	'<!-- wp:paragraph -->',
	'<p>One</p>',
	'<!-- /wp:paragraph -->',
	'',
	'<!-- wp:paragraph -->',
	'<p>Two</p>',
	'<!-- /wp:paragraph -->',
	'',
	'<!-- wp:test/card /--></div>',
	'<!-- /wp:group -->',
].join( '\n' );

beforeAll( () => {
	// Loading the library complains about editor components that need a browser, which the tests do not use.
	const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
	const error = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
	registerCoreBlocks();
	warn.mockRestore();
	error.mockRestore();
	registerBlockType( 'test/card', {
		apiVersion: 3,
		title: 'Card',
		category: 'design',
		attributes: {},
		edit: () => null,
		save: () => null,
	} );
} );

describe( 'describeCoreBlockTypes', () => {
	it( 'describes each core block type once, in the order they first appear', () => {
		// The site information describes the blocks from plugins.
		expect( describeCoreBlockTypes( parse( MARKUP ) ).map( ( { name } ) => name ) ).toEqual( [
			'core/group',
			'core/heading',
			'core/paragraph',
		] );
	} );

	it( 'describes the attributes and supports the block type has on the site', () => {
		const [ heading ] = describeCoreBlockTypes(
			parse( '<!-- wp:heading -->\n<h2 class="wp-block-heading">Title</h2>\n<!-- /wp:heading -->' )
		);

		expect( heading ).toMatchObject( {
			name: 'core/heading',
			attributes: { level: { type: 'number', default: 2 } },
			supports: { typography: { textAlign: true } },
		} );
		// Text alignment is a support of the heading now, not an attribute of its own.
		expect( heading.attributes ).not.toHaveProperty( 'textAlign' );
	} );
} );

describe( 'the context of selected blocks', () => {
	it( 'has the core block types of the selected blocks and their inner blocks', () => {
		const blocks = parse( MARKUP );
		dispatch( blockEditorStore ).resetBlocks( blocks );
		dispatch( blockEditorStore ).selectBlock( blocks[ 0 ].clientId );

		expect(
			createBlockTarget()
				.getContext()
				.blockTypes?.map( ( { name } ) => name )
		).toEqual( [ 'core/group', 'core/heading', 'core/paragraph' ] );
	} );

	it( 'has no block types when nothing is selected', () => {
		dispatch( blockEditorStore ).resetBlocks( parse( MARKUP ) );
		dispatch( blockEditorStore ).clearSelectedBlock();

		expect( createBlockTarget().getContext() ).not.toHaveProperty( 'blockTypes' );
	} );
} );
