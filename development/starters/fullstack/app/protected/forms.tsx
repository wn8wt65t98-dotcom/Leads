"use client";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createCompany, createRequest, type Result } from "./actions";

function Field({ label, ...p }: { label: string } & React.ComponentProps<"input">) {
  const id = useId(); return <div className="grid gap-2"><Label htmlFor={id}>{label}</Label><Input id={id} className="h-11" {...p} /></div>;
}
/* не action={go}: React очистил бы поля даже после ошибки */
const keep = (go: (d: FormData) => void, wait: boolean) => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget); if (!wait) startTransition(() => go(d)); };
const Note = ({ r }: { r: Result }) => <p role="status" className={r.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{r.error ?? (r.saved ? "Сохранено" : "")}</p>;

export function CompanyForm() {
  const [r, go, wait] = useActionState(createCompany, {} as Result);
  return <form onSubmit={keep(go, wait)} className="grid gap-4"><Field label="Название компании" name="name" required maxLength={120} /><Button className="h-11" disabled={wait}>{wait ? "Создаю" : "Создать"}</Button><Note r={r} /></form>;
}
export function RequestForm({ company }: { company: string }) {
  const [r, go, wait] = useActionState(createRequest, {} as Result), ref = useRef<HTMLFormElement>(null), [key, setKey] = useState("");
  /* новый ключ только после удачной записи: повтор после сбоя не создаст вторую заявку */
  useEffect(() => { setKey(crypto.randomUUID()); if (r.saved) ref.current?.reset(); }, [r.saved]);
  return (
    <form ref={ref} onSubmit={keep(go, wait)} className="grid gap-4">
      <input type="hidden" name="key" value={key} /><input type="hidden" name="company" value={company} />
      <Field label="Имя клиента" name="name" required maxLength={80} autoComplete="off" /><Field label="Телефон" name="phone" required type="tel" inputMode="tel" placeholder="+7 701 000 00 00" /><Field label="Что нужно" name="note" maxLength={1000} />
      <Button className="h-11" disabled={wait || !key}>{wait ? "Сохраняю" : "Добавить заявку"}</Button><Note r={r} />
    </form>
  );
}
