import { buildApp } from "./app.js";
import { config } from "./config.js";
import { migrate } from "./db/migrate.js";
import { seed } from "./db/seed.js";
import { startPaymentWorker } from "./worker/payments.js";

async function main(): Promise<void> {
  await migrate();
  await seed();

  startPaymentWorker();

  const app = await buildApp();
  await app.listen({ host: "0.0.0.0", port: config.port });
  console.log(`catraca: listening on :${config.port}`);
}

main().catch((err: unknown) => {
  console.error("server: failed to start", err);
  process.exitCode = 1;
});
