import assert from "node:assert/strict";
import { test } from "node:test";
import worker, { handleWebhook, type App } from "../src/worker.ts";
import { cleanName, cleanPhone, createBot } from "../src/bot.ts";
import { openDb } from "../src/sqlite.ts";
import { createStore } from "../src/store.ts";
import { config } from "../src/config.ts";
import { flushOutbox } from "../src/telegram.ts";

const OWNER = 999, SECRET = "s".repeat(32), PHONE = "+77001234567", DAY = "2027-01-04";
const logs: string[] = [];
console.log = (s: string) => void logs.push(s);

interface Call { method: string; p: any }
function setup() {
  let now = Date.parse(DAY + "T04:00:00Z"), updateId = 0;       // понедельник, 09:00 по Алматы
  const calls: Call[] = [], fails: { method: string; code: number; retry?: number; chat?: number }[] = [], waits: number[] = [];
  const fakeFetch = (async (url: string, init: { body: string }) => {
    const method = String(url).split("/").pop()!, p = JSON.parse(init.body || "{}");
    const i = fails.findIndex(f => f.method === method && (!f.chat || f.chat === p.chat_id));
    if (i >= 0) {
      const [f] = fails.splice(i, 1);
      return Response.json({ ok: false, error_code: f!.code, description: "сбой " + PHONE, parameters: f!.retry ? { retry_after: f!.retry } : {} });
    }
    calls.push({ method, p });
    return Response.json({ ok: true, result: method === "answerCallbackQuery" ? true : { message_id: calls.length, date: 0, chat: { id: p.chat_id, type: "private" } } });
  }) as unknown as typeof fetch;
  const store = createStore(openDb(), () => now);
  const bot = createBot({ token: "1:test", ownerChat: OWNER, store, fetch: fakeFetch, sleep: async ms => void waits.push(ms),
    botInfo: { id: 1, is_bot: true, first_name: "b", username: "test_bot" } as any });
  const app: App = { bot, store, ownerChat: OWNER, secret: SECRET };

  const post = async (update: unknown, secret = SECRET) => {
    const later: Promise<unknown>[] = [];
    const res = await handleWebhook(new Request("http://x/webhook", { method: "POST", headers: { "X-Telegram-Bot-Api-Secret-Token": secret }, body: JSON.stringify(update) }), app, { waitUntil: p => later.push(p) });
    await Promise.all(later);
    return res.status;
  };
  const user = (id: number) => ({ id, is_bot: false, first_name: "u" });
  const msg = (uid: number, text: string) => ({ update_id: ++updateId, message: { message_id: updateId, date: 0, chat: { id: uid, type: "private" }, from: user(uid), text,
    entities: text.startsWith("/") ? [{ type: "bot_command", offset: 0, length: text.length }] : undefined } });
  const press = (uid: number, data: string) => ({ update_id: ++updateId, callback_query: { id: "c" + updateId, chat_instance: "i", from: user(uid), data,
    message: { message_id: 1, date: 1, chat: { id: uid, type: "private" }, text: "x" } } });
  const sent = (chat: number) => calls.filter(c => c.p.chat_id === chat && c.p.text).map(c => c.p.text as string);
  const button = (prefix: string) => {
    for (const c of [...calls].reverse()) for (const b of (c.p.reply_markup?.inline_keyboard ?? []).flat()) if (b.callback_data?.startsWith(prefix)) return b.callback_data as string;
    throw new Error("нет кнопки " + prefix);
  };
  /** Доходит до кнопки «Подтвердить» и возвращает нажатие на неё. */
  async function dialog(uid: number, name = "Айгуль", start = 600) {
    await post(msg(uid, "Записаться"));
    const sid = button("s:").split(":")[1];
    for (const d of [`s:${sid}:cut`, `d:${sid}:${DAY}`, `t:${sid}:${start}`]) await post(press(uid, d));
    await post(msg(uid, name));
    await post(msg(uid, "8 700 123-45-67"));
    return `b:${sid}`;
  }
  return { calls, fails, waits, store, bot, post, msg, press, sent, button, dialog, sid: () => button("s:").split(":")[1], skip: (ms: number) => void (now += ms) };
}
const count = async (t: ReturnType<typeof setup>, uid: number) => (await t.store.upcoming(uid)).length;

