/* Связь с Telegram. Вне Telegram всё это молчит, а страница показывает свои кнопки. */
import { backButton, init, isTMA, mainButton, miniApp, retrieveRawInitData, themeParams } from "@tma.js/sdk-react";
import { useEffect, useRef } from "react";

/* В старых клиентах часть функций не поддерживается: каждая пробуется отдельно. */
const safe = (fn: () => unknown) => { try { fn() } catch {} };

function start() {
  try {
    if (!isTMA()) return false;
    init();
    for (const fn of [() => themeParams.mount(), () => themeParams.bindCssVars(), () => miniApp.mount(), () => backButton.mount(), () => mainButton.mount(), () => miniApp.ready()]) safe(fn);
    return true;
  } catch { return false }
}
export const inTelegram = start();
export const initDataRaw = () => (inTelegram ? retrieveRawInitData() ?? "" : "");

export interface Main { text: string; onClick: () => void; busy?: boolean }

export function useTelegramButtons(main: Main | null, back: (() => void) | null) {
  const click = useRef(main?.onClick), goBack = useRef(back);
  click.current = main?.onClick; goBack.current = back;
  useEffect(() => {
    if (!inTelegram) return;
    const off: (() => void)[] = [];
    safe(() => off.push(mainButton.onClick(() => click.current?.())));
    safe(() => off.push(backButton.onClick(() => goBack.current?.())));
    return () => off.forEach(f => f());
  }, []);
  useEffect(() => {
    if (!inTelegram) return;
    safe(() => mainButton.setParams({ text: main?.text ?? " ", isVisible: !!main, isEnabled: !main?.busy, isLoaderVisible: !!main?.busy }));
    safe(() => back ? backButton.show() : backButton.hide());
  }, [main?.text, main?.busy, !!main, !!back]);
}
