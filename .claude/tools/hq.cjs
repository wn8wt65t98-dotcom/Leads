#!/usr/bin/env node
/* Движок «Сделай за меня»: план, зависимости, лимиты, круги исправлений. Правила здесь, а не в памяти модели.
   Состояние проекта: один JSON-документ projects/<id> в базе «Штаба» и его копия в файле. */
const fs = require("fs"), crypto = require("crypto");
const HELP = `node .claude/tools/hq.cjs <команда> <файл проекта> [параметры]
  plan                 составить план по полям goal, mode, type; --settings файл
  check                проверить план: циклы, лишние зависимости, агенты, модели
  next                 что запускать сейчас (учитывает паузу, лимиты, параллельность)
  brief <шаг>          задание агенту: только нужное; --memory файл
  start <шаг>...       отметить запуск
  finish <шаг>         --out "итог" [--verdict fix] [--tokens N --tools N --ms N --file путь=что --shot shots/x.jpg]
  fail <шаг>           --err "что случилось"
  approve <шаг>        владелец разрешил (только из чата сессии)
  pause | resume | cancel
  recover              после сбоя: оборванные шаги снова готовы к запуску
  status               коротко, где проект
Документ из базы (с полями data и version) принимается как есть.`;
const AGENTS = { lead: 1, "web-researcher": 1, "creative-director": 1, "frontend-developer": 1, "animation-specialist": 1, "ui-ux-auditor": 1, "qa-engineer": 1, "independent-reviewer": 1, "performance-seo-specialist": 1, copywriter: 1, "automation-engineer": 1, "sales-manager": 1 };
const MODELS = ["haiku", "sonnet", "opus"];
/* быстро / обычно / глубоко */
const ROUTE = { "web-researcher": "sonnet sonnet sonnet", "sales-manager": "sonnet sonnet sonnet", "creative-director": "sonnet opus opus", "frontend-developer": "sonnet opus opus", "animation-specialist": "sonnet sonnet opus", copywriter: "sonnet opus opus", "automation-engineer": "sonnet opus opus", "ui-ux-auditor": "sonnet opus opus", "qa-engineer": "sonnet sonnet sonnet", "independent-reviewer": "sonnet opus opus", "performance-seo-specialist": "haiku sonnet sonnet" };
const LIMITS = { quick: { calls: 4, rework: 1, parallel: 2, tokens: 250000 }, standard: { calls: 12, rework: 2, parallel: 3, tokens: 900000 }, deep: { calls: 24, rework: 3, parallel: 3, tokens: 2000000 } };
const MI = { quick: 0, standard: 1, deep: 2 };
/* [id, название, агент, после каких, что вернуть, вид, с какого режима] вид: work, check, gate */
const S = (id, title, agent, deps, out, kind = "work", from = "quick") => ({ id, title, agent, deps, out, kind, from });
const CHECKS = after => [S("auto", "Запустить и прогнать автопроверку", "lead", after, "check.js и first без ошибок, коммит", "check"),
  S("look", "Проверить вид на разных экранах", "ui-ux-auditor", ["auto"], "Принято или замечания со снимками", "check", "standard"),
  S("qa", "Проверить кнопки, формы и сбои", "qa-engineer", ["auto"], "Принято или баги с шагами", "check"),
  S("client", "Прочитать глазами клиента", "independent-reviewer", ["auto"], "Принято или замечания по тексту и просьбе", "check", "standard")];
