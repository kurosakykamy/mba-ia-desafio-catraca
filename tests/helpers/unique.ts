import { randomUUID } from "node:crypto";

export function uniqueEmail(label: string): string {
  return `${label}.${randomUUID()}@example.com`;
}
