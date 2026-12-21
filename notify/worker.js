/* Уведомления о демо-сайтах в Telegram.
   Хранит в KV: cfg {token, chat, key} и последние события (events).
   Маршруты:
     POST /setup   {token, key}             — подключить бота (из приложения)
     POST /e       {d, s, t, ...}           — событие с демо-сайта: open | left | form | expired
     GET  /events?k=KEY&since=TS            — события для приложения
     POST /sync    {k, at, data}            — сохранить данные приложения (облачная копия)
     GET  /sync?k=KEY[&head=1]              — получить копию (или только время сохранения)
   По расписанию (cron) — утренняя сводка в Telegram по сохранённой копии.
   Тело запросов — JSON в text/plain, чтобы браузер не делал предварительный запрос. */

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const out = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
const enc = s => new TextEncoder().encode(s);
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const today = () => Math.floor(Date.now() / 864e5);

function dec(s) {
  try { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const t = atob(s);
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(t, c => c.charCodeAt(0)))); } catch { return null }
}
async function sign(key, d) {
  const k = await crypto.subtle.importKey("raw", enc(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc(d))).slice(0, 22);
}
async function tg(token, method, body) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return await r.json();
  } catch (e) { return { ok: false, description: String(e) } }
}
const mins = s => { s = Math.max(0, Math.round(s)); return s < 60 ? `${s} с` : `${Math.floor(s / 60)} мин ${s % 60} с` };
const clip = (s, n = 120) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

async function body(req) { try { return JSON.parse(await req.text()) } catch { return {} } }
async function limited(env, key, ttl) {           // true — если такое событие уже было недавно
  if (await env.KV.get("rl:" + key)) return true;
  await env.KV.put("rl:" + key, "1", { expirationTtl: Math.max(60, ttl) });
  return false;
}
async function remember(env, ev) {
  const list = (await env.KV.get("events", "json")) || [];
  list.unshift(ev); await env.KV.put("events", JSON.stringify(list.slice(0, 300)));
}

