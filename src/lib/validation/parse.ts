import type { z } from "zod";
import { ValidationError } from "@/lib/errors/app-error";

export function parseWithSchema<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(input);
  if (result.success) {
    return result.data;
  }

  const fieldErrors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length > 0 ? issue.path.map(String).join(".") : "_form";
    const list = fieldErrors[key] ?? [];
    list.push(issue.message);
    fieldErrors[key] = list;
  }

  const firstMessage = result.error.issues[0]?.message ?? "Invalid request input.";
  throw new ValidationError(firstMessage, fieldErrors);
}
