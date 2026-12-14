import type { FastifyInstance } from "fastify";
import { requireRole } from "../web/session.js";

// Placeholder for F01 (proves the role guard works end-to-end). F02 replaces this with the
// real event list and management pages, behind the same guard.
export async function organizerRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/organizer",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (request, reply) => {
      await reply.send({ ok: true, organizerId: request.currentUser!.id });
    },
  );
}
