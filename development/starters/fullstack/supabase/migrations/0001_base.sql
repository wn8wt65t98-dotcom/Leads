-- База приложения: компания, её люди, клиенты и заявки. Каждая таблица закрыта правилами строк (RLS):
-- человек видит только свою компанию, даже если страница отправит чужой номер.
create table public.companies (id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 1 and 120), created_at timestamptz not null default now());
create table public.members (company_id uuid not null references public.companies on delete cascade, user_id uuid not null references auth.users on delete cascade, role text not null default 'staff' check (role in ('owner', 'staff')), primary key (company_id, user_id));
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete cascade,
  key text not null check (char_length(key) between 8 and 64), -- один ключ на одну отправку: повтор не создаёт вторую заявку
  name text not null check (char_length(name) between 1 and 80),
  phone text not null check (phone ~ '^\+[0-9]{10,15}$'),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'new' check (status in ('new', 'work', 'done', 'cancelled')),
  created_at timestamptz not null default now(), unique (company_id, key));
create index requests_list on public.requests (company_id, status, created_at desc);
create index members_user on public.members (user_id);

alter table public.companies enable row level security;
alter table public.members enable row level security;
alter table public.requests enable row level security;

-- security definer: иначе правило таблицы members спрашивало бы само себя
create schema if not exists private;
create function private.role_in(c uuid) returns text language sql stable security definer set search_path = '' as
  $$ select role from public.members where company_id = c and user_id = (select auth.uid()) $$;
revoke all on function private.role_in(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.role_in(uuid) to authenticated;

create policy "свою компанию видят её люди" on public.companies for select to authenticated using (private.role_in(id) is not null);
create policy "название меняет владелец" on public.companies for update to authenticated using (private.role_in(id) = 'owner') with check (private.role_in(id) = 'owner');
create policy "людей видят свои" on public.members for select to authenticated using (private.role_in(company_id) is not null);
-- Добавить человека из приложения нельзя: иначе владелец чужой компании впишет кого угодно без согласия.
-- Первых сотрудников добавляют в SQL Editor, дальше делают приглашение, которое человек принимает сам.
create policy "сотрудника убирает владелец или он сам" on public.members for delete to authenticated using (role = 'staff' and (private.role_in(company_id) = 'owner' or user_id = (select auth.uid())));
create policy "заявки видят свои" on public.requests for select to authenticated using (private.role_in(company_id) is not null);
create policy "заявку создают свои" on public.requests for insert to authenticated with check (private.role_in(company_id) is not null);
create policy "заявку меняют свои" on public.requests for update to authenticated using (private.role_in(company_id) is not null) with check (private.role_in(company_id) is not null);
create policy "заявку удаляет владелец" on public.requests for delete to authenticated using (private.role_in(company_id) = 'owner');

-- Права даём явно: без них правила строк не работают, лишние права убираем
revoke all on public.companies, public.members, public.requests from anon, authenticated;
grant select on public.companies, public.members to authenticated;
grant update (name) on public.companies to authenticated;
grant delete on public.members to authenticated;
grant select, insert, delete on public.requests to authenticated;
grant update (name, phone, note, status) on public.requests to authenticated;

-- Новая компания сразу с владельцем, одной операцией
create function public.create_company(company_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid; begin
  if (select auth.uid()) is null then raise exception 'нужен вход'; end if;
  insert into public.companies (name) values (company_name) returning id into c;
  insert into public.members (company_id, user_id, role) values (c, (select auth.uid()), 'owner'); return c;
end $$;
revoke all on function public.create_company(text) from public, anon;
grant execute on function public.create_company(text) to authenticated;
