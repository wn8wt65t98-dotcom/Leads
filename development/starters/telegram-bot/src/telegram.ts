import { GrammyError, HttpError, type Api, type Transformer } from "grammy";
import { config } from "./config.ts";
import type { Booking, Store } from "./store.ts";
import { clock, dayText } from "./time.ts";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const money = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0₸";

/** В журнал идут только вид ошибки и код: payload и описание могут содержать телефон клиента. */
export function log(event: string, e?: unknown, extra: Record<string, unknown> = {}) {
  const err = e instanceof GrammyError ? { method: e.method, code: e.error_code } : e instanceof HttpError ? { error: "network" } : e instanceof Error ? { error: e.name } : {};
  console.log(JSON.stringify({ event, ...extra, ...err }));
}
/** Ошибка, которую повтор не исправит: неверный запрос или человек закрыл чат с ботом. */
export const permanent = (e: unknown) => e instanceof GrammyError && (e.error_code === 400 || e.error_code === 403);

/** На ответ 429 ждёт ровно столько, сколько просит Telegram. Долгую паузу отдаёт наверх: там своя очередь. */
export const waitOn429 = (sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), maxSeconds = 20): Transformer =>
  async (prev, method, payload, signal) => {
    for (let i = 0; ; i++) {
      const res = await prev(method, payload, signal);
      const wait = !res.ok && res.error_code === 429 ? res.parameters?.retry_after : undefined;
      if (wait === undefined || wait > maxSeconds || i === 2) return res;
      await sleep(wait * 1000);
    }
  };

export const bookingText = (b: Pick<Booking, "service" | "price" | "day" | "start" | "name" | "phone">) =>
  `Услуга: ${esc(b.service)}, ${money(b.price)}\nКогда: ${dayText(b.day)}, ${clock(b.start)}\nИмя: ${esc(b.name)}\nТелефон: ${esc(b.phone)}`;

/** Отправляет накопленные уведомления. Не вышло: запись остаётся в базе, следующая попытка по расписанию. */
export async function flushOutbox(api: Api, store: Store, ownerChat: number) {
  for (let i = 0; i < 20; i++) {
    const n = await store.takeNotice();
    if (!n) return;
    const b = await store.booking(n.booking_id);
    if (!b) { await store.noticeSent(n.booking_id, n.kind); continue }
    try {
      if (n.kind === "by_owner") await api.sendMessage(b.user_id, `Запись отменена: ${esc(b.service)}, ${dayText(b.day)}, ${clock(b.start)}.\nЧтобы выбрать другое время, нажмите «Записаться» или позвоните: ${esc(config.phone)}`, { parse_mode: "HTML" });
      else await api.sendMessage(ownerChat, `<b>${n.kind === "unwarned" ? "Клиент не предупреждён об отмене, позвоните ему" : n.kind === "by_client" ? "Клиент отменил запись" : b.status === "active" ? "Новая запись" : "Новая запись (уже отменена)"}</b>\n${bookingText(b)}\n<a href="tg://user?id=${b.user_id}">Написать в Telegram</a>`, {
        parse_mode: "HTML",
        reply_markup: n.kind === "new" && b.status === "active" ? { inline_keyboard: [[{ text: "Отменить запись", callback_data: `x:${b.id}` }]] } : undefined,
      });
      await store.noticeSent(n.booking_id, n.kind);
    } catch (e) {
      log("notice_failed", e, { kind: n.kind, tries: n.tries });
      if (n.kind === "by_owner" && permanent(e)) { await store.noticeUnwarned(n.booking_id); continue }
      const after = e instanceof GrammyError ? e.parameters.retry_after : undefined;
      await store.noticeLater(n.booking_id, n.kind, after ? after * 1000 : Math.min(60, 2 ** (n.tries - 1)) * 60_000);
    }
  }
}
