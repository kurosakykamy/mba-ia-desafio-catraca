import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { seed, SEED_ACCOUNTS } from "../../src/db/seed.js";
import { sessionCookieFrom } from "../helpers/http.js";
import { uniqueEmail } from "../helpers/unique.js";

describe("cadastro, login e logout de participante", () => {
  it("cria conta, loga e acessa recursos autenticados; e-mail duplicado e rejeitado", async () => {
    const app = await buildApp();
    const email = uniqueEmail("participante");

    const signup = await app.inject({
      method: "POST",
      url: "/signup",
      payload: { name: "Fulano", email, password: "senha123" },
    });
    expect(signup.statusCode).toBe(302);
    expect(sessionCookieFrom(signup)).toBeDefined();

    const dup = await app.inject({
      method: "POST",
      url: "/signup",
      payload: { name: "Fulano", email, password: "senha123" },
    });
    expect(dup.statusCode).toBe(409);

    const badLogin = await app.inject({
      method: "POST",
      url: "/login",
      payload: { email, password: "senha-errada" },
    });
    expect(badLogin.statusCode).toBe(401);

    const goodLogin = await app.inject({
      method: "POST",
      url: "/login",
      payload: { email, password: "senha123" },
    });
    expect(goodLogin.statusCode).toBe(302);
    expect(goodLogin.headers.location).toBe("/");

    await app.close();
  });
});

describe("guarda de papel da area de organizador", () => {
  it("visitante (sem sessao) recebe acesso negado em /organizer", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/organizer" });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "unauthenticated" });
    await app.close();
  });

  it("participante autenticado recebe acesso negado em /organizer", async () => {
    const app = await buildApp();
    const email = uniqueEmail("participante-guard");

    const signup = await app.inject({
      method: "POST",
      url: "/signup",
      payload: { name: "Visitante Logado", email, password: "senha123" },
    });
    const cookie = sessionCookieFrom(signup)!;

    const res = await app.inject({
      method: "GET",
      url: "/organizer",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: "forbidden" });

    await app.close();
  });

  it("organizador da seed acessa /organizer e ve o proprio id", async () => {
    await seed();
    const app = await buildApp();

    const login = await app.inject({
      method: "POST",
      url: "/login",
      payload: {
        email: SEED_ACCOUNTS.organizerA.email,
        password: SEED_ACCOUNTS.organizerA.password,
      },
    });
    expect(login.statusCode).toBe(302);
    expect(login.headers.location).toBe("/organizer");
    const cookie = sessionCookieFrom(login)!;

    const res = await app.inject({
      method: "GET",
      url: "/organizer",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ ok: boolean; organizerId: string }>();
    expect(body.ok).toBe(true);
    expect(body.organizerId).toEqual(expect.any(String));

    await app.close();
  });
});
