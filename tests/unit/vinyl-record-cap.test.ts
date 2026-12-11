import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { ConflictError } from '@/shared/errors/app-error';
import {
  CreateRecord,
  type RecordDependencies,
} from '@/modules/vinyl/application/use-cases/records';
import type { HomeDirectory } from '@/modules/vinyl/application/ports';
import type { VinylRepository } from '@/modules/vinyl/domain/repositories/vinyl-repository';
import { MAX_RECORDS_PER_HOME, VINYL_LIMITS } from '@/modules/vinyl/domain/rules';
import type { VinylRecord } from '@/modules/vinyl/domain/types';
import type { RecordView } from '@/modules/vinyl/application/views';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const CTX = {} as PersistenceContext;

function makeDeps(existingCount: number) {
  const inserted: VinylRecord[] = [];
  const calls: string[] = [];
  const records = {
    countRecords: async () => {
      calls.push('count');
      return existingCount;
    },
    lockHomeForWrite: async () => {
      calls.push('lock');
    },
    insertRecord: async (record: VinylRecord) => {
      calls.push('insert');
      inserted.push(record);
    },
  } as unknown as VinylRepository;
  const directory = {
    membershipFor: async () => ({
      homeId: HOME_ID,
      linked: true,
      partnerId: '22222222-2222-4222-8222-222222222222',
    }),
    displayName: async () => null,
    locale: async () => null,
  } as unknown as HomeDirectory;
  const dependencies: RecordDependencies = {
    unitOfWork: {
      execute: async (work: (ctx: PersistenceContext) => Promise<unknown>) => work(CTX),
    } as unknown as UnitOfWork,
    records,
    directory,
    storage: {} as unknown as ObjectStorage,
    presenter: {
      detail: async (record: VinylRecord) => ({ id: record.id }) as unknown as RecordView,
    },
  } as unknown as RecordDependencies;
  return { deps: dependencies, inserted, calls };
}

const input = { userId: USER_ID, title: 'Test record', labelColor: '#C2410C' };

describe('records per couple cap', () => {
  it('exposes the cap in the vinyl limits served to clients', () => {
    expect(MAX_RECORDS_PER_HOME).toBe(8);
    expect(VINYL_LIMITS.maxRecordsPerHome).toBe(8);
  });

  it('creates a record below the cap, locking the home first', async () => {
    const { deps, inserted, calls } = makeDeps(MAX_RECORDS_PER_HOME - 1);
    const view = await new CreateRecord(deps).execute(input);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.homeId).toBe(HOME_ID);
    expect(calls).toEqual(['lock', 'count', 'insert']);
    expect(view.id).toBe(inserted[0]?.id);
  });

  it('rejects a new record when the couple already has 8', async () => {
    const { deps, inserted } = makeDeps(MAX_RECORDS_PER_HOME);
    await expect(new CreateRecord(deps).execute(input)).rejects.toThrowError(ConflictError);
    await expect(new CreateRecord(deps).execute(input)).rejects.toThrow(/up to 8 records/);
    expect(inserted).toHaveLength(0);
  });
});
