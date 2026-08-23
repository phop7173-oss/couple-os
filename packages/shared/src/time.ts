import { z } from "zod";

export const isoTimestampSchema = z.string().datetime();

export type IsoTimestamp = z.infer<typeof isoTimestampSchema>;

export function nowIso(): IsoTimestamp {
  return new Date().toISOString();
}