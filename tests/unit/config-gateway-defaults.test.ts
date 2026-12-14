import { afterEach, describe, expect, it, vi } from "vitest";

const GATEWAY_ENV_VARS = [
  "GATEWAY_FAST_MIN_MS",
  "GATEWAY_FAST_MAX_MS",
  "GATEWAY_SLOW_MIN_MS",
  "GATEWAY_SLOW_MAX_MS",
] as const;

describe("config — defaults do gateway sem nenhuma env var GATEWAY_* definida", () => {
  const saved: Record<string, string | undefined> = {};

  afterEach(() => {
    for (const name of GATEWAY_ENV_VARS) {
      if (saved[name] !== undefined) process.env[name] = saved[name];
    }
    vi.resetModules();
  });

  it("segue exatamente a tabela do brief: rápido 2000–5000ms, lento 30000–40000ms", async () => {
    for (const name of GATEWAY_ENV_VARS) {
      saved[name] = process.env[name];
      delete process.env[name];
    }
    vi.resetModules();

    const { config } = await import("../../src/config.js");

    expect(config.gateway.fastMinMs).toBe(2000);
    expect(config.gateway.fastMaxMs).toBe(5000);
    expect(config.gateway.slowMinMs).toBe(30000);
    expect(config.gateway.slowMaxMs).toBe(40000);
  });
});
