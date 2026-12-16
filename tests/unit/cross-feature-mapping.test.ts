import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..", "..");

function readDoc(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), "utf8");
}

function normalizeArrow(text: string): string {
  return text.replace(/->/g, "→");
}

function parseEdgesFromPrd(): string[] {
  const prd = readDoc("docs/prd.md");
  const edgeRowPattern = /^\|\s*\d+\s*\|\s*(F\d{2})\s*\|\s*(F\d{2})\s*\|/gm;
  const edges: string[] = [];
  for (const match of prd.matchAll(edgeRowPattern)) {
    edges.push(`${match[1]}→${match[2]}`);
  }
  return edges;
}

function collectMappedEdgesFromContracts(): Set<string> {
  const featuresDir = path.join(repoRoot, "docs", "features");
  const mapped = new Set<string>();
  const crossFeaturePattern = /Cross-feature\s+(F\d{2})\s*(?:→|->)\s*(F\d{2})/g;

  for (const entry of readdirSync(featuresDir)) {
    const contractPath = path.join(featuresDir, entry, "contract.md");
    if (!existsSync(contractPath)) continue;
    const contract = normalizeArrow(readFileSync(contractPath, "utf8"));
    for (const match of contract.matchAll(crossFeaturePattern)) {
      mapped.add(`${match[1]}→${match[2]}`);
    }
  }
  return mapped;
}

describe("Especificação — invariantes do brief sobre PRD e contratos", () => {
  it("cada aresta da tabela de dependencias do PRD aparece em pelo menos um mapeamento de contrato", () => {
    const edges = parseEdgesFromPrd();
    const mapped = collectMappedEdgesFromContracts();

    expect(edges.length).toBe(11);
    expect(edges.filter((edge) => !mapped.has(edge))).toEqual([]);
  });

  it("cada regra R01..R13 e citada em pelo menos um criterio do PRD", () => {
    const prd = readDoc("docs/prd.md");
    const missing = Array.from(
      { length: 13 },
      (_, i) => `R${String(i + 1).padStart(2, "0")}`,
    ).filter((rule) => !prd.includes(rule));

    expect(missing).toEqual([]);
  });

  it("todo caminho de relatorio em state.json existe e toda feature esta concluida", () => {
    const state = JSON.parse(readDoc("docs/state.json")) as {
      features: Record<
        string,
        { status: string; latestEvaluationReport: string }
      >;
    };

    for (const [id, feature] of Object.entries(state.features)) {
      expect(feature.status, id).toBe("done");
      expect(
        existsSync(path.join(repoRoot, feature.latestEvaluationReport)),
        `${id}: ${feature.latestEvaluationReport}`,
      ).toBe(true);
    }
  });
});
