export const persistenceContextBrand: unique symbol = Symbol('PersistenceContext');

/**
 * Opaque unit-of-work handle. Only the database infrastructure interprets it.
 * Domain and application code pass it through without reading its contents.
 */
export interface PersistenceContext {
  readonly [persistenceContextBrand]: true;
}
