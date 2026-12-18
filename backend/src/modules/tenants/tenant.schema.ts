import { z } from "zod";

export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(150),
  slug: z.string().trim().toLowerCase().min(3).max(63)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  defaultLocale: z.enum(["FR", "EN", "AR"]).default("FR"),
  ownerEmail: z.string().trim().email().max(255).transform((value) => value.toLowerCase()),
}).strict();

export const acceptTenantInvitationSchema = z.object({
  token: z.string().min(32).max(128),
  email: z.string().trim().email().max(255).transform((value) => value.toLowerCase()),
  firstName: z.string().trim().min(2).max(100),
  lastName: z.string().trim().min(2).max(100),
  password: z.string().min(8).max(128),
}).strict();

export const invitationIdSchema = z.object({
  id: z.string().uuid(),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type AcceptTenantInvitationInput = z.infer<typeof acceptTenantInvitationSchema>;
