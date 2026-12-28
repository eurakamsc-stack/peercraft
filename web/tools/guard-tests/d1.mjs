import { DatabaseSync } from "node:sqlite";
export function fakeD1() {
  const db = new DatabaseSync(":memory:");
  const st = (q, args = []) => ({
    bind: (...a) => st(q, a),
    run: async () => { db.prepare(q).run(...args); return { success: true }; },
    first: async () => db.prepare(q).get(...args) ?? null,
    all: async () => ({ results: db.prepare(q).all(...args) }),
  });
  return { prepare: q => st(q), batch: async l => { for (const s of l) await s.run(); return []; }, _db: db };
}
