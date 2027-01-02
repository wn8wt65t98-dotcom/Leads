# Telegram Mini App: каталог и заявка

Заготовка на React + TypeScript + Vite и Cloudflare Workers с D1: каталог, корзина, заявка, уведомление владельцу в Telegram. Тема, кнопка «Назад» и главная кнопка берутся из Telegram.

Защиты: подпись `initData` и срок 1 час проверяются на сервере, сумма считается по каталогу сервера, повтор заявки не создаёт вторую, не больше 5 заявок в час от человека, неотправленное уведомление повторяется по расписанию, телефоны не пишутся в журнал, заявки удаляются через 90 дней.

## Локально

Нужен Node 22.18+.

```sh
npm ci --ignore-scripts
npm run dev        # вне Telegram, без токена: заявки печатаются в консоль
npm run check && npm test && npm run build
```

## Выкладка (владелец, один раз)

1. Бесплатный аккаунт Cloudflare, затем `npx wrangler login`. Бот у @BotFather.
2. `npx wrangler d1 create client-shop`, выданный `database_id` вписать в `wrangler.jsonc`.
3. `npm run db`, затем `npm run deploy`.
4. `npx wrangler secret put BOT_TOKEN` и `npx wrangler secret put OWNER_CHAT_ID`.
5. Получатель заявок нажимает у бота «Старт». Номер чата: `id` в ответе `https://api.telegram.org/bot<токен>/getUpdates` (адрес с токеном никому не пересылать).
6. У @BotFather задать кнопку меню бота с адресом приложения (`https://client-shop.ИМЯ.workers.dev`).

## Под клиента

`shared/shop.ts`: название, адрес, телефон, товары и цены. `src/styles.css`: переменные цвета. В `wrangler.jsonc` имя проекта и базы. Клиенту нужна политика конфиденциальности: приложение собирает имя и телефон.

## Откуда приёмы

Все под лицензией MIT: [telegram-bot-development-skill](https://github.com/nyxandro/telegram-bot-development-skill) (nyxandro, вход и безопасность), [awesome-telegram-skills](https://github.com/zulut30/awesome-telegram-skills) (zulut30, проверка initData), [reactjs-template](https://github.com/Telegram-Mini-Apps/reactjs-template) (Telegram-Mini-Apps, подключение SDK).

## Не проверено

Настоящий Telegram (кнопки и тема проверены на имитации) и настоящая D1 в облаке.