const DAY = 864e5;
const fmtT = v => Math.round(v || 0).toLocaleString("ru-RU") + " ₸";
const MON = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const fmtD = t => { const d = new Date(t + 5 * 3600e3); return d.getUTCDate() + " " + MON[d.getUTCMonth()] };   // Алматы, UTC+5
const names = (list, n = 3) => list.slice(0, n).map(l => "«" + clip(l.name, 40) + "»").join(", ") + (list.length > n ? ` и ещё ${list.length - n}` : "");
async function digest(env) {
  const cfg = await env.KV.get("cfg", "json"); if (!cfg) return null;
  const saved = await env.KV.get("data", "json"); if (!saved) return null;
  let D; try { D = JSON.parse(saved.data) } catch { return null }
  const L = Array.isArray(D.leads) ? D.leads : [], S = D.settings || {}, now = Date.now();
  if (!L.length) return null;
  const goal = +S.goal || 15;
  const answered = L.filter(l => l.status === "ответили");
  const due = L.filter(l => l.status === "написал" && l.wroteAt && now - l.wroteAt >= 3 * DAY && !l.followedAt);
  const accept = L.filter(l => l.acceptAt && now - l.acceptAt < 3 * DAY && !["в работе", "оплачено", "отказ"].includes(l.status));
  const soon = L.filter(l => l.deal && l.deal.due && l.status === "в работе" && new Date(l.deal.due + "T23:59:00+05:00").getTime() - now < 3 * DAY)
    .sort((a, b) => a.deal.due.localeCompare(b.deal.due));
  const fresh = L.filter(l => l.status === "не связывались").length;
  const ev = ((await env.KV.get("events", "json")) || []).filter(e => now - e.at < DAY && (e.t === "open" || e.t === "form" || e.t === "accept"));
  const seen = [...new Map(ev.map(e => [e.n + (e.q ? " (расчёт)" : e.t === "form" ? " (заявка)" : ""), 1])).keys()];
  const paid = l => ((l.deal && l.deal.pay) || []).reduce((s, p) => s + p.a, 0);
  const m0 = (() => { const d = new Date(now + 5 * 3600e3); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 5 * 3600e3 })();
  let earned = 0; for (const l of L) for (const p of (l.deal && l.deal.pay) || []) if (p.at >= m0) earned += p.a;
  const expect = L.filter(l => l.deal && l.status !== "отказ").reduce((s, l) => s + Math.max(0, l.deal.sum - paid(l)), 0);
  const lines = ["Доброе утро. План на сегодня:"];
  if (accept.length) lines.push(`• Позвонить — готовы обсудить расчёт: ${names(accept)}`);
  for (const l of soon) { const late = new Date(l.deal.due + "T23:59:00+05:00").getTime() < now; lines.push(`• Сдать «${clip(l.name, 40)}» — ${late ? "срок прошёл " : "до "}${fmtD(new Date(l.deal.due + "T12:00:00+05:00").getTime())}`) }
  const eod = (() => { const d = new Date(now + 5 * 3600e3); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59) - 5 * 3600e3 })();
  const callback = L.filter(l => l.callBackAt && l.callBackAt <= eod && !["отказ", "в работе", "оплачено"].includes(l.status));
  if (callback.length) lines.push(`• Перезвонить: ${names(callback)}`);
  if (answered.length) lines.push(`• Ответить: ${names(answered)}`);
  if (due.length) lines.push(`• Напомнить о себе: ${due.length} ${due.length % 10 === 1 && due.length % 100 !== 11 ? "компании" : "компаниям"}`);
  if (fresh) lines.push(`• Написать новым: ${Math.min(goal, fresh)} из ${fresh} в списке`);
  if (seen.length) lines.push("", `За сутки смотрели: ${seen.slice(0, 5).map(s => clip(s, 50)).join(", ")}${seen.length > 5 ? ` и ещё ${seen.length - 5}` : ""}`);
  if (earned || expect) lines.push("", `За месяц получено ${fmtT(earned)}${expect ? `, ещё ожидается ${fmtT(expect)}` : ""}`);
  if (lines.length === 1) return null;
  return { cfg, text: lines.join("\n") };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

    if (url.pathname === "/setup" && req.method === "POST") {
      const b = await body(req);
      if (!b.token || !b.key || String(b.key).length < 20) return out({ ok: false, error: "Нет токена или ключа" }, 400);
      const cur = await env.KV.get("cfg", "json");
      if (cur && cur.key !== b.key && cur.token !== b.token) return out({ ok: false, error: "Уведомления уже подключены к другому боту. Вставь тот же токен, чтобы переподключить" }, 403);
      const me = await tg(b.token, "getMe", {});
      if (!me.ok) return out({ ok: false, error: "Токен не подходит — скопируй его из @BotFather ещё раз" }, 400);
      const up = await tg(b.token, "getUpdates", { limit: 100 });
      const msgs = (up.result || []).map(u => u.message || u.edited_message).filter(m => m && m.chat && m.chat.type === "private");
      const chat = msgs.length ? msgs[msgs.length - 1].chat.id : cur && cur.token === b.token ? cur.chat : null;
      if (!chat) return out({ ok: false, error: `Открой бота @${me.result.username} в Telegram, нажми Start и попробуй ещё раз` }, 400);
      const hi = await tg(b.token, "sendMessage", { chat_id: chat, text: "Уведомления подключены.\nСюда будут приходить сообщения, когда компания откроет демо-сайт или оставит в нём заявку." });
      if (!hi.ok) return out({ ok: false, error: "Бот не может написать тебе — нажми Start в боте" }, 400);
      await env.KV.put("cfg", JSON.stringify({ token: b.token, chat, key: b.key }));
      return out({ ok: true, bot: me.result.username });
    }

    if (url.pathname === "/events" && req.method === "GET") {
      const cfg = await env.KV.get("cfg", "json");
      if (!cfg || url.searchParams.get("k") !== cfg.key) return out({ ok: false }, 403);
      const since = +url.searchParams.get("since") || 0;
      const list = ((await env.KV.get("events", "json")) || []).filter(e => e.at > since);
      return out({ ok: true, events: list });
    }


    if (url.pathname === "/sync") {
      const cfg = await env.KV.get("cfg", "json");
      if (req.method === "POST") {
        const raw = await req.text(); if (raw.length > 20e6) return out({ ok: false, error: "too big" }, 413);
        let b; try { b = JSON.parse(raw) } catch { return out({ ok: false }, 400) }
        if (!cfg || b.k !== cfg.key || typeof b.data !== "string") return out({ ok: false }, 403);
        const at = +b.at || Date.now();
        await env.KV.put("data", JSON.stringify({ at, data: b.data }));
        return out({ ok: true, at });
      }
      if (req.method === "GET") {
        if (!cfg || url.searchParams.get("k") !== cfg.key) return out({ ok: false }, 403);
        const saved = await env.KV.get("data", "json");
        if (!saved) return out({ ok: true, at: 0 });
        return out(url.searchParams.get("head") ? { ok: true, at: saved.at } : { ok: true, at: saved.at, data: saved.data });
      }
    }
    if (url.pathname === "/digest" && req.method === "POST") {      // проверить сводку вручную из приложения
      const cfg = await env.KV.get("cfg", "json"); const b = await body(req);
      if (!cfg || b.k !== cfg.key) return out({ ok: false }, 403);
      if (await limited(env, "digest-test", 60)) return out({ ok: false, error: "Не чаще раза в минуту" }, 429);
      const d = await digest(env); if (!d) return out({ ok: false, error: "Нечего присылать — сначала сохрани данные в облако" });
      await tg(d.cfg.token, "sendMessage", { chat_id: d.cfg.chat, text: d.text }); return out({ ok: true });
    }
    if (url.pathname === "/e" && req.method === "POST") {
      const cfg = await env.KV.get("cfg", "json");
      if (!cfg) return out({ ok: false, error: "not configured" }, 503);
      const b = await body(req);
      if (typeof b.d !== "string" || typeof b.s !== "string" || b.d.length > 3000) return out({ ok: false }, 400);
      if (await sign(cfg.key, b.d) !== b.s) return out({ ok: false }, 403);
      const D = dec(b.d) || {};
      const name = clip(D.n, 80) || "компания", sent = D.e ? Math.max(0, today() - (D.e - 14)) : null;
      const sentTxt = sent === null ? "" : sent === 0 ? "Ссылку отправил сегодня." : `Ссылку отправил ${sent} дн. назад.`;
      const t = b.t, kind = Array.isArray(D.q) ? "расчёт цены" : "демо";

      if (t === "open" || t === "expired") {
        if (await limited(env, b.s + ":" + t, 1800)) return out({ ok: true, skipped: true });
        const text = t === "expired"
          ? `Открыли устаревшую ссылку на ${kind} «${name}».\nСрок показа закончился — пришли им новую ссылку из приложения.`
          : `Открыли ${kind} «${name}».\n${sentTxt}`.trim();
        const r = await tg(cfg.token, "sendMessage", { chat_id: cfg.chat, text });
        await remember(env, { at: Date.now(), l: D.l || "", n: name, t, q: kind !== "демо" ? 1 : 0 });
        return out({ ok: true, mid: r.ok ? r.result.message_id : null });
      }
      if (t === "left") {
        const mid = +b.mid; if (!mid) return out({ ok: false }, 400);
        if (await limited(env, b.s + ":left:" + mid, 3600)) return out({ ok: true, skipped: true });
        const parts = [`Смотрели ${mins(+b.secs || 0)}`];
        if (b.scroll >= 80) parts.push("долистали до конца"); else if (b.scroll >= 40) parts.push("долистали до середины");
        if (b.calc) parts.push(kind === "демо" ? "пользовались калькулятором" : "меняли пункты расчёта");
        if (b.formTouched) parts.push("начали заполнять форму");
        await tg(cfg.token, "editMessageText", { chat_id: cfg.chat, message_id: mid, text: `Открыли ${kind} «${name}».\n${sentTxt}\n${parts.join(", ")}.`.replace(/\n\n/, "\n") });
        await remember(env, { at: Date.now(), l: D.l || "", n: name, t: "left", secs: +b.secs || 0, q: kind !== "демо" ? 1 : 0 });
        return out({ ok: true });
      }
      if (t === "form") {
        if (await limited(env, b.s + ":form", 120)) return out({ ok: true, skipped: true });
        const f = b.f || {};
        const text = `Заявка из демо «${name}»\n${clip(f.what, 200)}\nКогда: ${clip(f.when, 60)}\nИмя: ${clip(f.name, 60)}\nТелефон: ${clip(f.phone, 30)}\n\nОни попробовали форму — хороший момент написать им.`;
        await tg(cfg.token, "sendMessage", { chat_id: cfg.chat, text });
        await remember(env, { at: Date.now(), l: D.l || "", n: name, t: "form" });
        return out({ ok: true });
      }
      if (t === "accept") {
        if (await limited(env, b.s + ":accept", 120)) return out({ ok: true, skipped: true });
        const f = b.f || {};
        await tg(cfg.token, "sendMessage", { chat_id: cfg.chat, text: `«${name}» нажали «Обсудить» в расчёте цены\nВыбрали: ${clip(f.what, 200)}\nСумма: ${clip(f.sum, 30)}\n\nНапиши им сейчас, пока не остыли.` });
        await remember(env, { at: Date.now(), l: D.l || "", n: name, t: "accept", sum: clip(f.sum, 30) });
        return out({ ok: true });
      }
      return out({ ok: false }, 400);
    }

    if (url.pathname === "/") return new Response("ok", { headers: CORS });
    return out({ ok: false }, 404);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => { const d = await digest(env); if (d) await tg(d.cfg.token, "sendMessage", { chat_id: d.cfg.chat, text: d.text }) })());
  }
};
