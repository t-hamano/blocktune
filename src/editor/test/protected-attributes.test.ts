// @vitest-environment jsdom

/**
 * External dependencies
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * WordPress dependencies
 */
import { parse } from '@wordpress/blocks';
import { registerCoreBlocks } from '@wordpress/block-library';

/**
 * Internal dependencies
 */
import { findProtectedChange } from '../protected-attributes';

const dateBinding = ( field: string ) => ( {
	bindings: { datetime: { source: 'core/post-data', args: { field } } },
} );

beforeAll( () => {
	// Loading the library complains about editor components that need a browser, which the tests do not use.
	const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
	const error = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
	registerCoreBlocks();
	warn.mockRestore();
	error.mockRestore();
} );

describe( 'findProtectedChange', () => {
	it( 'adds a post date block with the binding the editor gives it', () => {
		const markup = '<!-- wp:post-date {"fontSize":"small"} /-->';
		// The editor binds a post date block without a binding to the post's date when it reads it.
		expect( parse( markup )[ 0 ].attributes.metadata ).toEqual( dateBinding( 'date' ) );

		expect( findProtectedChange( [], parse( markup ) ) ).toBeNull();
		expect(
			findProtectedChange(
				[],
				parse( `<!-- wp:post-date ${ JSON.stringify( { metadata: dateBinding( 'date' ) } ) } /-->` )
			)
		).toBeNull();
		expect(
			findProtectedChange(
				[],
				parse(
					`<!-- wp:group -->\n<div class="wp-block-group">${ markup }</div>\n<!-- /wp:group -->`
				)
			)
		).toBeNull();
	} );

	it( 'does not add a post date block with another binding', () => {
		expect(
			findProtectedChange(
				[],
				parse(
					`<!-- wp:post-date ${ JSON.stringify( { metadata: dateBinding( 'modified' ) } ) } /-->`
				)
			)
		).toContain( 'adds a "core/post-date" block with the "metadata" attribute' );
	} );

	it( 'does not add a block with metadata the editor does not give it', () => {
		expect(
			findProtectedChange(
				[],
				parse(
					'<!-- wp:paragraph {"metadata":{"name":"Intro"}} -->\n<p>One</p>\n<!-- /wp:paragraph -->'
				)
			)
		).toContain( 'adds a "core/paragraph" block with the "metadata" attribute' );
	} );

	it( 'keeps the binding of a post date block it replaces', () => {
		const modified = parse(
			`<!-- wp:post-date ${ JSON.stringify( { metadata: dateBinding( 'modified' ) } ) } /-->`
		);

		expect( findProtectedChange( modified, parse( '<!-- wp:post-date /-->' ) ) ).toContain(
			'changes the "metadata" attribute of a "core/post-date" block'
		);
	} );
} );
