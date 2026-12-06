import { z } from 'zod';
import { isValidDay } from '../issues/due-date';

const status = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);
const priority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

export const VIEW_COLUMNS = ['key', 'title', 'priority', 'dueDate', 'status', 'assignee'] as const;

// Stored query. strict() rejects a tenantId key: the token supplies the tenant when the view runs.
export const viewFilterSchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((value) => value || undefined),
    projectId: z.string().uuid().optional(),
    assigneeId: z.union([z.string().uuid(), z.literal('none')]).optional(),
    creatorId: z.string().uuid().optional(),
    status: status.optional(),
    priority: priority.optional(),
    dueFrom: z.string().refine(isValidDay, 'Invalid date').optional(),
    dueTo: z.string().refine(isValidDay, 'Invalid date').optional(),
    overdue: z.boolean().optional(),
  })
  .strict();

const sortField = z.enum(['number', 'title', 'priority', 'dueDate', 'status', 'createdAt']);
const dirField = z.enum(['asc', 'desc']);

export const columnsSchema = z
  .array(z.enum(VIEW_COLUMNS))
  .min(1)
  .max(VIEW_COLUMNS.length)
  .refine((cols) => new Set(cols).size === cols.length, 'Duplicate column')
  .refine((cols) => cols.includes('key') || cols.includes('title'), 'Keep a link column');

export const createSavedViewSchema = z.object({
  name: z.string().trim().min(1).max(80),
  visibility: z.enum(['PERSONAL', 'SHARED']).default('PERSONAL'),
  filter: viewFilterSchema.default({}),
  sort: sortField.default('number'),
  dir: dirField.default('asc'),
  columns: columnsSchema.default(['key', 'title', 'priority', 'dueDate', 'status']),
});

export const updateSavedViewSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    visibility: z.enum(['PERSONAL', 'SHARED']).optional(),
    filter: viewFilterSchema.optional(),
    sort: sortField.optional(),
    dir: dirField.optional(),
    columns: columnsSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

export type CreateSavedViewInput = z.infer<typeof createSavedViewSchema>;
export type UpdateSavedViewInput = z.infer<typeof updateSavedViewSchema>;
export type ViewFilter = z.infer<typeof viewFilterSchema>;
