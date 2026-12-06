/**
 * External dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal dependencies
 */
import { omitPaths } from '../omit-paths';

describe( 'omitPaths', () => {
	it( 'leaves out the keys at the paths', () => {
		expect( omitPaths( { a: 1, b: { c: 2, d: 3 } }, [ [ 'a' ], [ 'b', 'c' ] ] ) ).toEqual( {
			b: { d: 3 },
		} );
	} );

	it( 'matches any key with *', () => {
		expect(
			omitPaths( { color: { text: true, defaults: {} }, spacing: { defaults: {} }, html: false }, [
				[ '*', 'defaults' ],
			] )
		).toEqual( { color: { text: true }, html: false } );
	} );

	it( 'goes through lists into each item', () => {
		expect(
			omitPaths( { sizes: [ { slug: 'a', fluid: true }, { slug: 'b' } ] }, [
				[ 'sizes', 'fluid' ],
			] )
		).toEqual( { sizes: [ { slug: 'a' }, { slug: 'b' } ] } );
	} );

	it( 'leaves out an object that has nothing left, but keeps one that was empty', () => {
		expect(
			omitPaths( { layout: { contentSize: '1px' }, border: {} }, [
				[ 'layout', 'contentSize' ],
				[ 'border', 'radius' ],
			] )
		).toEqual( { border: {} } );
	} );

	it( 'keeps values that are not objects', () => {
		expect( omitPaths( undefined, [ [ 'a' ] ] ) ).toBeUndefined();
		expect( omitPaths( { a: [ 1, 2 ] }, [ [ 'a', 'b' ] ] ) ).toEqual( { a: [ 1, 2 ] } );
	} );
} );
