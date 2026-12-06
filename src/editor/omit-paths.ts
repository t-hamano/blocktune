/**
 * The path of a key to leave out, from the top of an object. `*` stands
 * for any key at its level. A path goes through a list into each of its
 * items, so `[ 'typography', 'fontSizes', 'fluid' ]` leaves out the
 * `fluid` of every font size.
 */
export type OmitPath = readonly string[];

function isObject( value: unknown ): value is Record< string, unknown > {
	return !! value && typeof value === 'object' && ! Array.isArray( value );
}

/**
 * Leaves out the keys at the paths. An object that has nothing left after
 * that is left out too, while one that was empty before stays.
 *
 * @param value The value.
 * @param paths The paths of the keys to leave out.
 * @return The value without them.
 */
export function omitPaths< T >( value: T, paths: readonly OmitPath[] ): T {
	if ( ! paths.length || ! value || typeof value !== 'object' ) {
		return value;
	}
	if ( Array.isArray( value ) ) {
		return value.map( ( item ) => omitPaths( item, paths ) ) as T;
	}
	const entries = Object.entries( value ).flatMap( ( [ key, child ] ) => {
		const matching = paths.filter( ( [ first ] ) => first === key || first === '*' );
		if ( matching.some( ( path ) => path.length === 1 ) ) {
			return [];
		}
		const rest = omitPaths(
			child,
			matching.map( ( path ) => path.slice( 1 ) )
		);
		const emptied =
			isObject( child ) && Object.keys( child ).length && ! Object.keys( rest ).length;
		return emptied ? [] : [ [ key, rest ] ];
	} );
	return Object.fromEntries( entries ) as T;
}
