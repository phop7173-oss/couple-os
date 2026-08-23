import { z } from "zod";

export const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/);

export type Id = z.infer<typeof idSchema>;