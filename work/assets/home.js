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
$$(".live iframe").forEach(f => { const go = () => { const d = f.contentDocument; if (!d || !d.body || !d.documentElement.classList.contains("part")) return; if ("fix" in f.dataset) { f.classList.add("on"); return; } const fit = () => { f.style.height = d.body.offsetHeight + "px"; }; new ResizeObserver(fit).observe(d.body); fit(); f.classList.add("on"); }; f.addEventListener("load", go); if (f.contentDocument?.readyState === "complete") go(); });

/* OKTO тяжёлый из-за 3D: грузим, только когда кейс подходит к экрану */
{ const f = $("#okto iframe"), io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); f.src = f.dataset.src; } }, { rootMargin: "400px" }); io.observe(f); }

/* Терраса: кадр один, пока на него смотрят, наступает вечер */
{ const v = $("#terrace .md"), io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); setTimeout(() => v.classList.add("eve"), 900); } }, { threshold: .6 }); io.observe(v); }
/* переход: кадр кейса разрастается в сайт */
document.addEventListener("click", e => { const a = e.target.closest("#works a,.case a.md,.case .go a:first-child"); if (!a) return; const m = a.closest("#works") ? a.querySelector("img") : a.closest(".case").querySelector(".md"), r = m.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) m.style.viewTransitionName = "shot"; });
addEventListener("pageshow", () => $$(".md,#works img").forEach(m => m.style.viewTransitionName = ""));

/* расчёт: цены из прайса, бот прибавляется к любому сайту */
const O = [["card", "Сайт-визитка", 50000, "Одна страница: услуги, цены, карта, форма", "7 дней после материалов"], ["land", "Лендинг", 80000, "Страница под рекламу одной услуги, с расчётом цены или записью", "7 дней после материалов"], ["shop", "Сайт с каталогом", 150000, "Товары, квартиры или меню, фильтры, корзина или бронь", "от двух недель после материалов"]], BOT = 60000;
/* что влияет на цену */
const DEP = { card: "числа разделов и готовности текстов", land: "расчёта и числа блоков", shop: "числа товаров, фильтров, корзины и оплаты", pro: "модели, числа вариантов и точности расчёта" };
const row = (type, attr, name, price, text) => `<label class="op"><input type="${type}" ${attr}><b>${name}</b><i>${price}</i><span>${text}</span></label>`;
const opt = i => row("radio", `name="t" value="${O[i][0]}" ${O[i][0] === "land" ? "checked" : ""}`, O[i][1], "от " + fmt(O[i][2]), O[i][3]);
$("#ops").insertAdjacentHTML("beforeend", "<h3>Визитка и лендинг</h3>" + opt(0) + opt(1) + "<h3>Каталог и запись</h3>" + opt(2)
  + "<h3>Интерактивный проект</h3>" + row("radio", 'name="t" value="pro"', "3D или конфигуратор", "по смете", "Как в OKTO и Террасе: модель, свой расчёт, выбор на изображении")
  + "<h3>Дополнительно: бот в Telegram</h3>" + row("checkbox", 'id="bot"', "Telegram-бот", "от " + fmt(BOT), "Отвечает на частые вопросы, принимает заявки в чате, напоминает о записи. Сообщения о заявках с сайта приходят вам и без него")
  + row("radio", 'name="t" value="none"', "Только бот, без сайта", "от " + fmt(BOT), "Если сайт уже есть или клиенты и так пишут в Telegram"));
