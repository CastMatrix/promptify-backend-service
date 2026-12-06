import type { PersistenceContext } from '@/shared/domain/persistence-context';

export interface RoleRecord {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}

export interface AccessProfile {
  roles: string[];
  permissions: string[];
}

export interface RoleRepository {
  findByName(name: string, ctx?: PersistenceContext): Promise<RoleRecord | null>;
  list(ctx?: PersistenceContext): Promise<RoleRecord[]>;
  listPermissions(
    ctx?: PersistenceContext,
  ): Promise<Array<{ id: string; name: string; description: string }>>;
  getAccessProfile(userId: string, ctx?: PersistenceContext): Promise<AccessProfile>;
  listPermissionNames(roleId: string, ctx?: PersistenceContext): Promise<string[]>;
  assign(userId: string, roleId: string, ctx?: PersistenceContext): Promise<void>;
  remove(userId: string, roleId: string, ctx?: PersistenceContext): Promise<boolean>;
  countUsersWithRoleName(roleName: string, ctx?: PersistenceContext): Promise<number>;
}
