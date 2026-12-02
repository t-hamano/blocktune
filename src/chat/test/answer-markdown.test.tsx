// @vitest-environment jsdom

/**
 * External dependencies
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * WordPress dependencies
 */
import { store as blockEditorStore } from '@wordpress/block-editor';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import { dispatch, select } from '@wordpress/data';
import { createRoot, flushSync } from '@wordpress/element';

/**
 * Internal dependencies
 */
import { getRef } from '../../editor/block-refs';
import { AnswerMarkdown } from '../answer-markdown';

describe( 'AnswerMarkdown', () => {
	let container: HTMLDivElement;
	let root: ReturnType< typeof createRoot >;

	beforeEach( () => {
		container = document.createElement( 'div' );
		document.body.appendChild( container );
		root = createRoot( container );
	} );

	afterEach( () => {
		root.unmount();
		container.remove();
	} );

	function render( markdown: string ) {
		flushSync( () => root.render( <AnswerMarkdown>{ markdown }</AnswerMarkdown> ) );
	}

	it( 'formats bold text, lists, code, and tables', () => {
		render( '- **Title**: uses `h2`\n- Body\n\n| a | b |\n| - | - |\n| 1 | 2 |' );

		expect( container.querySelectorAll( 'li' ) ).toHaveLength( 2 );
		expect( container.querySelector( 'li strong' )?.textContent ).toBe( 'Title' );
		expect( container.querySelector( 'li code' )?.textContent ).toBe( 'h2' );
		expect( container.querySelector( 'table td' )?.textContent ).toBe( '1' );
	} );

	it( 'shows unclosed formatting as written while the answer streams in', () => {
		render( 'Some **bold' );

		expect( container.querySelector( 'strong' ) ).toBeNull();
		expect( container.textContent ).toBe( 'Some **bold' );
	} );

	it( 'does not render HTML written in the answer', () => {
		render( 'Hi <img src="x" onerror="alert(1)"><script>alert(1)</script>' );

		expect( container.querySelector( 'img' ) ).toBeNull();
		expect( container.querySelector( 'script' ) ).toBeNull();
	} );

	it( 'shows the alt text of images instead of loading them', () => {
		render( '![A chart](https://example.com/chart.png)' );

		expect( container.querySelector( 'img' ) ).toBeNull();
		expect( container.textContent ).toBe( 'A chart' );
	} );

	it( 'drops unsafe link URLs', () => {
		render( '[click](javascript:alert(1))' );

		expect( container.querySelector( 'a' )?.getAttribute( 'href' ) ?? '' ).not.toContain(
			'javascript'
		);
	} );

	it( 'opens links in a new tab', () => {
		render( '[WordPress](https://wordpress.org/)' );

		const link = container.querySelector( 'a' );
		expect( link?.getAttribute( 'href' ) ).toBe( 'https://wordpress.org/' );
		expect( link?.getAttribute( 'target' ) ).toBe( '_blank' );
	} );

	describe( 'reference IDs of blocks', () => {
		beforeAll( () => {
			registerBlockType( 'test/text', {
				apiVersion: 3,
				title: 'Text',
				category: 'text',
				attributes: {},
				edit: () => null,
				save: () => null,
			} );
		} );

		function setUp() {
			const blocks = [ createBlock( 'test/text' ), createBlock( 'test/text' ) ];
			dispatch( blockEditorStore ).resetBlocks( blocks );
			dispatch( blockEditorStore ).clearSelectedBlock();
			return blocks.map( ( block ) => ( {
				clientId: block.clientId,
				ref: getRef( block.clientId ),
			} ) );
		}

		const label = ( ref: string ) => `Block ${ ref.slice( 1 ) }`;

		it( 'shows the ID as a numbered block, and selects the block when clicked', () => {
			const [ , second ] = setUp();
			render( `See ${ second.ref }, the second one.` );

			const button = container.querySelector( 'button' );
			expect( button?.textContent ).toBe( label( second.ref ) );
			expect( container.textContent ).toBe( `See ${ label( second.ref ) }, the second one.` );
			flushSync( () => button?.click() );
			expect( select( blockEditorStore ).getSelectedBlockClientId() ).toBe( second.clientId );
		} );

		it( 'shows each block of several IDs, also in code', () => {
			const [ first, second ] = setUp();
			render( `- ${ first.ref } and \`${ second.ref }\`\n- (${ first.ref })` );

			expect(
				[ ...container.querySelectorAll( 'button' ) ].map( ( button ) => button.textContent )
			).toEqual( [ label( first.ref ), label( second.ref ), label( first.ref ) ] );
			expect( container.querySelector( 'code' ) ).toBeNull();
		} );

		it( 'shows the numbered block without a button when the block is not in the editor', () => {
			setUp();
			// A block that is not in the editor, as after it was removed.
			const ref = getRef( createBlock( 'test/text' ).clientId );
			render( `${ ref } and \`${ ref }\`` );

			expect( container.querySelector( 'button' ) ).toBeNull();
			expect( container.textContent ).toBe( `${ label( ref ) } and ${ label( ref ) }` );
		} );

		it( 'shows an ID that no block had as written', () => {
			setUp();
			render( 'b99999 and `b99999`' );

			expect( container.querySelector( 'button' ) ).toBeNull();
			expect( container.textContent ).toBe( 'b99999 and b99999' );
			expect( container.querySelector( 'code' )?.textContent ).toBe( 'b99999' );
		} );

		it( 'leaves IDs in code blocks, longer code, links, and words alone', () => {
			const [ first ] = setUp();
			render(
				[
					`\`\`\`\n${ first.ref }\n\`\`\``,
					`\`${ first.ref } = 1\``,
					`[${ first.ref }](https://example.com/)`,
					`a${ first.ref } ${ first.ref }x`,
				].join( '\n\n' )
			);

			expect( container.querySelector( 'button' ) ).toBeNull();
		} );
	} );
} );