test("вебхук без верного секрета отклоняется", async () => {
  const t = setup();
  for (const s of ["", "wrong", SECRET + "x"]) assert.equal(await t.post(t.msg(5, "/start"), s), 401);
  assert.equal(t.calls.length, 0);
});

test("без токена в окружении обработчик не работает", async () => {
  const res = await worker.fetch(new Request("http://x/webhook", { method: "POST" }), {} as any, { waitUntil() {} });
  assert.equal(res.status, 500);
});

test("запись: одна запись, владельцу уведомление, текст клиента экранирован", async () => {
  const t = setup(), confirm = await t.dialog(5, "Ая <b>&");
  assert.equal(await t.post(t.press(5, confirm)), 200);
  assert.equal(await count(t, 5), 1);
  assert.equal((await t.store.upcoming(5))[0]!.phone, PHONE);
  assert.equal(t.sent(OWNER).length, 1);
  assert.match(t.sent(OWNER)[0]!, /Ая &lt;b&gt;&amp;/);
});

test("повтор того же update не выполняется дважды", async () => {
  const t = setup(), update = t.press(5, await t.dialog(5));
  await t.post(update);
  const before = t.calls.length;
  assert.equal(await t.post(update), 200);
  assert.equal(t.calls.length, before);
});

test("двойное нажатие и повтор через минуту не создают вторую запись", async () => {
  const t = setup(), confirm = await t.dialog(5);
  await Promise.all([t.post(t.press(5, confirm)), t.post(t.press(5, confirm))]);
  t.skip(61_000);
  await t.post(t.press(5, confirm));
  assert.equal(await count(t, 5), 1);
  assert.equal(t.sent(OWNER).length, 1);
});

test("занятое время: второму клиенту предлагают другое", async () => {
  const t = setup(), a = await t.dialog(5), b = await t.dialog(6);
  await t.post(t.press(5, a));
  await t.post(t.press(6, b));
  assert.equal(await count(t, 6), 0);
  assert.ok(t.sent(6).some(s => s.includes("уже занято")));
});

test("«Отмена» не создаёт запись, старая кнопка не действует", async () => {
  const t = setup(), confirm = await t.dialog(5);
  await t.post(t.msg(5, "Отмена"));
  await t.post(t.press(5, confirm));
  assert.equal(await count(t, 5), 0);
  assert.ok(t.sent(5).at(-1)!.includes("уже не действует"));
});

test("на каждый callback есть ответ, в том числе на неизвестный", async () => {
  const t = setup();
  for (const d of ["???", "b:0000000000000000"]) await t.post(t.press(5, d));
  assert.equal(t.calls.filter(c => c.method === "answerCallbackQuery").length, 2);
});

test("чужую запись отменить нельзя, владелец может и клиент об этом узнаёт", async () => {
  const t = setup();
  await t.post(t.press(5, await t.dialog(5)));
  const id = (await t.store.upcoming(5))[0]!.id;
  await t.post(t.press(6, "y:" + id));
  assert.equal(await count(t, 5), 1);
  await t.post(t.press(OWNER, "y:" + id));
  assert.equal(await count(t, 5), 0);
  assert.ok(t.sent(5).some(s => s.startsWith("Запись отменена")));
});

test("кнопка подтверждения чужой записи не показывает чужие данные", async () => {
  const { t, id } = await booked();
  const before = t.sent(6).length;
  await t.post(t.press(6, "b:" + id));
  const seen = JSON.stringify(t.sent(6).slice(before));
  assert.ok(!seen.includes("Вы записаны") && !seen.includes(PHONE), seen);
});

test("429: ждём retry_after и повторяем", async () => {
  const t = setup();
  t.fails.push({ method: "sendMessage", code: 429, retry: 3 });
  assert.equal(await t.post(t.msg(5, "/start")), 200);
  assert.deepEqual(t.waits, [3000]);
  assert.equal(t.sent(5).length, 1);
});

test("Telegram не принял уведомление: заявка в базе, уйдёт позже", async () => {
  const t = setup(), confirm = await t.dialog(5);
  t.fails.push({ method: "sendMessage", code: 500, chat: OWNER });
  await t.post(t.press(5, confirm));
  assert.equal(await count(t, 5), 1);
  assert.equal(t.sent(OWNER).length, 0);
  t.skip(61_000);
  await flushOutbox(t.bot.api, t.store, OWNER);
  await flushOutbox(t.bot.api, t.store, OWNER);
  assert.equal(t.sent(OWNER).length, 1);
});

