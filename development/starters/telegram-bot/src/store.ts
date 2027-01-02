import { config } from "./config.ts";
import { local } from "./time.ts";

/* Часть интерфейса Cloudflare D1, которой хватает боту. Локально её повторяет sqlite.ts. */
export interface Stmt {
  bind(...values: (string | number | null)[]): Stmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface Db { prepare(sql: string): Stmt; batch(list: Stmt[]): Promise<unknown> }

export interface Session {
  sid: string; step: "service" | "day" | "time" | "name" | "phone" | "confirm";
  service?: string; day?: string; start?: number; name?: string; phone?: string;
}
export interface Booking {
  id: string; user_id: number; service: string; price: number; day: string; start: number; finish: number;
  name: string; phone: string; status: "active" | "cancelled"; cancelled_by: string | null; created: number;
}
export type Kind = "new" | "by_client" | "by_owner" | "unwarned";

const LEASE = 90_000, DAY = 864e5;

export function createStore(db: Db, now: () => number = Date.now) {
  const q = (sql: string, ...v: (string | number | null)[]) => db.prepare(sql).bind(...v);
  const booking = (id: string) => q("SELECT * FROM bookings WHERE id = ?", id).first<Booking>();
  return {
    now,
    booking,
    /** Берёт сообщение в работу: число попыток, "done" (уже сделано) или "busy" (делается сейчас). */
    async claim(id: number, userId: number): Promise<number | "done" | "busy"> {
      const t = now();
      const row = await q(`INSERT INTO updates (id, user_id, created, lease) VALUES (?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET lease = excluded.lease, tries = tries + 1 WHERE done = 0 AND lease <= ? RETURNING tries`,
        id, userId, t, t + LEASE, t).first<{ tries: number }>();
      if (row) return row.tries;
      return (await q("SELECT done FROM updates WHERE id = ?", id).first<{ done: number }>())?.done ? "done" : "busy";
    },
    finish: (id: number) => q("UPDATE updates SET done = 1 WHERE id = ?", id).run(),
    release: (id: number) => q("UPDATE updates SET lease = 0 WHERE id = ?", id).run(),
    async tooOften(userId: number, perMinute = 40) {
      return (await q("SELECT count(*) AS n FROM updates WHERE user_id = ? AND created > ?", userId, now() - 60_000).first<{ n: number }>())!.n > perMinute;
    },

    async session(userId: number): Promise<Session | null> {
      const row = await q("SELECT data FROM sessions WHERE user_id = ? AND updated > ?", userId, now() - DAY).first<{ data: string }>();
      return row && JSON.parse(row.data);
    },
    save: (userId: number, s: Session) => q(`INSERT INTO sessions (user_id, sid, data, updated) VALUES (?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET sid = excluded.sid, data = excluded.data, updated = excluded.updated`, userId, s.sid, JSON.stringify(s), now()).run(),
    endSession: (userId: number, sid = "") => q("DELETE FROM sessions WHERE user_id = ? AND (? = '' OR sid = ?)", userId, sid, sid).run(),

    /** Из подходящих по графику начал оставляет свободные. */
    async free(day: string, starts: number[], minutes: number) {
      const { results } = await q("SELECT start, finish FROM bookings WHERE day = ? AND status = 'active'", day).all<{ start: number; finish: number }>();
      /* занятость считаем в каждый момент: две записи подряд занимают одно место, а не два */
      return starts.filter(t => { const near = results.filter(b => b.start < t + minutes && b.finish > t); return [t, ...near.map(b => Math.max(t, b.start))].every(m => near.filter(b => b.start <= m && b.finish > m).length < config.capacity) });
    },
    /** Проверка места и вставка идут одним запросом, поэтому двое не займут одно время. */
    async book(b: Omit<Booking, "status" | "cancelled_by" | "created">): Promise<Booking | "busy" | "limit"> {
      const t = local(now());
      const active = "SELECT count(*) AS n FROM bookings WHERE status = 'active' AND user_id = ? AND (day > ? OR (day = ? AND start > ?))";
      await db.batch([
        q(`INSERT INTO bookings (id, user_id, service, price, day, start, finish, name, phone, created)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM bookings p WHERE p.status = 'active' AND p.day = ? AND p.start < ? AND p.finish > ?
            AND (SELECT count(*) FROM bookings x WHERE x.status = 'active' AND x.day = p.day AND x.start <= max(p.start, ?) AND x.finish > max(p.start, ?)) >= ?) AND (${active}) < ?
          ON CONFLICT (id) DO NOTHING`,
          b.id, b.user_id, b.service, b.price, b.day, b.start, b.finish, b.name, b.phone, now(),
          b.day, b.finish, b.start, b.start, b.start, config.capacity, b.user_id, t.day, t.day, t.minute, config.maxActive),
        q("INSERT OR IGNORE INTO outbox (booking_id, kind, next_at) SELECT id, 'new', ? FROM bookings WHERE id = ?", now(), b.id),
      ]);
      const saved = await booking(b.id);
      if (saved) return saved;
      return (await q(active, b.user_id, t.day, t.day, t.minute).first<{ n: number }>())!.n >= config.maxActive ? "limit" : "busy";
    },
    async upcoming(userId: number) {
      const t = local(now());
      return (await q("SELECT * FROM bookings WHERE user_id = ? AND status = 'active' AND (day > ? OR (day = ? AND start > ?)) ORDER BY day, start",
        userId, t.day, t.day, t.minute).all<Booking>()).results;
    },
    /** Отменяет только активную и ещё не начавшуюся запись. Повтор не создаёт второе уведомление. */
    cancel(id: string, by: "client" | "owner") {
      const t = local(now());
      return db.batch([
        q("UPDATE bookings SET status = 'cancelled', cancelled_by = ? WHERE id = ? AND status = 'active' AND (day > ? OR (day = ? AND start > ?))", by, id, t.day, t.day, t.minute),
        q("INSERT OR IGNORE INTO outbox (booking_id, kind, next_at) SELECT id, ?, ? FROM bookings WHERE id = ? AND cancelled_by = ?", "by_" + by, now(), id, by),
      ]);
    },

    /** Забирает одно уведомление, которому пора уйти. Пока оно взято, другой запуск его не отправит. */
    async takeNotice() {
      const t = now();
      return q(`UPDATE outbox SET next_at = ?, tries = tries + 1
        WHERE sent = 0 AND rowid = (SELECT rowid FROM outbox WHERE sent = 0 AND next_at <= ? ORDER BY next_at LIMIT 1)
        RETURNING booking_id, kind, tries`, t + LEASE, t).first<{ booking_id: string; kind: Kind; tries: number }>();
    },
    noticeSent: (id: string, kind: Kind) => q("UPDATE outbox SET sent = 1 WHERE booking_id = ? AND kind = ?", id, kind).run(),
    /** Клиенту сообщить нельзя: вместо его уведомления в очередь разом встаёт поручение владельцу позвонить. */
    noticeUnwarned: (id: string) => db.batch([
      q("INSERT OR IGNORE INTO outbox (booking_id, kind, next_at) VALUES (?, 'unwarned', ?)", id, now()),
      q("UPDATE outbox SET sent = 1 WHERE booking_id = ? AND kind = 'by_owner'", id),
    ]),
    noticeLater: (id: string, kind: Kind, ms: number) => q("UPDATE outbox SET next_at = ? WHERE booking_id = ? AND kind = ?", now() + ms, id, kind).run(),

    /** Личные данные не хранятся дольше, чем нужно. */
    cleanup: () => db.batch([
      q("DELETE FROM updates WHERE created < ?", now() - 3 * DAY),
      q("DELETE FROM sessions WHERE updated < ?", now() - DAY),
      q("DELETE FROM outbox WHERE booking_id IN (SELECT id FROM bookings WHERE day < ?)", local(now() - config.keepDays * DAY).day),
      q("DELETE FROM bookings WHERE day < ?", local(now() - config.keepDays * DAY).day),
    ]),
  };
}
export type Store = ReturnType<typeof createStore>;
