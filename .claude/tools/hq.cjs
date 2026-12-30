#!/usr/bin/env node
/* Движок «Сделай за меня»: план, зависимости, лимиты, круги исправлений. Правила здесь, а не в памяти модели.
   Состояние проекта: один JSON-документ projects/<id> в базе «Штаба» и его копия в файле. */
const fs = require("fs"), crypto = require("crypto");
const HELP = `node .claude/tools/hq.cjs <команда> <файл проекта> [параметры]
  plan                 составить план по полям goal, mode, type; --settings файл
  check                проверить план: циклы, лишние зависимости, агенты, модели
  next                 что запускать сейчас (учитывает паузу, лимиты, параллельность)
  brief <шаг>          задание агенту: только нужное; --memory файл --commit хеш --write файл (можно несколько)
  start <шаг>...       отметить запуск; откажет при паузе, отмене и превышении лимитов
  finish <шаг>         --out "итог" [--tokens N --tools N --ms N --file путь=что --shot shots/x.jpg]
                       у проверки обязателен --verdict ok или fix
  fail <шаг>           --err "что случилось"
  log <шаг>            --text "что происходит": строка в журнал шага, хранятся последние 20
  approve <шаг>        владелец разрешил (только из чата сессии)
  pause | cancel       остановить: новые шаги не запускаются, идущие можно сдать
  resume               продолжить; прибавка к лимитам из поля grant {calls, tokens, rework},
                       либо новый лимит целиком: --calls N --tokens N --rework N
  nopublish            завершить без публикации (то же, что control "finish" в документе и next)
  recover              после сбоя: оборванные шаги снова готовы к запуску
  status               коротко, где проект
Поле why говорит, почему проект ждёт: calls, tokens, rework, fail, plan, gate.
Отменённый шаг, который успел поработать, принимает finish и fail: расход и файлы учтутся.
Документ из базы (с полями data и version) принимается как есть.`;
const AGENTS = { lead: 1, "web-researcher": 1, "creative-director": 1, "frontend-developer": 1, "animation-specialist": 1, "ui-ux-auditor": 1, "qa-engineer": 1, "independent-reviewer": 1, "performance-seo-specialist": 1, copywriter: 1, "automation-engineer": 1, "sales-manager": 1 };
const MODELS = ["haiku", "sonnet", "opus"];
/* быстро / обычно / глубоко */
const ROUTE = { "web-researcher": "sonnet sonnet sonnet", "sales-manager": "sonnet sonnet sonnet", "creative-director": "sonnet opus opus", "frontend-developer": "sonnet opus opus", "animation-specialist": "sonnet sonnet opus", copywriter: "sonnet opus opus", "automation-engineer": "sonnet opus opus", "ui-ux-auditor": "sonnet opus opus", "qa-engineer": "sonnet sonnet sonnet", "independent-reviewer": "sonnet opus opus", "performance-seo-specialist": "haiku sonnet sonnet" };
const LIMITS = { quick: { calls: 6, rework: 1, parallel: 2, tokens: 250000 }, standard: { calls: 12, rework: 2, parallel: 3, tokens: 900000 }, deep: { calls: 24, rework: 3, parallel: 3, tokens: 2000000 } };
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
/* \b не знает кириллицу, поэтому границы слов заданы явно */
const L = "[а-яёa-z0-9]", W = x => new RegExp(`(?<!${L})(?:${x})(?!${L})`), B = x => new RegExp(`(?<!${L})(?:${x})`);
const SITE = "(?:веб-?)?сайт(?:ик)?|лендинг|одностраничник|(?:интернет[- ])?магазин|сайт-визитк[ау]|website";
const MAKE = "созда|сдела|разработ|нуж[а-я]+|хо(?:чу|тим|тел)|закаж|заказ|собер|собра|запусти|build|make";
const PLACE = `(?<!(?<!${L})(?:на|для|в|во|с|со|к|про|о|об|по|из|от|под)\\s+(?:(?:мой|наш|свой|этот|его|новый|старый|готовый)\\s+)?)`;
const NEWSITE = [new RegExp(`(?<!${L})(?:${MAKE})${L}*(?![^.!?]*?(?<!${L})(?:чтоб|исправ|почин|помен|измен|обнов|добав|поправ|перев|перепи|провер|узна|улучш|ускор|бот(?:а|ов)?(?!${L})).{0,60}(?:сайт|лендинг|магазин))[^.!?]{0,60}?${PLACE}(?<!${L})(?:${SITE})(?!${L})(?!\\s+(?:${L}+\\s+)?${L}+ее(?!${L}))`),
  B("(?:разработк|создани)[а-я]* (?:[а-яё-]+ )?(?:сайт|лендинг|интернет-магазин)"), /^(новый )?(сайт|лендинг|интернет-магазин) (для|под|с) /];
