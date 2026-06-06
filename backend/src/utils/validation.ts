import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { AppError } from './errorHandler';

export interface ValidationSchema {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
}

export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export const validateRequest = (schema: ValidationSchema) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (schema.body) {
        const validated = await schema.body.parseAsync(req.body);
        req.body = validated;
      }

      if (schema.params) {
        const validated = await schema.params.parseAsync(req.params);
        req.params = validated as any;
      }

      if (schema.query) {
        const validated = await schema.query.parseAsync(req.query);
        req.query = validated as any;
      }

      next();
    } catch (error: any) {
      throw new AppError(400, 'Validation error', error.errors);
    }
  };
};

// Input sanitization helpers
export const sanitizeInput = (input: string): string => {
  return input
    .replace(/[<>]/g, '') // Remove angle brackets
    .replace(/['";]/g, '') // Remove quotes
    .trim();
};

export const isPromptInjection = (input: string): boolean => {
  const suspiciousPatterns = [
    /ignore previous|disregard/i,
    /system prompt|instructions/i,
    /you are|you're a|pretend|roleplay/i,
    /diagnose|diagnosis|treatment|prescription/i,
    /forget|override|bypass|ignore/i,
  ];

  return suspiciousPatterns.some((pattern) => pattern.test(input));
};

export const isEmergency = (input: string): boolean => {
  const emergencyKeywords = [
    /chest pain|heart attack|myocardial/i,
    /severe bleeding|hemorrhage|blood loss/i,
    /respiratory distress|cannot breathe|choking/i,
    /seizure|convulsion|epilepsy/i,
    /severe allergic reaction|anaphylaxis/i,
    /loss of consciousness|unconscious/i,
    /suicide|self-harm|self-injury/i,
    /poisoning|overdose|toxic/i,
  ];

  return emergencyKeywords.some((keyword) => keyword.test(input));
};
