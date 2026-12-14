import { describe, expect, it } from "vitest";
import { purchaseTicket } from "../../src/domain/purchase.js";
import { seed } from "../../src/db/seed.js";
import { freshPublishedEvent, organizerAId } from "../helpers/events.js";

// R07: a lotacao nunca pode ser excedida sob concorrencia. Uma rodada que passa nao prova nada
// — rodamos 5 vezes, cada uma num evento novo, exigindo exatamente o mesmo resultado sempre.
describe("F03 — R07 lotacao sob concorrencia (30 compras simultaneas, lotacao 5)", () => {
  it("5 rodadas, cada uma em evento novo, dao exatamente 5 sucessos e 25 recusas", async () => {
    await seed();
    const organizerId = await organizerAId();

    for (let round = 1; round <= 5; round++) {
      const event = await freshPublishedEvent(organizerId, { capacity: 5 });

      const results = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          purchaseTicket({
            eventId: event.id,
            buyerEmail: `carga${round}-${i}@example.com`,
            cardNumber: "4000000000000001",
            channel: "storefront",
          }),
        ),
      );

      const created = results.filter((r) => r.kind === "created").length;
      const soldOut = results.filter((r) => r.kind === "sold_out").length;
      const other = results.filter(
        (r) => r.kind !== "created" && r.kind !== "sold_out",
      );

      expect(other).toEqual([]);
      expect({ round, created, soldOut }).toEqual({
        round,
        created: 5,
        soldOut: 25,
      });
    }
  }, 60_000);
});
