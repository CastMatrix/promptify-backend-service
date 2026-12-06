export const ROLE_USER = 'user';
export const ROLE_ADMIN = 'admin';

export const PERMISSIONS = {
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  ROLES_MANAGE: 'roles:manage',
} as const;

export type PermissionName = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: readonly PermissionName[] = Object.values(PERMISSIONS);

export const SYSTEM_ROLE_IDS = {
  user: '11111111-1111-4111-8111-111111111111',
  admin: '22222222-2222-4222-8222-222222222222',
} as const;

export const SYSTEM_PERMISSION_IDS: Record<PermissionName, string> = {
  'users:read': '33333333-3333-4333-8333-333333333301',
  'users:create': '33333333-3333-4333-8333-333333333302',
  'users:update': '33333333-3333-4333-8333-333333333303',
  'users:delete': '33333333-3333-4333-8333-333333333304',
  'roles:manage': '33333333-3333-4333-8333-333333333305',
};
