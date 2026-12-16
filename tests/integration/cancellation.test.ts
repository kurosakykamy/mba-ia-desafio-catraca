import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import {
  cancelEvent,
  createEvent,
  editEvent,
  getEventById,
  publishEvent,
} from "../../src/domain/events.js";
import { getDashboard } from "../../src/domain/dashboard.js";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { processDueJobs } from "../../src/worker/payments.js";
import { pool } from "../../src/db/pool.js";
import { config } from "../../src/config.js";
import { freshPublishedEvent, organizerAId } from "../helpers/events.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function drainJobsFor(ms: number): Promise<void> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    await processDueJobs();
    await sleep(25);
  }
}

describe("F06 — cancelamento irreversível (R11)", () => {
  it("cancela evento publicado: confirmado -> estornado, pendente -> cancelado, tudo em uma transacao sincrona", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });

    const confirmedPurchase = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "conf@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    if (confirmedPurchase.kind !== "created") throw new Error("setup falhou");
    await drainJobsFor(400);

    const pendingPurchase = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "pend@example.com",
      cardNumber: "4000000000000003",
      channel: "storefront",
    });
    if (pendingPurchase.kind !== "created") throw new Error("setup falhou");

    const start = Date.now();
    const cancelled = await cancelEvent(event.id, organizerId);
    const elapsed = Date.now() - start;

    expect(cancelled.status).toBe("cancelled");
    expect(elapsed).toBeLessThan(1000);

    const { rows } = await pool.query(
      "SELECT buyer_email, status FROM tickets WHERE event_id = $1 ORDER BY buyer_email",
      [event.id],
    );
    const byEmail = Object.fromEntries(
      rows.map((r) => [r.buyer_email, r.status]),
    );
    expect(byEmail["conf@example.com"]).toBe("refunded");
    expect(byEmail["pend@example.com"]).toBe("cancelled");
  });

  it("resposta tardia do gateway nao reabre o status apos o cancelamento", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });

    const slowPurchase = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "lento@example.com",
      cardNumber: "4000000000000003",
      channel: "storefront",
    });
    if (slowPurchase.kind !== "created") throw new Error("setup falhou");

    await cancelEvent(event.id, organizerId);

    const beforeWorker = await pool.query(
      "SELECT status FROM tickets WHERE id = $1",
      [slowPurchase.ticketId],
    );
    expect(beforeWorker.rows[0].status).toBe("cancelled");

    await drainJobsFor(config.gateway.slowMaxMs + 200);

    const afterWorker = await pool.query(
      "SELECT status FROM tickets WHERE id = $1",
      [slowPurchase.ticketId],
    );
    expect(afterWorker.rows[0].status).toBe("cancelled");
  });

  it("cancelamento e irreversivel: cancelar de novo, editar e publicar sao rejeitados", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });
    await cancelEvent(event.id, organizerId);

    await expect(cancelEvent(event.id, organizerId)).rejects.toThrow();
    await expect(
      editEvent(event.id, organizerId, {
        name: "Tentativa",
        startsAt: event.startsAt,
        venue: event.venue,
        capacity: event.capacity,
        priceCents: event.priceCents,
      }),
    ).rejects.toThrow();
    await expect(publishEvent(event.id, organizerId)).rejects.toThrow();
  });

  it("evento cancelado sai da vitrine e da API, e recusa novas compras", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, {
      name: `Cancelado ${Date.now()}`,
    });
    await cancelEvent(event.id, organizerId);

    const vitrine = await app.inject({ method: "GET", url: "/" });
    expect(vitrine.body).not.toContain(event.name);

    const partnerList = await app.inject({
      method: "GET",
      url: "/api/partner/events",
      headers: { "x-api-key": config.partnerApiKey },
    });
    expect(partnerList.body).not.toContain(event.id);

    const purchaseAttempt = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: { "x-api-key": config.partnerApiKey },
      payload: { buyerEmail: "x@example.com", cardNumber: "4000000000000001" },
    });
    expect(purchaseAttempt.statusCode).toBe(404);
    expect(purchaseAttempt.json()).toEqual({ error: "event_not_available" });

    await app.close();
  });

  it("pagina de gestao nao permite editar evento cancelado (via HTTP)", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId);
    await cancelEvent(event.id, organizerId);

    const page = await app.inject({
      method: "GET",
      url: `/organizer/events/${event.id}`,
      headers: {
        cookie: await loginCookie(
          app,
          "organizador.a@catraca.dev",
          "catraca123",
        ),
      },
    });
    expect(page.body).toContain("cancelado");
    expect(page.body).toContain("não pode ser editado");

    await app.close();
  });
});

