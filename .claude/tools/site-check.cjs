#!/usr/bin/env node
// Проверка страниц в настоящем браузере. Файлы проекта не меняет: снимки пишет только в .claude/site-check-out/.
// Запросы наружу, кроме чтения, перехватываются: тест формы не отправит настоящую заявку.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFile, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, '.claude', 'site-check-out');
const HELP = `node .claude/tools/site-check.cjs <команда> <страница> [параметры]

Страница: путь от корня проекта (work/okto/) или адрес http(s).

  audit    ошибки JS и загрузки, прокрутка вбок, битые ссылки, SEO, LCP, CLS, вес;
           ширины 390, 768, 1440, 2000 (с --w только одна, так быстрее)
  shot     снимок экрана, путь к файлу печатается
  run      сценарий: --steps '[["click","#buy"],["fill","#n","Тест"],["shot","после"]]'
  headers  код ответа и заголовки адреса

Параметры
  --w 390 --h 844     размер окна; ширина до 820 включает касания
  --full              снимок всей страницы, ленивые блоки прокручиваются заранее
  --sel "#price"      снимок одного элемента
  --reduced           prefers-reduced-motion: reduce
  --post ok|fail      чем отвечать на перехваченные отправки (по умолчанию ok)
  --name имя          начало имени снимка; к нему добавляется номер запуска, чтобы
                      одновременные проверки не затирали снимки друг друга
  --ref коммит        страница из коммита, а не из рабочей папки: правки во время
                      проверки не мешают
  --block "glb,gsap"  не отдавать файлы, в адресе которых есть эти слова (сбой загрузки)
  --no-webgl          браузер без 3D
  --no-js             без JavaScript, только для shot

Шаги: click, dblclick, hover, tap, fill (селектор, текст), press (клавиша), scroll (px от верха страницы), wait (мс),
      goto (страница), back, text (селектор), eval (выражение в странице), shot (имя)`;

const MIME = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', avif: 'image/avif', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', ico: 'image/x-icon', glb: 'model/gltf-binary', woff2: 'font/woff2', woff: 'font/woff', mp4: 'video/mp4', webm: 'video/webm', txt: 'text/plain', xml: 'application/xml' };

function fail(msg) { console.error(msg); process.exit(1); }

function options(argv) {
  const o = { _: [] };
  const flags = ['full', 'reduced', 'help', 'no-webgl', 'no-js'];
  const values = ['w', 'h', 'sel', 'steps', 'post', 'name', 'ref', 'block'];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { o._.push(argv[i]); continue; }
    const key = argv[i].slice(2);
    if (flags.includes(key)) o[key] = true;
    else if (values.includes(key) && i + 1 < argv.length) o[key] = argv[++i];
    else fail(`Непонятный параметр ${argv[i]}\n\n${HELP}`);
  }
  return o;
}

