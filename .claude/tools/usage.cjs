#!/usr/bin/env node
/* Расход агентов по записям Claude Code на этой машине. Это оценка по прайсу API: по подписке такие деньги не списываются.
   usage.cjs                      по ролям за последнюю сессию
   usage.cjs --agent <id>         один агент: строка для hq.cjs finish (--tokens --tools --usd)
   --since <мс>                   только ответы после этого времени (повторный круг того же агента)
   --dir <папка>                  где лежат записи; --json: числами */
const fs = require("fs"), path = require("path"), os = require("os");
/* $ за миллион: ввод, запись на 5 минут, запись на час, чтение, вывод. platform.claude.com, 31.12.2026 */
const PRICE = { opus: [4, 5, 8, .2, 20], sonnet: [2, 2.5, 4, .1, 10], haiku: [.1, .125, .2, .01, .5] }, BIG = 6e4;
function count(text, since = 0) {
  const seen = new Map(); const tools = new Set();
  for (const line of text.split("\n")) {
    let d; try { d = JSON.parse(line); } catch { continue; }
    const m = d && d.message; if (!m || !m.usage || since && !(Date.parse(d.timestamp) >= since)) continue;
    seen.set(m.id, m); for (const c of Array.isArray(m.content) ? m.content : []) if (c.type === "tool_use") tools.add(c.id);
  }
  const r = { answers: 0, tools: tools.size, read: 0, write: 0, out: 0, usd: 0, big: 0, bigTokens: 0, ctx: 0, unknown: 0 };
  for (const m of seen.values()) {
    const u = m.usage, w = u.cache_creation_input_tokens || 0, h = u.cache_creation?.ephemeral_1h_input_tokens || 0, c = u.cache_read_input_tokens || 0, i = u.input_tokens || 0, o = u.output_tokens || 0;
    r.answers++; r.read += c; r.write += w; r.out += o; r.ctx += w + c + i; if (w > BIG) { r.big++; r.bigTokens += w; }
    const p = PRICE[Object.keys(PRICE).find(k => String(m.model).includes(k))]; if (!p) { r.unknown++; continue; }
    r.usd += (i * p[0] + (w - h) * p[1] + h * p[2] + c * p[3] + o * p[4]) / 1e6;
  }
  r.avg = r.answers ? Math.round(r.ctx / r.answers) : 0; r.usd = Math.round(r.usd * 100) / 100; return r;
}
const add = (a, b) => { for (const k of ["answers", "tools", "read", "write", "out", "usd", "big", "bigTokens", "ctx", "unknown"]) a[k] = (a[k] || 0) + b[k]; a.runs = (a.runs || 0) + 1; return a; };
function walk(d) { return !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /^agent-.*\.jsonl$/.test(e.name) ? [path.join(d, e.name)] : []); }
module.exports = { count, PRICE };
if (require.main === module) {
  const a = process.argv.slice(2), o = k => { const i = a.indexOf("--" + k); return i < 0 ? "" : a[i + 1] || ""; };
  const root = path.resolve(__dirname, "../.."), dir = o("dir") || path.join(os.homedir(), ".claude/projects", root.replace(/[^A-Za-z0-9]/g, "-"));
  const die = t => { console.error(t); process.exit(1); };
  if (!fs.existsSync(dir)) die("Записей нет: " + dir);
  if (o("agent")) {
    const f = walk(dir).find(x => path.basename(x) === `agent-${o("agent")}.jsonl`); if (!f) die("Нет записи агента " + o("agent"));
    const r = count(fs.readFileSync(f, "utf8"), +o("since")); console.log(a.includes("--json") ? JSON.stringify(r) : `--tools ${r.tools} --usd ${r.usd}\nответов ${r.answers}, средний контекст ${r.avg}, крупных загрузок ${r.big}${r.unknown ? ", без цены " + r.unknown : ""}`); process.exit(0);
  }
  const main = fs.readdirSync(dir).filter(x => x.endsWith(".jsonl")).map(x => path.join(dir, x)).sort((x, y) => fs.statSync(y).mtimeMs - fs.statSync(x).mtimeMs)[0]; if (!main) die("Записей нет: " + dir);
  const S = { "главный": add({}, count(fs.readFileSync(main, "utf8"), +o("since"))) };
  for (const f of walk(main.slice(0, -6))) { let t = "?"; try { t = JSON.parse(fs.readFileSync(f.replace(".jsonl", ".meta.json"), "utf8")).agentType || "?"; } catch {} const r = count(fs.readFileSync(f, "utf8"), +o("since")); if (r.answers) add(S[t] = S[t] || {}, r); }
  const L = Object.entries(S).sort((x, y) => y[1].usd - x[1].usd);
  if (a.includes("--json")) console.log(JSON.stringify(Object.fromEntries(L)));
  else { for (const [k, r] of L) console.log(`${k.padEnd(27)} запусков ${String(r.runs).padStart(2)}  ответов ${String(r.answers).padStart(4)}  контекст ${String(Math.round(r.ctx / Math.max(1, r.answers) / 1000)).padStart(3)} тыс.  крупных загрузок ${String(r.big).padStart(2)}  $${r.usd.toFixed(2)}`); console.log(`Всего по прайсу API: $${L.reduce((s, x) => s + x[1].usd, 0).toFixed(2)}. По подписке это не списывается.`); }
}
