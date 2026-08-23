import { z } from "zod";

export const healthDatabaseStatusSchema = z.enum(["ok", "not_configured", "unavailable"]);

export type HealthDatabaseStatus = z.infer<typeof healthDatabaseStatusSchema>;

export const healthResponseSchema = z.object({
  app: z.string(),
  version: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  timestamp: z.string().datetime(),
  database: healthDatabaseStatusSchema,
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;