// --ref: список файлов коммита, содержимое читается через git, рабочая папка не участвует.
let REF = null, REF_FILES = null;
function useRef(ref) {
  const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  try { REF = git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`).toString().trim(); } catch { fail(`Нет такого коммита: ${ref}`); }
  REF_FILES = new Set(git('ls-tree', '-r', '-z', '--name-only', REF).toString().split('\0').filter(Boolean));
}
const hasFile = (rel) => (REF ? REF_FILES.has(rel) : fs.existsSync(path.join(ROOT, rel)));
function send(file, res) {
  if (!REF) return fs.createReadStream(file).pipe(res);
  execFile('git', ['-C', ROOT, 'cat-file', 'blob', `${REF}:${path.relative(ROOT, file)}`], { encoding: 'buffer', maxBuffer: 1 << 28 }, (e, out) => (e ? res.destroy() : res.end(out)));
}

function localFile(pathname) {
  const rel = decodeURIComponent(pathname);
  if (rel.split('/').some((p) => p.startsWith('.'))) return null;
  if (REF) {
    const name = path.posix.normalize(rel).replace(/^\/+|\/+$/g, '').replace(/^\.$/, '');
    const hit = REF_FILES.has(name) ? name : [name, 'index.html'].filter(Boolean).join('/');
    return REF_FILES.has(hit) ? path.join(ROOT, hit) : null;
  }
  let file = path.join(ROOT, rel);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  return fs.existsSync(file) ? file : null;
}

function serve() {
  const server = http.createServer((req, res) => {
    let file = null;
    try { file = localFile(new URL(req.url, 'http://x').pathname); } catch { /* кривой адрес */ }
    const at = req.url.split('?')[0];
    if (file && !at.endsWith('/') && !path.extname(at) && file.endsWith('index.html')) { res.writeHead(301, { location: `${at}/${req.url.slice(at.length)}` }).end(); return; }
    if (!file || req.method !== 'GET') { res.writeHead(file ? 405 : 404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream' });
    send(file, res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

function toUrl(page, base) {
  if (/^https?:\/\//.test(page)) return page;
  if (/^[a-z]+:/i.test(page)) fail('Разрешены только пути проекта и адреса http(s)');
  return new URL(page.replace(/^\.?\//, ''), base).href;
}

async function open(browser, base, o, width, height) {
  const touch = width <= 820;
  const ctx = await browser.newContext({ javaScriptEnabled: !o['no-js'], viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: o.reduced ? 'reduce' : 'no-preference', locale: 'ru-RU', serviceWorkers: 'block' });
  const log = { errors: [], failed: [], intercepted: [], bytes: {}, requests: 0 };
  await ctx.route('**/*', (route) => {
    const r = route.request();
    if (o.block && r.url() !== toUrl(o._[1], base) && o.block.split(',').some((x) => x && r.url().includes(x))) return route.abort();
    // Обработчики на workers.dev меняют данные и на GET, поэтому тоже не вызываются.
    const writes = !['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /\.workers\.dev\.?$/.test(new URL(r.url()).hostname);
    if (!writes) return route.continue();
    log.intercepted.push(`${r.method()} ${r.url().slice(0, 160)} ${(r.postData() || '').slice(0, 300)}`.trim());
    const ok = o.post !== 'fail';
    return route.fulfill({ status: ok ? 200 : 500, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok }) });
  });
  await ctx.addInitScript(() => {
    const m = (window.__m = { lcp: 0, lcpEl: '', cls: 0, event: 0, long: 0 });
    const watch = (type, fn, extra) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...extra }); } catch { /* не поддержан */ } };
    watch('largest-contentful-paint', (e) => { m.lcp = e.startTime; m.lcpEl = e.element ? e.element.tagName.toLowerCase() + (e.element.className && typeof e.element.className === 'string' ? '.' + e.element.className.split(' ')[0] : '') : ''; });
    // CLS по правилам web-vitals: худшее окно до 5 с с паузами меньше 1 с.
    let sum = 0, first = 0, last = 0;
    watch('layout-shift', (e) => {
      if (e.hadRecentInput) return;
      if (sum && e.startTime - last < 1000 && e.startTime - first < 5000) sum += e.value;
      else { sum = e.value; first = e.startTime; }
      last = e.startTime; m.cls = Math.max(m.cls, sum);
    });
    watch('event', (e) => { if (e.interactionId) m.event = Math.max(m.event, e.duration); }, { durationThreshold: 16 });
    watch('longtask', (e) => { m.long += e.duration - 50; });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => log.errors.push(`JS: ${e.message.slice(0, 240)}`));
  page.on('console', (m) => { if (m.type() === 'error') log.errors.push(`консоль: ${m.text().slice(0, 240)}`); });
  page.on('requestfailed', (r) => { const why = r.failure()?.errorText; if (why !== 'net::ERR_ABORTED') log.failed.push(`${why} ${r.url().slice(0, 160)}`); });
  page.on('response', async (r) => {
    log.requests++;
    if (r.status() >= 400) log.failed.push(`${r.status()} ${r.url().slice(0, 160)}`);
    try { const s = await r.request().sizes(); const t = r.request().resourceType(); log.bytes[t] = (log.bytes[t] || 0) + s.responseBodySize; } catch { /* тело недоступно */ }
  });
  return { ctx, page, log, goto: async (p) => {
    const res = await page.goto(toUrl(p, base), { waitUntil: 'load', timeout: 45000 });
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(600);
    return res;
  } };
}

async function walk(page) {
  await page.evaluate(async () => {
    const step = innerHeight * 0.7;
    for (let y = 0; y < document.documentElement.scrollHeight && y < 60000; y += step) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); }
    scrollTo({ top: 0, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 400));
  });
}

const RUN = Date.now().toString(36).slice(-5) + process.pid.toString(36);
let shotNo = 0;
function shotPath(name) {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, '.gitignore'), '*\n');
  const safe = String(name).replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'shot';
  return path.join(OUT, `${safe}-${RUN}-${++shotNo}.png`);
}

const round = (n, d = 0) => Number(n.toFixed(d));

// Выполняется внутри страницы.
function inspect() {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
  const name = (e) => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '')).slice(0, 60);
  const meta = (s) => document.querySelector(s)?.getAttribute('content') ?? null;
  const w = document.documentElement.clientWidth;
  const clipped = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
  return {
    overflow: document.documentElement.scrollWidth - w,
    wide: [...document.body.querySelectorAll('*')].filter((e) => vis(e) && e.getBoundingClientRect().right > w + 1 && !clipped(e)).slice(0, 5).map(name),
    small: [...document.querySelectorAll('a[href],button,input,select,[role=button]')].filter((e) => { const r = e.getBoundingClientRect(); return vis(e) && getComputedStyle(e).display !== 'inline' && (r.width < 24 || r.height < 24); }).slice(0, 8).map(name),
    noAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).map((i) => i.getAttribute('src')?.slice(0, 80)),
    noSize: [...document.images].filter((i) => !(i.hasAttribute('width') && i.hasAttribute('height')) && getComputedStyle(i).aspectRatio === 'auto').length,
    noName: [...document.querySelectorAll('button,a[href]')].filter((e) => vis(e) && !(e.innerText || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.title && !e.querySelector('img[alt]:not([alt=""]),svg title')).slice(0, 8).map(name),
    links: [...document.querySelectorAll('a[href]')].map((a) => a.href),
    ids: [...document.querySelectorAll('[id],a[name]')].map((e) => e.id || e.name),
    seo: {
      lang: document.documentElement.lang || null, title: document.title, titleLength: document.title.length,
      description: meta('meta[name=description]'), descriptionLength: (meta('meta[name=description]') || '').length,
      canonical: document.querySelector('link[rel=canonical]')?.href ?? null, robots: meta('meta[name=robots]'),
      og: Object.fromEntries(['title', 'description', 'image', 'url', 'type'].map((k) => [k, meta(`meta[property="og:${k}"]`)])),
      headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => `${h.tagName} ${h.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)}`),
      jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { const j = JSON.parse(s.textContent); return [].concat(j['@graph'] || j).map((x) => x['@type']).join(', '); } catch (e) { return 'ОШИБКА: ' + e.message; } }),
    },
  };
}

function brokenLinks(info, page, base) {
  const here = new URL(page.url());
  const bad = [];
  for (const href of new Set(info.links)) {
    let u; try { u = new URL(href); } catch { bad.push(href); continue; }
    if (!/^http/.test(u.protocol) || u.origin !== here.origin) continue;
    if (u.pathname === here.pathname) { const id = decodeURIComponent(u.hash.slice(1)); if (id && id !== 'top' && !info.ids.includes(id)) bad.push(`#${id}: нет такого якоря`); }
    else if (href.startsWith(base) && !localFile(u.pathname)) bad.push(u.pathname);
  }
  return bad;
}

