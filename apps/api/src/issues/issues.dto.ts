import { z } from 'zod';
import { isValidDay } from './due-date';

// YYYY-MM-DD; null clears the due date.
const dueDate = z.string().refine(isValidDay, 'Invalid date').nullable();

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
    expectedVersion: z.number().int().positive(),
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(20000).optional(),
    status: status.optional(),
    priority: priority.optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    dueDate: dueDate.optional(),
  })
  .refine((v) => Object.keys(v).some((key) => key !== 'expectedVersion'), 'Nothing to update');

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
});

export const listIssuesQuerySchema = z.object({
  status: status.optional(),
  overdue: z.enum(['true', 'false']).optional(),
});

const pageLimit = z.coerce.number().int().min(1).max(100).default(50);

// Unified issue search. Sort names are a fixed list; limit cannot be 0 or above 100.
export const searchIssuesQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => value || undefined),
  projectId: z.string().uuid().optional(),
  assigneeId: z.union([z.string().uuid(), z.literal('none')]).optional(),
  creatorId: z.string().uuid().optional(),
  // Presets bind the user from the token. A client-supplied assignee does not override them.
  view: z.enum(['assigned', 'created', 'unassigned', 'overdue']).optional(),
  status: status.optional(),
  priority: priority.optional(),
  dueFrom: z.string().refine(isValidDay, 'Invalid date').optional(),
  dueTo: z.string().refine(isValidDay, 'Invalid date').optional(),
  overdue: z.enum(['true', 'false']).optional(),
  sort: z.enum(['number', 'title', 'priority', 'dueDate', 'status', 'createdAt']).default('number'),
  dir: z.enum(['asc', 'desc']).default('asc'),
  cursor: z.string().min(1).optional(),
  limit: pageLimit,
});

// Cursor page for comments and activity. Same limit bounds as issue search.
export const pageQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: pageLimit,
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;
export type SearchIssuesQuery = z.infer<typeof searchIssuesQuerySchema>;
export type PageQuery = z.infer<typeof pageQuerySchema>;
