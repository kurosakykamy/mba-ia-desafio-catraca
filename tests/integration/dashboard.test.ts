import { describe, expect, it } from "vitest";
import { getDashboard } from "../../src/domain/dashboard.js";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { processDueJobs } from "../../src/worker/payments.js";
import { getEventById, editEvent } from "../../src/domain/events.js";
import { getTicketByCode, markCheckedIn } from "../../src/domain/tickets.js";
import { freshPublishedEvent, organizerAId } from "../helpers/events.js";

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
});
