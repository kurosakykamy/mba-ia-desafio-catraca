import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { pool } from "./pool.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export async function migrate(): Promise<void> {
  const sql = readFileSync(path.join(here, "schema.sql"), "utf8");
  await pool.query(sql);
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  migrate()
    .then(() => {
      console.log("migrate: schema applied");
      return pool.end();
    })
    .catch((err: unknown) => {
      console.error("migrate: failed", err);
      process.exitCode = 1;
    });
}
