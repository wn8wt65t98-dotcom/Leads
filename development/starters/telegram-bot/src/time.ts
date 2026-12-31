import { config, type Service } from "./config.ts";

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const WEEK = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

export const toMinutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h! * 60 + m! };
export const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const dayText = (day: string) => { const d = new Date(day + "T00:00:00Z"); return `${WEEK[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` };

/** Местные день и минута от его начала. */
export function local(now: number) {
  const d = new Date(now + config.utcOffset * 3600e3);
  return { day: d.toISOString().slice(0, 10), minute: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
/** Время записи уже наступило: отменять такую нельзя. */
export function started(b: { day: string; start: number }, now: number) {
  const t = local(now);
  return b.day < t.day || (b.day === t.day && b.start <= t.minute);
}
/** Рабочие дни, на которые открыта запись. */
export function days(now: number): string[] {
  const start = Date.parse(local(now).day + "T00:00:00Z");
  return Array.from({ length: config.daysAhead }, (_, i) => new Date(start + i * 864e5))
    .filter(d => config.hours[d.getUTCDay()]).map(d => d.toISOString().slice(0, 10));
}
/** Начала записи, подходящие по графику. Занятость проверяет база. */
export function slots(service: Service, day: string, now: number): number[] {
  if (!days(now).includes(day)) return [];
  const [open, close] = config.hours[new Date(day + "T00:00:00Z").getUTCDay()]!.map(toMinutes) as [number, number];
  const today = local(now), list: number[] = [];
  for (let t = open; t + service.minutes <= close; t += config.stepMinutes) if (day > today.day || t > today.minute) list.push(t);
  return list;
}
