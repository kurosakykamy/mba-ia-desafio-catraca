import type { Executor } from "../db/pool.js";
import { pool } from "../db/pool.js";
import { availableSeats, type Event } from "./events.js";

export interface Dashboard {
  confirmed: number;
  pending: number;
  checkins: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
}

// Confirmados inclui quem ja passou pelo check-in (R12) — checkins e um subconjunto de
// confirmados, nao um numero a parte. Receita soma so confirmados, pelo preco gravado na
// compra (price_cents_at_purchase, de F03) — estorno nunca entra aqui.
export async function getDashboard(
  event: Event,
  db: Executor = pool,
): Promise<Dashboard> {
  const { rows } = await db.query<{
    confirmed: number;
    pending: number;
    checkins: number;
    revenue: string | null;
    refunded: number;
  }>(
    `SELECT
       count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
       count(*) FILTER (WHERE status = 'pending')::int AS pending,
       count(*) FILTER (WHERE status = 'confirmed' AND checked_in)::int AS checkins,
       COALESCE(sum(price_cents_at_purchase) FILTER (WHERE status = 'confirmed'), 0) AS revenue,
       count(*) FILTER (WHERE status = 'refunded')::int AS refunded
     FROM tickets WHERE event_id = $1`,
    [event.id],
  );
  const row = rows[0]!;
  return {
    confirmed: row.confirmed,
    pending: row.pending,
    checkins: row.checkins,
    availableSeats: await availableSeats(event, db),
    revenueCents: Number(row.revenue ?? 0),
    refunded: row.refunded,
  };
}
