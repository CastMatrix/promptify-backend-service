import type { Sequelize } from 'sequelize';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { wrapTransaction } from '@/shared/infrastructure/database/transaction';

export class SequelizeUnitOfWork implements UnitOfWork {
  constructor(private readonly sequelize: Sequelize) {}

  async execute<T>(work: (ctx: PersistenceContext) => Promise<T>): Promise<T> {
    return this.sequelize.transaction(async (transaction) => work(wrapTransaction(transaction)));
  }
}
