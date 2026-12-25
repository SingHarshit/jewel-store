import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { ApiError } from '../utils/ApiError.js';

export const validate =
  (schema: ZodType, source: 'body' | 'query' | 'params' = 'body'): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const fieldErrors: Record<string, string[]> = {};
      const formErrors: string[] = [];
      for (const issue of result.error.issues) {
        const key = issue.path.length > 0 ? issue.path.map(String).join('.') : '';
        if (key) {
          if (!fieldErrors[key]) fieldErrors[key] = [];
          fieldErrors[key].push(issue.message);
        } else {
          formErrors.push(issue.message);
        }
      }
      return next(new ApiError(400, 'Validation failed', { formErrors, fieldErrors }));
    }
    req[source] = result.data;
    next();
  };
