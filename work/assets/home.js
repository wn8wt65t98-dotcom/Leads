/* Главная портфолио: проба на своём названии, кейсы, расчёт, форма */
(() => {
const { $, $$, esc, fmt } = Kit, calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

/* проба: сообщение, которое увидит владелец */
const N = { "Красота": ["Запись к мастеру на сегодня", "Записаться", "Новая запись", "Стрижка, сегодня в 18:30", "#6b3350"], "Еда": ["Бронь столика без звонка", "Забронировать стол", "Новая бронь", "Стол на 4, пятница в 19:00", "#7a2c1b"], "Авто": ["Цена ремонта до приезда", "Узнать цену", "Новая заявка", "Замена масла, Camry 70", "#2f3a4d"], "Магазин": ["Заказ с доставкой по городу", "Оформить заказ", "Новый заказ", "2 товара на 18 400 ₸", "#3f5a43"] };
let k = "Красота"; const co = () => $("#co").value.trim() || "Ваша компания";
$("#ch").innerHTML = Object.keys(N).map((x, i) => `<button type="button" data-v="${x}" aria-pressed="${!i}">${x}</button>`).join("");
const site = () => { $("#sb").textContent = N[k][1]; };
const msg = a => { const m = $("#mg"); m.innerHTML = `<b>${N[k][2]}: ${esc(co())}</b>${N[k][3]}<br>Айгерим, +7 701 ··· ·· 77<small>${new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</small>`; if (a) { m.classList.remove("new"); void m.offsetWidth; m.classList.add("new"); } };
site(); msg();  $("#co").onchange = () => msg(1); Kit.pick($("#ch"), v => { k = v; site(); msg(1); }); $("#sb").onclick = () => msg(1);

/* живые куски концептов: высота по содержимому, появляются готовыми */
$$(".live iframe").forEach(f => { const go = () => { const d = f.contentDocument; if (!d || !d.body || !d.documentElement.classList.contains("part")) return; const fit = () => { f.style.height = d.body.offsetHeight + "px"; }; new ResizeObserver(fit).observe(d.body); fit(); f.classList.add("on"); }; f.addEventListener("load", go); if (f.contentDocument?.readyState === "complete") go(); });

/* шапка и первый экран берут цвет зала */
const root = document.documentElement.style, dark = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 < 120; }, rooms = $$("[data-r]"), hero = $(".top"), tc = $("meta[name=theme-color]");
let room = "";
const paint = () => { const h = $("#hdr").offsetHeight; let c = rooms[0]; for (const r of rooms) if (r.getBoundingClientRect().top <= h) c = r; const v = c.dataset.r; if (v === room) return; room = v; root.setProperty("--r", v); root.setProperty("--t", dark(v) ? "#fff" : "#14161a"); tc.content = v; };

/* первый экран: строка заголовка выбирает проект. Один короткий показ, дальше решает человек */
{
  const R = [["Капот, бампер и крыло: 265 000 ₸", "OKTO, защитная плёнка"], ["2 комнаты, 70 м²: 75 млн ₸", "Терраса 1200, жилой комплекс"], ["Стол 1 на двоих, 19:30", "Қоңыр, ресторан"], ["Масло и крем: 27 800 ₸", "DALA, косметика"], ["Осмотр, 40 минут: 8 000 ₸", "Сабыр, стоматология"]], C = ["#14171b", "#ece7dd", "#26160f", "#d5d9c9", "#0e4a4f"], ln = $$("h1 a"), pn = $$(".pn"); let cur = 0, tm = [];
  const show = i => { if (i === cur) return; pn.forEach((p, n) => { p.classList.toggle("was", n === cur); p.classList.toggle("on", n === i); }); ln.forEach((l, n) => l.classList.toggle("on", n === i)); cur = i; $("#rb").textContent = R[i][0]; $("#rs").textContent = R[i][1] + ", концепт"; hero.dataset.r = C[i]; room = ""; paint(); };
  const stop = () => { tm.forEach(clearTimeout); tm = []; };
  ln.forEach((l, i) => { const f = () => { stop(); show(i); }; l.addEventListener("pointerenter", f); l.addEventListener("focus", f); l.addEventListener("click", f); });
  ["wheel", "touchstart", "keydown", "pointerdown"].forEach(e => addEventListener(e, stop, { passive: true, once: true }));
  if (!calm && scrollY < 50 && !location.hash) addEventListener("load", () => { $$(".pn img").forEach(i => i.loading = "eager"); tm = [1, 2, 3, 4, 0].map((i, n) => setTimeout(() => scrollY < 50 && show(i), 1300 + n * 850)); });
}

/* Терраса: прокрутка ведёт дом от дня к вечеру */
{ const s = $(".sky"), t = $("#tm"); let q = 0;
  const sky = () => { q = 0; const r = s.getBoundingClientRect(), k = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight))), e = Math.min(1, Math.max(0, (k - .15) / .6)); s.classList.toggle("eve", e > .38); s.style.setProperty("--k", (e * e * (3 - 2 * e)).toFixed(3)); const m = Math.round((14 * 60 + e * 7 * 60) / 10) * 10; t.textContent = (m / 60 | 0) + ":" + String(m % 60).padStart(2, "0"); paint(); };
  const ask = () => q || (q = requestAnimationFrame(sky)); addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); sky(); }

