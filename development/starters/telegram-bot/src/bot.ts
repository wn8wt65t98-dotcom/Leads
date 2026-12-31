import { Bot, GrammyError, InlineKeyboard, Keyboard, type BotConfig, type Context } from "grammy";
import { config } from "./config.ts";
import type { Booking, Session, Store } from "./store.ts";
import { bookingText, esc, log, money, waitOn429 } from "./telegram.ts";
import { clock, days, dayText, slots, started } from "./time.ts";

export interface BotOptions {
  token: string; ownerChat: number; store: Store;
  timeoutSeconds?: number; apiRoot?: string; botInfo?: BotConfig<Context>["botInfo"]; fetch?: typeof fetch; sleep?: (ms: number) => Promise<void>;
}

const B = { book: "Записаться", my: "Мои записи", info: "Контакты", cancel: "Отмена" };
const menu = () => new Keyboard().text(B.book).text(B.my).row().text(B.info).resized();
const cancelOnly = () => new Keyboard().text(B.cancel).resized();
const askPhone = () => new Keyboard().requestContact("Отправить мой номер").row().text(B.cancel).resized().oneTime();

export const cleanName = (s: string) => {
  const name = s.replace(/[\p{C}\s]+/gu, " ").trim();
  return name.length <= 60 && /\p{L}{2}/u.test(name) ? name : null;
};
export const cleanPhone = (s: string) => {
  if (s.length > 40 || /[^\d\s()+.\-]/.test(s)) return null;
  let d = s.replace(/\D/g, "");
  if (d.length === 11 && d[0] === "8") d = "7" + d.slice(1);
  if (d.length === 10 && d[0] === "7" && !s.trim().startsWith("+")) d = "7" + d;
  return d.length >= 11 && d.length <= 15 ? "+" + d : null;
};

/* Порядок в каждом шаге: сначала ответ клиенту, потом сохранение шага. Если Telegram не принял ответ,
   сообщение придёт ещё раз и шаг повторится. Сама запись, наоборот, сначала попадает в базу. */
