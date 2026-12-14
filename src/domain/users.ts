import type { Executor } from "../db/pool.js";
import { pool } from "../db/pool.js";
import { newId } from "./ids.js";
import { hashPassword, verifyPassword } from "./password.js";

export type Role = "organizer" | "participant";

export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
  passwordHash: string;
}

function mapRow(row: {
  id: string;
  role: Role;
  name: string;
  email: string;
  password_hash: string;
}): User {
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
  };
}

export async function findUserByEmail(
  email: string,
  db: Executor = pool,
): Promise<User | null> {
  const { rows } = await db.query(
    "SELECT id, role, name, email, password_hash FROM users WHERE email = $1",
    [email],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function findUserById(
  id: string,
  db: Executor = pool,
): Promise<User | null> {
  const { rows } = await db.query(
    "SELECT id, role, name, email, password_hash FROM users WHERE id = $1",
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("email already registered");
  }
}

export async function createParticipant(
  input: { name: string; email: string; password: string },
  db: Executor = pool,
): Promise<User> {
  const existing = await findUserByEmail(input.email, db);
  if (existing) throw new EmailAlreadyRegisteredError();

  const id = newId("usr");
  const passwordHash = await hashPassword(input.password);
  await db.query(
    `INSERT INTO users (id, role, name, email, password_hash) VALUES ($1, 'participant', $2, $3, $4)`,
    [id, input.name, input.email, passwordHash],
  );
  return {
    id,
    role: "participant",
    name: input.name,
    email: input.email,
    passwordHash,
  };
}

export async function verifyCredentials(
  email: string,
  password: string,
  db: Executor = pool,
): Promise<User | null> {
  const user = await findUserByEmail(email, db);
  if (!user) return null;
  const ok = await verifyPassword(password, user.passwordHash);
  return ok ? user : null;
}
