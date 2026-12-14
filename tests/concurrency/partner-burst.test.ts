import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { config } from "../../src/config.js";
import { seed } from "../../src/db/seed.js";
import { freshPublishedEvent, organizerAId } from "../helpers/events.js";

const KEY_HEADER = { "x-api-key": config.partnerApiKey };

// Repete a prova de R07 (ver tests/concurrency/burst.test.ts de F03), desta vez batendo na
// rota HTTP real da API de parceiros — o cenario literal do passo 15 do Fluxo do avaliador
// (30 compras simultaneas via curl contra um evento de lotacao 5).
describe("F04 — R07 sob concorrencia via API de parceiros (30 requisicoes HTTP simultaneas)", () => {
  it("2 rodadas, cada uma em evento novo, dao exatamente 5x202 e 25x409", async () => {
    await seed();
    const app = await buildApp();
    const organizerId = await organizerAId();

    for (let round = 1; round <= 2; round++) {
      const event = await freshPublishedEvent(organizerId, { capacity: 5 });

      const responses = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          app.inject({
            method: "POST",
            url: `/api/partner/events/${event.id}/purchases`,
            headers: KEY_HEADER,
            payload: {
              buyerEmail: `carga${round}-${i}@example.com`,
              cardNumber: "4000000000000001",
            },
          }),
        ),
      );

      const statusCounts = responses.reduce<Record<number, number>>(
        (acc, r) => {
          acc[r.statusCode] = (acc[r.statusCode] ?? 0) + 1;
          return acc;
        },
        {},
      );

      expect(statusCounts).toEqual({ 202: 5, 409: 25 });
    }

    await app.close();
  }, 30_000);
});
