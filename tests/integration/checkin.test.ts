import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { processDueJobs } from "../../src/worker/payments.js";
import { pool } from "../../src/db/pool.js";
import { SEED_ACCOUNTS } from "../../src/db/seed.js";
import { freshPublishedEvent, organizerAId } from "../helpers/events.js";
import { loginAs } from "../helpers/organizer.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function confirmedTicket(
  eventId: string,
  buyerEmail: string,
): Promise<{ id: string; code: string }> {
  const result = await purchaseTicket({
    eventId,
    buyerEmail,
    cardNumber: "4000000000000001",
    channel: "storefront",
  });
  if (result.kind !== "created")
    throw new Error("compra falhou no setup do teste");

  // Poll em vez de um unico sleep fixo: mais robusto a jitter do ambiente de teste.
  for (let attempt = 0; attempt < 20; attempt++) {
    await sleep(200);
    await processDueJobs();
    const { rows } = await pool.query(
      "SELECT status FROM tickets WHERE id = $1",
      [result.ticketId],
    );
    if (rows[0].status === "confirmed") {
      return { id: result.ticketId, code: result.code };
    }
  }
  throw new Error("ticket nao confirmou no setup do teste (timeout)");
}

describe("F05 — check-in na pagina de gestao (R10)", () => {
  it("fluxo completo: liberado -> ja utilizado -> nao confirmado -> invalido", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });

    const confirmed = await confirmedTicket(event.id, "c1@example.com");
    const pendingResult = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "c2@example.com",
      cardNumber: "4000000000000003",
      channel: "storefront",
    });
    if (pendingResult.kind !== "created") throw new Error("setup falhou");

    const first = await app.inject({
      method: "POST",
      url: `/organizer/events/${event.id}/checkin`,
      headers: { cookie },
      payload: { code: confirmed.code },
    });
    expect(first.body).toContain("Entrada liberada");

    const second = await app.inject({
      method: "POST",
      url: `/organizer/events/${event.id}/checkin`,
      headers: { cookie },
      payload: { code: confirmed.code },
    });
    expect(second.body).toContain("Ingresso já utilizado");

    const pendingCheckin = await app.inject({
      method: "POST",
      url: `/organizer/events/${event.id}/checkin`,
      headers: { cookie },
      payload: { code: pendingResult.code },
    });
    expect(pendingCheckin.body).toContain("Ingresso não confirmado");

    const invalid = await app.inject({
      method: "POST",
      url: `/organizer/events/${event.id}/checkin`,
      headers: { cookie },
      payload: { code: "ZZZZZZZZ" },
    });
    expect(invalid.body).toContain("Ingresso inválido para este evento");

    await app.close();
  });

  it("check-in marca checked_in sem alterar o status do ingresso", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });
    const confirmed = await confirmedTicket(event.id, "checkedin@example.com");

    await app.inject({
      method: "POST",
      url: `/organizer/events/${event.id}/checkin`,
      headers: { cookie },
      payload: { code: confirmed.code },
    });

    const { rows } = await pool.query(
      "SELECT status, checked_in FROM tickets WHERE id = $1",
      [confirmed.id],
    );
    expect(rows[0].status).toBe("confirmed");
    expect(rows[0].checked_in).toBe(true);

    await app.close();
  });

  it("cross-feature F02->F05: codigo de outro evento da Ingresso invalido (isolamento por evento na pagina de gestao)", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const eventA = await freshPublishedEvent(organizerId, {
      capacity: 5,
      name: `Evento A ${Date.now()}`,
    });
    const eventB = await freshPublishedEvent(organizerId, {
      capacity: 5,
      name: `Evento B ${Date.now()}`,
    });
    const ticketB = await confirmedTicket(eventB.id, "deb@example.com");

    const res = await app.inject({
      method: "POST",
      url: `/organizer/events/${eventA.id}/checkin`,
      headers: { cookie },
      payload: { code: ticketB.code },
    });
    expect(res.body).toContain("Ingresso inválido para este evento");

    await app.close();
  });

  it("isolamento entre organizadores: organizador B nao faz check-in no evento de A", async () => {
    const app = await buildApp();
    const organizerId = await organizerAId();
    const cookieB = await loginAs(
      app,
      SEED_ACCOUNTS.organizerB.email,
      SEED_ACCOUNTS.organizerB.password,
    );
    const event = await freshPublishedEvent(organizerId, { capacity: 5 });
    const ticket = await confirmedTicket(event.id, "isolado@example.com");

    const res = await app.inject({
      method: "POST",
      url: `/organizer/events/${event.id}/checkin`,
      headers: { cookie: cookieB },
      payload: { code: ticket.code },
    });
    expect(res.statusCode).toBe(404);

    await app.close();
  });
});
