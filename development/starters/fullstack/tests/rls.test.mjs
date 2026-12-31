/* Правила доступа на настоящем PostgreSQL внутри Node (PGlite): ни Docker, ни аккаунт Supabase не нужны.
   Вход Supabase заменён: роль authenticated и auth.uid() из request.jwt.claims, как на сервере. */
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { before, test } from "node:test";
import assert from "node:assert/strict";
const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b", S = "00000000-0000-0000-0000-00000000000c";
let db, one, two;
const as = (user, fn) => db.transaction(async t => {
  await t.exec(user ? `set local role authenticated; set local "request.jwt.claims" = '{"sub":"${user}"}'` : "set local role anon"); return fn(t);
});
const add = (t, company, key = "ключ-первый") => t.query("insert into public.requests (company_id, key, name, phone) values ($1, $2, 'Айгуль', '+77010000000') returning id", [company, key]);
const denied = /permission denied|row-level security/;
before(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated;`); // так настроен Supabase: права розданы, защищают правила
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  await db.query("insert into auth.users values ($1), ($2), ($3)", [A, B, S]);
  one = (await as(A, t => t.query("select public.create_company('Салон') c"))).rows[0].c;
  two = (await as(B, t => t.query("select public.create_company('Сервис') c"))).rows[0].c;
  await db.query("insert into public.members values ($1, $2, 'staff')", [one, S]);
  await as(A, t => add(t, one));
});
test("у каждой таблицы включены правила строк", async () => {
  const r = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity"); assert.deepEqual(r.rows, []);
});
test("чужую компанию и заявки не видно", async () => {
  const see = (u, q) => as(u, t => t.query(q)).then(r => r.rows.length);
  assert.equal(await see(A, "select * from public.requests"), 1); assert.equal(await see(B, "select * from public.requests"), 0);
  assert.equal(await see(B, "select * from public.companies"), 1); assert.equal(await see(B, "select * from public.members"), 1);
});
test("без входа доступа нет", async () => {
  for (const q of ["select * from public.requests", "select * from public.companies", "select public.create_company('х')"]) await assert.rejects(as(null, t => t.query(q)), denied);
});
test("в чужую компанию заявку не записать и свою туда не перенести", async () => {
  await assert.rejects(as(B, t => add(t, one, "ключ-чужой")), denied);
  await assert.rejects(as(A, t => t.query("update public.requests set company_id = $1", [two])), denied);
  assert.equal((await as(B, t => t.query("update public.requests set status = 'done' returning id"))).rows.length, 0);
});
test("сотрудник не делает себя владельцем и не удаляет", async () => {
  await assert.rejects(as(S, t => t.query("update public.members set role = 'owner'")), denied);
  await assert.rejects(as(S, t => t.query("insert into public.members values ($1, $2, 'owner')", [one, B])), denied);
  assert.equal((await as(S, t => t.query("delete from public.requests returning id"))).rows.length, 0);
  assert.equal((await as(S, t => t.query("update public.requests set status = 'work' returning id"))).rows.length, 1);
});
test("вписать человека без его согласия нельзя, уйти самому можно", async () => {
  await assert.rejects(as(A, t => t.query("insert into public.members values ($1, $2, 'staff')", [one, B])), denied);
  assert.equal((await as(A, t => t.query("delete from public.members where user_id = $1 returning user_id", [A]))).rows.length, 0);
  assert.equal((await as(S, t => t.query("delete from public.members returning user_id"))).rows.length, 1);
});
test("повтор той же отправки не создаёт вторую заявку", () => assert.rejects(as(A, t => add(t, one)), /unique/));
test("неверные данные не проходят", () => assert.rejects(as(A, t => t.query("insert into public.requests (company_id, key, name, phone) values ($1, 'ключ-второй', 'Имя', '8701')", [one])), /check constraint/));
