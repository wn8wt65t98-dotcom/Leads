/* Сервер на Cloudflare Workers. Страницу отдаёт сам Cloudflare из dist, сюда приходят только /api/*.
     POST /api/order   заявка; вход по заголовку Authorization: tma <initData>
     cron              неотправленные уведомления и удаление старых данных */
import { cleanName, cleanPhone, MAX_QTY, money, shop } from "../shared/shop.ts";
import { verifyInitData } from "./auth.ts";
import type { Db } from "./db.ts";

export interface Env { DB: Db; BOT_TOKEN: string; OWNER_CHAT_ID: string; API_ROOT?: string }
interface Ctx { waitUntil(p: Promise<unknown>): void }
interface Order { id: number; user_id: number; items: string; total: number; name: string; phone: string; comment: string; tries: number }

const PER_HOUR = 5, KEEP_DAYS = 90;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status: number, error: string) => json({ error }, status);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function parse(raw: string) {
  let b: any;
  try { b = JSON.parse(raw) } catch { return null }
  if (!b || typeof b.key !== "string" || !/^[\w-]{16,64}$/.test(b.key)) return null;
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > shop.products.length) return null;
  const lines: { name: string; qty: number; price: number }[] = [], seen = new Set<string>();
  for (const item of b.items) {
    const p = shop.products.find(x => x.id === item?.id);
    if (!p || seen.has(p.id) || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > MAX_QTY) return null;
    seen.add(p.id);
    lines.push({ name: p.name, qty: item.qty, price: p.price });    // цена только из каталога сервера
  }
  const name = typeof b.name === "string" ? cleanName(b.name) : null;
  const phone = typeof b.phone === "string" ? cleanPhone(b.phone) : null;
  const comment = typeof b.comment === "string" ? b.comment.trim() : "";
  if (!name || !phone || comment.length > 300) return null;
  return { key: b.key as string, lines, name, phone, comment, total: lines.reduce((s, l) => s + l.qty * l.price, 0) };
}

async function order(req: Request, env: Env, ctx: Ctx, now: number) {
  if (!env.BOT_TOKEN || !Number(env.OWNER_CHAT_ID)) return fail(500, "Приём заявок не настроен. Позвоните: " + shop.phone);
  const auth = req.headers.get("Authorization") ?? "";
  const user = await verifyInitData(auth.startsWith("tma ") ? auth.slice(4) : "", env.BOT_TOKEN, now);
  if (!user) return fail(401, "Не удалось подтвердить вход. Закройте приложение и откройте из Telegram снова.");
  const raw = await req.text();
  const o = raw.length <= 4000 ? parse(raw) : null;
  if (!o) return fail(400, "Проверьте имя, телефон и корзину.");

  // повтор с тем же ключом ничего не вставляет; лимит проверяется тем же запросом, что и вставка
  await env.DB.prepare(`INSERT INTO orders (user_id, key, items, total, name, phone, comment, created, next_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM orders WHERE user_id = ? AND created > ?) < ?
    ON CONFLICT (user_id, key) DO NOTHING`)
    .bind(user, o.key, JSON.stringify(o.lines), o.total, o.name, o.phone, o.comment, now, now, user, now - 3600e3, PER_HOUR).run();
  const saved = await env.DB.prepare("SELECT id, total FROM orders WHERE user_id = ? AND key = ?").bind(user, o.key).first<Order>();
  if (!saved) return fail(429, "Слишком много заявок за час. Позвоните: " + shop.phone);
  ctx.waitUntil(flush(env, now).catch(() => console.log('{"event":"flush_failed"}')));
  return json({ number: saved.id, total: saved.total });
}

/** Отправляет накопленные уведомления владельцу. Не вышло: заявка в базе, повтор по расписанию. */
export async function flush(env: Env, from = Date.now()) {
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) {
    const now = from + Date.now() - t0; // время идёт и внутри цикла: Telegram бывает медленным
    // заявка берётся на 90 секунд, чтобы два запуска не отправили её дважды
    const o = await env.DB.prepare(`UPDATE orders SET next_at = ?, tries = tries + 1
      WHERE id = (SELECT id FROM orders WHERE sent = 0 AND next_at <= ? ORDER BY next_at LIMIT 1) RETURNING *`)
      .bind(now + 90_000, now).first<Order>();
    if (!o) return;
    const lines = (JSON.parse(o.items) as { name: string; qty: number; price: number }[]).map(l => `${esc(l.name)} × ${l.qty} = ${money(l.qty * l.price)}`);
    const text = `<b>Заявка № ${o.id}</b>\n${lines.join("\n")}\nИтого: ${money(o.total)}\nИмя: ${esc(o.name)}\nТелефон: ${o.phone}`
      + (o.comment ? `\nКомментарий: ${esc(o.comment)}` : "") + `\n<a href="tg://user?id=${o.user_id}">Написать в Telegram</a>`;
    let res: { ok?: boolean; error_code?: number; parameters?: { retry_after?: number } } = {};
    try {
      res = await (await fetch(`${env.API_ROOT ?? "https://api.telegram.org"}/bot${env.BOT_TOKEN}/sendMessage`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ chat_id: Number(env.OWNER_CHAT_ID), text, parse_mode: "HTML" }),
      })).json();
    } catch {}
    if (res.ok) { await env.DB.prepare("UPDATE orders SET sent = 1 WHERE id = ?").bind(o.id).run(); continue }
    console.log(JSON.stringify({ event: "notice_failed", order: o.id, code: res.error_code ?? "network", tries: o.tries }));
    const wait = res.parameters?.retry_after ? res.parameters.retry_after * 1000 : Math.min(60, 2 ** (o.tries - 1)) * 60_000;
    await env.DB.prepare("UPDATE orders SET next_at = ? WHERE id = ?").bind(now + wait, o.id).run();
    if (res.error_code === 429) return;
  }
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx, now = Date.now()) {
    if (new URL(req.url).pathname !== "/api/order" || req.method !== "POST") return fail(404, "Не найдено");
    try { return await order(req, env, ctx, typeof now === "number" ? now : Date.now()) } catch {
      console.log('{"event":"order_failed"}');
      return fail(500, "Заявка не сохранилась. Повторите или позвоните: " + shop.phone);
    }
  },
  async scheduled(_event: unknown, env: Env) {
    await flush(env);
    await env.DB.prepare("DELETE FROM orders WHERE created < ?").bind(Date.now() - KEEP_DAYS * 864e5).run();
  },
};
