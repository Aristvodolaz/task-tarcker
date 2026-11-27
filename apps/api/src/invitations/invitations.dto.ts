import { z } from 'zod';

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(20).max(200),
  // Required only when the invitee has no account yet; ignored for existing accounts.
  name: z.string().trim().min(1).max(100).optional(),
  password: z.string().min(1).max(200),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
