import { withTransaction } from "../db/pool.js";
import { newId, newTicketCode } from "./ids.js";
import { decideGatewayOutcome, isValidCardNumber } from "./gateway.js";

export type PurchaseResult =
  | { kind: "invalid_request"; issues: string[] }
  | { kind: "event_not_available" }
  | { kind: "sold_out" }
  | { kind: "created"; ticketId: string; code: string };

export interface PurchaseInput {
  eventId: string;
  buyerEmail: string;
  cardNumber: string;
  channel: "storefront" | "partner";
  participantId?: string | null;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// O motor de compra, usado tanto pela vitrine (F03) quanto pela API de parceiros (F04) —
// mesma transacao, mesmas regras, por construcao (cross-feature F03->F04).
export async function purchaseTicket(
  input: PurchaseInput,
): Promise<PurchaseResult> {
  const issues: string[] = [];
  if (!input.buyerEmail || !isValidEmail(input.buyerEmail))
    issues.push("e-mail inválido");
  if (!isValidCardNumber(input.cardNumber))
    issues.push("cartão precisa ter 16 dígitos");
  // Validado ANTES de tocar o banco: card/e-mail invalidos nunca ocupam vaga nem criam ingresso.
  if (issues.length > 0) return { kind: "invalid_request", issues };

  return withTransaction(async (client) => {
    // FOR UPDATE serializa todas as compras deste evento: a proxima transacao so le a
    // contagem de ocupadas depois que esta commitar/dar rollback. E o ponto unico que garante
    // R07 sob concorrencia.
    const { rows } = await client.query(
      "SELECT * FROM events WHERE id = $1 FOR UPDATE",
      [input.eventId],
    );
    const event = rows[0] as
      | { id: string; status: string; capacity: number; price_cents: number }
      | undefined;

    if (!event || event.status !== "published") {
      return { kind: "event_not_available" };
    }

    const occupiedRes = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
      [input.eventId],
    );
    const occupied = occupiedRes.rows[0]!.count;
    if (occupied >= event.capacity) {
      return { kind: "sold_out" };
    }

    const decision = decideGatewayOutcome(input.cardNumber);
    const ticketId = newId("tkt");
    const code = newTicketCode();

    await client.query(
      `INSERT INTO tickets (id, event_id, code, buyer_email, participant_id, channel, status, price_cents_at_purchase)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)`,
      [
        ticketId,
        input.eventId,
        code,
        input.buyerEmail,
        input.participantId ?? null,
        input.channel,
        event.price_cents,
      ],
    );
    await client.query(
      `INSERT INTO payment_jobs (id, ticket_id, process_after, outcome)
       VALUES ($1, $2, now() + ($3 || ' milliseconds')::interval, $4)`,
      [newId("job"), ticketId, String(decision.delayMs), decision.outcome],
    );

    return { kind: "created", ticketId, code };
  });
}
