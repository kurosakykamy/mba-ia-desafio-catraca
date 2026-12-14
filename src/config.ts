function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid integer for env var ${name}: ${raw}`);
  }
  return parsed;
}

export const config = {
  port: intEnv("PORT", 3000),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgres://catraca:catraca@localhost:5432/catraca",
  sessionSecret:
    process.env.SESSION_SECRET ??
    "dev-only-session-secret-change-me-please-32chars",
  partnerApiKey: process.env.PARTNER_API_KEY ?? "catraca_partner_dev_key",
  // Gateway simulado: a tabela do brief é o default. Configurável só para acelerar testes —
  // o modo padrão (sem nenhuma destas env vars) segue exatamente a tabela do brief.
  gateway: {
    fastMinMs: intEnv("GATEWAY_FAST_MIN_MS", 2000),
    fastMaxMs: intEnv("GATEWAY_FAST_MAX_MS", 5000),
    slowMinMs: intEnv("GATEWAY_SLOW_MIN_MS", 30000),
    slowMaxMs: intEnv("GATEWAY_SLOW_MAX_MS", 40000),
  },
  workerPollMs: intEnv("WORKER_POLL_MS", 250),
};
