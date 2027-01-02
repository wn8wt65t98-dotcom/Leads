/* Общее поведение всех концептов: меню, появление блоков, маска телефона, дни записи, выбор чипов, проверка формы.
   Внешний вид у каждого сайта свой и лежит в его index.html. */
window.Kit = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const WD = ["вс","пн","вт","ср","чт","пт","сб"], MN = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
  const fmt = n => Math.round(n).toLocaleString("ru-RU") + "\u00a0₸";
  const pl = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function reveal() {
    const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { threshold: .08 });
    $$(".rv").forEach(e => io.observe(e));
  }
  function menu() {
    const b = $("#burger"), m = $("#mnav"); if (!b) return;
    const set = o => { if (o) m.style.top = $("header").getBoundingClientRect().bottom + "px"; m.classList.toggle("open", o); m.inert = !o; b.setAttribute("aria-expanded", o); };
    set(false); b.onclick = () => set(!m.classList.contains("open"));
    m.addEventListener("click", e => e.target.closest("a") && set(false));
    addEventListener("keydown", e => e.key === "Escape" && set(false));
  }
  /* принимает 8701…, 7701…, 701… и +7 701…: казахстанские коды начинаются с 7 */
  function phone(el) {
    let prev = "", cc = false, own7 = false; // cc: человек сам начал с 8 или +7, значит код страны уже есть
    const code = /^7(0[0-8]|47|7[15678]|[12]\d)/;
    const show = d => { d = d.slice(0, 11); if (d.length === 11) cc = true; prev = el.value = d ? ("+7 " + [d.slice(1, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)].filter(Boolean).join(" ")).trim() : ""; };
    /* курсор остаётся после той же цифры, иначе правка в середине уводит ввод в конец */
    const caret = (n, fwd) => { if (document.activeElement !== el) return; let i = 0; while (n > 0 && i < el.value.length) if (/\d/.test(el.value[i++])) n--; if (fwd && el.value[i] === " ") i++; el.setSelectionRange(i, i); };
    el.addEventListener("input", e => {
      const at = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/\D/g, "").length;
      const raw = el.value.trim(), t = e.inputType || "";
      if (own7 && t === "insertText" && e.data === "7") { own7 = false; el.value = prev; return caret(1); } // «+» уже дал +7, набранная 7 его повторяет
      own7 = t === "insertText" && e.data === "+" && raw.startsWith("+ ");
      const fresh = !prev || !raw.startsWith(prev.slice(0, 2)) || /Paste|Replacement/.test(t); // номер начат заново, а не правится
      if (fresh) cc = /^(\+|8)/.test(raw);
      if (raw === "+") { prev = raw; return; }
      let d = raw.replace(/\D/g, ""); const had = d.length;
      if (had > 11 && t === "insertText" && prev.replace(/\D/g, "").length === 11) { el.value = prev; return caret(at - 1); } // номер уже полный
      if (d.length < 2 && (e.inputType || "").startsWith("delete")) return show("");
      if (d[0] === "8") d = "7" + d.slice(1);
      if (d && (d[0] !== "7" || raw.startsWith("+ ") || (d.length > 1 && d[1] !== "7" && !cc && (fresh || d.length === 2)))) d = "7" + d;
      show(d); caret(at + d.length - had, t === "deleteContentForward");
    });
    el.addEventListener("change", () => { const d = el.value.replace(/\D/g, ""); if (d.length === 10 && !cc && code.test(d)) show("7" + d); });
  }
  function days(n, from = 0) {
    return Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i + from);
      return { wd: WD[d.getDay()], d: d.getDate(), label: `${WD[d.getDay()]}, ${d.getDate()} ${MN[d.getMonth()]}`, i: i + from }; });
  }
  /* группа кнопок с одним выбранным значением */
  function pick(box, cb) {
    box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b || b.disabled) return;
      $$("button", box).forEach(x => x.setAttribute("aria-pressed", x === b)); cb(b.dataset.v, b); });
  }
  /* имя ≥ 2 букв, телефон из 11 цифр, связь (reach): номер, имя в Telegram или почта; ошибка пишется под полем */
  function valid(form) {
    let bad = null;
    $$("[data-req]", form).forEach(i => { const d = i.value.replace(/\D/g, "").length, k = i.dataset.req, ok = k === "phone" ? d === 11 : k === "reach" ? (d > 9 && d < 16) || /[a-z]\w{3,}|\S@\S+\.\S/i.test(i.value) : i.value.trim().length > 1;
      i.closest(".f").classList.toggle("bad", !ok); i.setAttribute("aria-invalid", !ok); if (!ok && !bad) bad = i; });
    if (bad) bad.focus(); return !bad;
  }
  /* демо-подтверждение: форма остаётся на месте, к ней можно вернуться */
  function done(box, html) {
    const f = $("form", box), o = document.createElement("div"); f.style.display = "none"; o.className = "done"; o.innerHTML = html + '<button type="button" class="btn">Изменить</button>';
    box.append(o); $("h3", o).focus({ preventScroll: true }); o.scrollIntoView({ block: "center" });
    $("button", o).onclick = () => { o.remove(); f.style.display = ""; $("input", f).focus(); };
  }
  /* на каждом концепте после подвала: путь обратно в портфолио и к заявке */
  const slug = (location.pathname.match(/\/(terrace|dala|sabyr|okto|qonyr)\//) || [])[1], foot = $("footer");
  const up = "../".repeat(slug ? location.pathname.split(`/${slug}/`)[1].split("/").length : 1); /* у магазина есть вложенные страницы */
  const part = document.documentElement.classList.contains("part");
  if (part) addEventListener("click", e => { const a = e.target.closest("a[href^='#']"); if (a) { e.preventDefault(); top.location.href = location.pathname + a.getAttribute("href"); } });
  if (slug && foot && !part) foot.insertAdjacentHTML("afterend", `<aside class="kit-next" aria-label="Об этом концепте"><div class="w"><p><b>Нужен похожий сайт?</b>Это концепт Юрия, компания вымышлена. Такой же сайт можно собрать под ваши услуги и цены</p><span><a href="${up}?from=${slug}#talk">Обсудить свой сайт</a><a href="${up}#${slug}">Вернуться в портфолио</a></span></div></aside>`);
  return { $, $$, fmt, pl, esc, reveal, menu, phone, days, pick, valid, done };
})();
