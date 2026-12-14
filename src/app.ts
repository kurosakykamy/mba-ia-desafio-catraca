import Fastify, { type FastifyInstance } from "fastify";
import formbody from "@fastify/formbody";
import { registerAuth } from "./web/session.js";
import { authRoutes } from "./routes/auth.js";
import { organizerRoutes } from "./routes/organizer.js";
import { storefrontRoutes } from "./routes/storefront.js";
import { partnerRoutes } from "./routes/partner.js";

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  await app.register(formbody);
  await registerAuth(app);

  app.get("/health", async () => ({ status: "ok" }));

  await app.register(authRoutes);
  await app.register(organizerRoutes);
  await app.register(storefrontRoutes);
  await app.register(partnerRoutes);

  return app;
}
