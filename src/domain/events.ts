import type { Executor } from "../db/pool.js";
import { pool, withTransaction } from "../db/pool.js";
import { newId } from "./ids.js";

export type EventStatus = "draft" | "published" | "cancelled";

export interface Event {
  id: string;
  organizerId: string;
  name: string;
  startsAt: Date;
  venue: string;
  capacity: number;
  priceCents: number;
  status: EventStatus;
}

export class ValidationError extends Error {
  issues: string[];
  constructor(issues: string[]) {
    super(issues.join("; "));
    this.issues = issues;
  }
}

export class NotFoundError extends Error {
  constructor() {
    super("event not found");
  }
}

export class CapacityBelowOccupiedError extends Error {
  constructor() {
    super("capacity cannot be lower than occupied seats");
  }
}

export class NotDraftError extends Error {
  constructor() {
    super("event is not in draft status");
  }
}

export class EventCancelledError extends Error {
  constructor() {
    super("cancelled events cannot be edited or republished");
  }
}

export class NotPublishedError extends Error {
  constructor() {
    super("only published events can be cancelled");
  }
}

interface EventInput {
  name: string;
  startsAt: Date;
  venue: string;
  capacity: number;
  priceCents: number;
}

function validate(input: Partial<EventInput>): string[] {
  const issues: string[] = [];
  if (!input.name || input.name.trim().length === 0) {
    issues.push("nome é obrigatório");
  }
  if (!input.venue || input.venue.trim().length === 0) {
    issues.push("local é obrigatório");
  }
  if (!input.startsAt || Number.isNaN(input.startsAt.getTime())) {
    issues.push("data de início inválida");
  } else if (input.startsAt.getTime() <= Date.now()) {
    issues.push("data de início precisa estar no futuro");
  }
  if (
    input.capacity === undefined ||
    !Number.isInteger(input.capacity) ||
    input.capacity < 1
  ) {
    issues.push("lotação precisa ser um inteiro maior ou igual a 1");
  }
  if (
    input.priceCents === undefined ||
    !Number.isInteger(input.priceCents) ||
    input.priceCents <= 0
  ) {
    issues.push("preço precisa ser maior que zero");
  }
  return issues;
}

function mapRow(row: {
  id: string;
  organizer_id: string;
  name: string;
  starts_at: Date;
  venue: string;
  capacity: number;
  price_cents: number;
  status: EventStatus;
}): Event {
  return {
    id: row.id,
    organizerId: row.organizer_id,
    name: row.name,
    startsAt: row.starts_at,
    venue: row.venue,
    capacity: row.capacity,
    priceCents: row.price_cents,
    status: row.status,
  };
}

export async function createEvent(
  organizerId: string,
  input: EventInput,
  db: Executor = pool,
): Promise<Event> {
  const issues = validate(input);
  if (issues.length > 0) throw new ValidationError(issues);

  const id = newId("evt");
  const { rows } = await db.query(
    `INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft')
     RETURNING *`,
    [
      id,
      organizerId,
      input.name.trim(),
      input.startsAt,
      input.venue.trim(),
      input.capacity,
      input.priceCents,
    ],
  );
  return mapRow(rows[0]);
}

export async function listEventsForOrganizer(
  organizerId: string,
  db: Executor = pool,
): Promise<Event[]> {
  const { rows } = await db.query(
    "SELECT * FROM events WHERE organizer_id = $1 ORDER BY created_at DESC",
    [organizerId],
  );
  return rows.map(mapRow);
}

export async function listPublishedEvents(
  db: Executor = pool,
): Promise<Event[]> {
  const { rows } = await db.query(
    "SELECT * FROM events WHERE status = 'published' ORDER BY starts_at ASC",
  );
  return rows.map(mapRow);
}

export async function availableSeats(
  event: Event,
  db: Executor = pool,
): Promise<number> {
  if (event.status === "cancelled") return 0;
  const occupied = await occupiedSeats(event.id, db);
  return Math.max(0, event.capacity - occupied);
}

export async function getEventForOrganizer(
  id: string,
  organizerId: string,
  db: Executor = pool,
): Promise<Event | null> {
  const { rows } = await db.query(
    "SELECT * FROM events WHERE id = $1 AND organizer_id = $2",
    [id, organizerId],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getEventById(
  id: string,
  db: Executor = pool,
): Promise<Event | null> {
  const { rows } = await db.query("SELECT * FROM events WHERE id = $1", [id]);
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function occupiedSeats(
  eventId: string,
  db: Executor = pool,
): Promise<number> {
  const { rows } = await db.query(
    `SELECT count(*)::int AS count FROM tickets
     WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
    [eventId],
  );
  return rows[0].count;
}

export async function editEvent(
  id: string,
  organizerId: string,
  input: EventInput,
  db: Executor = pool,
): Promise<Event> {
  const existing = await getEventForOrganizer(id, organizerId, db);
  if (!existing) throw new NotFoundError();
  if (existing.status === "cancelled") throw new EventCancelledError();

  const issues = validate(input);
  if (issues.length > 0) throw new ValidationError(issues);

  const occupied = await occupiedSeats(id, db);
  if (input.capacity < occupied) throw new CapacityBelowOccupiedError();

  const { rows } = await db.query(
    `UPDATE events SET name = $1, starts_at = $2, venue = $3, capacity = $4, price_cents = $5
     WHERE id = $6 AND organizer_id = $7
     RETURNING *`,
    [
      input.name.trim(),
      input.startsAt,
      input.venue.trim(),
      input.capacity,
      input.priceCents,
      id,
      organizerId,
    ],
  );
  return mapRow(rows[0]);
}

export async function publishEvent(
  id: string,
  organizerId: string,
  db: Executor = pool,
): Promise<Event> {
  const existing = await getEventForOrganizer(id, organizerId, db);
  if (!existing) throw new NotFoundError();
  if (existing.status === "cancelled") throw new EventCancelledError();
  if (existing.status !== "draft") throw new NotDraftError();

  const { rows } = await db.query(
    `UPDATE events SET status = 'published' WHERE id = $1 AND organizer_id = $2 RETURNING *`,
    [id, organizerId],
  );
  return mapRow(rows[0]);
}

// Cancelamento e irreversivel e sincrono: tudo numa unica transacao, para que "em ate 10
// segundos" (R11) seja trivialmente verdadeiro. Resposta tardia do worker de pagamentos (F03)
// nao reabre nada porque o UPDATE condicional dele (WHERE status = 'pending') ja nao encontra
// mais nenhum ticket pendente depois daqui.
export async function cancelEvent(
  id: string,
  organizerId: string,
): Promise<Event> {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      "SELECT * FROM events WHERE id = $1 AND organizer_id = $2 FOR UPDATE",
      [id, organizerId],
    );
    const existing = rows[0] ? mapRow(rows[0]) : null;
    if (!existing) throw new NotFoundError();
    if (existing.status === "cancelled") throw new EventCancelledError();
    if (existing.status !== "published") throw new NotPublishedError();

    await client.query("UPDATE events SET status = 'cancelled' WHERE id = $1", [
      id,
    ]);
    await client.query(
      "UPDATE tickets SET status = 'refunded' WHERE event_id = $1 AND status = 'confirmed'",
      [id],
    );
    await client.query(
      "UPDATE tickets SET status = 'cancelled' WHERE event_id = $1 AND status = 'pending'",
      [id],
    );

    const { rows: updated } = await client.query(
      "SELECT * FROM events WHERE id = $1",
      [id],
    );
    return mapRow(updated[0]);
  });
}
