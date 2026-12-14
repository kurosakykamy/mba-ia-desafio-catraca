import { pool } from "../../src/db/pool.js";
import {
  createEvent,
  publishEvent,
  type Event,
} from "../../src/domain/events.js";
import { SEED_ACCOUNTS } from "../../src/db/seed.js";

export async function organizerAId(): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    "SELECT id FROM users WHERE email = $1",
    [SEED_ACCOUNTS.organizerA.email],
  );
  if (!rows[0])
    throw new Error("organizador A da seed nao encontrado — rode seed() antes");
  return rows[0].id;
}

export async function freshPublishedEvent(
  organizerId: string,
  overrides: Partial<{
    capacity: number;
    priceCents: number;
    name: string;
  }> = {},
): Promise<Event> {
  const event = await createEvent(organizerId, {
    name:
      overrides.name ??
      `Evento de teste ${Date.now()}-${Math.random().toString(36).slice(2)}`,
    startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    venue: "Arena de Teste",
    capacity: overrides.capacity ?? 5,
    priceCents: overrides.priceCents ?? 10_000,
  });
  return publishEvent(event.id, organizerId);
}