async function audit(browser, base, o) {
  const report = { page: o._[1], commit: REF ? REF.slice(0, 7) : 'рабочая папка', note: 'Локальный замер без замедления сети и процессора; LCP и вес годятся для сравнения версий, а не как полевые данные. blockingMs на страницах с WebGL завышен: без видеокарты сцену рисует процессор.', widths: {} };
  const sizes = [[390, 844], [768, 1024], [1440, 900], [2000, 775]];
  for (const [w, h] of o.w ? [[+o.w, +(o.h || (o.w <= 820 ? 844 : 900))]] : sizes) {
    const s = await open(browser, base, o, w, h);
    const res = await s.goto(o._[1]);
    const lcp = await s.page.evaluate(() => ({ ms: window.__m.lcp, el: window.__m.lcpEl }));
    const initial = { ...s.log.bytes };
    await walk(s.page);
    const info = await s.page.evaluate(inspect);
    const m = await s.page.evaluate(() => window.__m);
    const kb = (b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, round(v / 1024)]));
    const sum = (b) => round(Object.values(b).reduce((a, x) => a + x, 0) / 1024);
    report.widths[w] = {
      status: res?.status(), errors: [...new Set(s.log.errors)], failedRequests: [...new Set(s.log.failed)], intercepted: s.log.intercepted,
      horizontalScrollPx: info.overflow, widerThanScreen: info.overflow > 0 ? info.wide : [], targetsUnder24px: info.small,
      lcpMs: round(lcp.ms), lcpElement: lcp.el, cls: round(m.cls, 3), blockingMs: round(m.long),
      requests: s.log.requests, initialKB: sum(initial), totalKB: sum(s.log.bytes), totalByTypeKB: kb(s.log.bytes),
    };
    if (!report.seo) Object.assign(report, { brokenLinks: brokenLinks(info, s.page, base), imagesWithoutAlt: info.noAlt, imagesWithoutSize: info.noSize, controlsWithoutName: info.noName, seo: info.seo });
    await s.ctx.close();
  }
  if (!/^http/.test(o._[1])) report.site = { robotsTxt: hasFile('robots.txt'), sitemapXml: hasFile('sitemap.xml') };
  return report;
}

