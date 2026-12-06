import type { Transaction } from 'sequelize';
import {
  persistenceContextBrand,
  type PersistenceContext,
} from '@/shared/domain/persistence-context';

interface SequelizePersistenceContext extends PersistenceContext {
  transaction: Transaction;
}

export function wrapTransaction(transaction: Transaction): PersistenceContext {
  const context: SequelizePersistenceContext = {
    [persistenceContextBrand]: true,
    transaction,
  };
  return context;
}

export function unwrapTransaction(ctx?: PersistenceContext): Transaction | undefined {
  if (!ctx) {
    return undefined;
  }
  return (ctx as SequelizePersistenceContext).transaction;
}
