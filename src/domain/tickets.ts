import type { Executor } from "../db/pool.js";
import { pool } from "../db/pool.js";

export type TicketStatus =
  "pending" | "confirmed" | "declined" | "cancelled" | "refunded";

export const TICKET_STATUS_LABEL_PT: Record<TicketStatus, string> = {
  pending: "pendente",
  confirmed: "confirmado",
  declined: "recusado",
  cancelled: "cancelado",
  refunded: "estornado",
};

export interface Ticket {
  id: string;
  eventId: string;
  code: string;
  buyerEmail: string;
  participantId: string | null;
  channel: "storefront" | "partner";
  status: TicketStatus;
  priceCentsAtPurchase: number;
  checkedIn: boolean;
}

function mapRow(row: {
  id: string;
  event_id: string;
  code: string;
  buyer_email: string;
  participant_id: string | null;
  channel: "storefront" | "partner";
  status: TicketStatus;
  price_cents_at_purchase: number;
  checked_in: boolean;
}): Ticket {
  return {
    id: row.id,
    eventId: row.event_id,
    code: row.code,
    buyerEmail: row.buyer_email,
    participantId: row.participant_id,
    channel: row.channel,
    status: row.status,
    priceCentsAtPurchase: row.price_cents_at_purchase,
    checkedIn: row.checked_in,
  };
}

export async function getTicketById(
  id: string,
  db: Executor = pool,
): Promise<Ticket | null> {
  const { rows } = await db.query("SELECT * FROM tickets WHERE id = $1", [id]);
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getTicketByCode(
  code: string,
  db: Executor = pool,
): Promise<Ticket | null> {
  const { rows } = await db.query("SELECT * FROM tickets WHERE code = $1", [
    code,
  ]);
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function markCheckedIn(
  id: string,
  db: Executor = pool,
): Promise<void> {
  await db.query(
    "UPDATE tickets SET checked_in = true, checked_in_at = now() WHERE id = $1",
    [id],
  );
}

export async function listTicketsForParticipant(
  participantId: string,
  db: Executor = pool,
): Promise<(Ticket & { eventName: string })[]> {
  const { rows } = await db.query(
    `SELECT t.*, e.name AS event_name
     FROM tickets t JOIN events e ON e.id = t.event_id
     WHERE t.participant_id = $1
     ORDER BY t.created_at DESC`,
    [participantId],
  );
  return rows.map((row) => ({ ...mapRow(row), eventName: row.event_name }));
}
