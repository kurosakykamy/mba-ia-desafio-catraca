import { withTransaction } from "../db/pool.js";
import { config } from "../config.js";

export async function processDueJobs(): Promise<number> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      id: string;
      ticket_id: string;
      outcome: string;
    }>(
      `SELECT id, ticket_id, outcome FROM payment_jobs
       WHERE processed_at IS NULL AND process_after <= now()
       ORDER BY process_after
       FOR UPDATE SKIP LOCKED
       LIMIT 50`,
    );

    for (const job of rows) {
      const newStatus = job.outcome === "approve" ? "confirmed" : "declined";
      // Condicional: so afeta o ingresso se ele ainda estiver pendente. E o que torna uma
      // resposta tardia do gateway inofensiva depois de um cancelamento (R11, ver F06) —
      // o ingresso ja foi fechado (cancelled/refunded) e esta UPDATE vira um no-op.
      await client.query(
        `UPDATE tickets SET status = $1 WHERE id = $2 AND status = 'pending'`,
        [newStatus, job.ticket_id],
      );
      await client.query(
        `UPDATE payment_jobs SET processed_at = now() WHERE id = $1`,
        [job.id],
      );
    }

    return rows.length;
  });
}

let timer: NodeJS.Timeout | undefined;

export function startPaymentWorker(): void {
  if (timer) return;
  timer = setInterval(() => {
    processDueJobs().catch((err: unknown) =>
      console.error("payment worker: erro", err),
    );
  }, config.workerPollMs);
  timer.unref();
}

export function stopPaymentWorker(): void {
  if (timer) clearInterval(timer);
  timer = undefined;
}
