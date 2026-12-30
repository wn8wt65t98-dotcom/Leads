# Приложение Юрия: клиенты и агенты в одном месте

Приватный артефакт claude.ai. Файлы рядом: `index.html` (интерфейс), `core.js` (логика клиентов, без DOM), `profiles.js` и `demo.html` (копии из корня, для предпросмотра демо). Проверка: `node .claude/shtab/demo.cjs`, затем `node .claude/shtab/test.cjs`; логика: `node .claude/shtab/core.test.cjs`.

Идея: у каждого клиента одна линия пути «Найден, Написал, Ответили, Демо, В работе, Оплачено»; на отрезке «В работе» она раскрывается в шаги агентов. Фишка для клиентов: «Сначала показываю черновик вашего сайта, потом говорим о цене».

## Платформа
- Внешние fetch закрыты, `window.open`, alert, confirm и скачивание не работают. Внешняя ссылка: обычный `<a target=_blank rel=noopener>`. Свои файлы рядом и iframe на них работают.
- Хэш только латиница, цифры и дефис: `#clients-<id>`, `#projects-<id>`. `settings` занято claude.ai, раздел настроек `#prefs`.
- Данные только через textContent или экранирование. `claude.use` может вернуть null: экран с пояснением, а не пустота.
- Поиск компаний выполняет Claude: страница пишет `finds/<id>` и сообщение, Claude ищет по карте и кладёт компании в `leads`.

## Данные (база артефакта)
- `leads/<id>`: клиент в формате «Лидов» (`name, niche, address, city, phone, website, telegram, instagram, whatsapp, opening_hours, rating, reviews, lat, lon, status, notes, added, score, gaps, ideas, wroteAt, followedAt, callBackAt, quote, deal, stAt`), плюс `askedAt` (спросил разрешение), `consent` (true, когда разрешил), `stop` (не писать), `checked` (проверил, что сайта нет), `repliedAt` (когда ты ответил клиенту; новый ответ клиента: снова `setStatus("ответили")`). Платёж с `auto:true` добавил этап «оплачено».
- `settings/leads`: имя, телефон, цены, реквизиты, `goal`, `daily`, `port`, `about` (адрес страницы «Кто я», заменяет портфолио в сообщениях), `start` (стартовая цена). `settings/main`: глубина, лимиты, модели агентов.
- `me/main`: анкета: `answers:{<id>:текст}`, `photos:{portrait,work,city:id файла}`.
- `finds/<id>`: `{city, niches:[], note, status:new|done, found, at}`.
- Как раньше: `projects` (плюс `lead`: id клиента), `agents`, `chat`, `log`, `memory`.

## core.js
Один файл для браузера (`window.Core`) и Node (`module.exports`). Не трогает DOM, `localStorage`, сеть. Нужен `profiles.js` (в браузере подключён раньше, в Node через require). `S`: настройки, `me`: анкета.
- `NICHES, STATUSES, DEF, STAGES` (6 подписей пути), `blank()`, `analyze(l,S)`, `stageOf(l)` (0..5, -1 отказ), `setStatus(l,st,S)` (вернёт `{lead,S}`: отметки времени и счётчик дня), `undoPay(l)` (вернёт лид без последней оплаты; остаток на этапе «оплачено» возвращает «в работе»), `remindable(l,now)` (можно ли послать единственное напоминание), `withStart(S,leads)` (настройки; после трёх сделок `start` пустой, результат передаётся в `messages` и `aboutBlocks`).
- `reasons(l)`: до 3 фактов, почему подходит, только проверяемые.
- `demoUrl(l,S,base)`, `portUrl(l,S)`, `waUrl(l,text)`.
- `messages(l,S,me)`: `{ask, first, follow, interest, call:[{who,text}], objections:[{t,x}]}`. В `ask`, `first`, `follow`, `interest` есть ссылка `portUrl`: «Кто я» или портфолио.
- `services(l,S)`, `quote(l,S)`: `{items:[{k,t,price,days,on}], total, days, text, url}`; `deal(l)`: `{sum,paid,left,pre}`; `docs(l,S)`: `{contract:{url,text}, invoice:{url,text}}`; `brief(l,S)`: `{url,text}`.
- `queue(leads,S,now)`: `[{id,title,items:[{lead,reason}]}]`: перезвонить, ответили, открыли демо, напомнить, сдать скоро, написать. `stop` и «отказ» не попадают.
- `stats(leads)`: написано, ответили, доля, сделки, оплачено, по нишам; `opened`: null, если открытия не измеряются.
- `importBackup(text)`: `{leads,settings}` или ошибка понятными словами; `exportBackup(leads,S)`: текст, который читают «Лиды».
- `QUESTIONS`: анкета: `[{id,group,q,why,ex,need,long}]`; `ex` это образец, а не факт. `PHOTOS`: `[{id,t,how,need}]`; `aboutBlocks(me,S)`: `[{h,p}]` для страницы «Кто я», пустые ответы пропускаются.