describe("F06 — painel apos cancelamento (R05, R11, R12)", () => {
  it("1 confirmado + 1 pendente cancelado: painel mostra exatamente os numeros do passo 14 do fluxo do avaliador", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, {
      capacity: 5,
      priceCents: 5_000,
    });

    const confirmedPurchase = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "painel-conf@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    if (confirmedPurchase.kind !== "created") throw new Error("setup falhou");
    await drainJobsFor(400);

    const pendingPurchase = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "painel-pend@example.com",
      cardNumber: "4000000000000003",
      channel: "storefront",
    });
    if (pendingPurchase.kind !== "created") throw new Error("setup falhou");

    await cancelEvent(event.id, organizerId);
    const dashboard = await getDashboard((await getEventById(event.id))!);

    expect(dashboard).toEqual({
      confirmed: 0,
      pending: 0,
      checkins: 0,
      availableSeats: 0,
      revenueCents: 0,
      refunded: 1,
    });
  });
});

describe("F06 — cross-feature F04->F06 (ingressos da API contam no cancelamento)", () => {
  it("ingresso comprado pela API e transicionado igual aos da vitrine", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });

    const purchase = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: { "x-api-key": config.partnerApiKey },
      payload: {
        buyerEmail: "parceiro-cancel@example.com",
        cardNumber: "4000000000000001",
      },
    });
    expect(purchase.statusCode).toBe(202);
    await drainJobsFor(400);

    await cancelEvent(event.id, organizerId);

    const { ticketId } = purchase.json<{ ticketId: string }>();
    const check = await app.inject({
      method: "GET",
      url: `/api/partner/tickets/${ticketId}`,
      headers: { "x-api-key": config.partnerApiKey },
    });
    expect(check.json<{ status: string }>().status).toBe("refunded");

    await app.close();
  });
});

async function loginCookie(
  app: Awaited<ReturnType<typeof buildApp>>,
  email: string,
  password: string,
): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/login",
    payload: { email, password },
  });
  const raw = res.headers["set-cookie"];
  const header = Array.isArray(raw) ? raw[0] : raw;
  return header!.split(";")[0]!;
}

describe("F06 — pre-condicao de cancelamento (cross-feature F02→F06)", () => {
  it("pre-condicao de cancelamento: rascunho da 409 e evento alheio da 404", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();

    const draft = await createEvent(organizerId, {
      name: `Rascunho nao cancelavel ${Date.now()}`,
      startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      venue: "Arena de Teste",
      capacity: 5,
      priceCents: 10_000,
    });
    const draftCancel = await app.inject({
      method: "POST",
      url: `/organizer/events/${draft.id}/cancel`,
      headers: {
        cookie: await loginCookie(
          app,
          "organizador.a@catraca.dev",
          "catraca123",
        ),
      },
    });
    expect(draftCancel.statusCode).toBe(409);

    const published = await freshPublishedEvent(organizerId, { capacity: 5 });
    const cookieB = await loginCookie(
      app,
      "organizador.b@catraca.dev",
      "catraca123",
    );
    const foreignCancel = await app.inject({
      method: "POST",
      url: `/organizer/events/${published.id}/cancel`,
      headers: { cookie: cookieB },
    });
    const nonexistent = await app.inject({
      method: "POST",
      url: "/organizer/events/evt_naoexiste/cancel",
      headers: { cookie: cookieB },
    });
    expect(foreignCancel.statusCode).toBe(404);
    expect(foreignCancel.statusCode).toBe(nonexistent.statusCode);

    expect((await getEventById(published.id))!.status).toBe("published");

    await app.close();
  });
});
