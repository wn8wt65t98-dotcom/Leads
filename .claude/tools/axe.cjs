#!/usr/bin/env node
/* Доступность в настоящем браузере: node .claude/tools/axe.cjs <страница или http://адрес> [...]
   axe-core на 390 и 1440, проход клавишей Tab, ширина 320 без прокрутки вбок. Отправка форм перехвачена.
   Приём прохода и ширины: danny-englander/claude-accessibility-testing-skill, MIT. axe-core (MPL-2.0) лежит в кэше, а не в репозитории.
   Код 1, если есть серьёзные нарушения. Это около трети требований: экранный диктор и смысл проверяет человек. */
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "../.."), VER = "4.14.1", CACHE = path.join(os.homedir(), ".cache/leads-tools/axe-" + VER), AXE = path.join(CACHE, "node_modules/axe-core/axe.min.js");
const pages = process.argv.slice(2).filter(x => !x.startsWith("--")); if (!pages.length) { console.error("Укажи страницу: node .claude/tools/axe.cjs app/index.html"); process.exit(2); }
if (!fs.existsSync(AXE)) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(path.join(CACHE, "package.json"), "{}"); execFileSync("npm", ["i", "--ignore-scripts", "--no-audit", "--no-fund", "--save-exact", "axe-core@" + VER], { cwd: CACHE, stdio: "ignore" }); }
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if (f !== ROOT && !f.startsWith(ROOT + path.sep)) return r.writeHead(403).end(); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html"); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "content-type": TYPE[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
/* первый проход по странице: куда попал фокус, виден ли он */
const spot = () => { const e = document.activeElement; if (!e || e === document.body) return null; const b = e.getBoundingClientRect(), s = getComputedStyle(e), t = (e.getAttribute("aria-label") || e.innerText || e.name || e.id || e.tagName).trim().slice(0, 40), x = Math.min(innerWidth - 1, Math.max(0, b.x + b.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, b.y + b.height / 2)), top = document.elementFromPoint(x, y);
  return { t, tag: e.tagName, i: [...document.querySelectorAll("*")].indexOf(e), hid: b.width < 1 || b.height < 1 || s.visibility === "hidden" || +s.opacity === 0, cover: !!top && !e.contains(top) && !top.contains(e), ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== "none" }; };
(async () => {
  await new Promise(r => srv.listen(0, "127.0.0.1", r)); const { chromium } = require("playwright"), b = await chromium.launch(); let bad = 0;
  const open = async (url, w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", bypassCSP: true }), p = await c.newPage(); await p.route("**/*", r => /GET|HEAD/.test(r.request().method()) ? r.continue() : r.fulfill({ status: 200, body: "{}" })); await p.goto(url, { waitUntil: "load" }); await p.waitForTimeout(600); return p; };
  for (const a of pages) {
    const url = /^https?:/.test(a) ? a : `http://127.0.0.1:${srv.address().port}/${a}`; console.log("\n" + a); const seen = new Map();
    for (const [w, h] of [[390, 844], [1440, 900]]) {
      const p = await open(url, w, h); await p.addScriptTag({ path: AXE });
      const r = await p.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
      for (const v of r.violations) { const k = v.id; if (!seen.has(k)) seen.set(k, { v, w: [] }); seen.get(k).w.push(`${w}: ${v.nodes.length}`); } await p.context().close();
    }
    for (const { v, w } of seen.values()) { /* имя кнопки axe склеивает без пробелов («Получено100»), поэтому это правило только подсказка */ const hard = ["critical", "serious"].includes(v.impact) && v.id !== "label-content-name-mismatch"; if (hard) bad++; console.log(`${hard ? "ОШИБКА" : "мелочь"} ${v.id} (${w.join(", ")}): ${v.help}`); for (const n of v.nodes.slice(0, 3)) console.log("   " + n.target.join(" ") + (n.any[0]?.data?.contrastRatio ? ` контраст ${n.any[0].data.contrastRatio} из ${n.any[0].data.expectedContrastRatio}` : "")); }
    if (!seen.size) console.log("axe: нарушений нет");
    const p = await open(url, 1440, 900), was = new Set(), lost = [], noring = []; let n = 0;
    for (; n < 80; n++) { await p.keyboard.press("Tab"); const s = await p.evaluate(spot); if (!s || was.has(s.i)) break; was.add(s.i); if (s.hid || s.cover) lost.push(s.t); else if (!s.ring && s.tag !== "IFRAME") noring.push(s.t); }
    console.log(`Tab: мест ${was.size}` + (lost.length ? `, фокус на невидимом или закрытом: ${lost.slice(0, 5).join("; ")}` : "") + (noring.length ? `, проверь глазами, видно ли фокус: ${noring.slice(0, 5).join("; ")}` : "")); if (lost.length) bad++; await p.context().close();
    const m = await open(url, 320, 640), over = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth); console.log(over > 1 ? (bad++, `320: страница шире экрана на ${over}`) : "320: вбок не едет"); await m.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? `\nНА ПЕРЕДЕЛКУ: серьёзных ${bad}` : "\nПРИНЯТО автоматикой. Диктор и смысл не проверены."); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("Проверка не прошла: " + e.message); process.exit(2); });
