import assert from "node:assert/strict";
import { test } from "node:test";
import { signature, verifyInitData } from "../worker/auth.ts";
import worker, { flush } from "../worker/index.ts";
import { openDb } from "../worker/sqlite.ts";

const TOKEN = "1:test", NOW = Date.parse("2027-01-04T05:00:00Z"), SEC = NOW / 1000;
const logs: string[] = [];
console.log = (s: string) => void logs.push(s);

async function initData(extra: Record<string, string> = { user: '{"id":5}' }, auth = SEC, token = TOKEN) {
  const f: [string, string][] = Object.entries({ auth_date: String(auth), ...extra });
  return new URLSearchParams([...f, ["hash", await signature(f, token)]]).toString();
}
const body = (over: object = {}) => ({ key: "k".repeat(20), items: [{ id: "latte", qty: 2 }], name: "Айгуль <b>", phone: "8 700 123-45-67", comment: "", ...over });

function setup() {
  const sent: any[] = [], answers: object[] = [];
  globalThis.fetch = (async (_: string, init: { body: string }) => {
    const answer = answers.shift() ?? { ok: true };
    if ((answer as { ok: boolean }).ok) sent.push(JSON.parse(init.body));
    return Response.json(answer);
  }) as typeof fetch;
  const env = { DB: openDb(), BOT_TOKEN: TOKEN, OWNER_CHAT_ID: "999" };
  const post = async (data: unknown, init?: string, now = NOW) => {
    const later: Promise<unknown>[] = [];
    const res = await worker.fetch(new Request("http://x/api/order", { method: "POST", headers: { Authorization: "tma " + (init ?? await initData()) }, body: JSON.stringify(data) }), env, { waitUntil: p => later.push(p) }, now);
    await Promise.all(later);
    return { status: res.status, ...(await res.json() as { number?: number; total?: number }) };
  };
  const count = async () => (await env.DB.prepare("SELECT count(*) AS n FROM orders").first<{ n: number }>())!.n;
  return { env, sent, answers, post, count };
}

test("подпись: верная принимается", async () => assert.equal(await verifyInitData(await initData(), TOKEN, NOW), 5));

test("подпись: подделанная, чужим токеном, просроченная, из будущего, без пользователя", async () => {
  const good = await initData();
  for (const raw of [good.replace("5", "6"), good + "&user=%7B%22id%22%3A6%7D", await initData(undefined, SEC, "2:other"),
    await initData(undefined, SEC - 3601), await initData(undefined, SEC + 600), await initData({ query_id: "q" }), "", "hash=00"])
    assert.equal(await verifyInitData(raw, TOKEN, NOW), null, raw);
});

test("без верного входа заявка не создаётся", async () => {
  const t = setup();
  assert.equal((await t.post(body(), "user=%7B%22id%22%3A5%7D")).status, 401);
  assert.equal(await t.count(), 0);
});

test("цена и сумма считаются на сервере, подмена не действует", async () => {
  const t = setup();
  const res = await t.post(body({ total: 1, items: [{ id: "latte", qty: 2, price: 1 }] }));
  assert.equal(res.total, 2800);
  assert.match(t.sent[0].text, /Айгуль &lt;b&gt;/);
  assert.match(t.sent[0].text, /2\u00a0800/);
});

test("повтор, в том числе через минуту и одновременный, не создаёт вторую заявку", async () => {
  const t = setup();
  const [a, b] = await Promise.all([t.post(body()), t.post(body())]);
  const c = await t.post(body(), undefined, NOW + 61_000);
  assert.deepEqual([a.number, b.number, c.number], [1, 1, 1]);
  assert.equal(await t.count(), 1);
  assert.equal(t.sent.length, 1);
});

test("пустая, слишком длинная и неверная заявка отклоняются", async () => {
  const t = setup();
  for (const bad of [{}, body({ items: [] }), body({ name: "я".repeat(61) }), body({ comment: "я".repeat(301) }), body({ comment: "я".repeat(5000) }),
    body({ phone: "123" }), body({ items: [{ id: "latte", qty: 21 }] }), body({ items: [{ id: "latte", qty: -1 }] }), body({ items: [{ id: "нет", qty: 1 }] })])
    assert.equal((await t.post(bad)).status, 400);
  assert.equal(await t.count(), 0);
});

test("не больше пяти заявок в час от одного человека", async () => {
  const t = setup();
  for (let i = 0; i < 5; i++) assert.equal((await t.post(body({ key: "key-number-00000" + i }))).status, 200);
  assert.equal((await t.post(body({ key: "key-number-000009" }))).status, 429);
});

test("429 от Telegram: заявка в базе, повтор не раньше retry_after, в журнале нет телефона", async () => {
  const t = setup();
  t.answers.push({ ok: false, error_code: 429, parameters: { retry_after: 120 } });
  assert.equal((await t.post(body())).status, 200);
  await flush(t.env, NOW + 100_000);
  assert.equal(t.sent.length, 0);
  await flush(t.env, NOW + 121_000);
  await flush(t.env, NOW + 300_000);
  assert.equal(t.sent.length, 1);
  assert.ok(logs.length && !logs.join().includes("7001234567"));
});
