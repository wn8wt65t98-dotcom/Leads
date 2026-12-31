/* Вход для Cloudflare Workers.
     POST /webhook   сообщения от Telegram, только с верным секретом
     cron            раз в 5 минут: неотправленные уведомления и удаление старых данных */
import { BotError, type Bot } from "grammy";
import type { Update } from "grammy/types";
import { createBot } from "./bot.ts";
import { config } from "./config.ts";
import { createStore, type Db, type Store } from "./store.ts";
import { flushOutbox, log, permanent } from "./telegram.ts";

export interface Env { DB: Db; BOT_TOKEN: string; WEBHOOK_SECRET: string; OWNER_CHAT_ID: string; API_ROOT?: string }
export interface App { bot: Bot; store: Store; ownerChat: number; secret: string }
interface Ctx { waitUntil(p: Promise<unknown>): void }

const MAX_TRIES = 5;

/** Сравнение за постоянное время: сравниваем хеши одинаковой длины. */
async function sameSecret(a: string, b: string) {
  const [x, y] = await Promise.all([a, b].map(async s => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))));
  return x!.reduce((diff, v, i) => diff | (v ^ y![i]!), 0) === 0;
}

export async function handleWebhook(req: Request, app: App, ctx: Ctx): Promise<Response> {
  const { bot, store } = app, reply = (status: number) => new Response(null, { status });
  if (!app.secret || !(await sameSecret(req.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "", app.secret))) return reply(401);
  const update = await req.json().catch(() => null) as Update | null;
  if (!Number.isSafeInteger(update?.update_id)) return reply(400);
  const u = update!, id = u.update_id, from = u.callback_query?.from.id ?? u.message?.from?.id ?? 0;

  const tries = await store.claim(id, from);
  if (tries === "done") return reply(200);
  if (tries === "busy") return reply(503);           // ещё обрабатывается: пусть Telegram спросит позже
  try {
    if (from && await store.tooOften(from)) {
      if (u.callback_query) await bot.api.answerCallbackQuery(u.callback_query.id, { text: "Слишком часто. Подождите минуту." }).catch(() => {});
      log("too_often", null, { update: id });
    } else {
      await bot.init();
      await bot.handleUpdate(u);
    }
  } catch (e) {
    const err = e instanceof BotError ? e.error : e;
    log("update_failed", err, { update: id, tries });
    if (!permanent(err) && tries < MAX_TRIES) {       // временный сбой: Telegram пришлёт это же сообщение ещё раз
      await store.release(id);
      return reply(500);
    }
    if (tries >= MAX_TRIES && from) await bot.api.sendMessage(from, `Не получилось обработать сообщение. Попробуйте позже или позвоните: ${config.phone}`).catch(() => {});
  } finally {
    if (u.callback_query) ctx.waitUntil(flushOutbox(bot.api, store, app.ownerChat).catch(e => log("outbox_failed", e)));
  }
  await store.finish(id);
  return reply(200);
}

let cached: App | undefined;                          // один экземпляр на процесс: getMe не вызывается каждый раз
function appFor(env: Env): App {
  const ownerChat = Number(env.OWNER_CHAT_ID);
  if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET || !Number.isSafeInteger(ownerChat) || !ownerChat) throw new Error("Не заданы BOT_TOKEN, WEBHOOK_SECRET или OWNER_CHAT_ID");
  const store = createStore(env.DB);
  return cached ??= { store, ownerChat, secret: env.WEBHOOK_SECRET, bot: createBot({ token: env.BOT_TOKEN, ownerChat, store, apiRoot: env.API_ROOT }) };
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx) {
    if (new URL(req.url).pathname !== "/webhook" || req.method !== "POST") return new Response("ok");
    try { return await handleWebhook(req, appFor(env), ctx) } catch (e) {
      log("webhook_failed", e);
      return new Response(null, { status: 500 });
    }
  },
  async scheduled(_event: unknown, env: Env) {
    const { bot, store, ownerChat } = appFor(env);
    await flushOutbox(bot.api, store, ownerChat);
    await store.cleanup();
  },
};
