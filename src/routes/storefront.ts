import type { FastifyInstance } from "fastify";
import {
  availableSeats,
  getEventById,
  listPublishedEvents,
  type Event,
} from "../domain/events.js";
import { purchaseTicket } from "../domain/purchase.js";
import { listTicketsForParticipant } from "../domain/tickets.js";
import { TICKET_STATUS_LABEL_PT } from "../domain/tickets.js";
import { requireRole } from "../web/session.js";
import { escapeHtml, page } from "../web/html.js";
import { centsToReaisStr } from "../web/format.js";

interface PurchaseBody {
  cardNumber?: string;
}

function vitrinePage(events: { event: Event; seats: number }[]): string {
  const items = events
    .map(
      ({ event, seats }) => `<li>
  <a href="/events/${event.id}">${escapeHtml(event.name)}</a>
  — R$ ${centsToReaisStr(event.priceCents)} —
  ${seats > 0 ? `${seats} vaga(s)` : "Ingressos esgotados"}
</li>`,
    )
    .join("\n");

  return page(
    "Vitrine",
    `<h1>Eventos</h1>
${events.length === 0 ? "<p>Nenhum evento disponível no momento.</p>" : `<ul>${items}</ul>`}`,
  );
}

function eventDetailPage(
  event: Event,
  seats: number,
  isParticipant: boolean,
  error?: string,
): string {
  return page(
    event.name,
    `<h1>${escapeHtml(event.name)}</h1>
<p>Local: ${escapeHtml(event.venue)}</p>
<p>Início: ${event.startsAt.toISOString()}</p>
<p>Preço: R$ ${centsToReaisStr(event.priceCents)}</p>
${
  seats <= 0
    ? '<p role="alert">Ingressos esgotados</p>'
    : isParticipant
      ? `${error ? `<p role="alert">${escapeHtml(error)}</p>` : ""}
<form method="post" action="/events/${event.id}/purchase">
  <label>Número do cartão <input name="cardNumber" required /></label>
  <button type="submit">Comprar</button>
</form>`
      : '<p><a href="/login">Entrar para comprar</a></p>'
}`,
  );
}

function myTicketsPage(
  tickets: { eventName: string; status: string; code: string }[],
): string {
  const rows = tickets
    .map(
      (t) => `<tr>
  <td>${escapeHtml(t.eventName)}</td>
  <td>${escapeHtml(t.status)}</td>
  <td>${escapeHtml(t.code)}</td>
</tr>`,
    )
    .join("\n");

  return page(
    "Meus ingressos",
    `<h1>Meus ingressos</h1>
${
  tickets.length === 0
    ? "<p>Você ainda não comprou nenhum ingresso.</p>"
    : `<table>
  <thead><tr><th>Evento</th><th>Status</th><th>Código</th></tr></thead>
  <tbody>${rows}</tbody>
</table>`
}`,
  );
}

export async function storefrontRoutes(app: FastifyInstance): Promise<void> {
  app.get("/", async (_request, reply) => {
    const events = await listPublishedEvents();
    const withSeats = await Promise.all(
      events.map(async (event) => ({
        event,
        seats: await availableSeats(event),
      })),
    );
    await reply.type("text/html").send(vitrinePage(withSeats));
  });

  app.get<{ Params: { id: string } }>("/events/:id", async (request, reply) => {
    const event = await getEventById(request.params.id);
    if (!event || event.status !== "published") {
      await reply.code(404).send({ error: "event_not_found" });
      return;
    }
    const seats = await availableSeats(event);
    const isParticipant = request.currentUser?.role === "participant";
    await reply
      .type("text/html")
      .send(eventDetailPage(event, seats, isParticipant));
  });

  app.post<{ Params: { id: string }; Body: PurchaseBody }>(
    "/events/:id/purchase",
    { preHandler: (req, reply) => requireRole("participant", req, reply) },
    async (request, reply) => {
      // Nao pre-filtra por status: purchaseTicket relê o evento com FOR UPDATE dentro da
      // própria transação e é a única fonte da verdade sobre disponibilidade (evita checar o
      // status duas vezes, com nomes de erro inconsistentes entre as duas checagens).
      const event = await getEventById(request.params.id);
      if (!event) {
        await reply.code(404).send({ error: "event_not_found" });
        return;
      }

      const result = await purchaseTicket({
        eventId: event.id,
        buyerEmail: request.currentUser!.email,
        cardNumber: request.body.cardNumber ?? "",
        channel: "storefront",
        participantId: request.currentUser!.id,
      });

      if (result.kind === "event_not_available") {
        await reply.code(404).send({ error: "event_not_available" });
        return;
      }

      const seats = await availableSeats(event);
      if (result.kind === "invalid_request") {
        await reply
          .code(422)
          .type("text/html")
          .send(eventDetailPage(event, seats, true, result.issues.join("; ")));
        return;
      }
      if (result.kind === "sold_out") {
        await reply
          .code(409)
          .type("text/html")
          .send(eventDetailPage(event, 0, true, "Ingressos esgotados"));
        return;
      }

      await reply.redirect("/my-tickets");
    },
  );

  app.get(
    "/my-tickets",
    { preHandler: (req, reply) => requireRole("participant", req, reply) },
    async (request, reply) => {
      const tickets = await listTicketsForParticipant(request.currentUser!.id);
      await reply.type("text/html").send(
        myTicketsPage(
          tickets.map((t) => ({
            eventName: t.eventName,
            status: TICKET_STATUS_LABEL_PT[t.status],
            code: t.code,
          })),
        ),
      );
    },
  );
}