const FIN = (after, gate) => [S("report", "Собрать итог", "lead", after, "Что сделано, что проверено, что осталось"), ...(gate ? [S("publish", "Опубликовать на сайте", "lead", ["report"], "Страница на живом сайте", "gate")] : [])];
const PLANS = {
  website: [S("req", "Разобрать требования", "lead", [], "Список проверяемых пунктов", "work", "standard"),
    S("research", "Изучить рынок и примеры", "web-researcher", ["req"], "Факты и примеры со ссылками", "work", "deep"),
    S("concept", "Придумать концепцию и дизайн-систему", "creative-director", ["req", "research"], "ТЗ: идея, структура, цвета, шрифты, блоки"),
    S("text", "Написать тексты", "copywriter", ["concept"], "Тексты всех блоков", "work", "standard"),
    S("build", "Собрать страницы", "frontend-developer", ["concept", "text"], "Рабочая страница в work/"),
    S("motion", "Добавить движение", "animation-specialist", ["build"], "Анимации с учётом reduced motion", "work", "deep"),
    ...CHECKS(["build", "motion"]), S("speed", "Измерить скорость и поиск", "performance-seo-specialist", ["look", "qa", "client"], "Числа и правки", "check", "deep"), ...FIN(["speed", "look", "qa", "client"], 1)],
  page: [S("concept", "Придумать решение блока", "creative-director", [], "Короткое ТЗ", "work", "standard"), S("build", "Сделать", "frontend-developer", ["concept"], "Готовый блок"), ...CHECKS(["build"]), ...FIN(["look", "qa", "client"], 1)],
  fix: [S("build", "Исправить", "frontend-developer", [], "Исправление и как проверено"), ...CHECKS(["build"]).filter(x => x.id !== "client"), ...FIN(["look", "qa"], 1)],
  text: [S("text", "Написать тексты", "copywriter", [], "Готовые тексты"), S("client", "Прочитать глазами клиента", "independent-reviewer", ["text"], "Принято или замечания", "check"), ...FIN(["client"], 1)],
  bot: [S("bot", "Сделать путь заявки", "automation-engineer", [], "Рабочий обработчик и проверка"), S("qa", "Проверить заявки и сбои", "qa-engineer", ["bot"], "Принято или баги", "check"), ...FIN(["qa"], 1)],
  client: [S("market", "Собрать факты о рынке", "web-researcher", [], "Факты со ссылками", "work", "deep"), S("sales", "Разобрать компанию и написать предложение", "sales-manager", ["market"], "Сообщение и предложение"), S("client", "Проверить обещания и цены", "independent-reviewer", ["sales"], "Принято или замечания", "check", "standard"), ...FIN(["client", "sales"])],
  research: [S("research", "Найти факты", "web-researcher", [], "Ответ со ссылками"), S("client", "Проверить выводы", "independent-reviewer", ["research"], "Принято или замечания", "check", "standard"), ...FIN(["client", "research"])]
};
const has = (t, r) => r.test(t);
function classify(goal) {
  const t = String(goal).toLowerCase();
  const type = has(t, /бот|telegram|телеграм|заявк|уведомлен|автоответ/) ? "bot" : has(t, /найди.*клиент|предложени|коммерческ|возражен|разбери (сайт )?компани/) ? "client"
    : has(t, /(созда|сдела|разработа|нов).{0,40}(сайт|лендинг|магазин)/) ? "website" : has(t, /исправ|почин|не работает|ошибк|слома|слишком|поправ/) ? "fix"
    : has(t, /перевед|казахск|перепиши|текст|заголов/) ? "text" : has(t, /узнай|исслед|сравни|сколько стоит|конкурент|найди/) ? "research" : "page";
  const mode = type === "website" ? (t.length > 90 || has(t, /премиальн|уникальн|полноценн|сложн|анимац/) ? "deep" : "standard") : type === "page" ? "standard" : t.length > 260 ? "standard" : "quick";
  return { type, mode };
}
const now = () => Date.now();
const route = (agent, mode, set) => agent === "lead" ? "" : MODELS.includes(set?.models?.[agent]) ? set.models[agent] : ROUTE[agent].split(" ")[MI[mode]];
function plan(p, set = {}) {
  if (!String(p.goal || "").trim()) throw Error("Нет цели проекта (goal)");
  const c = classify(p.goal);
  p.type = PLANS[p.type] ? p.type : c.type;
  p.asked = p.mode || set.mode || "auto"; p.mode = MI[p.asked] === undefined ? c.mode : p.asked;
  const keep = PLANS[p.type].filter(s => MI[s.from] <= MI[p.mode]), ids = new Set(keep.map(s => s.id)), all = Object.fromEntries(PLANS[p.type].map(s => [s.id, s]));
  /* шаг выпал из режима: его зависимости переходят к следующему */
  const up = d => ids.has(d) ? [d] : all[d].deps.flatMap(up);
  p.nodes = keep.map((s, i) => ({ id: s.id, title: s.title, desc: "", agent: s.agent, model: route(s.agent, p.mode, set), kind: s.kind, deps: [...new Set(s.deps.flatMap(up))], want: s.out, status: "planned", prio: i, out: "", err: "", tries: 0, tokens: 0, tools: 0, ms: 0, t0: 0, t1: 0, shots: [] }));
  /* лишние зависимости: если путь уже есть через другой шаг */
  for (const n of p.nodes) n.deps = n.deps.filter(d => !n.deps.some(o => o !== d && reach(p, o, d)));
  const own = Object.fromEntries(Object.entries(set.limits || {}).filter(([, v]) => v > 0));
  p.limits = { ...LIMITS[p.mode], ...own, ...(p.limits || {}) };
  p.rounds = 0; p.files = p.files || []; p.approve = p.approve ?? set.approve ?? true;
  p.status = p.approve ? "review" : "running"; p.control = ""; p.ask = "";
  return touch(p);
}
const by = (p, id) => { const n = p.nodes.find(x => x.id === id); if (!n) throw Error("Нет шага " + id); return n; };
const reach = (p, from, to, seen = new Set()) => { if (from === to) return true; if (seen.has(from)) return false; seen.add(from); const n = p.nodes.find(x => x.id === from); return !!n && n.deps.some(d => reach(p, d, to, seen)); };
function check(p) {
  const e = [], ids = new Set();
  for (const n of p.nodes) {
    if (ids.has(n.id)) e.push("Повтор шага " + n.id); ids.add(n.id);
    if (!AGENTS[n.agent]) e.push(`${n.id}: нет агента ${n.agent}`);
    if (n.agent !== "lead" && !MODELS.includes(n.model)) e.push(`${n.id}: нет модели ${n.model || "(пусто)"}`);
    for (const d of n.deps) { if (!p.nodes.some(x => x.id === d)) e.push(`${n.id}: нет зависимости ${d}`); else if (reach(p, d, n.id)) e.push(`${n.id}: замкнутый круг через ${d}`); }
  }
  if (!p.nodes.length) e.push("В плане нет шагов");
  return e;
}
const ok = n => n.status === "done" || n.status === "cancelled";
const used = p => ({ calls: p.nodes.reduce((s, n) => s + (n.agent === "lead" ? 0 : n.runs || 0), 0), tokens: p.nodes.reduce((s, n) => s + (n.tokens || 0), 0) });
function touch(p) {
  for (const n of p.nodes) if (["planned", "ready"].includes(n.status)) n.status = n.deps.every(d => ok(by(p, d))) ? n.kind === "gate" ? "approval" : "ready" : "planned";
  if (p.status === "running") {
    if (p.nodes.every(ok)) p.status = "done";
    else if (p.nodes.every(n => ok(n) || n.status === "approval")) { p.status = "needs"; p.ask = "Готово к публикации. Подтвердите в чате сессии"; }
  }
  p.used = used(p); p.at = now(); return p;
}
const stop = (p, why) => { p.status = "needs"; p.ask = why; return []; };
function next(p) {
  if (p.control === "cancel") { cancel(p); return []; }
  if (p.control === "pause") { p.status = "paused"; return []; }
  if (p.status !== "running") return [];
  const e = check(p); if (e.length) return stop(p, "План с ошибкой: " + e[0]);
  touch(p); const u = used(p), run = p.nodes.filter(n => n.status === "running").length;
  const ready = p.nodes.filter(n => n.status === "ready").sort((a, b) => a.prio - b.prio);
  if (!ready.length) return [];
  if (u.tokens >= p.limits.tokens) return stop(p, `Лимит токенов исчерпан: ${u.tokens} из ${p.limits.tokens}. Продолжить?`);
  const own = ready.filter(n => n.agent === "lead"), left = p.limits.calls - u.calls;
  let help = ready.filter(n => n.agent !== "lead");
  if (help.length && left <= 0 && !own.length && !run) return stop(p, `Лимит запусков исчерпан: ${u.calls} из ${p.limits.calls}. Продолжить?`);
  return [...own, ...help.slice(0, Math.max(0, Math.min(left, p.limits.parallel - run)))];
}
const words = s => new Set(String(s).toLowerCase().match(/[а-яёa-z0-9]{4,}/g)?.map(w => w.slice(0, 6)) || []);
function brief(p, id, memory = []) {
  const n = by(p, id), w = words(p.goal + " " + n.title + " " + n.desc);
  const mem = memory.map(m => m.data || m).map(m => [m, [...words(m.text)].filter(x => w.has(x)).length + (m.kind === "rule" ? 9 : 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return [`Проект: ${p.title || p.goal.slice(0, 80)}`, `Просьба владельца дословно: ${p.goal}`, `Твой шаг: ${n.title}`, n.desc && `Уточнение: ${n.desc}`, `Вернуть: ${n.want}`,
    ...n.deps.map(d => by(p, d)).filter(d => d.out).map(d => `Из шага «${d.title}»: ${d.out.slice(0, 1200)}`),
    p.files.length && "Файлы проекта: " + p.files.map(f => f.path).join(", "), mem.length && "Память проекта:\n" + mem.map(([m]) => "- " + String(m.text).slice(0, 300)).join("\n"),
    "Ответ до 250 слов, выводы вперёд."].filter(Boolean).join("\n");
}
const key = (p, n) => crypto.createHash("sha1").update([n.agent, n.title, n.desc, p.goal, ...n.deps.map(d => by(p, d).out)].join("|")).digest("hex").slice(0, 12);
function start(p, ids) {
  for (const id of ids) {
    const n = by(p, id); if (n.status !== "ready") throw Error(`Шаг ${id} не готов: ${n.status}`);
    const same = p.nodes.find(x => x !== n && x.status === "done" && x.key && x.key === key(p, n) && n.kind === "work");
    if (same) { n.status = "done"; n.out = same.out; n.reused = same.id; n.t0 = n.t1 = now(); continue; }
    n.status = "running"; n.key = key(p, n); n.runs = (n.runs || 0) + 1; n.t0 = now(); n.t1 = 0; n.err = "";
  }
  return touch(p);
}
function usage(n, o) { n.tokens += +o.tokens || 0; n.tools += +o.tools || 0; n.ms += +o.ms || (n.t0 && now() - n.t0) || 0; n.t1 = now(); }
function finish(p, id, o = {}) {
  const n = by(p, id); if (n.status !== "running") throw Error(`Шаг ${id} не запущен: ${n.status}`);
  if (!String(o.out || "").trim()) throw Error("Нужен итог шага: --out");
  usage(n, o); n.out = String(o.out).slice(0, 3000); n.status = "done"; n.verdict = o.verdict === "fix" ? "fix" : n.kind === "check" ? "ok" : "";
  for (const f of [].concat(o.file || [])) { const [path, ...w] = f.split("="); if (!p.files.some(x => x.path === path)) p.files.push({ path, what: w.join("=") }); }
  n.shots.push(...[].concat(o.shot || []));
  if (n.kind === "check") repair(p, n);
  return touch(p);
}
/* ждём всю группу проверок, затем один общий шаг исправления и повтор только тем, кто не принял */
function repair(p, n) {
  const sib = p.nodes.filter(x => x.kind === "check" && x.deps.join() === n.deps.join());
  if (sib.some(x => !ok(x))) return;
  const bad = sib.filter(x => x.verdict === "fix"); if (!bad.length) return;
  if (p.rounds >= p.limits.rework) { for (const x of bad) x.status = "failed"; stop(p, `После ${p.rounds} кругов исправлений не приняли: ${bad.map(x => x.title).join(", ")}. Что делать?`); return; }
  p.rounds++; const src = author(p, n), k = p.rounds, fid = "fix" + k;
  p.nodes.push({ ...src, id: fid, title: "Исправить замечания, круг " + k, desc: "Исправь все замечания проверяющих разом.", kind: "work", deps: bad.map(x => x.id), want: "Что исправлено по каждому замечанию", status: "planned", ...blank(), prio: n.prio });
  for (const x of bad) {
    const id = x.id.replace(/-\d+$/, "") + "-" + (k + 1);
    for (const y of p.nodes) if (y.id !== fid && y.deps.includes(x.id)) y.deps = y.deps.map(d => d === x.id ? id : d);
    p.nodes.push({ ...x, id, title: x.title.replace(/, повтор$/, "") + ", повтор", deps: [fid], status: "planned", ...blank() });
  }
}
const blank = () => ({ out: "", err: "", verdict: "", tries: 0, runs: 0, key: "", tokens: 0, tools: 0, ms: 0, t0: 0, t1: 0, shots: [] });
const author = (p, n) => { const q = [...n.deps]; for (const d of q) { const x = by(p, d); if (x.kind === "work" && x.agent !== "independent-reviewer") return x; q.push(...x.deps); } return by(p, n.deps[0] || n.id); };
function fail(p, id, o = {}) {
  const n = by(p, id); if (n.status !== "running") throw Error(`Шаг ${id} не запущен: ${n.status}`);
  usage(n, o); n.err = String(o.err || "Без объяснения").slice(0, 600); n.tries++;
  if (n.tries < 2) n.status = "ready"; else { n.status = "failed"; stop(p, `Шаг «${n.title}» не получился дважды: ${n.err.slice(0, 200)}`); }
  return touch(p);
}
function approve(p, id) { const n = by(p, id); if (n.status !== "approval") throw Error("Шаг не ждёт разрешения"); n.kind = "work"; n.status = "ready"; p.status = "running"; p.ask = ""; return touch(p); }
function resume(p, o = {}) {
  p.control = ""; p.ask = ""; for (const k of ["calls", "tokens", "rework"]) if (+o[k] > 0) p.limits[k] = +o[k];
  for (const n of p.nodes) if (n.status === "failed") { n.status = "ready"; n.tries = 0; }
  p.status = "running"; return touch(p);
}
function cancel(p) { for (const n of p.nodes) if (!ok(n)) n.status = "cancelled"; p.status = "cancelled"; p.control = ""; p.at = now(); return p; }
function recover(p) { let k = 0; for (const n of p.nodes) if (n.status === "running") { n.status = "ready"; n.err = "Прервано, запускается снова"; k++; } touch(p); return k; }
const line = p => { const d = p.nodes.filter(ok).length, u = used(p); return `${p.status} | ${p.type}/${p.mode} | ${d}/${p.nodes.length} шагов | запусков ${u.calls}/${p.limits.calls}, токенов ${u.tokens}/${p.limits.tokens}, кругов ${p.rounds}/${p.limits.rework}${p.ask ? " | ЖДЁТ: " + p.ask : ""}`; };
module.exports = { classify, plan, check, next, brief, start, finish, fail, approve, resume, cancel, recover, used, touch, PLANS };

if (require.main === module) {
  const [cmd, file, ...rest] = process.argv.slice(2), o = {}, a = [];
  if (!cmd || cmd === "--help" || !file) { console.log(HELP); process.exit(cmd && cmd !== "--help" ? 2 : 0); }
  for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) { const k = rest[i].slice(2), v = rest[++i]; o[k] = o[k] === undefined ? v : [].concat(o[k], v); } else a.push(rest[i]);
  const read = f => { const t = fs.readFileSync(f, "utf8").trim(); try { return JSON.parse(t); } catch { return t.split("\n").filter(l => l.startsWith("{")).map(l => JSON.parse(l)); } };
  const un = x => { x = Array.isArray(x) ? x[0] : x; return x?.data || x || {}; };
  try {
    let p = un(read(file)), out = "";
    const set = o.settings ? un(read(o.settings)) : {}, mem = o.memory ? [].concat(read(o.memory)) : [];
    if (cmd === "plan") { plan(p, set); out = p.nodes.map(n => `${n.id}: ${n.title} [${n.agent}${n.model ? " " + n.model : ""}] после ${n.deps.join(", ") || "ничего"}`).join("\n"); }
    else if (cmd === "check") { const e = check(p); out = e.join("\n") || "План в порядке"; if (e.length) process.exitCode = 1; }
    else if (cmd === "next") { const r = next(p); out = r.map(n => `${n.id}: ${n.title} [${n.agent}${n.model ? " " + n.model : ""}]`).join("\n") || "Запускать нечего"; const u = used(p); if (u.tokens > p.limits.tokens * .8 || u.calls > p.limits.calls * .8) out += "\nВНИМАНИЕ: израсходовано больше 80% лимита"; }
    else if (cmd === "brief") out = brief(p, a[0], mem);
    else if (cmd === "start") start(p, a);
    else if (cmd === "finish") finish(p, a[0], o);
    else if (cmd === "fail") fail(p, a[0], o);
    else if (cmd === "approve") approve(p, a[0]);
    else if (cmd === "resume") resume(p, o);
    else if (cmd === "pause") { p.control = "pause"; next(p); }
    else if (cmd === "cancel") cancel(p);
    else if (cmd === "recover") out = "Возвращено в работу: " + recover(p);
    else if (cmd !== "status") { console.log(HELP); process.exit(2); }
    if (!["check", "brief", "status"].includes(cmd)) fs.writeFileSync(file, JSON.stringify(p, null, 1));
    console.log([out, cmd === "brief" ? "" : line(p)].filter(Boolean).join("\n"));
  } catch (e) { console.error("Ошибка: " + e.message); process.exit(1); }
}