test("сбой ответа клиенту: 500, повтор от Telegram не создаёт вторую запись", async () => {
  const t = setup(), update = t.press(5, await t.dialog(5));
  t.fails.push({ method: "editMessageText", code: 500 });
  assert.equal(await t.post(update), 500);
  assert.equal(await t.post(update), 200);
  assert.equal(await count(t, 5), 1);
  assert.equal(t.sent(OWNER).length, 1);
});

test("проверка имени и телефона, в журнале нет телефонов", () => {
  assert.equal(cleanName("я".repeat(61)), null);
  assert.equal(cleanName("  "), null);
  assert.equal(cleanPhone("позвоните 87001234567"), null);
  assert.equal(cleanPhone("123"), null);
  assert.equal(cleanPhone("8 (700) 123-45-67"), PHONE);
  assert.ok(logs.length > 0);
  assert.ok(!logs.join().includes("7001234567"));
});

test("два мастера: записи подряд занимают одно место, третья одновременная не проходит", async () => {
  const was = config.capacity; (config as { capacity: number }).capacity = 2;
  try {
    const store = createStore(openDb(), () => Date.parse(DAY + "T04:00:00Z"));
    const book = (n: number, start: number, finish: number) => store.book({ id: "b" + n, user_id: n, service: "s", price: 1, day: DAY, start, finish, name: "Имя", phone: PHONE });
    const ok = (r: unknown) => typeof r === "object";
    assert.ok(ok(await book(1, 600, 660))); assert.ok(ok(await book(2, 660, 720)));
    assert.deepEqual(await store.free(DAY, [600], 120), [600]);
    assert.ok(ok(await book(3, 600, 720)));
    assert.equal(await book(4, 630, 690), "busy"); assert.deepEqual(await store.free(DAY, [630, 720], 60), [720]);
  } finally { (config as { capacity: number }).capacity = was; }
});
test("номер с плюсом и без одной цифры не становится чужим", () => assert.equal(cleanPhone("+7 700 123 45 6"), null));

/** Клиент 5 с одной записью на понедельник 10:00. */
async function booked() {
  const t = setup();
  await t.post(t.press(5, await t.dialog(5)));
  return { t, id: (await t.store.upcoming(5))[0]!.id };
}
const cancelled = (t: ReturnType<typeof setup>) => t.sent(OWNER).filter(s => s.includes("Клиент отменил запись"));

test("/cancel: кнопка, подтверждение, одно уведомление, время свободно", async () => {
  const { t, id } = await booked();
  assert.deepEqual(await t.store.free(DAY, [600], 60), []);
  await t.post(t.msg(5, "/cancel"));
  assert.equal(t.button("x:"), "x:" + id);
  await t.post(t.press(5, "x:" + id));
  assert.equal(await count(t, 5), 1);                       // без подтверждения запись на месте
  await t.post(t.press(5, t.button("y:")));
  assert.equal(await count(t, 5), 0);
  assert.equal(cancelled(t).length, 1);
  assert.deepEqual(await t.store.free(DAY, [600], 60), [600]);
});

test("/cancel: двойное нажатие и повтор через минуту дают одно уведомление", async () => {
  const { t, id } = await booked(), update = t.press(5, "y:" + id);
  await Promise.all([t.post(update), t.post(t.press(5, "y:" + id))]);
  t.skip(61_000);
  await t.post(update);
  await t.post(t.press(5, "y:" + id));
  await t.post(t.press(OWNER, "y:" + id));
  await flushOutbox(t.bot.api, t.store, OWNER);
  assert.equal(cancelled(t).length, 1);
  assert.ok(!t.sent(5).some(s => s.includes("Чтобы выбрать другое время")));
});

test("/cancel без записей и чужая запись", async () => {
  const { t, id } = await booked();
  await t.post(t.msg(6, "/cancel"));
  assert.equal(t.sent(6).at(-1), "Предстоящих записей нет.");
  for (const d of ["x:" + id, "y:" + id]) await t.post(t.press(6, d));
  assert.equal(await count(t, 5), 1);
  assert.equal(cancelled(t).length, 0);
});

