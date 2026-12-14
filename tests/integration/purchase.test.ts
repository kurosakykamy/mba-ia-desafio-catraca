import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import {
  availableSeats,
  getEventById,
  publishEvent,
} from "../../src/domain/events.js";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { processDueJobs } from "../../src/worker/payments.js";
import { pool } from "../../src/db/pool.js";
import { seed } from "../../src/db/seed.js";
import { freshPublishedEvent, organizerAId } from "../helpers/events.js";
import { config } from "../../src/config.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("F03 — vagas ocupadas e disponiveis (R05)", () => {
  it("ocupadas = pendentes + confirmados; disponiveis = lotacao - ocupadas", async () => {
    await seed();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 3 });

    const r1 = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "a@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    expect(r1.kind).toBe("created");

    const seatsAfterOne = await availableSeats((await getEventById(event.id))!);
    expect(seatsAfterOne).toBe(2);
  });
});

describe("F03 — compra responde sem esperar o gateway (R06)", () => {
  it("cartao lento (0003) ainda assim responde rapido, com status pendente", async () => {
    await seed();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 1 });

    const start = Date.now();
    const result = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "lento@example.com",
      cardNumber: "4000000000000003",
      channel: "storefront",
    });
    const elapsed = Date.now() - start;

    expect(result.kind).toBe("created");
    expect(elapsed).toBeLessThan(config.gateway.slowMinMs);

    const { rows } = await pool.query(
      "SELECT status FROM tickets WHERE id = $1",
      [(result as { ticketId: string }).ticketId],
    );
    expect(rows[0].status).toBe("pending");
  });
});

describe("F03 — sem vaga (R07, caso simples)", () => {
  it("evento sem vaga responde sold_out / Ingressos esgotados", async () => {
    await seed();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 1 });

    const first = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "um@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    expect(first.kind).toBe("created");

    const second = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "dois@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    expect(second.kind).toBe("sold_out");

    const app = await buildApp();
    const page = await app.inject({
      method: "GET",
      url: `/events/${event.id}`,
    });
    expect(page.body).toContain("Ingressos esgotados");
    await app.close();
  });
});

describe("F03 — cartao invalido e rejeitado antes de criar o ingresso", () => {
  it("cartao com menos de 16 digitos nao ocupa vaga", async () => {
    await seed();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 1 });

    const result = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "teste@example.com",
      cardNumber: "123",
      channel: "storefront",
    });
    expect(result.kind).toBe("invalid_request");

    const seats = await availableSeats((await getEventById(event.id))!);
    expect(seats).toBe(1);
  });
});

describe("F03 — resposta do gateway confirma ou libera a vaga (R08)", () => {
  it("aprovacao rapida confirma o ingresso", async () => {
    await seed();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 1 });

    const result = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "aprova@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    expect(result.kind).toBe("created");

    await sleep(config.gateway.fastMaxMs + 100);
    await processDueJobs();

    const { rows } = await pool.query(
      "SELECT status FROM tickets WHERE id = $1",
      [(result as { ticketId: string }).ticketId],
    );
    expect(rows[0].status).toBe("confirmed");
  });

  it("recusa libera a vaga", async () => {
    await seed();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 1 });

    const result = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "recusa@example.com",
      cardNumber: "4000000000000002",
      channel: "storefront",
    });
    expect(result.kind).toBe("created");
    expect(await availableSeats((await getEventById(event.id))!)).toBe(0);

    await sleep(config.gateway.fastMaxMs + 100);
    await processDueJobs();

    const { rows } = await pool.query(
      "SELECT status FROM tickets WHERE id = $1",
      [(result as { ticketId: string }).ticketId],
    );
    expect(rows[0].status).toBe("declined");
    expect(await availableSeats((await getEventById(event.id))!)).toBe(1);
  });
});

describe("F03 — codigo unico de ingresso (R09)", () => {
  it("muitos ingressos nao geram codigo duplicado", async () => {
    await seed();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 50 });

    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        purchaseTicket({
          eventId: event.id,
          buyerEmail: `massa${i}@example.com`,
          cardNumber: "4000000000000001",
          channel: "storefront",
        }),
      ),
    );
    const codes = results.map((r) => (r as { code: string }).code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('F03 — "Meus ingressos" e cross-feature F01->F03', () => {
  it("participante autenticado ve o proprio ingresso com evento, status e codigo", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 1 });

    const email = `participante.${Date.now()}@example.com`;
    const signup = await app.inject({
      method: "POST",
      url: "/signup",
      payload: { name: "Compradora", email, password: "senha123" },
    });
    const cookie = signup.headers["set-cookie"]
      ? (Array.isArray(signup.headers["set-cookie"])
          ? signup.headers["set-cookie"][0]
          : signup.headers["set-cookie"])!.split(";")[0]
      : undefined;

    const purchase = await app.inject({
      method: "POST",
      url: `/events/${event.id}/purchase`,
      headers: { cookie: cookie! },
      payload: { cardNumber: "4000000000000001" },
    });
    expect(purchase.statusCode).toBe(302);
    expect(purchase.headers.location).toBe("/my-tickets");

    const myTickets = await app.inject({
      method: "GET",
      url: "/my-tickets",
      headers: { cookie: cookie! },
    });
    expect(myTickets.statusCode).toBe(200);
    expect(myTickets.body).toContain(event.name);
    expect(myTickets.body).toContain("pendente");

    await app.close();
  });
});

describe("F03 — cross-feature F02->F03 (status/preco/lotacao do evento)", () => {
  it("rascunho nao aparece na vitrine nem aceita compra; publicar o torna comprável", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();

    const { createEvent } = await import("../../src/domain/events.js");
    const draft = await createEvent(organizerId, {
      name: `Rascunho ${Date.now()}`,
      startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      venue: "Arena",
      capacity: 5,
      priceCents: 5000,
    });

    const vitrine = await app.inject({ method: "GET", url: "/" });
    expect(vitrine.body).not.toContain(draft.name);

    const attemptPurchase = await purchaseTicket({
      eventId: draft.id,
      buyerEmail: "x@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    expect(attemptPurchase.kind).toBe("event_not_available");

    await publishEvent(draft.id, organizerId);
    const vitrineAfter = await app.inject({ method: "GET", url: "/" });
    expect(vitrineAfter.body).toContain(draft.name);

    const purchaseAfter = await purchaseTicket({
      eventId: draft.id,
      buyerEmail: "y@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    expect(purchaseAfter.kind).toBe("created");

    await app.close();
  });

  it("mudanca de preco so vale para compras feitas depois dela", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, {
      priceCents: 10_000,
      capacity: 5,
    });

    const before = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "antes@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    expect(before.kind).toBe("created");

    const { editEvent } = await import("../../src/domain/events.js");
    await editEvent(event.id, organizerId, {
      name: event.name,
      startsAt: event.startsAt,
      venue: event.venue,
      capacity: event.capacity,
      priceCents: 15_000,
    });

    const after = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "depois@example.com",
      cardNumber: "4000000000000001",
      channel: "storefront",
    });
    expect(after.kind).toBe("created");

    const { rows } = await pool.query(
      "SELECT buyer_email, price_cents_at_purchase FROM tickets WHERE event_id = $1 ORDER BY created_at",
      [event.id],
    );
    expect(rows[0].price_cents_at_purchase).toBe(10_000);
    expect(rows[1].price_cents_at_purchase).toBe(15_000);
  });
});
