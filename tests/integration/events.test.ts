import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { pool } from "../../src/db/pool.js";
import { newId } from "../../src/domain/ids.js";
import { seed, SEED_ACCOUNTS } from "../../src/db/seed.js";
import {
  eventIdFromLocation,
  futureDatetimeLocal,
  loginAs,
  pastDatetimeLocal,
} from "../helpers/organizer.js";

async function createDraftEvent(
  app: Awaited<ReturnType<typeof buildApp>>,
  cookie: string,
  overrides: Partial<{
    name: string;
    startsAt: string;
    venue: string;
    capacity: string;
    priceReais: string;
  }> = {},
) {
  const res = await app.inject({
    method: "POST",
    url: "/organizer/events",
    headers: { cookie },
    payload: {
      name: "Evento de Teste",
      startsAt: futureDatetimeLocal(),
      venue: "Bar do Zé",
      capacity: "5",
      priceReais: "100.00",
      ...overrides,
    },
  });
  return res;
}

// Simula uma vaga ocupada diretamente no banco, ja que a compra (F03) ainda nao existe.
async function insertRawPendingTicket(eventId: string): Promise<void> {
  await pool.query(
    `INSERT INTO tickets (id, event_id, code, buyer_email, channel, status, price_cents_at_purchase)
     VALUES ($1, $2, $3, 'raw-test@example.com', 'storefront', 'pending', 10000)`,
    [newId("tkt"), eventId, newId("cod").toUpperCase()],
  );
}

describe("F02 — criacao e validacao de evento (R01)", () => {
  it("organizador A (seed) cria evento valido como rascunho", async () => {
    const app = await buildApp();
    await seed();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const res = await createDraftEvent(app, cookie);
    expect(res.statusCode).toBe(302);
    const id = eventIdFromLocation(res.headers.location as string);

    const page = await app.inject({
      method: "GET",
      url: `/organizer/events/${id}`,
      headers: { cookie },
    });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain("rascunho");

    await app.close();
  });

  it("data de inicio no passado e rejeitada na criacao", async () => {
    const app = await buildApp();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const res = await createDraftEvent(app, cookie, {
      startsAt: pastDatetimeLocal(),
    });
    expect(res.statusCode).toBe(422);

    await app.close();
  });

  it("lotacao 0 e rejeitada na criacao", async () => {
    const app = await buildApp();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const res = await createDraftEvent(app, cookie, { capacity: "0" });
    expect(res.statusCode).toBe(422);

    await app.close();
  });
});

