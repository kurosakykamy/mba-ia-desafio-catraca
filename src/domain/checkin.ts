import type { TicketStatus } from "./tickets.js";

export const CHECKIN_MESSAGES = {
  invalidForEvent: "Ingresso inválido para este evento",
  eventCancelled: "Evento cancelado",
  notConfirmed: "Ingresso não confirmado",
  alreadyUsed: "Ingresso já utilizado",
  granted: "Entrada liberada",
} as const;

export interface CheckinOutcome {
  message: string;
  granted: boolean;
}

interface CheckinTicketRef {
  eventId: string;
  status: TicketStatus;
  checkedIn: boolean;
}

// Função pura: a primeira situação verdadeira, nesta ordem, decide a mensagem (R10). Nenhum
// efeito colateral aqui — quem chama decide o que fazer com `granted` (marcar checked_in).
export function resolveCheckinMessage(params: {
  eventId: string;
  eventStatus: "draft" | "published" | "cancelled";
  ticket: CheckinTicketRef | null;
}): CheckinOutcome {
  if (!params.ticket || params.ticket.eventId !== params.eventId) {
    return { message: CHECKIN_MESSAGES.invalidForEvent, granted: false };
  }
  if (params.eventStatus === "cancelled") {
    return { message: CHECKIN_MESSAGES.eventCancelled, granted: false };
  }
  if (params.ticket.status !== "confirmed") {
    return { message: CHECKIN_MESSAGES.notConfirmed, granted: false };
  }
  if (params.ticket.checkedIn) {
    return { message: CHECKIN_MESSAGES.alreadyUsed, granted: false };
  }
  return { message: CHECKIN_MESSAGES.granted, granted: true };
}