let calc = "", kept = false; // kept: был ли бот включён до «Только бот»
let was = "";
function count(e) {
  const v = $("[name=t]:checked").value, o = O.find(x => x[0] === v), b = $("#bot"), pro = v === "pro"; if (v === "none") b.checked = true; else if (e && e.target.value === v && was === "none") b.checked = kept; else kept = b.checked; was = v;
  const s = (o ? o[2] : 0) + (b.checked ? BOT : 0), name = pro ? "3D или конфигуратор" : o && o[1];
  $("#tot").textContent = pro ? "Считаю отдельно" : "от " + fmt(s); $("#pre").textContent = pro ? "50%" : "50%, от " + fmt(s / 2);
  $("#term").textContent = pro ? "скажу после разговора" : o && !b.checked ? o[4] : "скажу после разговора";
  $("#dep").textContent = DEP[v] ? "Цена зависит от " + DEP[v] : ""; $("#dep").hidden = !DEP[v];
  calc = (name ? name + (b.checked ? " и Telegram-бот" : "") : "Telegram-бот") + (pro ? ", по смете" : ", от " + fmt(s));
}
$("#calc").addEventListener("change", e => { if (e.target.id === "bot" && !e.target.checked && $("[name=t]:checked").value === "none") { $("[value=land]").checked = true; kept = false; } count(e); }); count();
const put = t => { const m = $("#m"); m.value = m.value.replace(/^(Нужен сайт как|Расчёт:).*\n?/gm, "").trim(); m.value = t + (m.value ? "\n" + m.value : "\n"); };
$("#ask").onclick = () => put("Расчёт: " + calc);

/* «хочу похожий» с кейса или с самого концепта */
const T = { terrace: "Терраса 1200", okto: "OKTO", qonyr: "Қоңыр", dala: "DALA", sabyr: "Сабыр" };
$$("[data-from]").forEach(a => a.onclick = e => { e.preventDefault(); put("Нужен сайт как " + T[a.dataset.from]); $("#talk").scrollIntoView(); $("#n").focus({ preventScroll: true }); });
const from = T[new URLSearchParams(location.search).get("from")]; if (from) { put("Нужен сайт как " + from); history.replaceState(null, "", location.pathname + location.hash); }
/* переход сразу к разделу: живые куски выше ещё растут, поэтому держим место, пока человек не тронул страницу */
{ const h = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (h && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
  const ro = new ResizeObserver(() => h.scrollIntoView({ behavior: "instant" })), end = () => ro.disconnect(); ro.observe($("main"));
  ["wheel", "touchstart", "pointerdown", "keydown"].forEach(t => addEventListener(t, end, { once: true, passive: true })); setTimeout(end, 6000); } }

/* панель на телефоне: после первого экрана и до формы */
const bar = () => {
  $("#bar").classList.toggle("on", scrollY > innerHeight && $("#talk").getBoundingClientRect().top > innerHeight * .8);
  const c = $("#calc").getBoundingClientRect(), on = c.top < innerHeight * .6 && c.bottom > innerHeight * .4, t = on ? "Выбрано: " + $("#tot").textContent.toLowerCase() : "Цены от 50 000 ₸";
  if ($("#bp").textContent !== t) $("#bp").textContent = t;
};
addEventListener("scroll", bar, { passive: true }); $("#calc").addEventListener("change", bar); bar();

$("#hf").addEventListener("submit", async e => {
  e.preventDefault(); if (!Kit.valid(e.target)) return; const s = $("#st"), b = $("#go"); b.disabled = true; s.className = ""; s.textContent = "Отправляю"; let r = 0;
  const stop = new AbortController(), wait = setTimeout(() => stop.abort(), 15000);
  try { r = (await fetch("https://notify.leadsapp-kz.workers.dev/hello", { method: "POST", signal: stop.signal, body: JSON.stringify({ n: $("#n").value, c: $("#c").value, m: $("#m").value.trim(), w: $("#wb").value }) })).status; } catch (x) {}
  clearTimeout(wait);
  b.disabled = false; if (r === 200) { e.target.reset(); s.className = "ok"; s.textContent = "Получил. Отвечу сегодня или завтра"; }
  else s.textContent = stop.signal.aborted ? "Сервер не ответил, и я не знаю, дошла ли заявка. Текст сохранён в форме. Надёжнее написать мне в Telegram: @neverthellees" : r === 429 ? "Одна заявка уже пришла. Следующую можно отправить через минуту" : "Не отправилось, это сбой на моей стороне. Текст сохранён в форме. Можно написать мне в Telegram: @neverthellees";
});
})();
