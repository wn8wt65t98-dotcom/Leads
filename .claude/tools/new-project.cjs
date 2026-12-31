#!/usr/bin/env node
/* Новый проект клиента из проверенной заготовки: node .claude/tools/new-project.cjs <вид> <папка>
   telegram-bot  бот на grammY и Cloudflare Workers       mini-app  каталог и заявка внутри Telegram
   fullstack     Next.js и Supabase, вход и база          bot-pro   Python, aiogram, PostgreSQL, Redis, Docker
   Папка нужна вне этого репозитория: он публичный. Чужие скрипты установки не запускаются, версии закреплены. */
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "../.."), LOCAL = path.join(ROOT, "development/starters");
const KINDS = {
  "telegram-bot": { local: 1, run: ["npm ci --ignore-scripts", "npm run check", "npm test"] },
  "mini-app": { local: 1, run: ["npm ci --ignore-scripts", "npm run check", "npm test", "npm run build"] },
  fullstack: { local: 1, repo: "vercel/next.js", sha: "79f98abfd939604c135813443611706605669e6c", sub: "examples/with-supabase", license: "license.md",
    drop: ["README.md", "components/tutorial", "components/hero.tsx", "components/deploy-button.tsx", "components/next-logo.tsx", "components/supabase-logo.tsx", "components/env-var-warning.tsx", "app/opengraph-image.png", "app/twitter-image.png"], run: ["npm ci --ignore-scripts", "npm run check", "npm test", "npm run build"] },
  "bot-pro": { repo: "andrew000/aiogram-template", sha: "f3f9e23d4ad9c6b2507681eac748c5aaa0198b77", license: "LICENSE", run: ["uv sync", "uv run pytest -m \"not integration\""] }
};
const die = t => { console.error("Ошибка: " + t); process.exit(1); };
const [kind, to] = process.argv.slice(2), k = Object.hasOwn(KINDS, kind || "") && KINDS[kind];
if (!k || !to) die("node .claude/tools/new-project.cjs " + Object.keys(KINDS).join("|") + " <папка>");
const dir = path.resolve(to);
if (dir === ROOT || dir.startsWith(ROOT + path.sep)) die("папка внутри публичного репозитория, выбери другую");
if (fs.existsSync(dir) && fs.readdirSync(dir).length) die("папка не пуста: " + dir);
const copy = (a, b) => fs.cpSync(a, b, { recursive: true, filter: f => !/(^|[\\/])(\.git|node_modules|dist|\.next|\.wrangler)([\\/]|$)/.test(path.relative(a, f)) });
fs.mkdirSync(dir, { recursive: true }); let from = "заготовка Leads";
if (k.repo) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "start-")), git = (...a) => execFileSync("git", ["-C", tmp, "-c", "core.hooksPath=/dev/null", ...a], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_LFS_SKIP_SMUDGE: "1" } }).toString();
  try {
    git("init", "-q"); git("remote", "add", "origin", `https://github.com/${k.repo}`); if (k.sub) git("sparse-checkout", "set", k.sub);
    git("fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", k.sha); git("checkout", "-q", "FETCH_HEAD");
    copy(path.join(tmp, k.sub || "."), dir); for (const f of k.drop || []) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
    fs.copyFileSync(path.join(tmp, k.license), path.join(dir, "LICENSE.template")); from = `https://github.com/${k.repo} ${k.sub || ""} коммит ${k.sha}, лицензия MIT в LICENSE.template`;
  } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); die("не удалось скачать " + k.repo + ": " + String(e.stderr || e.message).trim().split("\n").pop()); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
if (k.local) copy(path.join(LOCAL, kind), dir);
fs.writeFileSync(path.join(dir, "SOURCE.md"), `Собрано из: ${from}\n`);
console.log(`Готово: ${dir}\nИсточник: ${from}\nТеперь проверь, что основа рабочая:\n${k.run.map(x => "  " + x).join("\n")}`);
