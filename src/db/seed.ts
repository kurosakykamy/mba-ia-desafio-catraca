import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";
import { newId } from "../domain/ids.js";
import { hashPassword } from "../domain/password.js";

export const SEED_ACCOUNTS = {
  organizerA: {
    name: "Organizador A",
    email: "organizador.a@catraca.dev",
    password: "catraca123",
    role: "organizer" as const,
  },
  organizerB: {
    name: "Organizador B",
    email: "organizador.b@catraca.dev",
    password: "catraca123",
    role: "organizer" as const,
  },
  participant: {
    name: "Participante Seed",
    email: "participante@catraca.dev",
    password: "catraca123",
    role: "participant" as const,
  },
};

async function upsertUser(
  account: (typeof SEED_ACCOUNTS)[keyof typeof SEED_ACCOUNTS],
): Promise<void> {
  const passwordHash = await hashPassword(account.password);
  await pool.query(
    `INSERT INTO users (id, role, name, email, password_hash)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name,
           password_hash = EXCLUDED.password_hash,
           role = EXCLUDED.role`,
    [newId("usr"), account.role, account.name, account.email, passwordHash],
  );
}

export async function seed(): Promise<void> {
  for (const account of Object.values(SEED_ACCOUNTS)) {
    await upsertUser(account);
  }
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  seed()
    .then(() => {
      console.log("seed: 2 organizadores + 1 participante prontos");
      return pool.end();
    })
    .catch((err: unknown) => {
      console.error("seed: failed", err);
      process.exitCode = 1;
    });
}
