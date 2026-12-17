import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  CustomOccasionRecord,
  SpecialMomentRecord,
} from '@/modules/couples/domain/moment';

export interface MomentRepository {
  insert(record: SpecialMomentRecord, ctx?: PersistenceContext): Promise<void>;
  listByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<SpecialMomentRecord[]>;
  findById(
    id: string,
    ctx?: PersistenceContext,
  ): Promise<SpecialMomentRecord | null>;
  deleteById(id: string, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}

export interface CustomOccasionRepository {
  insert(
    record: CustomOccasionRecord,
    ctx?: PersistenceContext,
  ): Promise<void>;
  listByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<CustomOccasionRecord[]>;
  findById(
    id: string,
    ctx?: PersistenceContext,
  ): Promise<CustomOccasionRecord | null>;
  deleteById(id: string, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