function classify(goal) {
  const t = String(goal).toLowerCase().trim();
  const type = has(t, B("найди[^.!?]{0,40}клиент|разбери (?:сайт )?компани|возражен")) || has(t, /^(напиши|составь|подготовь)[^.!?]{0,30}(предложени|кп(?![а-я]))/) ? "client"
    : has(t, /^(узнай|сравни|исследуй|сколько )/) && !has(t, B("сделай|создай|разработай")) ? "research"
    : NEWSITE.some(x => has(t, x)) ? "website"
    : has(t, B("исправ|почин|ошибк|слома|слишком|поправ|(?:помен|замен|измен)(?![^.!?]*дизайн)|обнов[а-я]* [^.!?]{0,20}(?:цен|телефон|номер|адрес|график|прайс|меню|фото)|не (?:работа|нажима|откры|отправля|груз|загруж|видн|видно|показыва|помеща|влеза)|съехал|пропал")) ? "fix"
    : has(t, W("(?:чат-?|телеграм-?|telegram-?)?бот(?:а|у|ом|е|ы|ов|ам|ами|ах)?|bot")) || has(t, B("автоответ|уведомлен")) || has(t, /заявк.{0,40}(приход|присыл|telegram|телеграм)|(приход|присыл|telegram|телеграм).{0,40}заявк/) ? "bot"
    : has(t, B("коммерческ|предложени")) ? "client"
    : has(t, B("перевед|перевест|перевод|казахск|перепи|текст|заголов")) ? "text" : has(t, B("узнай|исслед|сравни|сколько стоит|конкурент|найди")) ? "research" : "page";
  return { type, mode: depth(type, t) };
}
/* глубина по виду задачи: вид мог выбрать владелец, а не classify */
function depth(type, goal) {
  const t = String(goal).toLowerCase().trim();
  return type === "website" ? (t.length > 90 || has(t, /премиальн|уникальн|полноценн|сложн|анимац/) ? "deep" : "standard") : type === "page" ? "standard" : t.length > 260 ? "standard" : "quick";
}
const now = () => Date.now();
const route = (agent, mode, set) => agent === "lead" ? "" : MODELS.includes(set?.models?.[agent]) ? set.models[agent] : ROUTE[agent].split(" ")[MI[mode]];
function plan(p, set = {}) {
  if (!String(p.goal || "").trim()) throw Error("Нет цели проекта (goal)");
  const c = classify(p.goal);
  p.type = PLANS[p.type] ? p.type : c.type;
  p.asked = p.mode || set.mode || "auto"; p.mode = MI[p.asked] === undefined ? depth(p.type, p.goal) : p.asked;
  const keep = PLANS[p.type].filter(s => MI[s.from] <= MI[p.mode]), ids = new Set(keep.map(s => s.id)), all = Object.fromEntries(PLANS[p.type].map(s => [s.id, s]));
  /* шаг выпал из режима: его зависимости переходят к следующему */
  const up = d => ids.has(d) ? [d] : all[d].deps.flatMap(up);
  p.nodes = keep.map((s, i) => ({ id: s.id, title: s.title, desc: "", agent: s.agent, model: route(s.agent, p.mode, set), kind: s.kind, deps: [...new Set(s.deps.flatMap(up))], want: s.out, status: "planned", prio: i + 1, out: "", err: "", tries: 0, tokens: 0, tools: 0, ms: 0, t0: 0, t1: 0, shots: [], log: [], input: [] }));
  /* лишние зависимости: если путь уже есть через другой шаг */
  for (const n of p.nodes) n.deps = n.deps.filter(d => !n.deps.some(o => o !== d && reach(p, o, d)));
  const own = Object.fromEntries(Object.entries(set.limits || {}).filter(([, v]) => v > 0));
  p.limits = { ...LIMITS[p.mode], ...own, ...(p.limits || {}) };
  p.rounds = 0; p.files = p.files || []; p.approve = p.approve ?? set.approve ?? true;
  p.status = p.approve ? "review" : "running"; p.control = ""; p.ask = ""; p.why = "";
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
/* старые документы и шаги, добавленные владельцем: недостающие поля */
function norm(p) {
  p.nodes = Array.isArray(p.nodes) ? p.nodes : []; p.files = p.files || []; p.rounds = p.rounds || 0; p.why = p.why || "";
  p.limits = { ...(LIMITS[p.mode] || LIMITS.standard), ...(p.limits || {}) };
  for (const n of p.nodes) { for (const k of ["deps", "shots", "log", "input"]) if (!Array.isArray(n[k])) n[k] = []; for (const k of ["tries", "tokens", "tools", "ms", "t0", "t1"]) n[k] = +n[k] || 0; n.kind = n.kind || "work"; }
  const zero = p.nodes.some(n => n.prio === 0) ? 1 : 0; let max = Math.max(0, ...p.nodes.map(n => +n.prio || 0)) + zero;
  for (const n of p.nodes) n.prio = Number.isFinite(n.prio) ? Math.max(1, n.prio + zero) : ++max;
  return p;
}
const note = (n, text) => { n.log = [...(Array.isArray(n.log) ? n.log : []), { t: now(), text: String(text).replace(/\s+/g, " ").slice(0, 200) }].slice(-20); };
const ok = n => n.status === "done" || n.status === "cancelled";
const used = p => ({ calls: p.nodes.reduce((s, n) => s + (n.agent === "lead" ? 0 : n.runs || 0), 0), tokens: p.nodes.reduce((s, n) => s + (n.tokens || 0), 0) });
const isFix = n => /^fix\d+$/.test(n.id), gate = n => n.kind === "gate" || n.gate === true;
/* замечания проверки открывают только шаг исправления */
const opens = (p, d, n) => { const x = p.nodes.find(y => y.id === d); return !!x && ok(x) && (isFix(n) || !(x.kind === "check" && x.status === "done" && x.verdict === "fix")); };
/* шаг, от которого никто не зависит, привязываем к итогу: публикация не должна его обогнать */
function attach(p) {
  const rep = p.nodes.find(n => n.id === "report"), free = n => ["planned", "ready", "approval"].includes(n.status);
  for (const n of p.nodes) {
    if (n === rep || gate(n) || n.status === "cancelled" || p.nodes.some(x => x.deps.includes(n.id))) continue;
    const to = [rep, ...p.nodes.filter(gate), ...(rep ? [] : p.nodes.filter(x => x !== n).slice(-1))].find(x => x && x !== n && free(x) && !reach(p, n.id, x.id));
    if (to) { to.deps.push(n.id); if (to.gate) to.kind = "gate"; }
  }
}
function touch(p) {
  norm(p);
  if (["running", "needs", "paused"].includes(p.status)) {
    for (const n of [...p.nodes]) if (n.kind === "check" && n.status === "done" && n.verdict === "fix" && !p.nodes.some(x => isFix(x) && x.deps.includes(n.id))) repair(p, n);
    attach(p);
  }
  for (const n of p.nodes) if (["planned", "ready", "approval"].includes(n.status)) {
    n.status = n.deps.every(d => opens(p, d, n)) ? n.kind === "gate" ? "approval" : "ready" : "planned";
    n.input = n.deps.map(d => p.nodes.find(x => x.id === d)).filter(d => d && d.status === "done").map(d => d.title);
  }
  if (p.status === "running" && p.nodes.length) {
    if (p.nodes.every(ok)) { p.status = "done"; p.ask = p.why = ""; }
    else if (p.nodes.every(n => ok(n) || n.status === "approval")) stop(p, "Готово. Разрешите публикацию в чате Claude Code или завершите без неё", "gate");
  }
  p.used = used(p); p.at = now(); return p;
}
const stop = (p, ask, why) => { p.status = "needs"; p.ask = ask; p.why = why; return []; };
/* владелец решил не публиковать: шаги публикации отменяются, остальное доделывается */
function noPublish(p) {
  p.control = ""; norm(p);
  for (const n of p.nodes) if (gate(n) && !ok(n) && n.status !== "running") { n.status = "cancelled"; note(n, "Завершено без публикации"); }
  if (p.nodes.length && p.nodes.every(ok) && p.status !== "cancelled") { p.status = "done"; p.ask = p.why = ""; }
  else if (p.status === "needs" && p.why === "gate") { p.status = "running"; p.ask = p.why = ""; }
  return touch(p);
}
const busy = p => p.nodes.filter(n => n.status === "running" && n.agent !== "lead").length;
const over = (p, k) => k === "tokens" ? `Лимит токенов исчерпан: ${used(p).tokens} из ${p.limits.tokens}. Продолжить?` : `Лимит запусков исчерпан: ${used(p).calls} из ${p.limits.calls}. Продолжить?`;
function next(p) {
  norm(p);
  if (p.control === "cancel") { cancel(p); return []; }
  if (p.control === "pause") { if (["running", "needs", "paused"].includes(p.status)) p.status = "paused"; else p.control = ""; return []; }
  if (p.control === "finish") noPublish(p);
  if (p.status !== "running") return [];
  const e = check(p); if (e.length) return stop(p, "План с ошибкой: " + e[0], "plan");
  touch(p); if (p.status !== "running") return [];
  const u = used(p), run = busy(p), ready = p.nodes.filter(n => n.status === "ready").sort((a, b) => a.prio - b.prio);
  if (!ready.length) return [];
  if (u.tokens >= p.limits.tokens) return stop(p, over(p, "tokens"), "tokens");
  const own = ready.filter(n => n.agent === "lead"), help = ready.filter(n => n.agent !== "lead"), left = p.limits.calls - u.calls;
  if (help.length && left <= 0 && !own.length && !p.nodes.some(n => n.status === "running")) return stop(p, over(p, "calls"), "calls");
  return [...own, ...help.slice(0, Math.max(0, Math.min(left, p.limits.parallel - run)))];
}
const words = s => new Set(String(s).toLowerCase().match(/[а-яёa-z0-9]{4,}/g)?.map(w => w.slice(0, 6)) || []);
function brief(p, id, memory = [], o = {}) {
  norm(p);
  const list = v => [].concat(v || []).flatMap(x => String(x).split(",")).map(x => x.trim()).filter(Boolean), write = list(o.write), commit = String([].concat(o.commit || "").pop()).trim();
  const n = by(p, id), was = n.prev && p.nodes.find(x => x.id === n.prev), w = words(p.goal + " " + n.title + " " + n.desc);
  const mem = memory.map(m => m.data || m).map(m => [m, [...words(m.text)].filter(x => w.has(x)).length + (m.kind === "rule" ? 9 : 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).filter((x, i, l) => x[0].kind === "rule" || i < 6 + l.filter(y => y[0].kind === "rule").length);
  return [`Проект: ${p.title || p.goal.slice(0, 80)}`, `Просьба владельца дословно: ${p.goal}`, `Твой шаг: ${n.title}`, n.desc && `Уточнение: ${n.desc}`, `Вернуть: ${n.want}`,
    commit && `Коммит: ${commit}${n.kind === "check" ? ". Проверяй его, а не рабочую папку" : ""}`, write.length && `Менять можно только эти файлы: ${write.join(", ")}`,
    was && `Твои прошлые замечания, проверь каждое: ${was.out}`, was && p.nodes.filter(x => isFix(x) && x.deps.includes(was.id) && x.out).map(x => `Что исправлено: ${x.out}`).join("\n"),
    ...n.deps.map(d => by(p, d)).filter(d => d.out).map(d => `Из шага «${d.title}»: ${isFix(n) ? d.out : d.out.slice(0, 1200)}`),
    p.files.length && "Файлы проекта: " + p.files.map(f => f.path).join(", "), mem.length && "Память проекта:\n" + mem.map(([m]) => "- " + String(m.text).slice(0, 300)).join("\n"),
    "Ответ до 250 слов, выводы вперёд."].filter(Boolean).join("\n");
}
const key = (p, n) => crypto.createHash("sha1").update([n.agent, n.title, n.desc, p.goal, ...n.deps.map(d => by(p, d).out)].join("|")).digest("hex").slice(0, 12);
function start(p, ids) {
  norm(p); ids = [...new Set(ids)];
  if (p.control || p.status !== "running") throw Error(p.control === "cancel" || p.status === "cancelled" ? "Проект отменён" : p.control === "pause" || p.status === "paused" ? "Проект на паузе" : p.control ? "Сначала выполните next: есть команда владельца" : `Проект не в работе: ${p.status}${p.ask ? ". " + p.ask : ""}`);
  /* сначала проверяем все шаги, потом меняем: отказ не оставляет половину запущенной */
  let calls = used(p).calls, run = busy(p); const same = {};
  for (const id of ids) {
    const n = by(p, id); if (n.status !== "ready") throw Error(`Шаг ${id} не готов: ${n.status}`);
    same[id] = p.nodes.find(x => x !== n && x.status === "done" && x.key && x.key === key(p, n) && n.kind === "work"); if (same[id]) continue;
    if (used(p).tokens >= p.limits.tokens) throw Error(over(p, "tokens"));
    if (n.agent === "lead") continue;
    if (++calls > p.limits.calls) throw Error(`Лимит запусков: ${p.limits.calls}, шаг ${id} в него не помещается`);
    if (++run > p.limits.parallel) throw Error(`Одновременно можно не больше ${p.limits.parallel}, шаг ${id} подождёт`);
  }
  for (const id of ids) {
    const n = by(p, id), s = same[id];
    if (s) { n.status = "done"; n.out = s.out; n.reused = s.id; n.t0 = n.t1 = now(); note(n, `Взят готовый итог шага «${s.title}»`); continue; }
    n.status = "running"; n.key = key(p, n); n.runs = (n.runs || 0) + 1; n.t0 = now(); n.t1 = 0; n.err = ""; note(n, n.runs > 1 ? "Запуск, попытка " + n.runs : "Запуск");
  }
  return touch(p);
}
function usage(p, n, o) {
  n.tokens += +o.tokens || 0; n.tools += +o.tools || 0; n.ms += +o.ms || (n.t0 && now() - n.t0) || 0; n.t1 = now();
  for (const f of [].concat(o.file || [])) { const [path, ...w] = f.split("="); if (!p.files.some(x => x.path === path)) p.files.push({ path, what: w.join("=") }); }
  n.shots.push(...[].concat(o.shot || []));
}
/* отменён во время работы: отчёт ещё не приходил */
const late = n => n.status === "cancelled" && n.t0 && !n.t1;
function finish(p, id, o = {}) {
  norm(p); const n = by(p, id), out = String(o.out || "").trim();
  if (late(n)) { usage(p, n, o); n.out = out.slice(0, 3000); note(n, "Отчёт после отмены: " + (out || "без итога")); return touch(p); }
  if (n.status !== "running") throw Error(`Шаг ${id} не запущен: ${n.status}`);
  if (!out) throw Error("Нужен итог шага: --out");
  if (n.kind === "check" && !["ok", "fix"].includes(o.verdict)) throw Error("Это проверка: нужен --verdict ok или fix");
  usage(p, n, o); n.verdict = n.kind === "check" ? o.verdict : ""; n.out = out.slice(0, n.verdict === "fix" ? 12000 : 3000); n.status = "done";
  note(n, (n.verdict === "fix" ? "Есть замечания: " : n.verdict === "ok" ? "Принято: " : "Готово: ") + out);
  return touch(p);
}
/* ждём всю группу проверок, затем общий шаг исправления, новая автопроверка и повтор только тем, кто не принял */
function repair(p, n) {
  const same = n.deps.join(), sib = p.nodes.filter(x => x.kind === "check" && x.deps.join() === same);
  if (sib.some(x => !ok(x))) return;
  const bad = sib.filter(x => x.status === "done" && x.verdict === "fix"); if (!bad.length) return;
  if (p.rounds >= p.limits.rework) { for (const x of bad) x.status = "failed"; stop(p, `После ${p.rounds} ${p.rounds % 10 === 1 && p.rounds % 100 !== 11 ? "круга" : "кругов"} исправлений не приняли: ${bad.map(x => x.title).join(", ")}. Что делать?`, "rework"); return; }
  const k = ++p.rounds, fid = "fix" + k, aid = "auto-" + k, base = x => x.id.replace(/-\d+$/, ""), swap = (a, b) => { for (const y of p.nodes) if (y.id !== fid && y.deps.includes(a)) y.deps = y.deps.map(d => d === a ? b : d); };
  p.nodes.push({ ...author(p), ...blank(), id: fid, title: "Исправить замечания, круг " + k, desc: "Исправь все замечания проверяющих разом.", kind: "work", deps: bad.map(x => x.id), want: "Что исправлено по каждому замечанию", prio: n.prio });
  /* предложения и исследования страниц не меняют, автопроверка им не нужна */
  const auto = p.nodes.some(x => base(x) === "auto") || !["client", "research"].includes(p.type);
  if (auto) p.nodes.push({ ...blank(), id: aid, title: "Повторить автопроверку, круг " + k, desc: "", agent: "lead", model: "", kind: "check", deps: [fid], want: "check.js и first без ошибок, коммит", prio: n.prio });
  for (const x of bad) {
    if (base(x) === "auto") { swap(x.id, aid); continue; }
    const id = base(x) + "-" + (k + 1); swap(x.id, id);
    p.nodes.push({ ...x, ...blank(), id, prev: x.id, title: x.title.replace(/, повтор$/, "") + ", повтор", deps: [auto ? aid : fid] });
  }
}
const blank = () => ({ status: "planned", out: "", err: "", verdict: "", reused: "", prev: "", gate: false, tries: 0, runs: 0, key: "", tokens: 0, tools: 0, ms: 0, t0: 0, t1: 0, shots: [], log: [], input: [] });
/* исправляет тот, кто делал сам результат: код, текст, заявки, предложение */
const WRITERS = ["frontend-developer", "copywriter", "automation-engineer", "sales-manager", "web-researcher", "animation-specialist"];
function author(p) {
  const w = p.nodes.filter(n => n.kind === "work" && n.agent !== "lead" && !isFix(n) && n.status !== "cancelled");
  const x = ["build", "text", "bot", "sales"].map(id => w.find(n => n.id === id)).find(Boolean) || WRITERS.map(a => w.find(n => n.agent === a)).find(Boolean);
  return { agent: x ? x.agent : "frontend-developer", model: x ? x.model : route("frontend-developer", MI[p.mode] === undefined ? "standard" : p.mode) };
}
function fail(p, id, o = {}) {
  norm(p); const n = by(p, id), dead = late(n); if (n.status !== "running" && !dead) throw Error(`Шаг ${id} не запущен: ${n.status}`);
  usage(p, n, o); n.err = String(o.err || "Без объяснения").slice(0, 600); note(n, "Ошибка: " + n.err);
  if (dead) return touch(p);
  if (++n.tries < 2) n.status = "ready"; else { n.status = "failed"; stop(p, `Шаг «${n.title}» не получился дважды: ${n.err.slice(0, 200)}`, "fail"); }
  return touch(p);
}
function log(p, id, text) { if (!String(text || "").trim()) throw Error("Нужен текст: --text"); note(by(p, id), text); p.at = now(); return p; }
function approve(p, id) {
  norm(p); const n = by(p, id); if (n.status !== "approval") throw Error("Шаг не ждёт разрешения");
  n.kind = "work"; n.gate = true; n.status = "ready"; note(n, "Владелец разрешил");
  if (p.status === "needs" && !p.nodes.some(x => x.status === "failed")) { p.status = "running"; p.ask = p.why = ""; }
  return touch(p);
}
function resume(p, o = {}) {
  norm(p); const g = p.grant || {}; delete p.grant;
  if (p.control !== "finish") p.control = "";
  if (["done", "cancelled"].includes(p.status)) return p;
  for (const k of ["calls", "tokens", "rework"]) { if (+o[k] > 0) p.limits[k] = +o[k]; if (+g[k] > 0 && Number.isFinite(+g[k])) p.limits[k] += Math.floor(+g[k]); }
  /* непринятая проверка не запускается заново: touch создаст исправление, а без свободного круга снова остановит */
  for (const n of p.nodes) if (n.status === "failed") { if (n.kind === "check" && n.verdict === "fix") n.status = "done"; else { n.status = "ready"; n.tries = 0; } }
  p.status = "running"; p.ask = p.why = ""; touch(p); next(p); return p;
}
function cancel(p) {
  norm(p); p.control = ""; delete p.grant; if (p.status === "done") return p;
  for (const n of p.nodes) if (!ok(n)) { if (n.status === "running") note(n, "Отменено во время работы"); n.status = "cancelled"; }
  p.status = "cancelled"; p.ask = p.why = ""; p.used = used(p); p.at = now(); return p;
}
function recover(p) { norm(p); let k = 0; for (const n of p.nodes) if (n.status === "running") { n.status = "ready"; n.err = "Прервано, запускается снова"; note(n, n.err); k++; } touch(p); return k; }
const line = p => { const d = p.nodes.filter(ok).length, u = used(p); return `${p.status} | ${p.type}/${p.mode} | ${d}/${p.nodes.length} шагов | запусков ${u.calls}/${p.limits.calls}, токенов ${u.tokens}/${p.limits.tokens}, кругов ${p.rounds}/${p.limits.rework}${p.ask ? " | ЖДЁТ: " + p.ask : ""}`; };
module.exports = { classify, plan, check, next, brief, start, finish, fail, approve, resume, cancel, recover, log, noPublish, used, touch, PLANS, LIMITS };

if (require.main === module) {
  const [cmd, file, ...rest] = process.argv.slice(2), o = {}, a = [];
  if (!cmd || cmd === "--help" || !file) { console.log(HELP); process.exit(cmd && cmd !== "--help" ? 2 : 0); }
  for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) { const k = rest[i].slice(2), v = rest[++i]; o[k] = o[k] === undefined ? v : [].concat(o[k], v); } else a.push(rest[i]);
  const read = f => { const t = fs.readFileSync(f, "utf8").trim(); try { return JSON.parse(t); } catch { return t.split("\n").filter(l => l.startsWith("{")).map(l => JSON.parse(l)); } };
  const un = x => { x = Array.isArray(x) ? x[0] : x; return x?.data || x || {}; };
  try {
    let p = un(read(file)), out = "";
    const set = o.settings ? un(read(o.settings)) : {}, mem = o.memory ? [].concat(read(o.memory)) : [];
    if (cmd !== "plan") norm(p);
    if (cmd === "plan") { plan(p, set); out = p.nodes.map(n => `${n.id}: ${n.title} [${n.agent}${n.model ? " " + n.model : ""}] после ${n.deps.join(", ") || "ничего"}`).join("\n"); }
    else if (cmd === "check") { const e = check(p); out = e.join("\n") || "План в порядке"; if (e.length) process.exitCode = 1; }
    else if (cmd === "next") { const r = next(p); out = r.map(n => `${n.id}: ${n.title} [${n.agent}${n.model ? " " + n.model : ""}]`).join("\n") || "Запускать нечего"; const u = used(p); if (u.tokens > p.limits.tokens * .8 || u.calls > p.limits.calls * .8) out += "\nВНИМАНИЕ: израсходовано больше 80% лимита"; }
    else if (cmd === "brief") out = brief(p, a[0], mem, o);
    else if (cmd === "start") start(p, a);
    else if (cmd === "finish") finish(p, a[0], o);
    else if (cmd === "fail") fail(p, a[0], o);
    else if (cmd === "log") log(p, a[0], o.text);
    else if (cmd === "nopublish") { if (p.control === "cancel") cancel(p); else noPublish(p); }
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
