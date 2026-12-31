# Telegram-бот записи клиентов

Заготовка на TypeScript + grammY для Cloudflare Workers и D1: услуга, день, время, имя, телефон, подтверждение, «Мои записи», отмена клиентом или владельцем, уведомление владельцу.

Защиты: секрет вебхука, повтор update и двойное нажатие не создают вторую запись, занятое время проверяется вместе со вставкой, ожидание `retry_after` при 429, неотправленные уведомления повторяются по расписанию, телефоны не пишутся в журнал, имя и телефон удаляются через `keepDays` дней после визита.

## Локально

Нужен Node 22.18+ и отдельный тестовый бот от @BotFather.

```sh
npm ci --ignore-scripts
cp .env.example .env      # вписать BOT_TOKEN, OWNER_CHAT_ID (команда /id боту)
npm run dev               # длинный опрос, база в .data/
npm run check && npm test && npm run build
```

## Выкладка (владелец, один раз)

1. Бесплатный аккаунт Cloudflare, затем `npx wrangler login`.
2. `npx wrangler d1 create client-bot`, выданный `database_id` вписать в `wrangler.jsonc`.
3. `npm run db`, затем `npm run deploy`.
4. `npx wrangler secret put BOT_TOKEN`, так же `WEBHOOK_SECRET` и `OWNER_CHAT_ID`.
5. Те же `BOT_TOKEN` и `WEBHOOK_SECRET` в `.env`, затем `npm run webhook -- https://client-bot.ИМЯ.workers.dev`.
6. Владелец бизнеса нажимает у бота «Старт», иначе бот не сможет ему писать.

## Под клиента

`src/config.ts`: название, адрес, телефон, часы, услуги, цены, мест одновременно. Тексты диалога в `src/bot.ts`. В `wrangler.jsonc` имя проекта и базы. Клиенту нужна политика конфиденциальности: бот собирает имя и телефон.

## Откуда приёмы

Доставка и безопасность: [telegram-bot-development-skill](https://github.com/nyxandro/telegram-bot-development-skill), автор nyxandro, лицензия MIT.

## Не проверено

Настоящий Telegram и настоящая D1 в облаке. Бесплатные лимиты Cloudflare перед выкладкой сверьте на их сайте.
