/* Проверка заявки: одна на страницу и сервер. База проверяет то же самое ещё раз */
export const STATUS = { new: "Новая", work: "В работе", done: "Готово", cancelled: "Отменена" } as const;
export type Status = keyof typeof STATUS;
export type RequestInput = { key: string; name: string; phone: string; note: string };
export type Parsed = { ok: true; data: RequestInput } | { ok: false; error: string };

export function parseRequest(form: { get(name: string): unknown }): Parsed {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const key = text("key"), name = text("name"), note = text("note");
  let digits = text("phone").replace(/\D/g, "").replace(/^8(?=\d{10}$)/, "7");
  if (/^7\d{9}$/.test(digits) && !text("phone").startsWith("+")) digits = "7" + digits; // 701 000 00 00
  if (!/^[\w-]{8,64}$/.test(key)) return { ok: false, error: "Обновите страницу и попробуйте ещё раз" };
  if (!name || name.length > 80) return { ok: false, error: "Напишите имя, до 80 букв" };
  if (digits.length < 11 || digits.length > 15) return { ok: false, error: "Проверьте номер: нужен код страны, например +7 701 000 00 00" };
  if (note.length > 1000) return { ok: false, error: "Описание длиннее 1000 знаков, сократите его" };
  return { ok: true, data: { key, name, phone: "+" + digits, note } };
}
