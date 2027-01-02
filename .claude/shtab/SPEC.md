# Приложение Юрия: клиенты и агенты в одном месте

Приватный артефакт claude.ai. Файлы рядом: `index.html` (интерфейс), `core.js` (логика клиентов, без DOM), `metrics.js` (показатели, без DOM), `table.js` (таблицы), `chart.js` (графики), `analytics.js`, `desk.js` (главная и шкала времени), `board.js` (доска сделок), `console.js` (агенты), `profiles.js` и `demo.html` (копии из корня, для предпросмотра демо). Проверка: `node .claude/shtab/demo.cjs`, затем `node .claude/shtab/test.cjs`; логика: `node .claude/shtab/core.test.cjs`.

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
- `activity/<id>`: настоящие действия агента за один запуск: `{agent, project, step, from, at, n:{вид:число}, total, items:[{at,t,f,ms,err}]}`. Делает `node .claude/tools/activity.cjs` из записи Claude Code. `t`: read, edit, find, test, look, run, git, web, skill, say, other; `f` только имя файла проекта. Текстов команд и содержимого файлов нет. Страница берёт последние 30.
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

## Продажи: история, следующий шаг, причины
- `history(l)`: хронология, новое сверху: `[{at,t,x}]` (`t` вид, `x` текст). Собирается из отметок (`added, askedAt, consent, wroteAt, followedAt, openedAt, repliedAt, calls, quote.sent, deal.pay, stAt`) и записей `l.ev:[{at,t,x}]`. Без отметки времени события нет: даты не выдумываем.
- `note(l,t,x,now)`: лид с новой записью в `ev` (последние 200). Виды: `talk` договорённость, `promise` обещание, `price` цена, `doc` документ, `other`.
- `next(l,now)`: `{what,at,late,own}` или null. Ручной шаг `l.next:{what,at}` важнее; иначе выводится из этапа. Null только у «оплачено», «отказ» и `stop`.
- `REFUSE`: причины отказа: `[{id,t}]`; `refuse(l,id,text,S,now)`: `{lead,S}`, пишет `l.why:{id,text}`.
- `quote.sent:[{at,total,items,edits,days,pp}]`: отправленные версии; `quote.edits`: круги правок, по умолчанию 2; `sendQuote(l,S,now)`: лид с новой версией и закреплёнными ценами.
- `stats` дополнительно: `avg` средняя сделка, `due` ждём оплат, `offers` сумма последних отправленных расчётов без сделки, `why:[{t,n}]`, `sources:[{t,wrote,replied,deals}]`, `closeDays` медиана дней от первого сообщения до сделки или null, если сделок меньше трёх.
- `twin(l,leads)`: уже имеющийся клиент с тем же телефоном, сайтом или названием и адресом, иначе null.

## Задачи и приёмка
- `todo/<id>`: `{text, at, lead, done, made}`, описание в `MOBILE.md`, раздел 8.
- `projects/<id>.accepted`: время, когда владелец принял результат. Движок поле не читает и не меняет.
- `projects/<id>.returned`: время возврата на доработку; `again`: id проекта, созданного по «Начать заново»; `from`: id проекта, из которого создан этот. Просьба «Доработать «…»: …» из приложения приходит новым проектом с `from`: итоги и файлы бери из старого.

## Показатели, указания, расходы (третий этап)
- `orders/<id>`: указание агенту `{kind, text, to, project, step, value, by:"user", at, sent}`. Отметки `seenAt, startAt, doneAt, result, error, refused, offer` пишет только Claude после настоящего действия, `offerAt` пишет страница, когда владелец выбрал замену. Порядок обработки в `CLAUDE.md`, расчёт в `hq.cjs order`.
- `projects/<id>.back`: причина возврата словами владельца. У нового проекта `base`: `{id, title, goal, report, why}`, движок кладёт это в задание каждого шага. `why` есть только у доработки, у задачи из замечаний его нет.
- `projects/<id>.crit`: критерии `[{t, by?, ok?}]`. С `by` подтверждает проверка этого шага, без него отмечает владелец. `due` (мс) и `budget` (₸): свой срок и бюджет проекта.
- `projects/<id>.hist`: история `[{at, t, who?}]`, последние 80. Пишут движок и приложение: записывая проект из файла, сначала перенеси свежие `hist`, `crit`, `due`, `budget` из базы.
- У шага: `finds` `[{t}]` замечания, `fails` `[{at, kind, text}]` сбои с причиной.
- `leads/<id>.deal.pay[].project`: к какому проекту относится оплата, нужно только при нескольких проектах клиента.
- `costs/<id>`: расход `{sum, kind, text, project, at}`. Ведёт владелец.
- `settings/ui`: вид, показатели и блоки главной, столбцы и свои виды таблиц. Ведёт владелец.
- Клиент: `contact, email, prio` (1 высокий, 2 обычный, 3 низкий). Проект: `limits.ms`, `route` (`cheap, balanced, best, custom`); шаг: `hold`, `modelWhy`.
- `metrics.js`: `kpi(id, facts, range)` возвращает `v` (null, если данных нет, причина в `why`), `rows` (ровно те строки, из которых посчитано), `txt` для показа. При знаменателе меньше 10 вместо процента «4 из 9». Сравнения нет, если до периода ничего не записано.
- Числа «Работают», «Ждут тебя», «Ошибки» считает одна функция `sit()` в `index.html`.
- Файлы сохраняются через возможность `downloads`: claude.ai каждый раз спрашивает согласие. Недоступна: текст для копирования.