/* DALA: заказ собирается здесь и ждёт в корзине самого магазина */
{
  const P = [["zhusan", "Масло «Жусан»", "Полынь и виноградная косточка", [14900, 21900], 1, "#cfd8c4"], ["saumal", "Крем «Саумал»", "Кобылье молоко и масло ши", [12900], 1, "#d8cfbb"], ["zhebir", "Тоник «Жебір»", "Чабрец без спирта", [8900, 12900], 0, "#e0dcc2"], ["shyrgana", "Бальзам «Шырғанақ»", "Облепиха и пчелиный воск", [3900], 1, "#ecd9b0"], ["tuz", "Скраб «Тұз»", "Озёрная соль и косточка урюка", [9900], 0, "#dccabe"], ["kobik", "Пенка «Көбік»", "Мыльный корень и ромашка", [7900], 1, "#c5d1cc"]], FREE = 25000, box = $("#shelf");
  const read = () => { try { return JSON.parse(localStorage.getItem("dala_cart") || "[]").filter(x => P.some(p => p[0] === x.id && p[3][x.v])); } catch (e) { return []; } };
  const S = P.filter(p => p[4]);
  box.innerHTML = S.map(p => `<button type="button" class="it" data-id="${p[0]}" style="--b:${p[5]}"><img src="assets/img/dala-${p[0]}.webp" srcset="assets/img/dala-${p[0]}-s.webp 520w,assets/img/dala-${p[0]}.webp 900w" sizes="(max-width:760px) 66vw,(max-width:1000px) 38vw,25vw" alt="" loading="lazy" width="900" height="1080"><span><b style="font-weight:500">${p[1]}</b><i style="font-style:normal">${fmt(p[3][0])}</i><small></small></span></button>`).join("");
  const draw = () => { const c = read(), n = c.reduce((s, x) => s + x.q, 0), s = c.reduce((s, x) => s + P.find(p => p[0] === x.id)[3][x.v] * x.q, 0);
    $$(".it").forEach(b => { const on = c.some(x => x.id === b.dataset.id); b.setAttribute("aria-pressed", on); $("small", b).textContent = on ? "В корзине" : "В корзину"; });
    $("#bs").textContent = n ? n + " " + Kit.pl(n, "товар", "товара", "товаров") + ", " + fmt(s) : "Корзина пуста"; $("#bf").textContent = !n ? "Доставка бесплатна от " + fmt(FREE) : s < FREE ? "До бесплатной доставки " + fmt(FREE - s) : "Доставка бесплатна"; const a = $("#dala .go a"); a.textContent = n ? "Оформить в DALA" : "Открыть DALA"; a.href = n ? "dala/#cart" : "dala/"; $("#bq").style.setProperty("--q", Math.min(1, s / FREE)); };
  box.onclick = e => { const b = e.target.closest(".it"); if (!b) return; let c = read(); const id = b.dataset.id; c = c.some(x => x.id === id) ? c.filter(x => x.id !== id) : [...c, { id, v: 0, q: 1 }]; try { localStorage.setItem("dala_cart", JSON.stringify(c)); } catch (x) {} draw(); };
  draw(); addEventListener("pageshow", draw);
}

/* переход: кадр кейса разрастается в сайт */
document.addEventListener("click", e => { const a = e.target.closest(".case a.md,.case .go a:first-child"); if (!a) return; const m = a.closest(".case").querySelector(".md"), r = m.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) m.style.viewTransitionName = "shot"; });
addEventListener("pageshow", () => $$(".md").forEach(m => m.style.viewTransitionName = ""));

