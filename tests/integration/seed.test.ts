import { describe, expect, it } from "vitest";
import { pool } from "../../src/db/pool.js";
import { seed, SEED_ACCOUNTS } from "../../src/db/seed.js";

describe("seed", () => {
  it("creates exactly 2 organizers and 1 participant, and is idempotent", async () => {
    await seed();
    await seed();

    const emails = Object.values(SEED_ACCOUNTS).map((a) => a.email);
    const { rows } = await pool.query<{
      email: string;
      role: string;
      count: string;
    }>(
      "SELECT email, role, count(*)::int AS count FROM users WHERE email = ANY($1) GROUP BY email, role",
      [emails],
    );

    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(Number(row.count)).toBe(1);
    }

    const organizers = rows.filter((r) => r.role === "organizer");
    const participants = rows.filter((r) => r.role === "participant");
    expect(organizers).toHaveLength(2);
    expect(participants).toHaveLength(1);
  });
});
