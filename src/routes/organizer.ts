import type { FastifyInstance } from "fastify";
import {
  CapacityBelowOccupiedError,
  cancelEvent,
  createEvent,
  editEvent,
  EventCancelledError,
  getEventForOrganizer,
  listEventsForOrganizer,
  NotDraftError,
  NotFoundError,
  NotPublishedError,
  publishEvent,
  ValidationError,
  type Event,
} from "../domain/events.js";
import { getDashboard, type Dashboard } from "../domain/dashboard.js";
import { requireRole } from "../web/session.js";
import { escapeHtml, page } from "../web/html.js";
import {
  centsToReaisStr,
  reaisStrToCents,
  toDatetimeLocalValue,
} from "../web/format.js";
import { resolveCheckinMessage } from "../domain/checkin.js";
import { getTicketByCode, markCheckedIn } from "../domain/tickets.js";

interface CheckinBody {
  code?: string;
}

interface EventFormBody {
  name?: string;
  startsAt?: string;
  venue?: string;
  capacity?: string;
  priceReais?: string;
}

function parseEventForm(body: EventFormBody) {
  return {
    name: body.name ?? "",
    startsAt: new Date(body.startsAt ?? ""),
    venue: body.venue ?? "",
    capacity: Number(body.capacity),
    priceCents: reaisStrToCents(body.priceReais ?? ""),
  };
}

const STATUS_LABEL: Record<Event["status"], string> = {
  draft: "rascunho",
  published: "publicado",
  cancelled: "cancelado",
};

function eventListPage(events: Event[]): string {
  const rows = events
    .map(
      (e) => `<tr>
  <td><a href="/organizer/events/${e.id}">${escapeHtml(e.name)}</a></td>
  <td>${STATUS_LABEL[e.status]}</td>
  <td>${e.capacity}</td>
  <td>R$ ${centsToReaisStr(e.priceCents)}</td>
</tr>`,
    )
    .join("\n");

  return page(
    "Meus eventos",
    `<h1>Meus eventos</h1>
<p><a href="/organizer/events/new">Criar evento</a></p>
${
  events.length === 0
    ? "<p>Nenhum evento ainda.</p>"
    : `<table>
  <thead><tr><th>Nome</th><th>Status</th><th>Lotação</th><th>Preço</th></tr></thead>
  <tbody>${rows}</tbody>
</table>`
}`,
  );
}

