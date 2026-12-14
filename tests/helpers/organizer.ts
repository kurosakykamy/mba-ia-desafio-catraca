import type { FastifyInstance } from "fastify";
import { sessionCookieFrom } from "./http.js";

export async function loginAs(
  app: FastifyInstance,
  email: string,
  password: string,
): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/login",
    payload: { email, password },
  });
  const cookie = sessionCookieFrom(res);
  if (!cookie) throw new Error(`login failed for ${email}: ${res.statusCode}`);
  return cookie;
}

export function futureDatetimeLocal(daysFromNow = 30): string {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T20:00`;
}

export function pastDatetimeLocal(): string {
  return "2020-01-01T20:00";
}

export function eventIdFromLocation(location: string | undefined): string {
  if (!location) throw new Error("no Location header");
  const match = /\/organizer\/events\/([^/]+)/.exec(location);
  if (!match) throw new Error(`unexpected location: ${location}`);
  return match[1]!;
}