async function shot(browser, base, o) {
  const w = +(o.w || 1440), h = +(o.h || (w <= 820 ? 844 : 900));
  const s = await open(browser, base, o, w, h);
  const res = await s.goto(o._[1]);
  // Без JavaScript таймеры страницы не работают, и прокрутка из неё зависла бы.
  if (o.full && !o['no-js']) await walk(s.page);
  const file = shotPath(o.name || `${o._[1]}-${w}${o.full ? '-full' : ''}`);
  if (o.sel) { const el = s.page.locator(o.sel).first(); await el.scrollIntoViewIfNeeded(); await s.page.waitForTimeout(700); await el.screenshot({ path: file }); }
  else await s.page.screenshot({ path: file, fullPage: !!o.full });
  return { file, status: res?.status(), width: w, errors: s.log.errors, failedRequests: s.log.failed };
}

async function run(browser, base, o) {
  let steps;
  try { steps = JSON.parse(o.steps); } catch { fail('--steps должен быть массивом JSON'); }
  const w = +(o.w || 1440), h = +(o.h || (w <= 820 ? 844 : 900));
  const s = await open(browser, base, o, w, h);
  await s.goto(o._[1]);
  const p = s.page, done = [];
  const act = {
    click: (sel) => p.locator(sel).first().click({ timeout: 5000 }), tap: (sel) => p.locator(sel).first().tap({ timeout: 5000 }),
    dblclick: (sel) => p.locator(sel).first().dblclick({ timeout: 5000 }), hover: (sel) => p.locator(sel).first().hover({ timeout: 5000 }), fill: (sel, t) => p.locator(sel).first().fill(String(t), { timeout: 5000 }),
    press: (k) => p.keyboard.press(k), scroll: (y) => p.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y),
    wait: (ms) => p.waitForTimeout(Math.min(+ms, 15000)), goto: (x) => s.goto(x).then(() => {}), back: () => p.goBack().then(() => {}),
    text: (sel) => p.locator(sel).first().innerText({ timeout: 5000 }), eval: (code) => p.evaluate(code),
    shot: async (n) => { const f = shotPath(n || 'step'); await p.screenshot({ path: f }); return f; },
  };
  let ok = true;
  for (const [name, ...args] of steps) {
    if (!Object.hasOwn(act, name)) { done.push(`ОШИБКА ${name}: нет такого шага`); ok = false; break; }
    try { const r = await act[name](...args); await p.waitForTimeout(250); done.push(`${name} ${args.join(' ')}`.trim() + (r === undefined ? '' : ` => ${typeof r === 'string' ? r : JSON.stringify(r)}`)); }
    catch (e) { done.push(`ОШИБКА ${name} ${args.join(' ')}: ${e.message.split('\n')[0]}`); ok = false; break; }
  }
  const slowest = await p.evaluate(() => window.__m.event).catch(() => 0);
  return { ok, steps: done, url: p.url(), errors: s.log.errors, failedRequests: s.log.failed, interceptedRequests: s.log.intercepted, slowestInteractionMs: slowest ? round(slowest) : "меньше 16 или не было нажатий" };
}

(async () => {
  const o = options(process.argv.slice(2));
  const [cmd, target] = o._;
  if (o.help || !cmd) { console.log(HELP); return; }
  if (!target || !['audit', 'shot', 'run', 'headers'].includes(cmd)) fail(HELP);
  if (cmd === 'headers') {
    if (!/^https?:\/\//.test(target)) fail('headers принимает адрес http(s)');
    if (/\.workers\.dev\.?$/.test(new URL(target).hostname)) fail('Обработчики workers.dev не вызываются: они рабочие');
    const r = await fetch(target, { method: 'HEAD', redirect: 'manual' });
    console.log(JSON.stringify({ status: r.status, headers: Object.fromEntries(r.headers) }, null, 1));
    return;
  }
  if (o['no-js'] && cmd !== 'shot') fail('--no-js работает только с shot');
  if (o.ref) useRef(o.ref);
  let chromium;
  try { ({ chromium } = require('playwright')); } catch { fail('Не найден Playwright. Проверка в браузере не выполнена. Установка (нужно согласие владельца): npm i -g playwright && npx playwright install chromium'); }
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: o['no-webgl'] ? ['--disable-3d-apis'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const result = await { audit, shot, run }[cmd](browser, base, o);
    console.log(JSON.stringify(result, null, 1));
    if (result.ok === false) process.exitCode = 1;
  } finally { await browser.close(); server.close(); server.closeAllConnections(); }
})().catch((e) => fail(`Проверка не выполнена: ${e.message.split('\n')[0]}`));
