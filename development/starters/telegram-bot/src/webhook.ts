/* Подключает бота к адресу в Cloudflare: npm run webhook -- https://client-bot.ИМЯ.workers.dev */
import { Bot } from "grammy";

const { BOT_TOKEN = "", WEBHOOK_SECRET = "", API_ROOT: apiRoot } = process.env, url = process.argv[2] ?? "";
if (!BOT_TOKEN || !/^[\w-]{32,256}$/.test(WEBHOOK_SECRET)) throw new Error("В .env нужны BOT_TOKEN и WEBHOOK_SECRET (от 32 латинских букв и цифр)");
if (!/^https:\/\/[^/]+$/.test(url)) throw new Error("Укажите адрес: npm run webhook -- https://client-bot.ИМЯ.workers.dev");
const { api } = new Bot(BOT_TOKEN, { client: { apiRoot } });
await api.setWebhook(`${url}/webhook`, { secret_token: WEBHOOK_SECRET, allowed_updates: ["message", "callback_query"] });
await api.setMyCommands([
  { command: "book", description: "Записаться" }, { command: "my", description: "Мои записи" },
  { command: "cancel", description: "Отменить запись или оформление" }, { command: "id", description: "Номер чата" },
]);
const info = await api.getWebhookInfo();
console.log(`Подключено: ${info.url}, ждут обработки: ${info.pending_update_count}, последняя ошибка: ${info.last_error_message ?? "нет"}`);
