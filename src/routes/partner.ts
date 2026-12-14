import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { listPublishedEvents, availableSeats } from "../domain/events.js";
import { purchaseTicket } from "../domain/purchase.js";
import { getTicketById } from "../domain/tickets.js";

interface PurchaseBody {
  buyerEmail?: string;
  cardNumber?: string;
}

export async function partnerRoutes(app: FastifyInstance): Promise<void> {
  // Escopado a este plugin (encapsulamento do Fastify): so afeta as rotas /api/partner/*
  // registradas aqui. 401 e verificado antes de qualquer outra coisa, inclusive corpo da
  // requisicao.
  app.addHook("onRequest", async (request, reply) => {
    const key = request.headers["x-api-key"];
    if (key !== config.partnerApiKey) {
      await reply.code(401).send({ error: "unauthorized" });
    }
  });

  app.get("/api/partner/events", async (_request, reply) => {
    const events = await listPublishedEvents();
    const payload = await Promise.all(
      events.map(async (event) => ({
        id: event.id,
        name: event.name,
        startsAt: event.startsAt.toISOString(),
        priceCents: event.priceCents,
        availableSeats: await availableSeats(event),
      })),
    );
    await reply.send(payload);
  });

  app.post<{ Params: { eventId: string }; Body: PurchaseBody }>(
    "/api/partner/events/:eventId/purchases",
    async (request, reply) => {
      // Mesmo motor de F03 (purchaseTicket) — a ordem de erros do contrato (422 -> 404 -> 409)
      // ja e a ordem interna da funcao: formato primeiro, depois disponibilidade do evento,
      // depois vaga.
      const result = await purchaseTicket({
        eventId: request.params.eventId,
        buyerEmail: request.body.buyerEmail ?? "",
        cardNumber: request.body.cardNumber ?? "",
        channel: "partner",
        participantId: null,
      });

      if (result.kind === "invalid_request") {
        await reply.code(422).send({ error: "invalid_request" });
        return;
      }
      if (result.kind === "event_not_available") {
        await reply.code(404).send({ error: "event_not_available" });
        return;
      }
      if (result.kind === "sold_out") {
        await reply.code(409).send({ error: "sold_out" });
        return;
      }

      await reply.code(202).send({
        ticketId: result.ticketId,
        code: result.code,
        status: "pending",
      });
    },
  );

  app.get<{ Params: { ticketId: string } }>(
    "/api/partner/tickets/:ticketId",
    async (request, reply) => {
      const ticket = await getTicketById(request.params.ticketId);
      if (!ticket) {
        await reply.code(404).send({ error: "ticket_not_found" });
        return;
      }
      await reply.send({
        ticketId: ticket.id,
        code: ticket.code,
        eventId: ticket.eventId,
        status: ticket.status,
        checkedIn: ticket.checkedIn,
      });
    },
  );
}
