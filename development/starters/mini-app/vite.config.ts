import { mkdirSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { signature } from "./worker/auth.ts";
import worker from "./worker/index.ts";
import { openDb } from "./worker/sqlite.ts";

/* Только для npm run dev: /api без Cloudflare и без Telegram. Вход подставляется с выдуманным токеном,
   уведомление печатается в консоль. В сборку и на сервер это не попадает. */
const devApi = (): Plugin => ({
  name: "dev-api",
  apply: "serve",
  configureServer(server) {
    mkdirSync(".data", { recursive: true });
    const token = "0:dev";
    const env = { DB: openDb(".data/dev.sqlite"), BOT_TOKEN: token, OWNER_CHAT_ID: "1" };
    server.middlewares.use("/api/order", async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      const fields: [string, string][] = [["auth_date", String(Math.floor(Date.now() / 1000))], ["user", '{"id":1}']];
      const init = new URLSearchParams([...fields, ["hash", await signature(fields, token)]]);
      console.log("Заявка:", body);
      const out = await worker.fetch(new Request("http://dev/api/order", { method: req.method, headers: { Authorization: "tma " + init }, body: body || undefined }), env, { waitUntil() {} });
      res.writeHead(out.status, { "Content-Type": "application/json" }).end(await out.text());
    });
  },
});

export default defineConfig({ plugins: [react(), devApi()] });
