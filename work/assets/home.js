/* Главная портфолио: проба на своём названии, кейсы, расчёт, форма */
(() => {
const { $, $$, esc, fmt } = Kit, calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

/* проба: вывеска, сайт и сообщение владельцу */
const N = { "Красота": ["Запись к мастеру на сегодня", "Записаться", "Новая запись", "Стрижка, сегодня в 18:30", "#6b3350"], "Еда": ["Бронь столика без звонка", "Забронировать стол", "Новая бронь", "Стол на 4, пятница в 19:00", "#7a2c1b"], "Авто": ["Цена ремонта до приезда", "Узнать цену", "Новая заявка", "Замена масла, Camry 70", "#2f3a4d"], "Магазин": ["Заказ с доставкой по городу", "Оформить заказ", "Новый заказ", "2 товара на 18 400 ₸", "#3f5a43"] };
let k = "Красота"; const co = () => $("#co").value.trim() || "Ваша компания";
$("#ch").innerHTML = Object.keys(N).map((x, i) => `<button type="button" data-v="${x}" aria-pressed="${!i}">${x}</button>`).join("");
const site = () => { $("#sg").textContent = $("#s1").textContent = co(); $("#s2").textContent = N[k][0]; $("#sb").textContent = N[k][1]; $("#shop").style.setProperty("--s", N[k][4]); };
const msg = a => { const m = $("#mg"); m.innerHTML = `<b>${N[k][2]}: ${esc(co())}</b>${N[k][3]}<br>Айгерим, +7 701 ··· ·· 77<small>${new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</small>`; if (a) { m.classList.remove("new"); void m.offsetWidth; m.classList.add("new"); } };
site(); msg(); $("#co").oninput = site; $("#co").onchange = () => msg(1); Kit.pick($("#ch"), v => { k = v; site(); msg(1); }); $("#sb").onclick = () => msg(1);

/* кейсы: ролик играет, только пока виден; экран телефона листается вместе со страницей */
if (!calm) {
  const io = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting: s }) => s ? v.play().then(() => v.classList.add("on")).catch(() => {}) : v.pause()), { threshold: .3 });
  $$(".md video").forEach(v => io.observe(v));
  const ph = $$(".ph"), near = new Set(), pio = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? near.add(e.target) : near.delete(e.target)), { rootMargin: "10%" }); ph.forEach(e => pio.observe(e));
  const roll = () => near.forEach(e => { const r = e.getBoundingClientRect(), t = Math.min(1, Math.max(0, (innerHeight * .75 - r.top) / (innerHeight * .75 + r.height))), a = parseFloat(getComputedStyle(e).getPropertyValue("--y0")) || 0; e.style.setProperty("--y", a + t * (a ? 40 : 46) + "%"); });
  addEventListener("scroll", () => requestAnimationFrame(roll), { passive: true });
}
/* переход: кадр кейса разрастается в сайт */
document.addEventListener("click", e => { const a = e.target.closest(".case a.md,.case .go .btn"); if (!a) return; const m = a.closest(".case").querySelector(".md"), r = m.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) m.style.viewTransitionName = "shot"; });
addEventListener("pageshow", () => $$(".md").forEach(m => m.style.viewTransitionName = ""));