export function createBot(o: BotOptions) {
  const { store } = o;
  const bot = new Bot(o.token, {
    botInfo: o.botInfo,
    // свой fetch задают только тесты: в Node и в Workers grammY берёт подходящий сам
    client: { apiRoot: o.apiRoot, timeoutSeconds: o.timeoutSeconds ?? 15, ...(o.fetch && { fetch: o.fetch }) },
  });
  bot.api.config.use(waitOn429(o.sleep));

  /** Меняет сообщение с кнопками. Двойное нажатие даёт «not modified», это не ошибка. */
  async function show(ctx: Context, text: string, reply_markup?: InlineKeyboard) {
    const extra = { parse_mode: "HTML" as const, reply_markup };
    if (!ctx.callbackQuery?.message) return void await ctx.reply(text, extra);
    try { await ctx.editMessageText(text, extra) } catch (e) {
      if (!(e instanceof GrammyError) || e.error_code !== 400) throw e;
      if (!/not modified/i.test(e.description)) await ctx.reply(text, extra);
    }
  }
  const stale = (ctx: Context) => show(ctx, "Эта кнопка уже не действует. Нажмите «Записаться», чтобы начать заново.");
  const service = (s: Session) => config.services.find(x => x.id === s.service);

  async function showDays(ctx: Context, s: Session, note = "") {
    const kb = new InlineKeyboard();
    days(store.now()).forEach((d, i) => { kb.text(dayText(d), `d:${s.sid}:${d}`); if (i % 2) kb.row() });
    await show(ctx, `${note}${esc(service(s)!.name)}. Выберите день.`, kb.row().text(B.cancel, `q:${s.sid}`));
  }
  async function showTimes(ctx: Context, s: Session, note = "") {
    const free = await store.free(s.day!, slots(service(s)!, s.day!, store.now()), service(s)!.minutes);
    if (!free.length) return showDays(ctx, s, `${note}На ${dayText(s.day!)} свободного времени нет.\n\n`);
    const kb = new InlineKeyboard();
    free.forEach((t, i) => { kb.text(clock(t), `t:${s.sid}:${t}`); if (i % 4 === 3) kb.row() });
    await show(ctx, `${note}${esc(service(s)!.name)}, ${dayText(s.day!)}. Выберите время.`, kb.row().text("Другой день", `e:${s.sid}`).text(B.cancel, `q:${s.sid}`));
  }
  const showSummary = (ctx: Context, s: Session) => {
    const v = service(s)!;
    return show(ctx, `<b>Проверьте запись</b>\n${bookingText({ service: v.name, price: v.price, day: s.day!, start: s.start!, name: s.name!, phone: s.phone! })}`,
      new InlineKeyboard().text("Подтвердить", `b:${s.sid}`).row().text("Другое время", `e:${s.sid}`).text(B.cancel, `q:${s.sid}`));
  };
  const showBooked = (ctx: Context, b: Booking) => b.status === "cancelled" ? show(ctx, "Эта запись отменена.")
    : show(ctx, `<b>Вы записаны</b>\n${bookingText(b)}\n\n${esc(config.address)}\nОтменить можно в разделе «${B.my}» или по телефону ${esc(config.phone)}.`,
      new InlineKeyboard().text("Отменить запись", `x:${b.id}`));

  bot.on("callback_query", async (ctx, next) => {     // сначала снимаем «часики», потом работаем
    await ctx.answerCallbackQuery().catch(e => log("answer_failed", e));
    await next();
  });
  bot.command("id", ctx => ctx.reply(`Номер этого чата: ${ctx.chat.id}`));

  /* Отмена записи: клиентом у себя или владельцем из уведомления. Права проверяются при каждом нажатии. */
  bot.callbackQuery(/^([xy]):([0-9a-f]{16})$/, async ctx => {
    const [, action, id] = ctx.match as RegExpMatchArray;
    const b = await store.booking(id!), owner = ctx.chat?.id === o.ownerChat;
    if (!b || (!owner && b.user_id !== ctx.from.id)) return stale(ctx);
    const by = b.user_id === ctx.from.id ? "client" : "owner";
    const what = `${esc(b.service)}, ${dayText(b.day)}, ${clock(b.start)}`;
    if (b.status === "cancelled") return show(ctx, `Запись отменена: ${what}.`);
    if (action === "y" && !started(b, store.now())) {
      await store.cancel(b.id, by);
      if ((await store.booking(b.id))?.status === "cancelled") return show(ctx, `Запись отменена: ${what}.`);
    }
    if (action === "y" || started(b, store.now())) return show(ctx, `Время этой записи уже наступило, отменить её нельзя: ${what}.`);
    await ctx.reply(`Отменить запись: ${what}?`, { parse_mode: "HTML", reply_markup: new InlineKeyboard().text("Да, отменить", `y:${b.id}`) });
  });

  const dm = bot.chatType("private");
  dm.command("start", async ctx => {
    await ctx.reply(`Здравствуйте! Это бот записи: ${config.business}. Отвечает программа, а по сложным вопросам звоните: ${config.phone}.`, { reply_markup: menu() });
    await store.endSession(ctx.from.id);
  });
  const cancel = async (ctx: Context) => { await ctx.reply("Хорошо, запись не создана.", { reply_markup: menu() }); await store.endSession(ctx.from!.id) };
  dm.hears(B.cancel, cancel);

  const book = async (ctx: Context) => {
    const s: Session = { sid: Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, "0")).join(""), step: "service" };
    const kb = new InlineKeyboard();
    for (const v of config.services) kb.text(`${v.name}, ${money(v.price)}`, `s:${s.sid}:${v.id}`).row();
    await ctx.reply("Выберите услугу.", { reply_markup: kb.text(B.cancel, `q:${s.sid}`) });
    await store.save(ctx.from!.id, s);
  };
  dm.command("book", book);
  dm.hears(B.book, book);

  const my = async (ctx: Context) => {
    const list = await store.upcoming(ctx.from!.id);
    if (!list.length) return void await ctx.reply("Предстоящих записей нет.", { reply_markup: menu() });
    for (const b of list) await showBooked(ctx, b);
  };
  dm.command("my", my);
  /* /cancel во время оформления сбрасывает его, а вне оформления показывает записи с кнопкой отмены. */
  dm.command("cancel", async ctx => {
    if (!(await store.session(ctx.from.id))) return my(ctx);
    const more = (await store.upcoming(ctx.from.id)).length ? " Чтобы отменить прежнюю запись, отправьте /cancel ещё раз." : "";
    await ctx.reply(`Хорошо, запись не создана.${more}`, { reply_markup: menu() });
    await store.endSession(ctx.from.id);
  });
  dm.hears(B.my, my);
  dm.hears(B.info, ctx => ctx.reply(`${config.business}\n${config.address}\n${config.phone}`, { reply_markup: menu() }));

  dm.callbackQuery(/^b:([0-9a-f]{16})$/, async ctx => {
    const uid = ctx.from.id, sid = ctx.match[1]!, s = await store.session(uid);
    let b: Booking | "busy" | "limit" | null = await store.booking(sid);   // повторное нажатие: запись уже есть
    if (!b) {
      if (s?.sid !== sid || s.step !== "confirm") return stale(ctx);
      const v = service(s);
      if (!v) return stale(ctx);
      b = slots(v, s.day!, store.now()).includes(s.start!)
        ? await store.book({ id: sid, user_id: uid, service: v.name, price: v.price, day: s.day!, start: s.start!, finish: s.start! + v.minutes, name: s.name!, phone: s.phone! })
        : "busy";
      if (b === "busy") { await showTimes(ctx, s, "Это время уже занято или прошло.\n\n"); return void await store.save(uid, { ...s, step: "time" }) }
      if (b === "limit") return show(ctx, `У вас уже ${config.maxActive} предстоящие записи. Больше можно оформить по телефону ${esc(config.phone)}.`);
    }
    if (b.user_id !== uid) return stale(ctx);
    await showBooked(ctx, b);
    await store.endSession(uid, sid);
  });

  dm.callbackQuery(/^([sdteq]):([0-9a-f]{16})(?::([\w-]{1,20}))?$/, async ctx => {
    const [, action, sid, value = ""] = ctx.match as RegExpMatchArray;
    const uid = ctx.from.id, s = await store.session(uid);
    if (!s || s.sid !== sid) return stale(ctx);
    if (action === "q") { await show(ctx, "Запись не создана."); return cancel(ctx) }
    if (action === "s") {
      s.service = value; s.step = "day";
      if (!service(s)) return stale(ctx);
      await showDays(ctx, s);
    } else if (!service(s)) return stale(ctx);
    else if (action === "e") { s.step = "day"; await showDays(ctx, s) }
    else if (action === "d") {
      if (!days(store.now()).includes(value)) return showDays(ctx, s, "Этот день уже недоступен.\n\n");
      s.day = value; s.step = "time";
      await showTimes(ctx, s);
    } else {
      const start = Number(value);
      if (!s.day) return stale(ctx);
      const v = service(s)!;
      if (!(await store.free(s.day, slots(v, s.day, store.now()), v.minutes)).includes(start)) return showTimes(ctx, s, "Это время уже занято или прошло.\n\n");
      s.start = start;
      if (s.name && s.phone) { s.step = "confirm"; await showSummary(ctx, s) }
      else {
        s.step = "name";
        await show(ctx, `${esc(v.name)}, ${dayText(s.day)}, ${clock(start)}.`);
        await ctx.reply("Как вас зовут?", { reply_markup: cancelOnly() });
      }
    }
    await store.save(uid, s);
  });
  bot.on("callback_query", stale);                    // неизвестная кнопка тоже получает ответ

  dm.on("message", async ctx => {
    const uid = ctx.from.id, s = await store.session(uid);
    if (s?.step === "name") {
      const name = cleanName(ctx.msg.text ?? "");
      if (!name) return void await ctx.reply("Напишите имя текстом, от 2 до 60 знаков.", { reply_markup: cancelOnly() });
      await ctx.reply("Ваш телефон? Нажмите кнопку или напишите номер, например +7 700 123 45 67. Он нужен только для связи по записи.", { reply_markup: askPhone() });
      return void await store.save(uid, { ...s, name, step: "phone" });
    }
    if (s?.step === "phone") {
      const phone = cleanPhone(ctx.msg.contact?.phone_number ?? ctx.msg.text ?? "");
      if (!phone) return void await ctx.reply("Не похоже на телефон. Пример: +7 700 123 45 67.", { reply_markup: askPhone() });
      const next: Session = { ...s, phone, step: "confirm" };
      await ctx.reply("Осталось подтвердить.", { reply_markup: menu() });
      await showSummary(ctx, next);
      return void await store.save(uid, next);
    }
    await ctx.reply(s ? "Выберите вариант кнопкой в сообщении выше." : `Я умею только записывать на услуги. Выберите действие в меню или позвоните: ${config.phone}.`, { reply_markup: menu() });
  });
  return bot;
}