function eventForm(options: {
  title: string;
  action: string;
  submitLabel: string;
  values?: {
    name: string;
    startsAt: string;
    venue: string;
    capacity: number;
    priceReais: string;
  };
  errors?: string[];
}): string {
  const v = options.values ?? {
    name: "",
    startsAt: "",
    venue: "",
    capacity: 1,
    priceReais: "",
  };
  return page(
    options.title,
    `<h1>${escapeHtml(options.title)}</h1>
${
  options.errors && options.errors.length > 0
    ? `<ul role="alert">${options.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>`
    : ""
}
<form method="post" action="${options.action}">
  <label>Nome <input name="name" value="${escapeHtml(v.name)}" required /></label>
  <label>Início <input name="startsAt" type="datetime-local" value="${v.startsAt}" required /></label>
  <label>Local <input name="venue" value="${escapeHtml(v.venue)}" required /></label>
  <label>Lotação <input name="capacity" type="number" min="1" value="${v.capacity}" required /></label>
  <label>Preço (R$) <input name="priceReais" value="${escapeHtml(v.priceReais)}" required /></label>
  <button type="submit">${escapeHtml(options.submitLabel)}</button>
</form>`,
  );
}

function checkinSection(eventId: string, lastMessage?: string): string {
  return `<section>
  <h2>Check-in</h2>
  ${lastMessage ? `<p role="status">${escapeHtml(lastMessage)}</p>` : ""}
  <form method="post" action="/organizer/events/${eventId}/checkin">
    <label>Código <input name="code" required /></label>
    <button type="submit">Validar</button>
  </form>
</section>`;
}

function dashboardSection(dashboard: Dashboard): string {
  return `<section>
  <h2>Painel</h2>
  <ul>
    <li>Confirmados: ${dashboard.confirmed}</li>
    <li>Pendentes: ${dashboard.pending}</li>
    <li>Check-ins: ${dashboard.checkins}</li>
    <li>Vagas disponíveis: ${dashboard.availableSeats}</li>
    <li>Receita: R$ ${centsToReaisStr(dashboard.revenueCents)}</li>
    <li>Estornados: ${dashboard.refunded}</li>
  </ul>
</section>`;
}

function managementPage(
  event: Event,
  dashboard: Dashboard,
  options?: { errors?: string[]; checkinMessage?: string },
): string {
  return page(
    event.name,
    `<h1>${escapeHtml(event.name)}</h1>
<p>Status: ${STATUS_LABEL[event.status]}</p>
${
  event.status === "draft"
    ? `<form method="post" action="/organizer/events/${event.id}/publish"><button type="submit">Publicar</button></form>`
    : ""
}
${
  event.status === "published"
    ? `<form method="post" action="/organizer/events/${event.id}/cancel" onsubmit="return confirm('Cancelar é irreversível. Confirmar?')"><button type="submit">Cancelar evento</button></form>`
    : ""
}
${
  event.status !== "cancelled"
    ? eventForm({
        title: "Editar evento",
        action: `/organizer/events/${event.id}/edit`,
        submitLabel: "Salvar",
        values: {
          name: event.name,
          startsAt: toDatetimeLocalValue(event.startsAt),
          venue: event.venue,
          capacity: event.capacity,
          priceReais: centsToReaisStr(event.priceCents),
        },
        errors: options?.errors,
      })
    : "<p>Evento cancelado — não pode ser editado.</p>"
}
${checkinSection(event.id, options?.checkinMessage)}
${dashboardSection(dashboard)}`,
  );
}

export async function organizerRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/organizer",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (request, reply) => {
      const events = await listEventsForOrganizer(request.currentUser!.id);
      await reply.type("text/html").send(eventListPage(events));
    },
  );

  app.get(
    "/organizer/events/new",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (_request, reply) => {
      await reply.type("text/html").send(
        eventForm({
          title: "Criar evento",
          action: "/organizer/events",
          submitLabel: "Criar",
        }),
      );
    },
  );

  app.post<{ Body: EventFormBody }>(
    "/organizer/events",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (request, reply) => {
      try {
        const event = await createEvent(
          request.currentUser!.id,
          parseEventForm(request.body),
        );
        await reply.redirect(`/organizer/events/${event.id}`);
      } catch (err) {
        if (err instanceof ValidationError) {
          await reply
            .code(422)
            .type("text/html")
            .send(
              eventForm({
                title: "Criar evento",
                action: "/organizer/events",
                submitLabel: "Criar",
                errors: err.issues,
              }),
            );
          return;
        }
        throw err;
      }
    },
  );

  app.get<{ Params: { id: string } }>(
    "/organizer/events/:id",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (request, reply) => {
      const event = await getEventForOrganizer(
        request.params.id,
        request.currentUser!.id,
      );
      if (!event) {
        await reply.code(404).send({ error: "not_found" });
        return;
      }
      const dashboard = await getDashboard(event);
      await reply.type("text/html").send(managementPage(event, dashboard));
    },
  );

  app.post<{ Params: { id: string }; Body: EventFormBody }>(
    "/organizer/events/:id/edit",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (request, reply) => {
      try {
        const event = await editEvent(
          request.params.id,
          request.currentUser!.id,
          parseEventForm(request.body),
        );
        await reply.redirect(`/organizer/events/${event.id}`);
      } catch (err) {
        if (err instanceof NotFoundError) {
          await reply.code(404).send({ error: "not_found" });
          return;
        }
        if (err instanceof EventCancelledError) {
          await reply.code(409).send({ error: "event_cancelled" });
          return;
        }
        if (err instanceof CapacityBelowOccupiedError) {
          await reply.code(409).send({ error: "capacity_below_occupied" });
          return;
        }
        if (err instanceof ValidationError) {
          const existing = await getEventForOrganizer(
            request.params.id,
            request.currentUser!.id,
          );
          const dashboard = await getDashboard(existing!);
          await reply
            .code(422)
            .type("text/html")
            .send(managementPage(existing!, dashboard, { errors: err.issues }));
          return;
        }
        throw err;
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/organizer/events/:id/publish",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (request, reply) => {
      try {
        const event = await publishEvent(
          request.params.id,
          request.currentUser!.id,
        );
        await reply.redirect(`/organizer/events/${event.id}`);
      } catch (err) {
        if (err instanceof NotFoundError) {
          await reply.code(404).send({ error: "not_found" });
          return;
        }
        if (
          err instanceof EventCancelledError ||
          err instanceof NotDraftError
        ) {
          await reply.code(409).send({ error: "not_publishable" });
          return;
        }
        throw err;
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/organizer/events/:id/cancel",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (request, reply) => {
      try {
        const event = await cancelEvent(
          request.params.id,
          request.currentUser!.id,
        );
        await reply.redirect(`/organizer/events/${event.id}`);
      } catch (err) {
        if (err instanceof NotFoundError) {
          await reply.code(404).send({ error: "not_found" });
          return;
        }
        if (
          err instanceof EventCancelledError ||
          err instanceof NotPublishedError
        ) {
          await reply.code(409).send({ error: "not_cancellable" });
          return;
        }
        throw err;
      }
    },
  );

  app.post<{ Params: { id: string }; Body: CheckinBody }>(
    "/organizer/events/:id/checkin",
    { preHandler: (req, reply) => requireRole("organizer", req, reply) },
    async (request, reply) => {
      const event = await getEventForOrganizer(
        request.params.id,
        request.currentUser!.id,
      );
      if (!event) {
        await reply.code(404).send({ error: "not_found" });
        return;
      }

      const ticket = await getTicketByCode(request.body.code ?? "");
      const outcome = resolveCheckinMessage({
        eventId: event.id,
        eventStatus: event.status,
        ticket: ticket
          ? {
              eventId: ticket.eventId,
              status: ticket.status,
              checkedIn: ticket.checkedIn,
            }
          : null,
      });

      if (outcome.granted) {
        await markCheckedIn(ticket!.id);
      }

      const dashboard = await getDashboard(event);
      await reply
        .type("text/html")
        .send(
          managementPage(event, dashboard, { checkinMessage: outcome.message }),
        );
    },
  );
}
