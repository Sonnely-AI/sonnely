import { z } from "zod";

export const apiErrorMessageSchema = z.union([z.string(), z.object({ message: z.string() }).transform((error) => error.message)]);

export function apiErrorMessage(value: unknown): string | undefined {
  const parsed = z.object({ error: apiErrorMessageSchema }).safeParse(value);
  return parsed.success ? parsed.data.error : undefined;
}
