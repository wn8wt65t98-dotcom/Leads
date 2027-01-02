import { useRef, useState, type FormEvent } from "react";
import { cleanName, cleanPhone, MAX_QTY, money, shop } from "../shared/shop.ts";
import { initDataRaw, inTelegram, useTelegramButtons, type Main } from "./telegram.ts";

type Screen = "catalog" | "cart" | "form" | "done";
type Cart = Record<string, number>;
/* Корзина и ключ заявки переживают перезагрузку: повтор после обрыва связи не создаст вторую заявку.
   Через час ключ забываем: завтра такой же заказ это уже новая заявка. */
const load = (): { cart: Cart; key: string } => {
  try { const s = JSON.parse(localStorage.getItem("cart") ?? ""); if (s.cart && typeof s.key === "string") return { cart: s.cart, key: Date.now() - (s.at ?? 0) < 36e5 ? s.key : "" } } catch {}
  return { cart: {}, key: "" };
};
const store = (v: { cart: Cart; key: string }) => { try { localStorage.setItem("cart", JSON.stringify({ ...v, at: Date.now() })) } catch {} };
const standalone = !inTelegram && !import.meta.env.DEV;

export function App() {
  const [{ cart, key }, setState] = useState(load);
  const [screen, setScreen] = useState<Screen>("catalog");
  const [form, setForm] = useState({ name: "", phone: "", comment: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState({ number: 0, total: 0 });
  const sending = useRef(false);

  const lines = shop.products.filter(p => cart[p.id]).map(p => ({ ...p, qty: cart[p.id]! }));
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const update = (next: { cart: Cart; key: string }) => { setState(next); store(next) };
  const add = (id: string, n: number) => update({ cart: { ...cart, [id]: Math.max(0, Math.min(MAX_QTY, (cart[id] ?? 0) + n)) }, key: "" });
  const go = (s: Screen) => { setError(""); setScreen(s); window.scrollTo(0, 0) };

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (sending.current) return;                    // двойное нажатие
    if (!cleanName(form.name)) return setError("Напишите имя, от 2 до 60 знаков.");
    if (!cleanPhone(form.phone)) return setError("Напишите телефон, например +7 700 123 45 67.");
    if (standalone) return setError(`Заявку можно отправить только из Telegram. Или позвоните: ${shop.phone}`);
    sending.current = true; setBusy(true); setError("");
    const orderKey = key || crypto.randomUUID();
    update({ cart, key: orderKey });
    try {
      const res = await fetch("/api/order", {
        method: "POST", signal: AbortSignal.timeout(15_000),
        headers: { "Content-Type": "application/json", Authorization: "tma " + initDataRaw() },
        body: JSON.stringify({ key: orderKey, items: lines.map(l => ({ id: l.id, qty: l.qty })), ...form }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error);
      setDone(data); update({ cart: {}, key: "" }); go("done");
    } catch {
      setError(`Нет ответа от сервера. Нажмите «Отправить» ещё раз: вторая заявка не создастся. Или позвоните: ${shop.phone}`);
    } finally { sending.current = false; setBusy(false) }
  }

  const main: Main | null =
    screen === "catalog" ? (total ? { text: `Корзина · ${money(total)}`, onClick: () => go("cart") } : null)
    : screen === "cart" ? (total ? { text: "Оформить заявку", onClick: () => go("form") } : null)
    : screen === "form" ? { text: "Отправить заявку", onClick: () => void send(), busy }
    : { text: "Вернуться в каталог", onClick: () => go("catalog") };
  const back = screen === "cart" ? () => go("catalog") : screen === "form" && !busy ? () => go("cart") : null;
  useTelegramButtons(main, back);

  const stepper = (id: string, name: string) => !cart[id]
    ? <button className="add" onClick={() => add(id, 1)} aria-label={`Добавить: ${name}`}>Добавить</button>
    : <span className="stepper">
        <button onClick={() => add(id, -1)} aria-label={`Меньше: ${name}`}>−</button>
        <b>{cart[id]}</b>
        <button onClick={() => add(id, 1)} aria-label={`Больше: ${name}`}>+</button>
      </span>;
  const field = (id: keyof typeof form, label: string, extra: object) => (
    <label>{label}
      {id === "comment"
        ? <textarea value={form[id]} maxLength={300} rows={3} onChange={e => setForm({ ...form, [id]: e.target.value })} />
        : <input value={form[id]} onChange={e => setForm({ ...form, [id]: e.target.value })} {...extra} />}
    </label>
  );

  return (
    <main>
      {!inTelegram && <p className="note">Вы открыли страницу вне Telegram.{import.meta.env.DEV ? " Режим разработки: заявки пишутся в консоль." : ""}</p>}
      {screen === "catalog" && <>
        <h1>{shop.name}</h1>
        <ul>{shop.products.map(p => <li key={p.id}>
          <div><h2>{p.name}</h2><p>{p.about}</p><strong>{money(p.price)}</strong></div>
          {stepper(p.id, p.name)}
        </li>)}</ul>
      </>}
      {screen === "cart" && <>
        <h1>Корзина</h1>
        {!lines.length && <p>В корзине пусто.</p>}
        <ul>{lines.map(l => <li key={l.id}>
          <div><h2>{l.name}</h2><strong>{money(l.qty * l.price)}</strong></div>
          {stepper(l.id, l.name)}
        </li>)}</ul>
        {total > 0 && <p className="total">Итого <b>{money(total)}</b></p>}
      </>}
      {screen === "form" && <form onSubmit={send} noValidate>
        <h1>Заявка на {money(total)}</h1>
        {field("name", "Имя", { autoComplete: "name", maxLength: 60 })}
        {field("phone", "Телефон", { type: "tel", autoComplete: "tel", maxLength: 40, placeholder: "+7 700 123 45 67" })}
        {field("comment", "Комментарий, если нужен", {})}
        <p>{shop.note} Имя и телефон нужны только для связи по заявке.</p>
      </form>}
      {screen === "done" && <>
        <h1>Заявка № {done.number} принята</h1>
        <p>Сумма {money(done.total)}. {shop.note}</p>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      {!inTelegram && <nav>
        {back && <button className="back" onClick={back}>Назад</button>}
        {main && <button className="primary" onClick={main.onClick} disabled={main.busy}>{main.busy ? "Отправляем…" : main.text}</button>}
      </nav>}
    </main>
  );
}
