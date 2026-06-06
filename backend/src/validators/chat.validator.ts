import { z } from 'zod';

export const chatValidator = {
  message: z.object({
    body: z.object({
      message: z
        .string()
        .min(1, 'Message is required')
        .max(500, 'Message cannot exceed 500 characters')
        .trim(),
      sessionId: z.string().uuid().optional(),
      userId: z.string().uuid(),
    }),
  }),

  feedback: z.object({
    body: z.object({
      sessionId: z.string().uuid(),
      messageId: z.string().uuid(),
      rating: z.number().min(1).max(5),
      feedback: z.string().max(1000).optional(),
    }),
  }),

  sessionId: z.object({
    params: z.object({
      sessionId: z.string().uuid(),
    }),
  }),

  suggestions: z.object({
    query: z.object({
      prefix: z.string().min(1).max(50),
      limit: z.coerce.number().min(1).max(10).default(5),
    }),
  }),
};