/* расчёт: цены из прайса, бот прибавляется к любому сайту */
const O = [["card", "Сайт-визитка", 50000, "Одна страница: услуги, цены, карта и форма заявки", "7 дней"], ["land", "Лендинг", 80000, "Страница под рекламу одной услуги, с калькулятором или записью", "7 дней"], ["shop", "Сайт с каталогом", 150000, "Товары, квартиры или меню, фильтры, корзина или бронь", "от двух недель"]], BOT = 60000;
$("#ops").insertAdjacentHTML("beforeend", O.map((o, i) => `<label class="op"><input type="radio" name="t" value="${o[0]}" ${i === 1 ? "checked" : ""}><b>${o[1]}</b><i>от ${fmt(o[2])}</i><span>${o[3]}</span></label>`).join("") + `<label class="op"><input type="checkbox" id="bot"><b>Telegram-бот</b><i>от ${fmt(BOT)}</i><span>Отвечает клиентам на частые вопросы, принимает заявки в чате, напоминает о записи. Уведомления владельцу есть в любом сайте и без бота</span></label><label class="op"><input type="radio" name="t" value="none"><b>Только бот, без сайта</b><i>от ${fmt(BOT)}</i><span>Если сайт уже есть или клиенты и так пишут вам в Telegram</span></label>`);
let calc = "";
function count() {
  const v = $("[name=t]:checked").value, o = O.find(x => x[0] === v), b = $("#bot"); if (!o) b.checked = true; const s = (o ? o[2] : 0) + (b.checked ? BOT : 0);
  $("#tot").textContent = "от " + fmt(s); $("#pre").textContent = "50%, от " + fmt(s / 2); $("#term").textContent = o ? b.checked ? "назову после анкеты" : o[4] : "назову после анкеты";
  calc = (o ? o[1] + (b.checked ? " и Telegram-бот" : "") : "Telegram-бот") + ", от " + fmt(s);
}
$("#calc").addEventListener("change", e => { if (e.target.id === "bot" && !e.target.checked && $("[name=t]:checked").value === "none") $("[value=land]").checked = true; count(); }); count();
const put = t => { const m = $("#m"); m.value = m.value.replace(/^(Нужен сайт как|Расчёт:).*\n?/gm, "").trim(); m.value = t + (m.value ? "\n" + m.value : "\n"); };
$("#ask").onclick = () => put("Расчёт: " + calc);

/* «хочу похожий» с кейса или с самого концепта */
const T = { terrace: "Терраса 1200", okto: "OKTO", qonyr: "Қоңыр", dala: "DALA", sabyr: "Сабыр" };
$$("[data-from]").forEach(a => a.onclick = e => { e.preventDefault(); put("Нужен сайт как " + T[a.dataset.from]); $("#talk").scrollIntoView(); $("#n").focus({ preventScroll: true }); });
const from = T[new URLSearchParams(location.search).get("from")]; if (from) { put("Нужен сайт как " + from); history.replaceState(null, "", location.pathname + location.hash); }

/* шапка прячется при чтении вниз и возвращается при движении вверх; панель на телефоне */
let y0 = scrollY; const hdr = $("#hdr"), st = $("#street"), talk = $("#talk");
function chrome() { const y = scrollY, h = st.offsetHeight - 80; hdr.classList.toggle("solid", y > h); if (Math.abs(y - y0) > 6) { hdr.classList.toggle("away", y > h && y > y0); y0 = y; } $("#bar").classList.toggle("on", y > st.offsetHeight && talk.getBoundingClientRect().top > innerHeight * .8); }
addEventListener("scroll", chrome, { passive: true }); hdr.addEventListener("focusin", () => hdr.classList.remove("away")); chrome();

$("#hf").addEventListener("submit", async e => {
  e.preventDefault(); if (!Kit.valid(e.target)) return; const s = $("#st"), b = $("#go"); b.disabled = true; s.className = ""; s.textContent = "Отправляю"; let r = 0;
  try { r = (await fetch("https://notify.leadsapp-kz.workers.dev/hello", { method: "POST", body: JSON.stringify({ n: $("#n").value, c: $("#c").value, m: $("#m").value.trim(), w: $("#wb").value }) })).status; } catch (x) {}
  b.disabled = false; if (r === 200) { e.target.reset(); s.className = "ok"; s.textContent = "Заявка уже у меня в Telegram. Отвечу сегодня или завтра"; }
  else s.textContent = r === 429 ? "Одна заявка уже пришла. Следующую можно отправить через минуту" : "Не отправилось, это сбой на моей стороне. Текст сохранён в форме, попробуйте ещё раз чуть позже";
});
})();
