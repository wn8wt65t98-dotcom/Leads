#!/usr/bin/env node
/* Автопроверка: node .claude/tools/check.js [страница ...] [--shots папка]
   Страницы: app demo work okto qonyr sabyr terrace dala. Без списка проверяются все.
   Наружу уходят только GET за шрифтами: заявки и прочие запросы блокируются. Код выхода 1, если есть ошибки. */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../..");
const PAGES = { app: "index.html", demo: "demo.html", work: "work/", okto: "work/okto/", qonyr: "work/qonyr/", sabyr: "work/sabyr/", terrace: "work/terrace/", dala: "work/dala/" };
const SIZES = { phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, desktop: { viewport: { width: 1440, height: 900 } }, wide: { viewport: { width: 2000, height: 775 } } };
const MIME = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", webp: "image/webp", png: "image/png", jpg: "image/jpeg", svg: "image/svg+xml", glb: "model/gltf-binary" };
const args = process.argv.slice(2), si = args.indexOf("--shots"), shots = si >= 0 ? args.splice(si, 2)[1] : null;
const bad = args.filter(a => !PAGES[a]);
if (bad.length || (si >= 0 && !shots)) { console.error("Неверные аргументы. Страницы: " + Object.keys(PAGES).join(" ")); process.exit(2); }
const names = args.length ? args : Object.keys(PAGES), errors = [];
const err = (w, m) => errors.push(`${w}: ${m}`);

function prices() {
  const js = fs.readFileSync(ROOT + "/work/assets/home.js", "utf8"), html = fs.readFileSync(ROOT + "/work/index.html", "utf8");
  const real = {}; const o = js.match(/const O = (\[\[.*?\]\])/s), bot = js.match(/BOT = (\d+)/), ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  if (!o || !bot || !ld) return err("цены", "не найдены массив O, BOT или JSON-LD");
  for (const x of JSON.parse(o[1])) real[x[1]] = x[2];
  const offers = JSON.parse(ld[1]).makesOffer || [], seen = {};
  for (const f of offers) seen[f.name] = Number(f.price ?? f.priceSpecification?.minPrice ?? f.priceSpecification?.price);
  for (const n in real) if (seen[n] !== real[n]) err("цены", `«${n}»: в home.js ${real[n]}, в JSON-LD ${seen[n]}`);
  for (const n in seen) if (!(n in real) && seen[n] !== Number(bot[1])) err("цены", `«${n}»: в JSON-LD ${seen[n]}, бот в home.js ${bot[1]}`);
}

function files() { // картинки для ссылок и прочие абсолютные адреса своего сайта
  for (const n of names) {
    const f = path.join(ROOT, PAGES[n], PAGES[n].endsWith("/") ? "index.html" : "");
    for (const [, p] of fs.readFileSync(f, "utf8").matchAll(/https:\/\/wn8wt65t98-dotcom\.github\.io\/Leads\/([\w./-]*)/g))
      if (!fs.existsSync(path.join(ROOT, p))) err(n, "нет файла по ссылке " + p);
  }
}

async function check(browser, base, name, size) {
  const w = `${name}/${size}`, ctx = await browser.newContext({ ...SIZES[size], locale: "ru-RU" });
  try {
    await ctx.route("**/*", r => {
      const q = r.request(), u = new URL(q.url());
      return q.method() === "GET" && (u.origin === base || /^(data|blob):/.test(u.protocol) || /^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) ? r.continue() : r.abort();
    });
    const p = await ctx.newPage();
    p.on("pageerror", e => err(w, "ошибка JS: " + e.message));
    p.on("response", r => { if (r.url().startsWith(base) && r.status() >= 400) err(w, `${r.status()} ${r.url().slice(base.length)}`); });
    await p.goto(base + "/" + PAGES[name], { waitUntil: "load", timeout: 30000 });
    // прокрутка, чтобы загрузились ленивые картинки и сработали появления
    await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * .7) { scrollTo({ top: y, behavior: "instant" }); await new Promise(r => setTimeout(r, 90)); } });
    await p.waitForTimeout(700);
    const res = await p.evaluate(() => {
      const out = [], vis = e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0;
      const id = e => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + " «" + (e.innerText || e.alt || "").trim().slice(0, 40) + "»";
      const de = document.documentElement; scrollTo({ left: 9999, top: 0, behavior: "instant" });
      if (scrollX > 1) out.push(`страница ездит вбок на ${Math.round(scrollX)}px`);
      scrollTo({ left: 0, top: 0, behavior: "instant" });
      for (const i of document.images) if (vis(i) && i.getAttribute("src") && i.complete && !i.naturalWidth) out.push("битая картинка " + i.getAttribute("src").slice(0, 80));
      for (const a of document.querySelectorAll('a[href^="#"]')) { const h = decodeURIComponent(a.getAttribute("href").slice(1)); if (h && h !== "top" && !document.getElementById(h)) out.push("ссылка в никуда #" + h); }
      for (const b of document.querySelectorAll("button,a[href]")) if (vis(b) && !b.closest("[aria-hidden=true]") && !(b.innerText.trim() || b.getAttribute("aria-label") || b.title || b.querySelector("img[alt]:not([alt='']),svg[aria-label],svg title"))) out.push("кнопка без названия " + b.outerHTML.slice(0, 90));
      for (const b of document.querySelectorAll("button,.btn")) if (vis(b) && b.scrollWidth > b.clientWidth + 2 && getComputedStyle(b).overflowX !== "visible") out.push("текст не влезает: " + id(b));
      if (!document.title.trim()) out.push("нет title");
      if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(document.body.innerText)) out.push("на странице видно undefined / NaN / [object Object]");
      return [...new Set(out)];
    });
    res.forEach(m => err(w, m));
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.screenshot({ path: path.join(shots, `${name}-${size}.png`), fullPage: true }); }
  } catch (e) { err(w, "проверка не прошла до конца: " + e.message.split("\n")[0]); }
  finally { await ctx.close(); }
}

(async () => {
  const srv = http.createServer((q, s) => {
    let f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname));
    if (f !== ROOT && !f.startsWith(ROOT + path.sep)) { s.writeHead(403); return s.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
    if (!fs.existsSync(f)) { s.writeHead(/favicon\.ico$/.test(f) ? 204 : 404); return s.end(); }
    s.writeHead(200, { "content-type": MIME[path.extname(f).slice(1)] || "application/octet-stream" }); fs.createReadStream(f).pipe(s);
  });
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port;
  try { prices(); files(); } catch (e) { err("файлы", e.message); }
  const browser = await chromium.launch(), jobs = names.flatMap(n => Object.keys(SIZES).map(s => [n, s])), total = jobs.length;
  await Promise.all([1, 2, 3].map(async () => { let j; while ((j = jobs.shift())) await check(browser, base, ...j); }));
  await browser.close(); srv.close(); srv.closeAllConnections?.();
  if (errors.length) { console.log(`НЕ ПРИНЯТО, ошибок: ${errors.length}`); errors.sort().forEach(e => console.log("- " + e)); process.exitCode = 1; }
  else console.log(`ПРИНЯТО: проверено экранов ${total}, ошибок нет`);
})();
