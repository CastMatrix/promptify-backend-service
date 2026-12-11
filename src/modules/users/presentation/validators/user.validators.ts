import { z } from 'zod';

export const userIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export const updateUserBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    locale: z.enum(['en', 'ta', 'hi', 'es', 'ml', 'kn', 'te', 'zh', 'ja']).optional(),
    avatarKey: z.string().trim().min(1).max(300).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field to update');

export const listUsersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(['createdAt', 'updatedAt', 'name', 'email']).default('createdAt'),
    sortOrder: z
      .enum(['asc', 'desc', 'ASC', 'DESC'])
      .default('DESC')
      .transform((value) => value.toUpperCase() as 'ASC' | 'DESC'),
    search: z.string().trim().min(1).max(100).optional(),
    status: z.enum(['active', 'suspended']).optional(),
  })
  .strict();

export type UserIdParams = z.infer<typeof userIdParamsSchema>;
export type UpdateUserBody = z.infer<typeof updateUserBodySchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