/* расчёт: цены из прайса, бот прибавляется к любому сайту */
const O = [["card", "Сайт-визитка", 50000, "Одна страница: услуги, цены, карта, форма", "7 дней после материалов"], ["land", "Лендинг", 80000, "Страница под рекламу одной услуги, с расчётом цены или записью", "7 дней после материалов"], ["shop", "Сайт с каталогом", 150000, "Товары, квартиры или меню, фильтры, корзина или бронь", "от двух недель после материалов"]], BOT = 60000;
$("#ops").insertAdjacentHTML("beforeend", O.map((o, i) => `<label class="op"><input type="radio" name="t" value="${o[0]}" ${i === 1 ? "checked" : ""}><b>${o[1]}</b><i>от ${fmt(o[2])}</i><span>${o[3]}</span></label>`).join("") + `<label class="op"><input type="checkbox" id="bot"><b>Telegram-бот</b><i>от ${fmt(BOT)}</i><span>Отвечает на частые вопросы, принимает заявки в чате, напоминает о записи. Сообщения о заявках с сайта приходят вам и без него</span></label><label class="op"><input type="radio" name="t" value="none"><b>Только бот, без сайта</b><i>от ${fmt(BOT)}</i><span>Если сайт уже есть или клиенты и так пишут в Telegram</span></label>`);
let calc = "";
function count() {
  const v = $("[name=t]:checked").value, o = O.find(x => x[0] === v), b = $("#bot"); if (!o) b.checked = true; const s = (o ? o[2] : 0) + (b.checked ? BOT : 0);
  $("#tot").textContent = "от " + fmt(s); $("#pre").textContent = "50%, от " + fmt(s / 2); $("#term").textContent = o ? b.checked ? "скажу после анкеты" : o[4] : "скажу после анкеты";
  calc = (o ? o[1] + (b.checked ? " и Telegram-бот" : "") : "Telegram-бот") + ", от " + fmt(s);
}
$("#calc").addEventListener("change", e => { if (e.target.id === "bot" && !e.target.checked && $("[name=t]:checked").value === "none") $("[value=land]").checked = true; count(); }); count();
const put = t => { const m = $("#m"); m.value = m.value.replace(/^(Нужен сайт как|Расчёт:).*\n?/gm, "").trim(); m.value = t + (m.value ? "\n" + m.value : "\n"); };
$("#ask").onclick = () => put("Расчёт: " + calc);

/* «хочу похожий» с кейса или с самого концепта */
const T = { terrace: "Терраса 1200", okto: "OKTO", qonyr: "Қоңыр", dala: "DALA", sabyr: "Сабыр" };
$$("[data-from]").forEach(a => a.onclick = e => { e.preventDefault(); put("Нужен сайт как " + T[a.dataset.from]); $("#talk").scrollIntoView(); $("#n").focus({ preventScroll: true }); });
const from = T[new URLSearchParams(location.search).get("from")]; if (from) { put("Нужен сайт как " + from); history.replaceState(null, "", location.pathname + location.hash); }

/* панель на телефоне: после первого экрана и до формы */
const bar = () => $("#bar").classList.toggle("on", scrollY > innerHeight && $("#talk").getBoundingClientRect().top > innerHeight * .8);
addEventListener("scroll", bar, { passive: true }); bar();

$("#hf").addEventListener("submit", async e => {
  e.preventDefault(); if (!Kit.valid(e.target)) return; const s = $("#st"), b = $("#go"); b.disabled = true; s.className = ""; s.textContent = "Отправляю"; let r = 0;
  try { r = (await fetch("https://notify.leadsapp-kz.workers.dev/hello", { method: "POST", body: JSON.stringify({ n: $("#n").value, c: $("#c").value, m: $("#m").value.trim(), w: $("#wb").value }) })).status; } catch (x) {}
  b.disabled = false; if (r === 200) { e.target.reset(); s.className = "ok"; s.textContent = "Получил. Отвечу сегодня или завтра"; }
  else s.textContent = r === 429 ? "Одна заявка уже пришла. Следующую можно отправить через минуту" : "Не отправилось, это сбой на моей стороне. Текст сохранён в форме. Можно написать мне в Telegram: @neverthellees";
});
})();
