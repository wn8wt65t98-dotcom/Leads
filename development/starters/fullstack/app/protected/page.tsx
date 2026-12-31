import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { STATUS, type Status } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { setStatus } from "./actions";
import { CompanyForm, RequestForm } from "./forms";

async function Desk() {
  const db = await createClient(), { data: user } = await db.auth.getClaims(); if (!user?.claims) redirect("/auth/login");
  const { data: company, error } = await db.from("companies").select("id, name").order("created_at").limit(1).maybeSingle();
  if (error) throw new Error("База не ответила");
  if (!company) return <section className="max-w-sm grid gap-6"><h1 className="text-2xl font-semibold">Назовите компанию</h1><CompanyForm /></section>;
  const { data: list, error: bad } = await db.from("requests").select("id, name, phone, note, status").eq("company_id", company.id).order("created_at", { ascending: false }).limit(50);
  if (bad) throw new Error("База не ответила");
  return (
    <div className="grid gap-10 md:grid-cols-[20rem_1fr]">
      <section className="grid gap-6 content-start"><h1 className="text-2xl font-semibold">{company.name}</h1><RequestForm company={company.id} /></section>
      <section><h2 className="text-lg font-semibold mb-4">Заявки</h2>
        {!list.length && <p className="text-muted-foreground">Пока нет ни одной. Добавьте первую.</p>}
        <ul className="divide-y">{list.map(r => (
          <li key={r.id} className="py-4 flex flex-wrap gap-3 justify-between items-center">
            <div className="min-w-0"><p className="font-medium break-words">{r.name}</p><a className="text-sm underline" href={`tel:${r.phone}`}>{r.phone}</a><p className="text-sm text-muted-foreground break-words">{r.note}</p></div>
            <form action={setStatus} className="flex gap-2"><input type="hidden" name="id" value={r.id} />
              <select name="status" defaultValue={r.status} aria-label={`Статус: ${r.name}`} className="h-11 rounded-md border bg-background px-3">{(Object.keys(STATUS) as Status[]).map(s => <option key={s} value={s}>{STATUS[s]}</option>)}</select>
              <Button variant="outline" className="h-11">Сохранить</Button></form>
          </li>))}</ul>
      </section>
    </div>
  );
}
export default function Page() { return <Suspense fallback={<p className="text-muted-foreground">Загружаю</p>}><Desk /></Suspense>; }
