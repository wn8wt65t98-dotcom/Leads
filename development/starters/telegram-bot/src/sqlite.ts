/* SQLite из Node с интерфейсом D1: для локального запуска и тестов, в Cloudflare не попадает. */
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Db, Stmt } from "./store.ts";

const DIR = new URL("../migrations/", import.meta.url);

export function openDb(path = ":memory:"): Db {
  const sqlite = new DatabaseSync(path);
  const files = readdirSync(DIR).filter(f => f.endsWith(".sql")).sort();
  const applied = (sqlite.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  for (const f of files.slice(applied)) sqlite.exec(readFileSync(new URL(f, DIR), "utf8"));
  sqlite.exec(`PRAGMA user_version = ${files.length}`);
  const stmt = (sql: string, args: (string | number | null)[] = []): Stmt => ({
    bind: (...v) => stmt(sql, v),
    first: async <T>() => (sqlite.prepare(sql).get(...args) as T | undefined) ?? null,
    all: async <T>() => ({ results: sqlite.prepare(sql).all(...args) as T[] }),
    run: async () => sqlite.prepare(sql).run(...args),
  });
  return {
    prepare: sql => stmt(sql),
    async batch(list) {
      sqlite.exec("BEGIN");
      try { for (const s of list) await s.run(); sqlite.exec("COMMIT") } catch (e) { sqlite.exec("ROLLBACK"); throw e }
    },
  };
}
