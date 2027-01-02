#!/usr/bin/env node
/* Настоящие действия агента из записи Claude Code: что читал, менял, запускал, где ошибся.
   node .claude/tools/activity.cjs <agentId|файл.jsonl> [--project id] [--step id] [--since мс] [--out папка]
   Печатает документ для activity/<id>. Тексты команд, ответов и содержимое файлов не берёт: там могут быть ключи и телефоны. */
const fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.resolve(__dirname, "..", ".."), MAX = 400;
const KIND = { read: "Прочитал", edit: "Изменил", find: "Искал по файлам", test: "Запустил проверку", look: "Открыл страницу в браузере", run: "Запустил команду", git: "Посмотрел историю изменений", web: "Искал в интернете", skill: "Взял инструкцию", say: "Сдал отчёт", other: "Другое действие" };
const file = p => { const s = String(p || ""); if (!s) return ""; const r = path.relative(ROOT, s); return r.startsWith("..") || path.isAbsolute(r) ? path.basename(s) : r; };
/* имя файла показываем, только если файл виден git: рабочие выгрузки с клиентами в .gitignore */
let KNOWN = null;
const known = () => KNOWN || (KNOWN = new Set(require("child_process").execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }).split("\0")));
const own = p => !/(^|\/)\.(env|dev\.vars)|secret|credential|token|\.pem$|\.key$/i.test(p) && known().has(p);
function bash(c) {
  c = String(c || "");
  /* снимок разделов страницы тоже проверка, но другая: сначала смотрим на инструмент */
  if (/\.test\.cjs|shtab\/test\.cjs|widths\.cjs|\bcheck\.js\b|hq\.test|npm (run )?test/.test(c)) return "test";
  if (/site-check\.cjs|chromium|playwright/.test(c)) return "look";
  if (/^\s*(cd [^;&|]+(&&|;)\s*)?git\b/.test(c)) return "git";
  if (/^\s*(cd [^;&|]+(&&|;)\s*)?(rg|grep|find|ls|cat|head|tail|sed -n|wc)\b/.test(c)) return /\b(rg|grep|find|ls)\b/.test(c) ? "find" : "read";
  return "run";
}
function one(name, x) {
  if (name === "Read") return ["read", file(x.file_path)];
  if (["Edit", "Write", "NotebookEdit"].includes(name)) return ["edit", file(x.file_path || x.notebook_path)];
  if (["Grep", "Glob"].includes(name)) return ["find", ""];
  if (name === "Bash") return [bash(x.command), ""];
  if (["WebSearch", "WebFetch"].includes(name)) return ["web", ""];
  if (name === "Skill") return ["skill", String(x.skill || "").slice(0, 60)];
  if (name === "SubagentHandback") return ["say", ""];
  return ["other", ""];
}
function parse(text, o = {}) {
  const items = [], by = new Map(); let agentId = "";
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let d; try { d = JSON.parse(line); } catch { continue; } /* последняя строка может быть ещё не дописана */
    agentId = agentId || d.agentId || ""; const at = Date.parse(d.timestamp) || 0, c = d.message && d.message.content;
    if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (b.type === "tool_use") { if (o.since && at < o.since || by.has(b.id)) continue; const [t, f] = one(b.name, b.input || {}), e = { at, t }; if (f && own(f)) e.f = f; by.set(b.id, e); items.push(e); }
      if (b.type === "tool_result") { const e = by.get(b.tool_use_id); if (!e) continue; e.ms = Math.max(0, at - e.at); if (b.is_error) e.err = 1; }
    }
  }
  const n = {}; for (const e of items) { n[e.t] = (n[e.t] || 0) + 1; if (e.err) n.err = (n.err || 0) + 1; }
  return { agentId, items, n };
}
function doc(text, o = {}) {
  const r = parse(text, o); if (!r.items.length) return null;
  const from = r.items[0].at, to = r.items.at(-1).at;
  return { id: `${o.agent || "agent"}-${from.toString(36)}`, data: { agent: o.agent || "", project: o.project || "", step: o.step || "", from, at: to, n: r.n, total: r.items.length, items: r.items.slice(-MAX) } };
}
function locate(id) {
  if (fs.existsSync(id)) return id;
  if (!/^[a-z0-9]+$/i.test(id)) throw new Error("Нет такого файла: " + id);
  const base = path.join(os.homedir(), ".claude", "projects", ROOT.replace(/[^a-zA-Z0-9]/g, "-"));
  for (const s of fs.existsSync(base) ? fs.readdirSync(base) : []) { const f = path.join(base, s, "subagents", `agent-${id}.jsonl`); if (fs.existsSync(f)) return f; }
  throw new Error("Запись агента не найдена: " + id);
}
module.exports = { parse, doc, bash, one, KIND };
if (require.main === module) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf("--" + k); return i < 0 ? "" : a[i + 1] || ""; };
  if (!a[0] || a[0] === "--help") { console.log(fs.readFileSync(__filename, "utf8").split("*/")[0].split("/*")[1].trim()); process.exit(0); }
  try {
    const f = locate(a[0]), m = f.replace(/\.jsonl$/, ".meta.json"); let agent = opt("agent");
    if (!agent && fs.existsSync(m)) agent = JSON.parse(fs.readFileSync(m, "utf8")).agentType || "";
    const d = doc(fs.readFileSync(f, "utf8"), { agent, project: opt("project"), step: opt("step"), since: +opt("since") || 0 });
    if (!d) { console.log("Действий нет"); process.exit(0); }
    if (opt("out")) { fs.mkdirSync(opt("out"), { recursive: true }); const p = path.join(opt("out"), d.id + ".json"); fs.writeFileSync(p, JSON.stringify(d.data)); console.log(JSON.stringify({ path: "activity/" + d.id, file: path.resolve(p), total: d.data.total, n: d.data.n })); }
    else console.log(JSON.stringify(d));
  } catch (e) { console.error(e.message); process.exit(1); }
}
