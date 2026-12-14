import { describe, expect, it } from "vitest";
import {
  CHECKIN_MESSAGES,
  resolveCheckinMessage,
} from "../../src/domain/checkin.js";

const EVENT_ID = "evt_abc";

describe("resolveCheckinMessage — ordem exata de R10", () => {
  it("codigo inexistente: Ingresso invalido para este evento", () => {
    const outcome = resolveCheckinMessage({
      eventId: EVENT_ID,
      eventStatus: "published",
      ticket: null,
    });
    expect(outcome).toEqual({
      message: CHECKIN_MESSAGES.invalidForEvent,
      granted: false,
    });
  });

  it("codigo de outro evento: Ingresso invalido para este evento", () => {
    const outcome = resolveCheckinMessage({
      eventId: EVENT_ID,
      eventStatus: "published",
      ticket: { eventId: "evt_outro", status: "confirmed", checkedIn: false },
    });
    expect(outcome.message).toBe(CHECKIN_MESSAGES.invalidForEvent);
  });

  it("codigo de outro evento tem precedencia sobre evento cancelado", () => {
    const outcome = resolveCheckinMessage({
      eventId: EVENT_ID,
      eventStatus: "cancelled",
      ticket: { eventId: "evt_outro", status: "confirmed", checkedIn: false },
    });
    expect(outcome.message).toBe(CHECKIN_MESSAGES.invalidForEvent);
  });

  it("evento cancelado (ticket do proprio evento): Evento cancelado, qualquer status", () => {
    for (const status of [
      "pending",
      "confirmed",
      "declined",
      "cancelled",
      "refunded",
    ] as const) {
      const outcome = resolveCheckinMessage({
        eventId: EVENT_ID,
        eventStatus: "cancelled",
        ticket: { eventId: EVENT_ID, status, checkedIn: false },
      });
      expect(outcome.message).toBe(CHECKIN_MESSAGES.eventCancelled);
    }
  });

  it("ingresso nao confirmado (pendente/recusado/cancelado/estornado): Ingresso nao confirmado", () => {
    for (const status of [
      "pending",
      "declined",
      "cancelled",
      "refunded",
    ] as const) {
      const outcome = resolveCheckinMessage({
        eventId: EVENT_ID,
        eventStatus: "published",
        ticket: { eventId: EVENT_ID, status, checkedIn: false },
      });
      expect(outcome.message).toBe(CHECKIN_MESSAGES.notConfirmed);
    }
  });

  it("ingresso ja utilizado: Ingresso ja utilizado", () => {
    const outcome = resolveCheckinMessage({
      eventId: EVENT_ID,
      eventStatus: "published",
      ticket: { eventId: EVENT_ID, status: "confirmed", checkedIn: true },
    });
    expect(outcome).toEqual({
      message: CHECKIN_MESSAGES.alreadyUsed,
      granted: false,
    });
  });

  it("confirmado e ainda nao utilizado: Entrada liberada", () => {
    const outcome = resolveCheckinMessage({
      eventId: EVENT_ID,
      eventStatus: "published",
      ticket: { eventId: EVENT_ID, status: "confirmed", checkedIn: false },
    });
    expect(outcome).toEqual({
      message: CHECKIN_MESSAGES.granted,
      granted: true,
    });
  });
});
