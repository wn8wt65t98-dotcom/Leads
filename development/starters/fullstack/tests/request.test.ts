import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRequest } from "../lib/request.ts";
const f = (x: Record<string, string> = {}) => new Map(Object.entries({ key: "12345678-abcd", name: " Айгуль ", phone: "8 (701) 000-00-00", note: "", ...x }));
test("верная заявка: имя без пробелов, номер в одном виде", () => assert.deepEqual(parseRequest(f()), { ok: true, data: { key: "12345678-abcd", name: "Айгуль", phone: "+77010000000", note: "" } }));
test("номер без кода страны получает 7, а не становится чужим", () => { const r = parseRequest(f({ phone: "701 000 00 00" })); assert.ok(r.ok && r.data.phone === "+77010000000"); });
const BAD: Record<string, Record<string, string>> = { "без имени": { name: " " }, "длинное имя": { name: "я".repeat(81) }, "короткий номер": { phone: "123" }, "не хватает цифры": { phone: "+7 700 123 45 6" }, "буквы вместо номера": { phone: "нет" }, "длинный текст": { note: "x".repeat(1001) }, "без ключа": { key: "" } };
for (const [why, x] of Object.entries(BAD)) test("отклоняет: " + why, () => assert.equal(parseRequest(f(x)).ok, false));
