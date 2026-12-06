import { z } from 'zod';
import { passwordPolicyViolation } from '@/modules/auth/domain/services/password-policy';

export const registerBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().email().max(320),
    password: z.string().superRefine((value, ctx) => {
      const violation = passwordPolicyViolation(value);
      if (violation) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: violation });
      }
    }),
  })
  .strict();

export const loginBodySchema = z
  .object({
    email: z.string().trim().email().max(320),
    password: z.string().min(1).max(128),
  })
  .strict();

export const refreshBodySchema = z
  .object({
    refreshToken: z.string().min(20).max(500).optional(),
  })
  .strict();

export const googleCallbackQuerySchema = z
  .object({
    code: z.string().min(1).max(2048).optional(),
    state: z.string().min(1).max(512).optional(),
    error: z.string().max(200).optional(),
  })
  .passthrough();

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type RefreshBody = z.infer<typeof refreshBodySchema>;
export type GoogleCallbackQuery = z.infer<typeof googleCallbackQuerySchema>;