describe("F02 — rascunho e publicacao (R02)", () => {
  it("evento nasce rascunho e publicar transiciona para publicado", async () => {
    const app = await buildApp();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const created = await createDraftEvent(app, cookie);
    const id = eventIdFromLocation(created.headers.location as string);

    const before = await app.inject({
      method: "GET",
      url: `/organizer/events/${id}`,
      headers: { cookie },
    });
    expect(before.body).toContain("rascunho");

    const publish = await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/publish`,
      headers: { cookie },
    });
    expect(publish.statusCode).toBe(302);

    const after = await app.inject({
      method: "GET",
      url: `/organizer/events/${id}`,
      headers: { cookie },
    });
    expect(after.body).toContain("publicado");

    await app.close();
  });

  it("publicar um evento ja publicado e rejeitado", async () => {
    const app = await buildApp();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const created = await createDraftEvent(app, cookie);
    const id = eventIdFromLocation(created.headers.location as string);
    await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/publish`,
      headers: { cookie },
    });

    const again = await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/publish`,
      headers: { cookie },
    });
    expect(again.statusCode).toBe(409);

    await app.close();
  });
});

describe("F02 — lotacao e preco na edicao (R03)", () => {
  it("reduzir lotacao abaixo das vagas ocupadas e rejeitado; aumentar e aceito", async () => {
    const app = await buildApp();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const created = await createDraftEvent(app, cookie, { capacity: "2" });
    const id = eventIdFromLocation(created.headers.location as string);
    await insertRawPendingTicket(id);
    await insertRawPendingTicket(id);
    // 2 vagas ocupadas num evento de lotacao 2.

    const reduce = await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/edit`,
      headers: { cookie },
      payload: {
        name: "Evento de Teste",
        startsAt: futureDatetimeLocal(),
        venue: "Bar do Zé",
        capacity: "1",
        priceReais: "100.00",
      },
    });
    expect(reduce.statusCode).toBe(409);

    const increase = await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/edit`,
      headers: { cookie },
      payload: {
        name: "Evento de Teste",
        startsAt: futureDatetimeLocal(),
        venue: "Bar do Zé",
        capacity: "3",
        priceReais: "100.00",
      },
    });
    expect(increase.statusCode).toBe(302);

    await app.close();
  });

  it("edicao para data no passado e rejeitada", async () => {
    const app = await buildApp();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const created = await createDraftEvent(app, cookie);
    const id = eventIdFromLocation(created.headers.location as string);

    const res = await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/edit`,
      headers: { cookie },
      payload: {
        name: "Evento de Teste",
        startsAt: pastDatetimeLocal(),
        venue: "Bar do Zé",
        capacity: "5",
        priceReais: "100.00",
      },
    });
    expect(res.statusCode).toBe(422);

    await app.close();
  });

  it("mudanca de preco so vale a partir de entao (preco do evento muda, historico de compra e responsabilidade de F03)", async () => {
    const app = await buildApp();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const created = await createDraftEvent(app, cookie, {
      priceReais: "100.00",
    });
    const id = eventIdFromLocation(created.headers.location as string);

    const edit = await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/edit`,
      headers: { cookie },
      payload: {
        name: "Evento de Teste",
        startsAt: futureDatetimeLocal(),
        venue: "Bar do Zé",
        capacity: "5",
        priceReais: "150.00",
      },
    });
    expect(edit.statusCode).toBe(302);

    const page = await app.inject({
      method: "GET",
      url: `/organizer/events/${id}`,
      headers: { cookie },
    });
    expect(page.body).toContain("150,00");

    await app.close();
  });
});

describe("F02 — pagina de gestao com endereco proprio (R04)", () => {
  it("o endereco da pagina de gestao identifica o evento certo", async () => {
    const app = await buildApp();
    const cookie = await loginAs(
      app,
      SEED_ACCOUNTS.organizerA.email,
      SEED_ACCOUNTS.organizerA.password,
    );

    const a = await createDraftEvent(app, cookie, { name: "Evento A" });
    const b = await createDraftEvent(app, cookie, { name: "Evento B" });
    const idA = eventIdFromLocation(a.headers.location as string);
    const idB = eventIdFromLocation(b.headers.location as string);
    expect(idA).not.toBe(idB);

    const pageA = await app.inject({
      method: "GET",
      url: `/organizer/events/${idA}`,
      headers: { cookie },
    });
    const pageB = await app.inject({
      method: "GET",
      url: `/organizer/events/${idB}`,
      headers: { cookie },
    });
    expect(pageA.body).toContain("Evento A");
    expect(pageA.body).not.toContain("Evento B");
    expect(pageB.body).toContain("Evento B");
    expect(pageB.body).not.toContain("Evento A");

    await app.close();
  });
});

describe("F02 — isolamento entre organizadores (R13)", () => {
  it("organizador B recebe o mesmo resultado para evento alheio e para evento inexistente, sem vazar dados", async () => {
    const app = await buildApp();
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

    const created = await createDraftEvent(app, cookieA, {
      name: "Evento Secreto de A",
    });
    const id = eventIdFromLocation(created.headers.location as string);

    const direct = await app.inject({
      method: "GET",
      url: `/organizer/events/${id}`,
      headers: { cookie: cookieB },
    });
    const nonexistent = await app.inject({
      method: "GET",
      url: `/organizer/events/evt_naoexiste`,
      headers: { cookie: cookieB },
    });
    expect(direct.statusCode).toBe(404);
    expect(nonexistent.statusCode).toBe(404);
    expect(direct.statusCode).toBe(nonexistent.statusCode);
    expect(direct.body).not.toContain("Evento Secreto de A");

    const listB = await app.inject({
      method: "GET",
      url: "/organizer",
      headers: { cookie: cookieB },
    });
    expect(listB.body).not.toContain("Evento Secreto de A");

    const editAttempt = await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/edit`,
      headers: { cookie: cookieB },
      payload: {
        name: "Hackeado",
        startsAt: futureDatetimeLocal(),
        venue: "X",
        capacity: "1",
        priceReais: "1.00",
      },
    });
    expect(editAttempt.statusCode).toBe(404);

    const publishAttempt = await app.inject({
      method: "POST",
      url: `/organizer/events/${id}/publish`,
      headers: { cookie: cookieB },
    });
    expect(publishAttempt.statusCode).toBe(404);

    await app.close();
  });
});
