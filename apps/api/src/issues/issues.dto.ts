import { z } from 'zod';
import { isValidDay } from './due-date';

// YYYY-MM-DD; null clears the due date.
const dueDate = z.string().refine(isValidDay, 'Некорректная дата').nullable();

const status = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);
const priority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

export const createIssueSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(20000).default(''),
  status: status.default('TODO'),
  priority: priority.default('MEDIUM'),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: dueDate.optional(),
});

export const updateIssueSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(20000),
    status,
    priority,
    assigneeId: z.string().uuid().nullable(),
    dueDate,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
});

export const listIssuesQuerySchema = z.object({
  status: status.optional(),
  overdue: z.enum(['true', 'false']).optional(),
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;
