import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { getDashboard } from "../../src/domain/dashboard.js";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { processDueJobs } from "../../src/worker/payments.js";
import { getEventById, editEvent } from "../../src/domain/events.js";
import { getTicketByCode, markCheckedIn } from "../../src/domain/tickets.js";
import { freshPublishedEvent, organizerAId } from "../helpers/events.js";
import { seed, SEED_ACCOUNTS } from "../../src/db/seed.js";
import { loginAs } from "../helpers/organizer.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function confirm(
  eventId: string,
  buyerEmail: string,
  cardNumber = "4000000000000001",
) {
  const result = await purchaseTicket({
    eventId,
    buyerEmail,
    cardNumber,
    channel: "storefront",
  });
  if (result.kind !== "created") throw new Error("setup falhou");
  for (let attempt = 0; attempt < 20; attempt++) {
    await sleep(100);
    await processDueJobs();
  }
  return result;
}

describe("F06 — painel (R12)", () => {
  it("check-in nao reduz confirmados; checkins conta so quem fez check-in", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, {
      capacity: 5,
      priceCents: 10_000,
    });

    const a = await confirm(event.id, "a@example.com");
    await confirm(event.id, "b@example.com");

    const ticket = await getTicketByCode(a.code);
    await markCheckedIn(ticket!.id);

    const dashboard = await getDashboard((await getEventById(event.id))!);
    expect(dashboard.confirmed).toBe(2);
    expect(dashboard.checkins).toBe(1);
  });

  it("pendentes contados a parte; vagas disponiveis refletem ocupadas", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, { capacity: 3 });

    await confirm(event.id, "conf@example.com");
    const pending = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "pend@example.com",
      cardNumber: "4000000000000003",
      channel: "storefront",
    });
    expect(pending.kind).toBe("created");

    const dashboard = await getDashboard((await getEventById(event.id))!);
    expect(dashboard.confirmed).toBe(1);
    expect(dashboard.pending).toBe(1);
    expect(dashboard.availableSeats).toBe(1);
  });

  it("receita soma so confirmados, pelo preco vigente em cada compra", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, {
      capacity: 5,
      priceCents: 10_000,
    });

    await confirm(event.id, "r1@example.com");
    await confirm(event.id, "r2@example.com");
    await editEvent(event.id, organizerId, {
      name: event.name,
      startsAt: event.startsAt,
      venue: event.venue,
      capacity: event.capacity,
      priceCents: 15_000,
    });
    await confirm(event.id, "r3@example.com");

    const declined = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "decl@example.com",
      cardNumber: "4000000000000002",
      channel: "storefront",
    });
    expect(declined.kind).toBe("created");
    for (let attempt = 0; attempt < 20; attempt++) {
      await sleep(100);
      await processDueJobs();
    }

    const dashboard = await getDashboard((await getEventById(event.id))!);
    expect(dashboard.revenueCents).toBe(10_000 + 10_000 + 15_000);
    expect(dashboard.confirmed).toBe(3);
  });

  it("cross-feature F03->F06: receita conta so confirmados — pendente e recusado ficam de fora", async () => {
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, {
      capacity: 5,
      priceCents: 10_000,
    });

    await confirm(event.id, "ok@example.com");

    const declined = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "decl@example.com",
      cardNumber: "4000000000000002",
      channel: "storefront",
    });
    expect(declined.kind).toBe("created");
    for (let attempt = 0; attempt < 20; attempt++) {
      await sleep(100);
      await processDueJobs();
    }

    // Cartao de aprovacao lenta (30-40s reais): fica pendente na janela do teste,
    // nunca drenado depois daqui — e isso que prova que "pendente" fica de fora da receita.
    const pending = await purchaseTicket({
      eventId: event.id,
      buyerEmail: "slow@example.com",
      cardNumber: "4000000000000003",
      channel: "storefront",
    });
    expect(pending.kind).toBe("created");

    const dashboard = await getDashboard((await getEventById(event.id))!);
    expect(dashboard.confirmed).toBe(1);
    expect(dashboard.pending).toBe(1);
    expect(dashboard.revenueCents).toBe(10_000);
  });
});

describe("F06 — isolamento do painel (R13, cross-feature F02→F06)", () => {
  it("cross-feature F02->F06: painel de A nao vaza para B, participante nem visitante", async () => {
    const app = await buildApp();
    await seed();
    const organizerId = await organizerAId();
    const event = await freshPublishedEvent(organizerId, {
      capacity: 5,
      priceCents: 10_000,
      name: `Evento Secreto de A ${Date.now()}`,
    });

    await confirm(event.id, "a@example.com");
    const second = await confirm(event.id, "b@example.com");
    const ticket = await getTicketByCode(second.code);
    await markCheckedIn(ticket!.id);

    const cookieA = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );
    const cookieB = await loginAs(
      app,
      SEED_ACCOUNTS.organizerB.email,
      SEED_ACCOUNTS.organizerB.password,
    );
    const cookieParticipant = await loginAs(
      app,
      SEED_ACCOUNTS.participant.email,
      SEED_ACCOUNTS.participant.password,
    );

    const asB = await app.inject({
      method: "GET",
      url: `/organizer/events/${event.id}`,
      headers: { cookie: cookieB },
    });
    const nonexistent = await app.inject({
      method: "GET",
      url: "/organizer/events/evt_naoexiste",
      headers: { cookie: cookieB },
    });
    expect(asB.statusCode).toBe(404);
    expect(asB.statusCode).toBe(nonexistent.statusCode);
    expect(asB.body).not.toContain(event.name);
    expect(asB.body).not.toContain("Confirmados");
    expect(asB.body).not.toContain("Receita");

    const asParticipant = await app.inject({
      method: "GET",
      url: `/organizer/events/${event.id}`,
      headers: { cookie: cookieParticipant },
    });
    expect(asParticipant.statusCode).not.toBe(200);
    expect(asParticipant.body).not.toContain(event.name);
    expect(asParticipant.body).not.toContain("Confirmados");

    const asVisitor = await app.inject({
      method: "GET",
      url: `/organizer/events/${event.id}`,
    });
    expect(asVisitor.statusCode).not.toBe(200);
    expect(asVisitor.body).not.toContain(event.name);
    expect(asVisitor.body).not.toContain("Confirmados");

    // controle: o dono VÊ os números — sem isto, uma rota quebrada para todos passaria
    const asA = await app.inject({
      method: "GET",
      url: `/organizer/events/${event.id}`,
      headers: { cookie: cookieA },
    });
    expect(asA.statusCode).toBe(200);
    expect(asA.body).toContain("Confirmados: 2");
    expect(asA.body).toContain(event.name);

    await app.close();
  });
});
