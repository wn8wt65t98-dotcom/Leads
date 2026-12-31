/* Всё, что меняется под клиента. Данные вымышленные. Цены берёт и страница, и сервер: сумму считает только сервер. */
export const shop = {
  name: "Кофейня «Пример»",
  note: "Заберите заказ по адресу: Алматы, ул. Примерная, 1. Оплата при получении.",
  phone: "+7 700 000 00 00",
  products: [
    { id: "cappuccino", name: "Капучино", about: "300 мл", price: 1200 },
    { id: "latte", name: "Латте", about: "400 мл", price: 1400 },
    { id: "croissant", name: "Круассан", about: "Сливочный, печём утром", price: 900 },
    { id: "cheesecake", name: "Чизкейк", about: "Порция 130 г", price: 1800 },
    { id: "beans", name: "Зерно с собой", about: "Пачка 250 г", price: 5500 },
  ],
};
export const MAX_QTY = 20;
export const money = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0₸";

export function cleanPhone(s: string) {
  if (s.length > 40 || /[^\d\s()+.\-]/.test(s)) return null;
  let d = s.replace(/\D/g, "");
  if (d.length === 11 && d[0] === "8") d = "7" + d.slice(1);
  if (d.length === 10 && d[0] === "7" && !s.trim().startsWith("+")) d = "7" + d;
  return d.length >= 11 && d.length <= 15 ? "+" + d : null;
}
export function cleanName(s: string) {
  const name = s.replace(/[\p{C}\s]+/gu, " ").trim();
  return name.length <= 60 && /\p{L}{2}/u.test(name) ? name : null;
}
