#!/usr/bin/env node
/* Движок «Сделай за меня»: план, зависимости, лимиты, круги исправлений. Правила здесь, а не в памяти модели.
   Состояние проекта: один JSON-документ projects/<id> в базе «Штаба» и его копия в файле. */
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const HELP = `node .claude/tools/hq.cjs <команда> <файл проекта> [параметры]
  plan                 составить план по полям goal, mode, type; --settings файл
  check                проверить план: циклы, лишние зависимости, агенты, модели
  next                 что запускать сейчас (учитывает паузу, лимиты, параллельность)
  brief <шаг>          задание агенту: только нужное; --memory файл --commit хеш --write файл (можно несколько)
                       --since хеш: повторной проверке показать только изменения
  files <шаг>          какие файлы шаг меняет: --write файл (несколько), --tree папка отдельной копии. Два пишущих
                       шага сразу запустятся, только если файлы не пересекаются
  roles                каталог специалистов .claude/roles: кого можно поставить в шаг (agent specialist или
                       specialist-ro, role имя)
  start <шаг>...       отметить запуск; откажет при паузе, отмене и превышении лимитов
  finish <шаг>         --out "итог" [--tokens N --tools N --ms N --file путь=что --shot shots/x.jpg]
                       --usd N: расход по прайсу, считает usage.cjs
                       у проверки обязателен --verdict ok или fix, а для ok ещё --proof "что запускал: что увидел"
                       --find "замечание" (можно несколько): из него владелец сделает задачу одной кнопкой
  fail <шаг>           --err "что случилось" [--kind net|limit|access|tool|bad]
  log <шаг>            --text "что происходит": строка в журнал шага, хранятся последние 20
  approve <шаг>        владелец разрешил (только из чата сессии)
  pause | cancel       остановить: новые шаги не запускаются, идущие можно сдать
  resume               продолжить; прибавка к лимитам из поля grant {calls, tokens, rework},
                       либо новый лимит целиком: --calls N --tokens N --rework N;
                       ждёт с why "hold": снимает паузу со всех шагов
  nopublish            завершить без публикации (то же, что control "finish" в документе и next)
  recover              после сбоя: оборванные шаги снова готовы к запуску
  status               коротко, где проект; шаг дольше лимита времени и шаги на паузе
  order <указание.json> [--settings файл]
                       указание владельца одному шагу, документ orders/<id>
  spent <шаг>          --tokens N --tools N [--out "итог"]: расход остановленного шага, когда он стал известен

Указание: {kind, text, to, project, step, value, at}. Ответ: JSON {ok, do, patch, why, offer, step, agent, text}.
  do     что сделать главному агенту: send, передать text агенту через SendMessage; stop, остановить его через
         TaskStop, затем spent; start, выполнить next и запустить шаг; none, ничего. agent "lead": сделай сам.
  patch  поля для orders/<id>. Записывай только после того, как do выполнено на самом деле.
         У send нет doneAt: поставь его и result, когда агент ответил.
  offer  что предложить вместо отказа. При отказе проект не меняется, код выхода 0.
  say     идёт: send, и текст остаётся для повторного запуска; не начат или упал: в задание (brief); готов: отказ
  after   новый шаг тому же агенту после указанного (без step: после последней работы); кто ждал старый, ждёт и
          новый; пройденные проверки, итог и разрешение на публикацию нужны заново
  pause, resume   только незапущенный шаг (поле hold). Больше делать нечего: проект ждёт с why "hold"
  stop    идёт: stop, шаг встаёт на паузу, расход остаётся; не начат: отменён, зависимые идут без него
  retry   упавший или готовый шаг: прошлый итог в prev, проверки после него заново, лимиты и круги действуют
  assign  value: агент, только незапущенный шаг, кроме публикации. prio: value 1..9
  status  идёт: send с вопросом; иначе ответ сразу в result
  Повтор с тем же at второй раз не применяется: do "none", again true, was: что требовалось в первый раз.

Лимит времени шага: limits.ms в настройках или проекте, либо resume --ms N. next и status предупреждают, сами не останавливают.
Выбор модели: route в настройках. balanced: как обычно, с учётом models. custom: берёт models, остальное как обычно.
  cheap: на ступень дешевле, но проверки и концепция не ниже sonnet. best: везде opus. В cheap и best models не действует.
  Причина выбора в поле шага modelWhy.
Поле why говорит, почему проект ждёт: calls, tokens, rework, fail, plan, gate, hold.
Отменённый шаг, который успел поработать, принимает finish и fail: расход и файлы учтутся.
Документ из базы (с полями data и version) принимается как есть.`;
const AGENTS = { lead: 1, "web-researcher": 1, "creative-director": 1, "frontend-developer": 1, "animation-specialist": 1, "ui-ux-auditor": 1, "qa-engineer": 1, "independent-reviewer": 1, "performance-seo-specialist": 1, copywriter: 1, "automation-engineer": 1, "sales-manager": 1, specialist: 1, "specialist-ro": 1 };
/* каталог специалистов: карточки .claude/roles/*.md. Агент сам читает свою, в контекст остальных они не попадают */
const ROLE_DIR = path.join(__dirname, "..", "roles");
let CAT; const roles = () => CAT || (CAT = Object.fromEntries((fs.existsSync(ROLE_DIR) ? fs.readdirSync(ROLE_DIR) : []).filter(f => /^[a-z-]+\.md$/.test(f)).map(f => { const h = (fs.readFileSync(path.join(ROLE_DIR, f), "utf8").match(/^---\n([\s\S]*?)\n---/) || [])[1] || "", g = k => (h.match(new RegExp("^" + k + ":\\s*(.+)$", "m")) || [])[1]?.trim() || ""; return [f.slice(0, -3), { name: f.slice(0, -3), access: g("access"), model: g("model"), browser: g("browser") === "true", category: g("category"), use: g("use") }]; })));
const MODELS = ["haiku", "sonnet", "opus"];
/* быстро / обычно / глубоко */
const ROUTE = { "web-researcher": "sonnet sonnet sonnet", "sales-manager": "sonnet sonnet sonnet", "creative-director": "sonnet opus opus", "frontend-developer": "sonnet opus opus", "animation-specialist": "sonnet sonnet opus", copywriter: "sonnet opus opus", "automation-engineer": "sonnet opus opus", "ui-ux-auditor": "sonnet opus opus", "qa-engineer": "sonnet sonnet sonnet", "independent-reviewer": "sonnet opus opus", "performance-seo-specialist": "haiku sonnet sonnet" };
/* им нужен браузер: больше трёх сразу тормозят друг друга */
const BROWSER = ["ui-ux-auditor", "qa-engineer", "independent-reviewer", "performance-seo-specialist", "frontend-developer", "animation-specialist"], TABS = 3;
const LIMITS = { quick: { calls: 6, rework: 1, parallel: 2, tokens: 250000 }, standard: { calls: 12, rework: 2, parallel: 4, tokens: 900000 }, deep: { calls: 24, rework: 3, parallel: 6, tokens: 2000000 } };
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
  /* проверка готового без правок: итог это список замечаний, поэтому шаги обычные, а не приёмка */
  audit: [S("look", "Проверить вид на телефоне и компьютере", "ui-ux-auditor", [], "Список замечаний по важности со снимками"), S("qa", "Проверить кнопки, формы и ссылки", "qa-engineer", [], "Список ошибок с шагами"), S("client", "Прочитать глазами клиента", "independent-reviewer", [], "Замечания к текстам, ценам и обещаниям", "work", "standard"), S("speed", "Измерить скорость и поиск", "performance-seo-specialist", ["look", "qa", "client"], "Числа и правки", "work", "deep"), S("report", "Собрать список замечаний", "lead", ["speed", "look", "qa", "client"], "Один список по важности, без повторов")],
  research: [S("research", "Найти факты", "web-researcher", [], "Ответ со ссылками"), S("client", "Проверить выводы", "independent-reviewer", ["research"], "Принято или замечания", "check", "standard"), ...FIN(["client", "research"])]
};
/* критерии завершения по виду задачи: by это шаг, который их подтверждает. Отметку считает приложение по вердикту этого шага */
const CRIT = { auto: "Автопроверка прошла без ошибок", look: "Вид принят на телефоне и компьютере", qa: "Кнопки, формы и сбои проверены", client: "Тексты, цены и обещания верны", speed: "Скорость и поиск проверены" };
const crit = p => p.nodes.filter(n => n.kind === "check" && CRIT[n.id]).map(n => ({ t: CRIT[n.id], by: n.id }));
/* отчего сорвался запуск */
const FAILS = { net: "Связь или сервис", limit: "Лимит", access: "Нет доступа", tool: "Инструмент не сработал", bad: "Ответ не по делу", cut: "Прервано", other: "Другое" };
const why = (k, t) => FAILS[k] ? k : /лимит|limit|quota/i.test(t) ? "limit" : /сеть|связ|timeout|тайм-?аут|network|50\d|overload/i.test(t) ? "net" : /доступ|разреш|denied|permission|40[13]/i.test(t) ? "access" : "other";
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
  /* «ничего не меняй» не просьба изменить */
  const act = t.replace(/(?:ничего\s+)?не\s+(?:надо\s+|нужно\s+)?(?:меня|прав|исправ|трога|дела)[а-яё]*(?:\s+ничего)?/g, " ");
  const type = has(t, /^(?:пожалуйста,?\s+)?(?:провер[ьи]|протестируй|посмотри,? (?:как|что|работа)|оцени|проведи (?:аудит|проверку)|сделай (?:аудит|проверку)|аудит|проверка)(?![а-яё])/) && !has(act, B("исправ|почин|помен|замен|измен|добав|перепи|передела|обнов|улучш|сделай (?!аудит|проверку)")) ? "audit"
    : has(t, B("найди[^.!?]{0,40}клиент|разбери (?:сайт )?компани|возражен")) || has(t, /^(напиши|составь|подготовь)[^.!?]{0,30}(предложени|кп(?![а-я]))/) ? "client"
    : has(t, /^(узнай|сравни|исследуй|сколько )/) && !has(t, B("сделай|создай|разработай")) ? "research"
    : NEWSITE.some(x => has(t, x)) ? "website"
    : has(t, B("исправ|почин|ошибк|слома|слишком|поправ|(?:помен|замен|измен)(?![^.!?]*дизайн)|обнов[а-я]* [^.!?]{0,20}(?:цен|телефон|номер|адрес|график|прайс|меню|фото)|не (?:работа|нажима|откры|отправля|груз|загруж|видн|видно|показыва|помеща|влеза)|съехал|пропал")) ? "fix"
    : has(t, W("(?:чат-?|телеграм-?|telegram-?)?бот(?:а|у|ом|е|ы|ов|ам|ами|ах)?|bot")) || has(t, B("автоответ|уведомлен")) || has(t, /заявк.{0,40}(приход|присыл|telegram|телеграм)|(приход|присыл|telegram|телеграм).{0,40}заявк/) ? "bot"
    : has(t, B("коммерческ|предложени")) ? "client"
    : has(t, B("перевед|перевест|перевод|казахск|перепи|текст|заголов")) ? "text" : has(t, B("узнай|исслед|сравни|сколько стоит|конкурент|найди")) ? "research" : "page";
  return { type, mode: depth(type, t) };
}
/* цена ошибки. Высокий риск поднимает модель и добавляет проверку кода */
const RISKS = [["деньги", "оплат|платеж|платёж|деньг|денег|цен[аыуе](?![а-я])|прибыл|расход|финанс|счёт|счет(?![а-я])|предоплат"], ["данные клиентов", "персональн|данны[ехм][а-я]* клиент|баз[аыу] (?:данных|клиент)|телефон[а-я]* клиент|импорт|перенос|миграц"], ["удаление", "удал[иея]|очист|стереть|сбрось"], ["ключи и доступ", "ключ[а-я]* (?:api|доступа)|api[- ]?ключ|токен (?:бота|доступа)|секрет|парол|авториз|права доступа"], ["заявки", "заявк|webhook|telegram|телеграм"], ["публикация", "опублику|публикац|деплой|в main"]];
function risk(goal, type) {
  const t = String(goal).toLowerCase(), hit = RISKS.filter(([, r]) => has(t, B(r))).map(x => x[0]), code = ["website", "page", "fix", "bot"].includes(type);
  const level = !code ? "low" : hit.some(x => x !== "публикация" && x !== "заявки") || type === "bot" ? "high" : type === "website" || hit.length ? "mid" : "low";
  return { level, why: hit.length ? hit.join(", ") : type === "bot" ? "путь заявки" : "" };
}
/* глубина по виду задачи: вид мог выбрать владелец, а не classify */
function depth(type, goal) {
  const t = String(goal).toLowerCase().trim();
  return type === "website" ? (t.length > 90 || has(t, /премиальн|уникальн|полноценн|сложн|анимац/) ? "deep" : "standard") : type === "page" ? "standard" : t.length > 260 ? "standard" : "quick";
}
const now = () => Date.now();
/* режим экономии не трогает тех, кто отвечает за качество */
const GUARD = ["creative-director", "ui-ux-auditor", "qa-engineer", "independent-reviewer", "performance-seo-specialist"], ROUTES = ["cheap", "balanced", "best", "custom"];
/* модель и причина одной фразой. Причина начинается с имени модели: по нему видно, что модель потом сменили руками */
function pick(agent, mode, set, kind, role, hot) {
  if (role && roles()[role]) { const c = roles()[role], how = set?.route, m = how === "best" ? "opus" : hot && c.model !== "haiku" ? "opus" : c.model; return { model: m, modelWhy: m + ": " + (how === "best" ? "режим «лучшее качество»" : hot && m !== c.model ? "высокий риск" : "по карточке роли") }; }
  if (agent === "lead") return { model: "", modelWhy: "Делает главный агент на модели текущей сессии" };
  const usual = ROUTE[agent].split(" ")[MI[mode] ?? 1], how = ROUTES.includes(set?.route) ? set.route : "balanced", own = set?.models?.[agent], r = (model, why) => ({ model, modelWhy: model + ": " + why });
  if (how === "best") return r("opus", "режим «лучшее качество»");
  if (how === "cheap") return GUARD.includes(agent) || kind === "check" ? r(usual === "haiku" ? "sonnet" : usual, "режим экономии, но на концепции и проверках качества не экономим") : r(MODELS[Math.max(0, MODELS.indexOf(usual) - 1)], "режим экономии, на ступень дешевле обычной");
  if (hot && usual !== "opus" && how === "balanced" && !own && WRITERS.includes(agent)) return r("opus", "высокий риск");
  if (MODELS.includes(own)) return r(own, "выбрана в настройках для этой роли");
  return r(usual, (how === "custom" ? "своей модели для роли нет, взята обычная" : "обычная для роли") + ", глубина «" + ({ quick: "быстро", deep: "глубоко" }[mode] || "обычно") + "»");
}
function plan(p, set = {}) {
  if (!String(p.goal || "").trim()) throw Error("Нет цели проекта (goal)");
  const c = classify(p.goal);
  p.type = PLANS[p.type] ? p.type : c.type;
  p.asked = p.mode || set.mode || "auto"; p.mode = MI[p.asked] === undefined ? depth(p.type, p.goal) : p.asked;
  p.risk = risk(p.goal, p.type); const hot = p.risk.level === "high";
  const keep = PLANS[p.type].filter(s => MI[s.from] <= MI[p.mode]), ids = new Set(keep.map(s => s.id)), all = Object.fromEntries(PLANS[p.type].map(s => [s.id, s]));
  /* шаг выпал из режима: его зависимости переходят к следующему */
  const up = d => ids.has(d) ? [d] : all[d].deps.flatMap(up);
  p.nodes = keep.map((s, i) => ({ id: s.id, title: s.title, desc: "", agent: s.agent, ...pick(s.agent, p.mode, set, s.kind, "", hot), kind: s.kind, deps: [...new Set(s.deps.flatMap(up))], want: s.out, status: "planned", prio: i + 1, out: "", err: "", tries: 0, tokens: 0, tools: 0, ms: 0, t0: 0, t1: 0, shots: [], log: [], input: [] }));
  /* цена ошибки высокая: код читает ещё один человек со стороны. Ждут его все, кто ждал остальные проверки */
  const qa = p.nodes.find(n => n.id === "qa");
  if (hot && qa && roles()["code-reviewer"]) {
    const n = { ...blank(), id: "code", title: "Прочитать код глазами проверяющего", desc: "Риск: " + p.risk.why, agent: "specialist-ro", role: "code-reviewer", ...pick("specialist-ro", p.mode, set, "check", "code-reviewer", true), kind: "check", deps: [...qa.deps], want: "Принято или ошибки с местом в коде", prio: qa.prio };
    for (const x of p.nodes) if (x.deps.includes("qa") && x.id !== "code") x.deps.push("code");
    p.nodes.splice(p.nodes.indexOf(qa) + 1, 0, n); p.nodes.forEach((x, i) => x.prio = i + 1);
  }
  /* лишние зависимости: если путь уже есть через другой шаг */
  for (const n of p.nodes) n.deps = n.deps.filter(d => !n.deps.some(o => o !== d && reach(p, o, d)));
  const own = Object.fromEntries(Object.entries(set.limits || {}).filter(([, v]) => v > 0));
  p.limits = { ...LIMITS[p.mode], ...own, ...(p.limits || {}) };
  p.route = ROUTES.includes(set.route) ? set.route : "balanced"; p.rounds = 0; p.crit = [...crit(p), ...arr(p.crit).filter(x => x.t && !x.by)]; hist(p, `План составлен, шагов: ${p.nodes.length}`); p.files = p.files || []; p.approve = p.approve ?? set.approve ?? true;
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
    if (/^specialist/.test(n.agent)) { const c = roles()[n.role]; if (!c) e.push(`${n.id}: нет роли ${n.role || "(пусто)"} в .claude/roles`); else if ((c.access === "write") !== (n.agent === "specialist")) e.push(`${n.id}: роли ${n.role} нужен агент ${c.access === "write" ? "specialist" : "specialist-ro"}`); }
    for (const d of n.deps) { if (!p.nodes.some(x => x.id === d)) e.push(`${n.id}: нет зависимости ${d}`); else if (reach(p, d, n.id)) e.push(`${n.id}: замкнутый круг через ${d}`); }
  }
  if (!p.nodes.length) e.push("В плане нет шагов");
  return e;
}
/* старые документы и шаги, добавленные владельцем: недостающие поля */
function norm(p) {
  p.nodes = Array.isArray(p.nodes) ? p.nodes : []; p.files = p.files || []; p.rounds = p.rounds || 0; p.why = p.why || "";
  p.limits = { ...(LIMITS[p.mode] || LIMITS.standard), ...(p.limits || {}) };
  for (const n of p.nodes) { for (const k of ["deps", "shots", "log", "input"]) if (!Array.isArray(n[k])) n[k] = []; for (const k of ["tries", "tokens", "tools", "ms", "t0", "t1"]) n[k] = +n[k] || 0; n.kind = n.kind || "work";
    if (n.model && n.modelWhy && !String(n.modelWhy).startsWith(n.model + ":")) n.modelWhy = n.model + ": выбрана вручную"; }
  const zero = p.nodes.some(n => n.prio === 0) ? 1 : 0; let max = Math.max(0, ...p.nodes.map(n => +n.prio || 0)) + zero;
  for (const n of p.nodes) n.prio = Number.isFinite(n.prio) ? Math.max(1, n.prio + zero) : ++max;
  return p;
}
const note = (n, text) => { n.log = [...(Array.isArray(n.log) ? n.log : []), { t: now(), text: String(text).replace(/\s+/g, " ").replace(/^(.{0,280})(?:\s.*)?$/, "$1").slice(0, 280) + (String(text).replace(/\s+/g, " ").length > 280 ? "…" : "") }].slice(-20); };
const ok = n => n.status === "done" || n.status === "cancelled";
const used = p => ({ calls: p.nodes.reduce((s, n) => s + (n.agent === "lead" ? 0 : n.runs || 0), 0), tokens: p.nodes.reduce((s, n) => s + (n.tokens || 0), 0), usd: Math.round(p.nodes.reduce((s, n) => s + (n.usd || 0), 0) * 100) / 100 });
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
    n.status = !n.hold && n.deps.every(d => opens(p, d, n)) ? n.kind === "gate" ? "approval" : "ready" : "planned";
    n.input = n.deps.map(d => p.nodes.find(x => x.id === d)).filter(d => d && d.status === "done").map(d => d.title);
  }
  if (p.status === "running" && p.nodes.length) {
    if (p.nodes.every(ok)) { p.status = "done"; p.doneAt = now(); p.ask = p.why = ""; hist(p, "Все шаги закончены, проект ждёт приёмки"); }
    else if (!held(p).length && p.nodes.some(n => n.status === "approval") && !p.nodes.some(n => ["running", "ready"].includes(n.status))) stop(p, "Готово. Разрешите публикацию в чате Claude Code или завершите без неё", "gate");
    else if (!p.nodes.some(n => ["running", "ready"].includes(n.status)) && held(p).length) stop(p, `На паузе: ${held(p).map(n => "«" + n.title + "»").join(", ")}. Больше запускать нечего. Продолжить?`, "hold");
  }
  p.used = used(p); p.at = now(); return p;
}
const held = p => p.nodes.filter(n => n.hold && !ok(n));
const stop = (p, ask, why) => { if (p.status !== "needs" || p.ask !== ask) hist(p, "Нужно решение: " + ask); p.status = "needs"; p.ask = ask; p.why = why; return []; };
/* владелец решил не публиковать: шаги публикации отменяются, остальное доделывается */
function noPublish(p) {
  p.control = ""; norm(p);
  for (const n of p.nodes) if (gate(n) && !ok(n) && n.status !== "running") { n.status = "cancelled"; note(n, "Завершено без публикации"); }
  if (p.nodes.length && p.nodes.every(ok) && p.status !== "cancelled") { if (p.status !== "done") { p.doneAt = now(); hist(p, "Завершён без публикации", "user"); } p.status = "done"; p.ask = p.why = ""; }
  else if (p.status === "needs" && ["gate", "hold"].includes(p.why)) { p.status = "running"; p.ask = p.why = ""; }
  return touch(p);
}
const busy = p => p.nodes.filter(n => n.status === "running" && n.agent !== "lead").length;
const over = (p, k) => k === "tokens" ? `Лимит токенов исчерпан: ${used(p).tokens} из ${p.limits.tokens}. Продолжить?` : `Лимит запусков исчерпан: ${used(p).calls} из ${p.limits.calls}. Продолжить?`;
function next(p) {
  norm(p);
  if (p.control === "cancel") { cancel(p); return []; }
  if (p.control === "pause") { if (["running", "needs", "paused"].includes(p.status)) { if (p.status !== "paused") hist(p, "Проект на паузе", "user"); p.status = "paused"; } else p.control = ""; return []; }
  if (p.control === "finish") noPublish(p);
  if (p.status !== "running") return [];
  const e = check(p); if (e.length) return stop(p, "План с ошибкой: " + e[0], "plan");
  touch(p); if (p.status !== "running") return [];
  const u = used(p), run = busy(p), ready = p.nodes.filter(n => n.status === "ready").sort((a, b) => a.prio - b.prio);
  if (!ready.length) return [];
  if (u.tokens >= p.limits.tokens) return stop(p, over(p, "tokens"), "tokens");
  if (p.limits.usd > 0 && u.usd >= p.limits.usd) return stop(p, `Расход по прайсу дошёл до предела: $${u.usd} из $${p.limits.usd}. Продолжить?`, "usd");
  const own = ready.filter(n => n.agent === "lead"), help = ready.filter(n => n.agent !== "lead"), left = p.limits.calls - u.calls;
  if (help.length && left <= 0 && !own.length && !p.nodes.some(n => n.status === "running")) return stop(p, over(p, "calls"), "calls");
  return [...own, ...free(p, help)];
}
/* кого можно запустить прямо сейчас: свободные места, не больше трёх с браузером, и никто не берёт занятые файлы */
function free(p, help) {
  const out = []; let room = Math.max(0, Math.min(p.limits.calls - used(p).calls, p.limits.parallel - busy(p))), tabs = TABS - p.nodes.filter(n => n.status === "running" && browser(n)).length;
  for (const n of help) { if (room <= 0) break; if (browser(n) && tabs <= 0 || clash(p, n, out)) continue; out.push(n); room--; if (browser(n)) tabs--; }
  return out;
}
const browser = n => BROWSER.includes(n.agent) || !!roles()[n.role]?.browser;
/* замок: два шага не пишут в один файл или папку. Отдельная копия (tree) замок снимает, сливает её главный */
const writes = n => n.kind === "work" && (WRITERS.includes(n.agent) || n.agent === "specialist");
const tidy = f => String(f).trim().replace(/^\.\//, "").replace(/\/+$/, "");
const same = (a, b) => a === b || a.startsWith(b + "/") || b.startsWith(a + "/");
function clash(p, n, more = []) {
  if (!writes(n)) return "";
  for (const x of [...p.nodes.filter(y => y.status === "running"), ...more]) {
    if (x === n || !writes(x) || (n.tree || "") !== (x.tree || "")) continue;
    const a = arr(n.write).map(tidy), b = arr(x.write).map(tidy);
    if (!a.length || !b.length) return `Шаги ${x.id} и ${n.id} оба пишут, а файлы не названы. Укажи обоим: files <шаг> --write файл, или отдельную копию --tree`;
    const f = a.find(i => b.some(j => same(i, j))); if (f) return `Файл ${f} сейчас правит шаг ${x.id}. Дождись его или дай отдельную копию: files ${n.id} --tree папка`;
  }
  return "";
}
function files(p, id, o = {}) {
  const n = by(p, id); if (n.status === "running") throw Error(`Шаг ${id} уже идёт, файлы не меняем`);
  if (o.write !== undefined) n.write = [].concat(o.write).flatMap(x => String(x).split(",")).map(tidy).filter(Boolean); if (o.tree !== undefined) n.tree = String([].concat(o.tree).pop() || "").trim(); p.at = now(); return p;
}
/* история проекта: только то, что случилось. who: user, если решил владелец */
function hist(p, text, who = "") { p.hist = [...arr(p.hist), { at: now(), t: String(text).replace(/\s+/g, " ").slice(0, 300), ...(who ? { who } : {}) }].slice(-80); }
const texts = v => Array.isArray(v) ? v.filter(x => x && x.text) : [];
const words = s => new Set(String(s).toLowerCase().match(/[а-яёa-z0-9]{4,}/g)?.map(w => w.slice(0, 6)) || []);
function brief(p, id, memory = [], o = {}) {
  norm(p);
  const list = v => [].concat(v || []).flatMap(x => String(x).split(",")).map(x => x.trim()).filter(Boolean), write = list(o.write), commit = String([].concat(o.commit || "").pop()).trim();
  const base = p.base && typeof p.base === "object" ? p.base : null;
  const n = by(p, id), old = n.prev && typeof n.prev === "object" ? n.prev : null, from = old ? old.id : n.prev, was = from && p.nodes.find(x => x.id === from), w = words(p.goal + " " + n.title + " " + n.desc);
  const mem = memory.map(m => m.data || m).map(m => [m, [...words(m.text)].filter(x => w.has(x)).length + (m.kind === "rule" ? 9 : 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).filter((x, i, l) => x[0].kind === "rule" || i < 6 + l.filter(y => y[0].kind === "rule").length);
  return [`Проект: ${p.title || p.goal.slice(0, 80)}`, `Просьба владельца дословно: ${p.goal}`,
    base && `Это доработка проекта «${base.title || ""}». ${base.goal ? "Первая просьба: " + String(base.goal).slice(0, 600) + ". " : ""}${base.report ? "Прошлый итог: " + String(base.report).slice(0, 1200) : ""}`, base && base.why && `Почему владелец вернул: ${String(base.why).slice(0, 1200)}`,
    arr(p.crit).length && (n.kind === "check" || n.id === "report" || n.deps.length === 0) && "Критерии завершения: " + arr(p.crit).filter(x => x.t).map(x => x.t).join("; "), n.role && `Твоя роль: ${n.role}. Сначала прочитай .claude/roles/${n.role}.md и следуй ей`, `Твой шаг: ${n.title}`, n.desc && `Уточнение: ${n.desc}`, texts(n.orders).length && "Указания владельца, новое важнее старого:\n" + texts(n.orders).map(x => "- " + x.text).join("\n"), `Вернуть: ${n.want}`,
    commit && `Коммит: ${commit}${n.kind === "check" ? ". Проверяй его, а не рабочую папку" : ""}`, n.tree && `Работай только в копии ${n.tree}, основную папку не трогай`, (write.length || arr(n.write).length) && `Менять можно только эти файлы: ${(write.length ? write : n.write).join(", ")}`,
    !old && n.runs > 0 && arr(n.log).some(x => /^(Остановлен владельцем|Прервано)/.test(String(x.text))) && "Шаг уже начинали и прервали до итога: в файлах могли остаться правки. Сначала посмотри, что изменено, и продолжи с этого места",
    n.own && texts(p.nodes.find(x => x.id === n.own)?.orders).length && "Прежние указания владельца к этой работе:\n" + texts(p.nodes.find(x => x.id === n.own).orders).map(x => "- " + x.text).join("\n"),
    old && (old.out || old.err) && `Шаг уже запускали, прошлый итог: ${String(old.out || "ошибка: " + old.err).slice(0, 1200)}`,
    was && `Прошлые замечания, проверь каждое: ${was.out}`, was && String(o.since || "") && `Смотри только изменения и то, что они задели: git diff ${o.since} ${commit || "HEAD"}`, was && p.nodes.filter(x => isFix(x) && x.deps.includes(was.id) && x.out).map(x => `Что исправлено: ${x.out}`).join("\n"),
    ...n.deps.map(d => by(p, d)).filter(d => d.out).map(d => `Из шага «${d.title}»: ${isFix(n) ? d.out : d.out.slice(0, 1200)}`),
    p.files.length && "Файлы проекта: " + p.files.map(f => f.path).join(", "), mem.length && "Память проекта:\n" + mem.map(([m]) => "- " + String(m.text).slice(0, 300)).join("\n"),
    n.kind === "check" ? "Ответ до 300 слов: вердикт, замечания, затем доказательства: что запускал и что увидел, что не проверено." : "Ответ до 250 слов, выводы вперёд."].filter(Boolean).join("\n");
}
const key = (p, n) => crypto.createHash("sha1").update([n.agent, n.title, n.desc, p.goal, ...n.deps.map(d => by(p, d).out), ...texts(n.orders).map(x => x.text), ...(n.salt ? [n.salt] : [])].join("|")).digest("hex").slice(0, 12);
function start(p, ids) {
  norm(p); ids = [...new Set(ids)];
  if (p.control || p.status !== "running") throw Error(p.control === "cancel" || p.status === "cancelled" ? "Проект отменён" : p.control === "pause" || p.status === "paused" ? "Проект на паузе" : p.control ? "Сначала выполните next: есть команда владельца" : `Проект не в работе: ${p.status}${p.ask ? ". " + p.ask : ""}`);
  /* сначала проверяем все шаги, потом меняем: отказ не оставляет половину запущенной */
  let calls = used(p).calls, run = busy(p); const ready = {}, got = [];
  for (const id of ids) {
    const n = by(p, id); if (n.status !== "ready") throw Error(n.hold ? `Шаг ${id} на паузе по указанию владельца` : `Шаг ${id} не готов: ${n.status}`);
    ready[id] = p.nodes.find(x => x !== n && x.status === "done" && x.key && x.key === key(p, n) && n.kind === "work"); if (ready[id]) continue;
    if (used(p).tokens >= p.limits.tokens) throw Error(over(p, "tokens"));
    if (n.agent === "lead") continue;
    if (p.limits.usd > 0 && used(p).usd >= p.limits.usd) throw Error("Расход по прайсу дошёл до предела: $" + p.limits.usd);
    if (++calls > p.limits.calls) throw Error(`Лимит запусков: ${p.limits.calls}, шаг ${id} в него не помещается`);
    const c = clash(p, n, got); if (c) throw Error(c); got.push(n);
    if (++run > p.limits.parallel) throw Error(`Одновременно можно не больше ${p.limits.parallel}, шаг ${id} подождёт`);
  }
  for (const id of ids) {
    const n = by(p, id), s = ready[id];
    if (s) { n.status = "done"; n.out = s.out; n.reused = s.id; n.t0 = n.t1 = now(); note(n, `Взят готовый итог шага «${s.title}»`); continue; }
    n.status = "running"; n.key = key(p, n); n.runs = (n.runs || 0) + 1; n.t0 = now(); n.t1 = 0; n.err = ""; note(n, n.runs > 1 ? "Запуск, попытка " + n.runs : "Запуск");
  }
  return touch(p);
}
function usage(p, n, o) {
  n.tokens += +o.tokens || 0; n.tools += +o.tools || 0; if (+o.usd > 0) n.usd = Math.round(((n.usd || 0) + +o.usd) * 100) / 100; n.ms += +o.ms || (n.t0 && now() - n.t0) || 0; n.t1 = now();
  for (const f of [].concat(o.file || [])) { const [path, ...w] = f.split("="); if (!p.files.some(x => x.path === path)) p.files.push({ path, what: w.join("=") }); }
  n.shots.push(...[].concat(o.shot || []));
  /* замечания отдельными строками: из каждого владелец может сделать задачу */
  const f = [].concat(o.find || []).map(x => String(x).trim().slice(0, 400)).filter(Boolean); if (f.length) n.finds = [...arr(n.finds), ...f.map(t => ({ t }))].slice(-40);
}
/* отменён во время работы: отчёт ещё не приходил */
const late = n => n.status === "cancelled" && n.t0 && !n.t1;
function finish(p, id, o = {}) {
  norm(p); const n = by(p, id), out = String(o.out || "").trim();
  if (late(n)) { usage(p, n, o); n.out = out.slice(0, 3000); note(n, "Отчёт после отмены: " + (out || "без итога")); return touch(p); }
  if (n.status !== "running") throw Error(`Шаг ${id} не запущен: ${n.status}`);
  if (!out) throw Error("Нужен итог шага: --out");
  if (n.kind === "check" && !["ok", "fix"].includes(o.verdict)) throw Error("Это проверка: нужен --verdict ok или fix");
  const proof = [].concat(o.proof || []).map(x => String(x).trim().slice(0, 300)).filter(Boolean);
  if (n.kind === "check" && o.verdict === "ok" && !proof.length) throw Error("Принято без доказательства не бывает: --proof \"что запускал: что увидел\"");
  if (proof.length) n.proof = [...arr(n.proof), ...proof].slice(-20);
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
  hist(p, `Круг исправлений ${p.rounds + 1}: не приняли ${bad.map(x => "«" + x.title + "»").join(", ")}`);
  const k = ++p.rounds, fid = "fix" + k, aid = "auto-" + k, base = x => x.id.replace(/-\d+$/, ""), swap = (a, b) => { for (const y of p.nodes) if (y.id !== fid && y.deps.includes(a)) y.deps = y.deps.map(d => d === a ? b : d); };
  /* первый круг чинит та же модель, второй и дальше на ступень сильнее */
  const who = author(p), up = k > 1 && MODELS[MODELS.indexOf(who.model) + 1]; if (up) Object.assign(who, { model: up, modelWhy: up + ": прошлый круг не приняли" });
  p.nodes.push({ ...who, ...blank(), id: fid, title: "Исправить замечания, круг " + k, desc: "Исправь все замечания проверяющих разом.", kind: "work", deps: bad.map(x => x.id), want: "Что исправлено по каждому замечанию", prio: n.prio });
  /* предложения и исследования страниц не меняют, автопроверка им не нужна */
  const auto = p.nodes.some(x => base(x) === "auto") || !["client", "research"].includes(p.type);
  if (auto) p.nodes.push({ ...blank(), id: aid, title: "Повторить автопроверку, круг " + k, desc: "", agent: "lead", ...pick("lead"), kind: "check", deps: [fid], want: "check.js и first без ошибок, коммит", prio: n.prio });
  for (const x of bad) {
    if (base(x) === "auto") { swap(x.id, aid); continue; }
    const id = base(x) + "-" + (k + 1); swap(x.id, id);
    p.nodes.push({ ...x, ...blank(), id, prev: x.id, title: x.title.replace(/, повтор$/, "") + ", повтор", deps: [auto ? aid : fid] });
  }
}
const blank = () => ({ status: "planned", out: "", err: "", verdict: "", reused: "", prev: "", salt: "", hold: false, gate: false, tries: 0, runs: 0, key: "", tokens: 0, usd: 0, tools: 0, ms: 0, t0: 0, t1: 0, shots: [], log: [], input: [] });
/* исправляет тот, кто делал сам результат: код, текст, заявки, предложение */
const WRITERS = ["frontend-developer", "copywriter", "automation-engineer", "sales-manager", "web-researcher", "animation-specialist"];
function author(p) {
  const w = p.nodes.filter(n => n.kind === "work" && n.agent !== "lead" && !isFix(n) && n.status !== "cancelled");
  const x = ["build", "text", "bot", "sales"].map(id => w.find(n => n.id === id)).find(Boolean) || WRITERS.map(a => w.find(n => n.agent === a)).find(Boolean);
  if (!x) return { agent: "frontend-developer", ...pick("frontend-developer", p.mode, { route: p.route }) };
  return { agent: x.agent, model: x.model, modelWhy: x.model ? x.model + ": та же, что у автора результата" : "" };
}
function fail(p, id, o = {}) {
  norm(p); const n = by(p, id), dead = late(n); if (n.status !== "running" && !dead) throw Error(`Шаг ${id} не запущен: ${n.status}`);
  usage(p, n, o); n.err = String(o.err || "Без объяснения").slice(0, 600); n.fails = [...arr(n.fails), { at: now(), kind: why(o.kind, n.err), text: n.err.slice(0, 200) }].slice(-20); note(n, "Ошибка: " + n.err);
  if (dead) return touch(p);
  const up = n.fails.at(-1).kind === "bad" && MODELS[MODELS.indexOf(n.model) + 1]; if (up && n.model) Object.assign(n, { model: up, modelWhy: up + ": прошлая попытка не по делу" });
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
  if (+o.ms > 0) p.limits.ms = +o.ms;
  if (p.status === "needs" && p.why === "hold") for (const n of held(p)) { n.hold = false; note(n, "Пауза снята"); }
  const lim = { ...p.limits }, from = p.status;
  for (const k of ["calls", "tokens", "rework", "usd"]) { if (+o[k] > 0) p.limits[k] = +o[k]; if (+g[k] > 0 && Number.isFinite(+g[k])) p.limits[k] = (+p.limits[k] || 0) + Math.floor(+g[k]); }
  /* непринятая проверка не запускается заново: touch создаст исправление, а без свободного круга снова остановит */
  for (const n of p.nodes) if (n.status === "failed") { if (n.kind === "check" && n.verdict === "fix") n.status = "done"; else { n.status = "ready"; n.tries = 0; } }
  const up = [["calls", "запусков"], ["tokens", "токенов"], ["rework", "кругов исправлений"], ["usd", "$ по прайсу"]].filter(([k]) => p.limits[k] !== lim[k]).map(([k, t]) => `${t} ${lim[k] ?? "без предела"} → ${p.limits[k]}`);
  hist(p, (from === "review" ? "План запущен" : "Работа продолжена") + (up.length ? ". Лимит: " + up.join(", ") : ""), "user");
  p.status = "running"; p.ask = p.why = ""; touch(p); next(p); return p;
}
function cancel(p) {
  norm(p); p.control = ""; delete p.grant; if (p.status === "done") return p;
  for (const n of p.nodes) if (!ok(n)) { if (n.status === "running") note(n, "Отменено во время работы"); n.status = "cancelled"; }
  if (p.status !== "cancelled") hist(p, "Проект остановлен", "user");
  p.status = "cancelled"; p.ask = p.why = ""; p.used = used(p); p.at = now(); return p;
}
function recover(p) { norm(p); let k = 0; for (const n of p.nodes) if (n.status === "running") { n.status = "ready"; n.err = "Прервано, запускается снова"; n.fails = [...arr(n.fails), { at: now(), kind: "cut", text: n.err }].slice(-20); note(n, n.err); k++; } touch(p); return k; }
/* расход остановленного шага приходит позже остановки; время уже посчитано */
function spent(p, id, o = {}) {
  norm(p); const n = by(p, id), { ms, t1 } = n, out = String(o.out || "").trim();
  if (n.status === "running") throw Error("Шаг ещё идёт: расход укажите в finish или fail"); if (!n.runs) throw Error("Шаг не запускался");
  if (!out && !(+o.tokens > 0) && !(+o.tools > 0)) throw Error("Нужен расход или итог: --tokens, --tools, --out");
  usage(p, n, o); n.ms = ms; n.t1 = t1;
  if (out) { n.prev = { id: prevId(n), out: out.slice(0, 3000), verdict: "", err: "", at: now() }; note(n, "Успел сдать до остановки: " + out); }
  return touch(p);
}

/* ---- указания владельца одному шагу ---- */
const KINDS = ["say", "status", "pause", "resume", "stop", "retry", "assign", "prio", "after"], TEXT = 2000;
const waiting = n => ["planned", "ready", "approval"].includes(n.status), dead = n => ["failed", "blocked"].includes(n.status);
const prevId = n => n.prev && typeof n.prev === "object" ? n.prev.id || "" : n.prev || "";
const names = l => l.map(n => "«" + n.title + "»").join(", "), min = ms => Math.max(1, Math.round(ms / 6e4));
const no = (why, offer = []) => ({ ok: false, do: "none", why, offer });
const yes = (result, x = {}) => ({ ok: true, do: "none", result, ...x });
const after = (p, id) => p.nodes.filter(x => x.id !== id && x.status !== "cancelled" && reach(p, x.id, id));
/* замечания этой проверки уже забрал шаг исправления */
const taken = (p, n) => p.nodes.find(x => isFix(x) && x.deps.includes(n.id));
const open = (p, l) => l.find(x => x.kind === "check" && x.verdict === "fix" && !taken(p, x));
function again(n, at) {
  if (n.out || n.err) n.prev = { id: prevId(n), out: n.out || "", verdict: n.verdict || "", err: n.err || "", at: n.t1 };
  Object.assign(n, { status: "planned", out: "", err: "", verdict: "", reused: "", key: "", tries: 0, t0: 0, t1: 0, hold: false, salt: String(at) });
}
/* результат шага id изменится: проверки и итог после него нужны заново, разрешение на публикацию тоже. Ждать будут шаг wait */
function redo(p, id, wait, at) {
  const l = after(p, id).filter(x => !reach(p, wait, x.id)), reset = [];
  for (const x of l) {
    if (gate(x) && x.status !== "running") x.kind = "gate";
    if (x.status === "done" && (x.kind === "check" ? x.verdict !== "fix" : x.id === "report" || gate(x))) { again(x, at); note(x, "Нужно заново: меняется результат, от которого зависит шаг"); reset.push(x); }
  }
  for (const x of l) if (waiting(x) && !x.deps.includes(wait) && x.deps.every(d => ok(by(p, d)))) x.deps.push(wait);
  return { reset, run: l.filter(x => x.status === "running"), kept: l.filter(x => x.status === "done" && x.kind === "work" && !isFix(x)) };
}
/* проект стоял только из-за того, что изменило указание */
function wake(p) {
  if (p.control) return;
  if (p.status === "done" || p.status === "needs" && (["gate", "hold"].includes(p.why) || ["fail", ""].includes(p.why) && !p.nodes.some(dead))) { p.status = "running"; p.ask = p.why = ""; }
}
const can = (p, n) => p.status === "running" && !p.control && n.status === "ready" && used(p).tokens < p.limits.tokens && !(p.limits.usd > 0 && used(p).usd >= p.limits.usd) && (n.agent === "lead" || free(p, p.nodes.filter(x => x.status === "ready" && x.agent !== "lead").sort((a, b) => a.prio - b.prio)).includes(n));
function queued(p, n, text) {
  const go = can(p, n), w = n.deps.map(d => by(p, d)).filter(d => !ok(d)), pre = p.control === "pause" || p.status === "paused" ? "Начнётся, когда снимешь проект с паузы" : p.status === "review" ? "Начнётся, когда запустишь план" : p.status === "needs" ? "Проект ждёт ответа: " + p.ask : n.status === "approval" ? "Ждёт разрешения в чате" : w.length ? "Начнётся после: " + names(w) : go ? "Можно запускать" : "Ждёт очереди: свободных запусков сейчас нет";
  return yes(text + ". " + pre, { do: go ? "start" : "none" });
}
function state(p, n) {
  const t = p.status === "cancelled" ? " Проект остановлен." : p.status === "paused" || p.control === "pause" ? " Проект на паузе." : "";
  if (n.status === "done") return (n.verdict === "fix" ? "Проверка закончена, есть замечания: " : n.verdict === "ok" ? "Проверка закончена, принято: " : "Готово: ") + n.out.slice(0, 600);
  if (n.status === "cancelled") return "Шаг отменён." + t;
  if (dead(n)) return "Остановился" + (n.err ? " после ошибки: " + n.err.slice(0, 300) : ": замечания остались после всех кругов исправлений") + "." + t;
  if (n.hold) return "На паузе по твоему указанию." + t;
  if (n.status === "approval") return "Ждёт разрешения на публикацию в чате." + t;
  const w = n.deps.map(d => by(p, d)).filter(d => !opens(p, d.id, n));
  return (w.length ? "Ещё не начат, ждёт: " + names(w) : "Ещё не начат, готов к запуску") + "." + t;
}
function apply(p, o, step, set) {
  const { kind, at } = o, text = String(o.text ?? "").trim(), hasStep = !!step;
  if (["say", "after"].includes(kind) && !text) return no("Указание пустое");
  if (text.length > TEXT) return no(`Указание длиннее ${TEXT} знаков: ${text.length}. Сократи его`);
  if (!step && ["say", "status"].includes(kind) && o.to) { const l = p.nodes.filter(n => n.agent === o.to), r = l.filter(n => n.status === "running"), w = l.filter(waiting); step = r.length === 1 ? r[0].id : !r.length && w.length === 1 ? w[0].id : ""; }
  if (!step && kind === "after") step = p.nodes.filter(n => n.kind === "work" && !gate(n) && n.id !== "report" && n.agent !== "lead" && n.status !== "cancelled").at(-1)?.id;
  if (!step) return kind === "status" && !o.to ? yes(line(p)) : no("Непонятно, какому шагу указание: выбери шаг", p.nodes.length ? ["after", "status"] : []);
  let n = p.nodes.find(x => x.id === step); if (!n) return no("Нет шага " + step);
  const s = n.status, T = "«" + n.title + "»", say = () => { n.orders = [...texts(n.orders), { at, text }].slice(-20); };
  const tell = t => yes("", { do: "send", agent: n.agent, text: t, step: n.id });
  if (kind === "status") return s === "running" ? tell("Владелец спрашивает о состоянии. Ответь коротко: что сделано, что делаешь сейчас, что мешает. Затем продолжай." + (text ? " Вопрос: " + text : "")) : yes(state(p, n), { step: n.id });
  if (kind === "stop" && (s === "running" || late(n))) {
    n.ms += n.t0 ? now() - n.t0 : 0; n.t1 = now(); note(n, "Остановлен владельцем"); if (s === "running") { n.status = "planned"; n.hold = true; n.key = ""; }
    return yes(`Шаг ${T} остановлен${s === "running" ? " и стоит на паузе" : ""}. Расход учтён, сделанное до остановки могло остаться в файлах`, { do: "stop", agent: n.agent });
  }
  if (p.status === "cancelled" || p.control === "cancel") return no("Проект остановлен, шаги больше не запускаются. Нужен новый проект");
  if (s === "cancelled" && kind !== "after") return no(`Шаг ${T} отменён`, ["after"]);
  if (kind === "say") {
    if (s === "done") return no("Шаг уже готов, изменить его указанием нельзя", ["after", "retry"]);
    if (dead(n) && n.verdict === "fix") return no("Проверка закончена, её замечания ждут круга исправлений");
    say(); note(n, "Указание владельца: " + text); if (s === "running") return tell(text);
    if (gate(n)) n.kind = "gate";
    return yes(dead(n) ? `Добавлено к заданию шага ${T}. Он остановился после ошибки, агент увидит указание после «Повторить»` : `Добавлено к заданию шага ${T}: агент увидит его при запуске`);
  }
  if (kind === "after") {
    if (n.kind === "check" && n.verdict === "fix") { const f = taken(p, n); if (!f) return no(`У проверки ${T} есть замечания, сначала их исправят`); n = f; }
    const mine = p.nodes.filter(x => x.own === n.id && x.status !== "cancelled"), title = text.split("\n")[0], short = title.length > 80 ? title.slice(0, 80).replace(/\s+\S*$/, "") + "…" : title;
    let k = 1; while (p.nodes.some(x => x.id === "own" + k)) k++;
    const x = { ...blank(), id: "own" + k, own: n.id, title: short, desc: text, agent: n.agent, ...(n.role ? { role: n.role } : {}), model: n.model, modelWhy: n.model ? n.model + `: та же, что у шага ${"«" + n.title + "»"}` : "", kind: gate(n) ? "gate" : "work", want: "Что сделано по указанию и как проверено", prio: n.prio, salt: String(at) };
    x.deps = [n.id, ...mine.map(m => m.id)]; const need = x.deps; x.deps = need.filter(d => !need.some(q => q !== d && reach(p, q, d)));
    const wait = p.nodes.filter(y => waiting(y) && y.deps.includes(n.id) && !mine.includes(y)); p.nodes.push(x); note(x, "Добавлен по указанию владельца");
    const r = redo(p, n.id, x.id, at); for (const y of wait) if (!y.deps.includes(x.id) && !reach(p, x.id, y.id)) y.deps.push(x.id);
    wake(p); touch(p);
    return { ...queued(p, x, `Добавлен шаг «${short}» после «${n.title}»` + (r.reset.length ? ". Заново пройдут: " + names(r.reset) : "") + (r.run.length ? `. Уже идёт и новую задачу не увидит: ${names(r.run)}` : "")), step: x.id };
  }
  if (kind === "pause") {
    if (s === "running") return no("Агент уже работает: посреди работы его можно только остановить", ["stop", "after"]);
    if (s === "done") return no("Шаг уже готов", ["after", "retry"]); if (dead(n)) return no("Шаг и так стоит", n.verdict === "fix" ? [] : ["retry"]);
    n.hold = true; note(n, "Пауза по указанию владельца"); wake(p); return yes(`Шаг ${T} на паузе и не запустится, пока её не снимешь`);
  }
  if (kind === "resume") {
    if (!n.hold) return no("Шаг не на паузе", dead(n) && n.verdict !== "fix" ? ["retry"] : s === "done" ? ["after", "retry"] : []);
    n.hold = false; note(n, "Пауза снята"); wake(p); touch(p); return queued(p, n, `Пауза с шага ${T} снята`);
  }
  if (kind === "stop") {
    if (s === "done") return no("Шаг уже готов, останавливать нечего", ["after", "retry"]); if (dead(n)) return no("Шаг уже остановился", n.verdict === "fix" ? [] : ["retry"]);
    const d = p.nodes.filter(x => x.deps.includes(n.id) && !ok(x)); n.status = "cancelled"; n.hold = false; note(n, "Отменён владельцем до запуска"); wake(p); touch(p);
    return yes(`Шаг ${T} отменён` + (n.kind === "check" ? ", этой проверки не будет" : "") + (d.length ? `. Без его результата пойдут: ${names(d)}` : ". От него никто не зависел"));
  }
  if (kind === "retry") {
    if (s === "running") return no("Шаг сейчас выполняется", ["stop", "after"]); if (waiting(n)) return no("Шаг ещё не выполнялся до конца, повторять нечего", n.hold ? ["resume"] : ["say"]);
    if (n.kind === "check" && taken(p, n)) return no("Замечания этой проверки уже ушли в исправление, после него она повторится сама");
    const l = after(p, n.id), f = open(p, [n, ...l]), r = l.filter(x => x.status === "running");
    if (f) return no(f.status === "failed" ? `Круги исправлений кончились: ${p.rounds} из ${p.limits.rework}. Сначала добавь круг` : `Есть замечания проверки «${f.title}», их исправит отдельный шаг`);
    if (r.length) return no("На результат этого шага сейчас опираются: " + names(r) + ". Дождись их или останови", ["after"]);
    const u = used(p); if (u.tokens >= p.limits.tokens) return no(`Лимит токенов исчерпан: ${u.tokens} из ${p.limits.tokens}. Сначала добавь лимит`);
    if (n.agent !== "lead" && u.calls >= p.limits.calls) return no(`Лимит запусков исчерпан: ${u.calls} из ${p.limits.calls}. Сначала добавь лимит`);
    again(n, at); if (gate(n)) n.kind = "gate"; if (text) say(); note(n, "Повтор по указанию владельца"); const d = redo(p, n.id, n.id, at); wake(p); touch(p);
    return queued(p, n, `Шаг ${T} пойдёт заново, прошлый итог сохранён` + (d.reset.length ? ". Заново пройдут: " + names(d.reset) : "") + (d.kept.length ? ". Сделано по прошлому итогу и само не переделается: " + names(d.kept) : ""));
  }
  if (kind === "assign") {
    const v = String(o.value ?? ""); if (/^specialist/.test(v)) return no("Узкому специалисту нужна роль: её ставит главный агент в плане", "Напиши, какая роль нужна"); if (!Object.hasOwn(AGENTS, v)) return no("Нет такого агента: " + (v.slice(0, 40) || "(пусто)"));
    if (s === "running") return no("Агент уже работает: сначала останови шаг, потом назначь другого", ["stop"]); if (s === "done") return no("Шаг уже готов", ["after", "retry"]);
    if (dead(n)) return no("Шаг остановился: сначала «Повторить», затем назначь другого", n.verdict === "fix" ? [] : ["retry"]);
    if (gate(n)) return no("Публикует только главный агент");
    if (v === n.agent) return yes("Этот агент уже назначен");
    delete n.role; n.agent = v; Object.assign(n, pick(v, p.mode, { route: p.route, ...set }, n.kind)); note(n, "Владелец назначил другого агента: " + v); return yes(`Шаг ${T} теперь делает ${v}${n.model ? ", модель " + n.model : ""}`);
  }
  const v = Number(o.value); if (o.value === "" || !Number.isInteger(v) || v < 1 || v > 9) return no("Приоритет: целое число от 1 до 9");
  if (s === "running") return no("Шаг уже идёт, очередь на него не влияет", ["stop", "after"]); if (s === "done") return no("Шаг уже готов", ["after", "retry"]);
  n.prio = v; note(n, "Приоритет " + v); return yes(`Приоритет шага ${T}: ${v}. Раньше идут меньшие числа, но порядок зависимостей сохраняется`);
}
/* считаем на копии: отказ или ошибка проект не меняют */
function order(p, o, set = {}, id = p.id) {
  const seal = r => { if (!r.ok) return { ok: false, do: "none", patch: { refused: r.why, offer: r.offer }, why: r.why, offer: r.offer };
    const { result, ...x } = r, t = now(); return { ...x, patch: x.do === "send" ? { startAt: t } : { startAt: t, doneAt: t, result }, why: "", offer: [] }; };
  if (!o || typeof o !== "object" || !KINDS.includes(o.kind)) return seal(no("Неизвестное указание: " + String(o?.kind ?? "(пусто)").slice(0, 40)));
  if (!["number", "string"].includes(typeof o.at) || !String(o.at).trim() || o.at === 0) return seal(no("У указания нет времени (at), повтор не отличить"));
  if (o.text != null && typeof o.text !== "string") return seal(no("Текст указания должен быть строкой"));
  if (o.project && id && String(o.project) !== String(id)) return seal(no("Указание для другого проекта: " + String(o.project).slice(0, 60)));
  const step = String(o.step ?? "").trim(), k = [o.at, o.kind, step].join("|"), was = arr(p.applied).find(x => x.k === k);
  if (was) return { ok: true, do: "none", patch: was.patch, why: "", offer: [], again: true, was: was.do };
  const q = norm(JSON.parse(JSON.stringify(p))), bad = check(q).length, r = seal(apply(q, o, step, set)); if (!r.ok) return r;
  if (o.kind !== "status") { const n = q.nodes.find(x => x.id === (r.step || step)); hist(q, `${WORD[o.kind]}${n ? " «" + n.title + "»" : ""}${o.text ? ": " + String(o.text).slice(0, 200) : o.kind === "assign" || o.kind === "prio" ? ": " + o.value : ""}`, "user"); if (n) n.touched = (+n.touched || 0) + 1; touch(q); }
  const e = check(q); if (e.length && !bad) return seal(no("Указание сломало бы план: " + e[0]));
  q.applied = [...arr(q.applied), { k, do: r.do, patch: r.patch }].slice(-100);
  for (const x of Object.keys(p)) delete p[x]; Object.assign(p, q); return r.step || !step ? r : { ...r, step };
}
const WORD = { say: "Указание к шагу", after: "Новая задача", pause: "Пауза шага", resume: "Снята пауза с шага", stop: "Остановлен шаг", retry: "Повтор шага", assign: "Другой агент у шага", prio: "Приоритет шага" };
function arr(v) { return Array.isArray(v) ? v.filter(Boolean) : []; }
/* только предупреждаем: останавливает владелец */
const slow = p => +p.limits?.ms > 0 ? p.nodes.filter(n => n.status === "running" && n.t0 && now() - n.t0 > +p.limits.ms) : [];
const warn = p => [...slow(p).map(n => `ВНИМАНИЕ: шаг ${n.id} «${n.title}» идёт ${min(now() - n.t0)} мин, лимит ${min(+p.limits.ms)} мин`), ...(held(p).length ? ["На паузе по указанию владельца: " + held(p).map(n => n.id).join(", ")] : [])];
/* память агента живёт 5 минут: позже повторный вызов загружает весь старый разговор заново */
const again5 = (p, n) => { const w = p.nodes.find(x => x.id === prevId(n)); return !w || !w.t1 || n.agent === "lead" ? "" : now() - w.t1 < 5 * 6e4 ? " можно тем же агентом (SendMessage)" : " НОВЫМ запуском: старый разговор загрузится заново, замечания уже есть в brief"; };
const line = p => { const d = p.nodes.filter(ok).length, u = used(p); return `${p.status} | ${p.type}/${p.mode} | ${d}/${p.nodes.length} шагов | запусков ${u.calls}/${p.limits.calls}, токенов ${u.tokens}/${p.limits.tokens}, кругов ${p.rounds}/${p.limits.rework}${u.usd || p.limits.usd ? `, по прайсу $${u.usd}${p.limits.usd ? "/" + p.limits.usd : ""}` : ""}${p.risk?.level && p.risk.level !== "low" ? `, риск ${p.risk.level === "high" ? "высокий" : "средний"}` : ""}${p.ask ? " | ЖДЁТ: " + p.ask : ""}`; };
module.exports = { risk, roles, files, clash, classify, plan, check, next, brief, start, finish, fail, approve, resume, cancel, recover, log, noPublish, order, spent, slow, pick, used, touch, hist, PLANS, LIMITS, FAILS };

if (require.main === module) {
  const [cmd, file, ...rest] = process.argv.slice(2), o = {}, a = [];
  if (cmd === "roles") { console.log(Object.values(roles()).map(r => `${r.name} [${r.access === "write" ? "specialist" : "specialist-ro"}, ${r.model}] ${r.category}: ${r.use}`).join("\n")); process.exit(0); }
  if (!cmd || cmd === "--help" || !file) { console.log(HELP); process.exit(cmd && cmd !== "--help" ? 2 : 0); }
  for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) { const k = rest[i].slice(2), v = rest[++i]; o[k] = o[k] === undefined ? v : [].concat(o[k], v); } else a.push(rest[i]);
  const read = f => { const t = fs.readFileSync(f, "utf8").trim(); try { return JSON.parse(t); } catch { return t.split("\n").filter(l => l.startsWith("{")).map(l => JSON.parse(l)); } };
  const un = x => { x = Array.isArray(x) ? x[0] : x; return x?.data || x || {}; };
  try {
    const raw = read(file), id = (Array.isArray(raw) ? raw[0] : raw)?.id; let p = un(raw), out = "";
    const set = o.settings ? un(read(o.settings)) : {}, mem = o.memory ? [].concat(read(o.memory)) : [];
    if (cmd !== "plan") norm(p);
    if (cmd === "order") { if (!a[0]) throw Error("Нужен файл указания"); const r = order(p, un(read(a[0])), set, id || p.id); if (r.ok && !r.again) fs.writeFileSync(file, JSON.stringify(p, null, 1)); console.log(JSON.stringify(r, null, 1)); process.exit(0); }
    if (cmd === "plan") { plan(p, set); out = p.nodes.map(n => `${n.id}: ${n.title} [${n.agent}${n.model ? " " + n.model : ""}] после ${n.deps.join(", ") || "ничего"}`).join("\n"); }
    else if (cmd === "check") { const e = check(p); out = e.join("\n") || "План в порядке"; if (e.length) process.exitCode = 1; }
    else if (cmd === "next") { const r = next(p); out = r.map(n => `${n.id}: ${n.title} [${n.agent}${n.role ? ":" + n.role : ""}${n.model ? " " + n.model : ""}]${again5(p, n)}`).join("\n") || "Запускать нечего"; const u = used(p); if (u.tokens > p.limits.tokens * .8 || u.calls > p.limits.calls * .8) out += "\nВНИМАНИЕ: израсходовано больше 80% лимита"; out = [out, ...warn(p)].join("\n"); }
    else if (cmd === "brief") out = brief(p, a[0], mem, o);
    else if (cmd === "files") files(p, a[0], o);
    else if (cmd === "start") start(p, a);
    else if (cmd === "finish") { finish(p, a[0], o); const n = by(p, a[0]); if (["ui-ux-auditor", "qa-engineer"].includes(n.agent) && !n.shots.length) out = "Снимков в итоге нет. Есть у агента: положи в shots/ и передай --shot"; }
    else if (cmd === "fail") fail(p, a[0], o);
    else if (cmd === "spent") spent(p, a[0], o);
    else if (cmd === "status") out = warn(p).join("\n");
    else if (cmd === "log") log(p, a[0], o.text);
    else if (cmd === "nopublish") { if (p.control === "cancel") cancel(p); else noPublish(p); }
    else if (cmd === "approve") approve(p, a[0]);
    else if (cmd === "resume") resume(p, o);
    else if (cmd === "pause") { p.control = "pause"; next(p); }
    else if (cmd === "cancel") cancel(p);
    else if (cmd === "recover") out = "Возвращено в работу: " + recover(p);
    else { console.log(HELP); process.exit(2); }
    if (!["check", "brief", "status"].includes(cmd)) fs.writeFileSync(file, JSON.stringify(p, null, 1));
    console.log([out, cmd === "brief" ? "" : line(p)].filter(Boolean).join("\n"));
  } catch (e) { console.error("Ошибка: " + e.message); process.exit(1); }
}
