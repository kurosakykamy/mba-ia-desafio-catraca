import type { LightMyRequestResponse } from "fastify";

// Extracts "name=value" from a Set-Cookie header, dropping attributes (Path, HttpOnly, ...),
// so it can be resent verbatim as a Cookie request header in the next inject() call.
export function sessionCookieFrom(
  response: LightMyRequestResponse,
): string | undefined {
  const raw = response.headers["set-cookie"];
  const header = Array.isArray(raw) ? raw[0] : raw;
  return header?.split(";")[0];
}
