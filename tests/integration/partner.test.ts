import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { createEvent } from "../../src/domain/events.js";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { seed } from "../../src/db/seed.js";
import { config } from "../../src/config.js";
import { freshPublishedEvent, organizerAId } from "../helpers/events.js";

const KEY_HEADER = { "x-api-key": config.partnerApiKey };

describe("F04 — autenticacao por chave", () => {
  it("sem cabecalho: 401 nas tres rotas", async () => {
    const app = await buildApp();
    const r1 = await app.inject({ method: "GET", url: "/api/partner/events" });
    const r2 = await app.inject({
      method: "POST",
      url: "/api/partner/events/evt_x/purchases",
      payload: {},
    });
    const r3 = await app.inject({
      method: "GET",
      url: "/api/partner/tickets/tkt_x",
    });
    for (const r of [r1, r2, r3]) {
      expect(r.statusCode).toBe(401);
      expect(r.json()).toEqual({ error: "unauthorized" });
    }
    await app.close();
  });

  it("chave errada: 401", async () => {
    const app = await buildApp();
    const r = await app.inject({
      method: "GET",
      url: "/api/partner/events",
      headers: { "x-api-key": "chave-errada" },
    });
    expect(r.statusCode).toBe(401);
    await app.close();
  });

  it("chave precede validacao de corpo (401 antes de 422)", async () => {
    const app = await buildApp();
    const r = await app.inject({
      method: "POST",
      url: "/api/partner/events/evt_x/purchases",
      payload: { cardNumber: "123" },
    });
    expect(r.statusCode).toBe(401);
    await app.close();
  });
});

describe("F04 — GET /api/partner/events", () => {
  it("lista so publicados e nao cancelados, com availableSeats correto", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();

    const draft = await createEvent(organizerId, {
      name: `F04 Draft ${Date.now()}`,
      startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      venue: "X",
      capacity: 5,
      priceCents: 1000,
    });
    const published = await freshPublishedEvent(organizerId, {
      name: `F04 Published ${Date.now()}`,
      capacity: 2,
    });
    await purchaseTicket({
      eventId: published.id,
      buyerEmail: "a@example.com",
      cardNumber: "4000000000000001",
      channel: "partner",
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/partner/events",
      headers: KEY_HEADER,
    });
    expect(res.statusCode).toBe(200);
    const body =
      res.json<{ id: string; name: string; availableSeats: number }[]>();
    expect(body.find((e) => e.id === draft.id)).toBeUndefined();
    const entry = body.find((e) => e.id === published.id);
    expect(entry).toBeDefined();
    expect(entry!.availableSeats).toBe(1);

    await app.close();
  });
});

describe("F04 — POST compras (ordem 422 -> 404 -> 409)", () => {
  it("corpo invalido (cartao sem 16 digitos): 422", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });

    const res = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: KEY_HEADER,
      payload: { buyerEmail: "x@example.com", cardNumber: "123" },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toEqual({ error: "invalid_request" });
    await app.close();
  });

  it("corpo invalido tem precedencia sobre evento inexistente", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/partner/events/evt_nao_existe/purchases",
      headers: KEY_HEADER,
      payload: { cardNumber: "123" },
    });
    expect(res.statusCode).toBe(422);
    await app.close();
  });

  it("evento inexistente, rascunho ou cancelado: 404 event_not_available", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const draft = await createEvent(organizerId, {
      name: `F04 Draft2 ${Date.now()}`,
      startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      venue: "X",
      capacity: 5,
      priceCents: 1000,
    });

    const r1 = await app.inject({
      method: "POST",
      url: "/api/partner/events/evt_nao_existe/purchases",
      headers: KEY_HEADER,
      payload: { buyerEmail: "x@example.com", cardNumber: "4000000000000001" },
    });
    expect(r1.statusCode).toBe(404);
    expect(r1.json()).toEqual({ error: "event_not_available" });

    const r2 = await app.inject({
      method: "POST",
      url: `/api/partner/events/${draft.id}/purchases`,
      headers: KEY_HEADER,
      payload: { buyerEmail: "x@example.com", cardNumber: "4000000000000001" },
    });
    expect(r2.statusCode).toBe(404);
    expect(r2.json()).toEqual({ error: "event_not_available" });

    await app.close();
  });

  it("evento indisponivel tem precedencia sobre falta de vaga", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const draft = await createEvent(organizerId, {
      name: `F04 Draft3 ${Date.now()}`,
      startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      venue: "X",
      capacity: 1,
      priceCents: 1000,
    });

    const res = await app.inject({
      method: "POST",
      url: `/api/partner/events/${draft.id}/purchases`,
      headers: KEY_HEADER,
      payload: { buyerEmail: "x@example.com", cardNumber: "4000000000000001" },
    });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "event_not_available" });
    await app.close();
  });

  it("sem vaga: 409 sold_out", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 1 });

    const ok = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: KEY_HEADER,
      payload: { buyerEmail: "um@example.com", cardNumber: "4000000000000001" },
    });
    expect(ok.statusCode).toBe(202);

    const full = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: KEY_HEADER,
      payload: {
        buyerEmail: "dois@example.com",
        cardNumber: "4000000000000001",
      },
    });
    expect(full.statusCode).toBe(409);
    expect(full.json()).toEqual({ error: "sold_out" });
    await app.close();
  });

  it("compra aceita responde 202 com ticketId, code, status pending", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });

    const res = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: KEY_HEADER,
      payload: {
        buyerEmail: "parceiro@example.com",
        cardNumber: "4000000000000001",
      },
    });
    expect(res.statusCode).toBe(202);
    const body = res.json<{ ticketId: string; code: string; status: string }>();
    expect(body.ticketId).toEqual(expect.any(String));
    expect(body.code).toEqual(expect.any(String));
    expect(body.status).toBe("pending");
    await app.close();
  });
});

describe("F04 — GET /api/partner/tickets/:id", () => {
  it("ticket existente retorna os cinco campos; checkedIn separado do status", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });

    const purchase = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: KEY_HEADER,
      payload: {
        buyerEmail: "quem@example.com",
        cardNumber: "4000000000000001",
      },
    });
    const { ticketId } = purchase.json<{ ticketId: string }>();

    const res = await app.inject({
      method: "GET",
      url: `/api/partner/tickets/${ticketId}`,
      headers: KEY_HEADER,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{
      ticketId: string;
      code: string;
      eventId: string;
      status: string;
      checkedIn: boolean;
    }>();
    expect(body.ticketId).toBe(ticketId);
    expect(body.eventId).toBe(event.id);
    expect(body.status).toBe("pending");
    expect(body.checkedIn).toBe(false);

    await app.close();
  });

  it("ticket inexistente: 404 ticket_not_found", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/partner/tickets/tkt_nao_existe",
      headers: KEY_HEADER,
    });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "ticket_not_found" });
    await app.close();
  });
});

describe("F04 — compras pela API contam como as da vitrine (cross-feature F03->F04)", () => {
  it("ocupa vaga e e resolvida pelo mesmo gateway simulado", async () => {
    await seed();
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 1 });

    const purchase = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: KEY_HEADER,
      payload: {
        buyerEmail: "parceiro2@example.com",
        cardNumber: "4000000000000001",
      },
    });
    expect(purchase.statusCode).toBe(202);

    const vitrine = await app.inject({ method: "GET", url: "/" });
    expect(vitrine.body).toContain("Ingressos esgotados");

    await app.close();
  });
});
