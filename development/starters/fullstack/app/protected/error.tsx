"use client";
import { Button } from "@/components/ui/button";
export default function Failed({ reset }: { reset: () => void }) {
  return <div role="alert" className="grid gap-4 max-w-sm"><h1 className="text-xl font-semibold">Не получилось загрузить</h1><p>Проверьте связь. Сохранённые заявки не пропали.</p><Button className="h-11" onClick={reset}>Попробовать ещё раз</Button></div>;
}