test("прошедшую запись не отменить ни клиенту, ни владельцу", async () => {
  const { t, id } = await booked();
  t.skip(3600e3);                                           // 10:00, время записи наступило
  for (const uid of [5, OWNER]) for (const a of ["x:", "y:"]) await t.post(t.press(uid, a + id));
  await t.store.cancel(id, "client");                       // и в обход проверки в боте
  assert.equal((await t.store.booking(id))!.status, "active");
  assert.equal(cancelled(t).length, 0);
  assert.ok(t.sent(5).at(-1)!.includes("отменить её нельзя"));
  await t.post(t.msg(5, "/cancel"));
  assert.equal(t.sent(5).at(-1), "Предстоящих записей нет.");
});

test("/cancel во время оформления сбрасывает только оформление", async () => {
  const { t } = await booked();
  const confirm = await t.dialog(5, "Айгуль", 720);
  await t.post(t.msg(5, "/cancel"));
  assert.match(t.sent(5).at(-1)!, /запись не создана.*\/cancel ещё раз/);
  await t.post(t.press(5, confirm));
  assert.equal(await count(t, 5), 1);
  await t.post(t.msg(5, "/cancel"));
  assert.ok(t.sent(5).at(-1)!.includes("Вы записаны"));
});

test("Telegram не принял уведомления: после отмены не приходит «Новая запись» с кнопкой", async () => {
  const t = setup(), confirm = await t.dialog(5);
  t.fails.push({ method: "sendMessage", code: 500, chat: OWNER });
  await t.post(t.press(5, confirm));
  const id = (await t.store.upcoming(5))[0]!.id;
  t.fails.push({ method: "sendMessage", code: 500, chat: OWNER });
  await t.post(t.press(5, "y:" + id));
  t.skip(61_000);
  await flushOutbox(t.bot.api, t.store, OWNER);
  assert.equal(cancelled(t).length, 1);
  assert.ok(t.sent(OWNER).some(s => s.includes("уже отменена")));
  assert.ok(!t.calls.some(c => c.p.chat_id === OWNER && c.p.reply_markup));
});

test("сбой ответа при отмене: повтор от Telegram, одно уведомление", async () => {
  const { t, id } = await booked(), update = t.press(5, "y:" + id);
  t.fails.push({ method: "editMessageText", code: 500 });
  assert.equal(await t.post(update), 500);
  assert.equal(await t.post(update), 200);
  assert.equal(await count(t, 5), 0);
  assert.equal(cancelled(t).length, 1);
});

test("клиент заблокировал бота: владельцу один раз «позвоните», сбой отправки не теряет", async () => {
  const { t, id } = await booked();
  t.fails.push({ method: "sendMessage", code: 403, chat: 5 }, { method: "sendMessage", code: 500, chat: OWNER });
  await t.post(t.press(OWNER, "y:" + id));
  const warned = () => t.sent(OWNER).filter(s => s.includes("не предупреждён"));
  assert.equal(warned().length, 0);                         // первая отправка владельцу сорвалась
  t.skip(61_000);
  await flushOutbox(t.bot.api, t.store, OWNER);
  await t.post(t.press(OWNER, "y:" + id));
  t.skip(3600e3);
  await flushOutbox(t.bot.api, t.store, OWNER);
  assert.equal(warned().length, 1);
  for (const part of ["Айгуль", PHONE, "10:00"]) assert.ok(warned()[0]!.includes(part), part);
});

test("лимит не считает прошедшие за сегодня записи", async () => {
  let now = Date.parse(DAY + "T04:00:00Z");                  // 09:00
  const store = createStore(openDb(), () => now);
  const book = (n: number, start: number) => store.book({ id: "b" + n, user_id: 5, service: "s", price: 1, day: DAY, start, finish: start + 30, name: "Имя", phone: PHONE });
  for (let i = 0; i < config.maxActive; i++) await book(i, 600 + i * 30);
  now += 4 * 3600e3;                                         // 13:00, эти записи прошли
  for (let i = 0; i < config.maxActive; i++) assert.equal(typeof await book(10 + i, 840 + i * 30), "object");
  assert.equal(await book(20, 1020), "limit");
});

test("запись началась между проверкой и отменой: бот не говорит «отменена»", async () => {
  const { t, id } = await booked(), cancel = t.store.cancel.bind(t.store);
  t.store.cancel = (...a) => { t.skip(3600e3); return cancel(...a) };
  await t.post(t.press(5, "y:" + id));
  assert.equal((await t.store.booking(id))!.status, "active");
  assert.ok(t.sent(5).at(-1)!.includes("отменить её нельзя"));
});
