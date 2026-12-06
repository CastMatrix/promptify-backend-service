import { z } from 'zod';

export const assignRoleBodySchema = z
  .object({
    role: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[a-z0-9_-]+$/),
  })
  .strict();

export const userRoleParamsSchema = z
  .object({
    id: z.string().uuid(),
    roleId: z.string().uuid(),
  })
  .strict();

export const userIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export type AssignRoleBody = z.infer<typeof assignRoleBodySchema>;
export type UserRoleParams = z.infer<typeof userRoleParamsSchema>;
export type RoleUserParams = z.infer<typeof userIdParamsSchema>;
