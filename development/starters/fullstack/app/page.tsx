import Link from "next/link";
import { Button } from "@/components/ui/button";
import { hasEnvVars } from "@/lib/utils";
/* Место для первого экрана клиента: оформление делает frontend-developer по ТЗ creative-director */
export default function Home() {
  return <main className="mx-auto max-w-xl p-5 py-20 grid gap-6"><h1 className="text-3xl font-semibold">Моё приложение</h1>{hasEnvVars ? <Button asChild className="h-11 w-fit"><Link href="/protected">Войти</Link></Button> : <p>База не подключена: заполните .env.local по README.</p>}</main>;
}
