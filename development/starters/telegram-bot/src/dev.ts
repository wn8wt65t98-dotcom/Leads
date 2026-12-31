/* Локальный запуск длинным опросом: база в .data/dev.sqlite, Cloudflare не нужен. */
import { mkdirSync } from "node:fs";
import { createBot } from "./bot.ts";
import { openDb } from "./sqlite.ts";
import { createStore } from "./store.ts";
import { flushOutbox, log } from "./telegram.ts";

const { BOT_TOKEN: token = "", OWNER_CHAT_ID = "0", API_ROOT: apiRoot } = process.env;
if (!token) throw new Error("Впишите BOT_TOKEN в .env");
mkdirSync(".data", { recursive: true });
const store = createStore(openDb(".data/dev.sqlite")), ownerChat = Number(OWNER_CHAT_ID);
const bot = createBot({ token, ownerChat, store, apiRoot, timeoutSeconds: 60 });
bot.catch(e => log("update_failed", e.error, { update: e.ctx.update.update_id }));

if ((await bot.api.getWebhookInfo()).url) throw new Error("У этого бота включён вебхук: он рабочий. Для разработки заведите отдельного тестового бота.");
const timer = setInterval(() => flushOutbox(bot.api, store, ownerChat).catch(e => log("outbox_failed", e)), 2000);
for (const sig of ["SIGINT", "SIGTERM"] as const) process.once(sig, () => { clearInterval(timer); void bot.stop() });
await bot.start({ allowed_updates: ["message", "callback_query"], onStart: me => console.log(`Бот @${me.username} запущен, остановка: Ctrl+C`) });
