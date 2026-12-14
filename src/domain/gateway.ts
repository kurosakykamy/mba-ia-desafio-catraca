import { config } from "../config.js";

export type GatewayOutcome = "approve" | "decline";

export interface GatewayDecision {
  outcome: GatewayOutcome;
  delayMs: number;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function isValidCardNumber(cardNumber: string): boolean {
  return /^\d{16}$/.test(cardNumber);
}

// Decide pelo final do cartão, conforme a tabela do brief. O default (sem nenhuma env var
// GATEWAY_*) é exatamente essa tabela; env vars só existem para acelerar os gates/testes.
export function decideGatewayOutcome(cardNumber: string): GatewayDecision {
  const suffix = cardNumber.slice(-4);
  const { gateway } = config;

  switch (suffix) {
    case "0001":
      return {
        outcome: "approve",
        delayMs: randomInt(gateway.fastMinMs, gateway.fastMaxMs),
      };
    case "0002":
      return {
        outcome: "decline",
        delayMs: randomInt(gateway.fastMinMs, gateway.fastMaxMs),
      };
    case "0003":
      return {
        outcome: "approve",
        delayMs: randomInt(gateway.slowMinMs, gateway.slowMaxMs),
      };
    case "0004":
      return {
        outcome: "decline",
        delayMs: randomInt(gateway.slowMinMs, gateway.slowMaxMs),
      };
    default:
      return {
        outcome: "decline",
        delayMs: randomInt(gateway.fastMinMs, gateway.fastMaxMs),
      };
  }
}
