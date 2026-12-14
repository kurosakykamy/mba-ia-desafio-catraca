import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import { config } from "../config.js";
import { findUserById, type Role, type User } from "../domain/users.js";

const COOKIE_NAME = "catraca_uid";

declare module "fastify" {
  interface FastifyRequest {
    currentUser: User | null;
  }
}

export async function registerAuth(app: FastifyInstance): Promise<void> {
  await app.register(cookie, { secret: config.sessionSecret });

  app.decorateRequest("currentUser", null);

  app.addHook("onRequest", async (request) => {
    const raw = request.cookies[COOKIE_NAME];
    if (!raw) {
      request.currentUser = null;
      return;
    }
    const unsigned = request.unsignCookie(raw);
    if (!unsigned.valid || !unsigned.value) {
      request.currentUser = null;
      return;
    }
    request.currentUser = await findUserById(unsigned.value);
  });
}

export function logIn(reply: FastifyReply, userId: string): void {
  reply.setCookie(COOKIE_NAME, userId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    signed: true,
  });
}

export function logOut(reply: FastifyReply): void {
  reply.clearCookie(COOKIE_NAME, { path: "/" });
}

export async function requireRole(
  role: Role,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.currentUser) {
    await reply.code(401).send({ error: "unauthenticated" });
    return;
  }
  if (request.currentUser.role !== role) {
    await reply.code(403).send({ error: "forbidden" });
    return;
  }
}
