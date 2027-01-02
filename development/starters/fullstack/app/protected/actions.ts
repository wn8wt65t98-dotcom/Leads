"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseRequest, STATUS } from "@/lib/request";

export type Result = { error?: string; saved?: string };
const FAIL = "Не сохранилось. Данные на месте, попробуйте ещё раз";

export async function createCompany(_: Result, form: FormData): Promise<Result> {
  const name = String(form.get("name") ?? "").trim().slice(0, 120); if (!name) return { error: "Напишите название" };
  const { error } = await (await createClient()).rpc("create_company", { company_name: name });
  if (error) return { error: FAIL };
  revalidatePath("/protected"); return { saved: name };
}

export async function createRequest(_: Result, form: FormData): Promise<Result> {
  const r = parseRequest(form); if (!r.ok) return { error: r.error };
  /* чужой номер компании не пройдёт: его отклонят правила строк в базе */
  const { error } = await (await createClient()).from("requests").insert({ ...r.data, company_id: String(form.get("company")) });
  if (error && error.code !== "23505") return { error: FAIL }; // 23505: та же отправка уже записана
  revalidatePath("/protected"); return { saved: r.data.key };
}

export async function setStatus(form: FormData) {
  const status = String(form.get("status")); if (!Object.hasOwn(STATUS, status)) return;
  const { error } = await (await createClient()).from("requests").update({ status }).eq("id", String(form.get("id")));
  if (error) throw new Error("Статус не сохранился"); revalidatePath("/protected");
}
