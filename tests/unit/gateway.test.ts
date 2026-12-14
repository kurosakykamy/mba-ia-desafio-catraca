import { describe, expect, it } from "vitest";
import {
  decideGatewayOutcome,
  isValidCardNumber,
} from "../../src/domain/gateway.js";
import { config } from "../../src/config.js";

describe("decideGatewayOutcome", () => {
  it("0001: aprovado, janela rapida", () => {
    const d = decideGatewayOutcome("4000000000000001");
    expect(d.outcome).toBe("approve");
    expect(d.delayMs).toBeGreaterThanOrEqual(config.gateway.fastMinMs);
    expect(d.delayMs).toBeLessThanOrEqual(config.gateway.fastMaxMs);
  });

  it("0002: recusado, janela rapida", () => {
    const d = decideGatewayOutcome("4000000000000002");
    expect(d.outcome).toBe("decline");
    expect(d.delayMs).toBeGreaterThanOrEqual(config.gateway.fastMinMs);
    expect(d.delayMs).toBeLessThanOrEqual(config.gateway.fastMaxMs);
  });

  it("0003: aprovado, janela lenta", () => {
    const d = decideGatewayOutcome("4000000000000003");
    expect(d.outcome).toBe("approve");
    expect(d.delayMs).toBeGreaterThanOrEqual(config.gateway.slowMinMs);
    expect(d.delayMs).toBeLessThanOrEqual(config.gateway.slowMaxMs);
  });

  it("0004: recusado, janela lenta", () => {
    const d = decideGatewayOutcome("4000000000000004");
    expect(d.outcome).toBe("decline");
    expect(d.delayMs).toBeGreaterThanOrEqual(config.gateway.slowMinMs);
    expect(d.delayMs).toBeLessThanOrEqual(config.gateway.slowMaxMs);
  });

  it("final nao listado: recusado, janela rapida", () => {
    const d = decideGatewayOutcome("4000000000009999");
    expect(d.outcome).toBe("decline");
    expect(d.delayMs).toBeGreaterThanOrEqual(config.gateway.fastMinMs);
    expect(d.delayMs).toBeLessThanOrEqual(config.gateway.fastMaxMs);
  });
});

describe("isValidCardNumber", () => {
  it("aceita exatamente 16 digitos", () => {
    expect(isValidCardNumber("4000000000000001")).toBe(true);
  });

  it("rejeita menos de 16 digitos", () => {
    expect(isValidCardNumber("123")).toBe(false);
  });

  it("rejeita caracteres nao numericos", () => {
    expect(isValidCardNumber("400000000000000a")).toBe(false);
  });
});
