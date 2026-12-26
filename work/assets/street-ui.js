/* Первый экран: улица. Прокрутка → время суток, камера и сообщения. Без WebGL и при «меньше движения» остаётся картинка */
import { SHOPS } from "./3d/shops.js";
const $ = s => document.querySelector(s), st = $("#street"), stage = $("#stage"), cv = $("#cv"), a = $("#say1"), b = $("#say2");
const M = [[0, "Новая бронь", "Стол на 4, пятница 19:00", "21:14", .4], [1, "Новая заявка", "Плёнка на капот, 60 000 ₸", "21:52", .48], [3, "Новый заказ", "2 товара, 43 800 ₸", "22:31", .62], [4, "Новая запись", "Осмотр, вторник 09:00", "23:07", .7], [2, "Просмотр квартиры", "2 комнаты, суббота 12:00", "22:10", .55]];
const cl = (v, x = 0, y = 1) => Math.min(y, Math.max(x, v)), sm = (x, y, v) => { v = cl((v - x) / (y - x)); return v * v * (3 - 2 * v); };
const ok = !matchMedia("(prefers-reduced-motion:reduce)").matches && (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch (e) { return false; } })();
const still = () => { document.documentElement.classList.add("still"); cv.classList.remove("on"); };
if (!ok) still(); else {
  const el = M.map(m => { const d = document.createElement("div"); d.className = "bub"; d.setAttribute("aria-hidden", "true"); d.innerHTML = `<b>${m[1]}</b>${m[2]} <small>${m[3]}</small>`; stage.append(d); return d; });
  const pos = () => cl(scrollY / (st.offsetHeight - innerHeight)); let cur = pos(), F, raf = 0, last = 0, mx = 0, tx = 0, w = 0, h = 0, slow = 0, dpr = Math.min(devicePixelRatio || 1, innerWidth < 760 ? 1.6 : 1.75), away = false;
  function text(p) {
    const o = 1 - sm(.1, .22, p), q = sm(.26, .36, p); a.style.opacity = o; a.style.visibility = o > .02 ? "visible" : "hidden"; a.style.transform = `translateY(${-(1 - o) * 40}px)`; b.style.opacity = q; b.style.visibility = q > .02 ? "visible" : "hidden"; b.style.transform = `translateY(${(1 - q) * 28}px)`;
    const top = b.offsetTop + b.offsetHeight + 14; if (F) M.forEach((m, i) => { const [x, y] = F.at(m[0]), e = el[i], W = e.offsetWidth, on = sm(m[4], m[4] + .05, p) * sm(-60, 20, x) * sm(w + 60, w - 20, x), X = cl(x - W / 2, 12, w - W - 12); e.style.opacity = on; e.style.transform = `translate(${X}px,${Math.max(y - e.offsetHeight - 6, top) + (1 - on) * 18}px) scale(${.9 + on * .1})`; });
  }
  text(cur);
  const kick = () => { if (F && !raf && !away) raf = requestAnimationFrame(tick); };
  function tick(t) {
    raf = 0; if (away || scrollY > st.offsetHeight) return; const go = pos(), dt = last ? Math.min(120, t - last) : 16;
    if (last && dt > 30) { if (++slow > 14 && dpr > .9) { slow = 0; dpr *= .82; F.size(w, h, dpr); } } else slow = Math.max(0, slow - 1);
    const k = 1 - Math.exp(-dt / 110); cur += (go - cur) * k; tx += (mx - tx) * k; if (Math.abs(go - cur) < .0002) cur = go; if (Math.abs(mx - tx) < .002) tx = mx;
    F.pointer(tx); F.draw(cur); text(cur); if (cur !== go || tx !== mx) { last = t; kick(); } else last = 0;
  }
  const fit = () => { const W = cv.clientWidth, H = cv.clientHeight; if (W !== w || H !== h) { w = W; h = H; F.size(w, h, dpr); last = 0; kick(); } };
  const start = async () => {
    try {
      const { create } = await import("./3d/street.js"); await Promise.race([Promise.all([...SHOPS.map(s => document.fonts.load(s.font, s.name)), document.fonts.load("500 44px 'Golos Text'", "Да")]), new Promise(r => setTimeout(r, 2500))]);
      F = create(cv, { small: innerWidth < 760, shops: SHOPS });
    } catch (e) { return still(); }
    F.dirty = () => { last = 0; kick(); }; fit(); F.draw(cur); text(cur); cv.classList.add("on"); addEventListener("resize", fit); addEventListener("scroll", kick, { passive: true });
    if (matchMedia("(hover:hover)").matches) stage.addEventListener("pointermove", e => { mx = e.clientX / w * 2 - 1; stage.classList.toggle("pt", !e.target.closest("a") && F.hit(e.clientX, e.clientY) >= 0); kick(); });
    stage.addEventListener("click", e => {
      if (e.target.closest("a") || away) return; const i = F.hit(e.clientX, e.clientY - stage.getBoundingClientRect().top); if (i < 0) return; const s = SHOPS[i];
      if (!s.slug) return $("#try").scrollIntoView(); away = true; const t0 = performance.now(), keep = document.createElement("link"); keep.rel = "prefetch"; keep.href = s.slug + "/"; document.head.append(keep); [a, b, ...el].forEach(x => x.style.opacity = 0);
      const run = t => { const k = cl((t - t0) / 700); F.fly(i, k); F.draw(cur); k < 1 ? requestAnimationFrame(run) : location.href = s.slug + "/"; }; requestAnimationFrame(run);
    });
    addEventListener("pageshow", e => { if (e.persisted) { away = false; F.fly(-1, 0); last = 0; kick(); text(cur); } });
    cv.addEventListener("webglcontextlost", still);
  };
  document.readyState === "complete" ? start() : addEventListener("load", start);
}
