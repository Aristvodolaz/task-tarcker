import { BadRequestException } from '@nestjs/common';
import { ZodTypeAny, z } from 'zod';

// Parses an untrusted request body into the schema's OUTPUT type (defaults applied).
// Throws 400 with field-level issues.
export function parseBody<S extends ZodTypeAny>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new BadRequestException(
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data as z.output<S>;
}
