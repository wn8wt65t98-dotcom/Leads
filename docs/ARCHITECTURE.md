# Устройство после модернизации

```
Юрий ── приложение (страница claude.ai) ──► база страницы ◄── Claude Code (главный агент)
             │  запись и подписка                 ▲               │ hq.cjs, вызов агентов
             └── сообщение будит сессию ──────────┼───────────────┘
Открытая версия (GitHub Pages): тот же интерфейс, вымышленные данные, без базы
```

## Файлы `.claude/shtab/`
| Файл | За что отвечает | DOM |
|---|---|---|
| `core.js` | клиенты, цены, документы, очередь | нет |
| `metrics.js` | показатели, периоды, ряды, предупреждения, прогноз | нет |
| `table.js` | одна таблица на все разделы | да |
| `chart.js` | графики SVG | да |
| `index.html` | экраны, база, связь | да |

`metrics.js` проверяется в Node: `node .claude/shtab/metrics.test.cjs`.

## Новые данные
- `orders/<id>`: указание агенту.
  `{kind, text, to, project, step, value, by:"user", at, sent, seenAt, startAt, doneAt, result, error, refused, offer}`.
  `kind`: `say` указание, `status` спросить состояние, `pause`, `resume`, `stop`, `retry`, `assign` (`value`: агент), `prio` (`value`: 1..9), `after` (задача после текущего шага).
  Приложение пишет документ и будит сессию. `seenAt`, `startAt`, `doneAt`, `result`, `error`, `refused` пишет **только** Claude после настоящего действия.
- `costs/<id>`: расход `{text, sum, at, project, kind}`. Прибыль: оплаты минус расходы.
- `settings/ui`: вид под себя `{v, theme, accent, density, home, fav, widgets, kpis, tables, views, period, notify}`.
- `leads/<id>`: добавлены `contact`, `email`, `prio` (1 высокий, 2 обычный, 3 низкий). Старые записи без них остаются верными.
- `v` в `settings/ui`: версия данных. Обновление только добавляет поля и ничего не удаляет.

## Как доходит указание
1. `sent`: Claude Code получил сигнал. Не получил: «Не отправлено», «Повторить».
2. `seenAt`: главный агент прочитал.
3. `startAt`: работающему агенту передано сообщением, либо движок поставил шаг в очередь.
4. `doneAt` и `result`: сделано. `refused`: почему нельзя, `offer`: какие действия предложить кнопками вместо этого.

Работающий агент получает сообщение между своими действиями, а не посреди команды. Уже закончивший продолжает с прежним контекстом.

## Что без сервера невозможно
- Работа агентов, когда сессия Claude Code закрыта. Нужен свой сервер и ключ Claude API, это платно отдельно от подписки.
- Цена запуска в деньгах: только с ключом API.
- Чтение переписки WhatsApp и почты: нужны подключения и доступы.
- Уведомления на закрытый телефон.

Ключи в приложение и в репозиторий не кладём никогда.

## Договор между файлами
Скрипты обычные, не модули: верхний уровень общий. Порядок: `profiles.js`, `core.js`, `metrics.js`, `table.js`, `chart.js`, основной код в `index.html`, затем экраны `analytics.js` и `console.js`.

Основной код даёт экранам: `el, at, bt, lnk, op, draw, say, save, slug, pname, NAME, lead, sheet`, а также
- `VIEW.<раздел>` и `MV.<раздел>`: функция отрисовки компьютера и телефона, экран регистрирует себя сам;
- `UI`: `settings/ui` со значениями по умолчанию; `setUI(patch)`: запись с задержкой и повтором при сбое;
- `facts()`: `Metrics.facts(...)` из текущих данных, пересчитывается только после изменения данных;
- `period()` / `setPeriod(id,a,b)`: общий период (`UI.period`), `rng()`: `Metrics.range(...)`;
- `openRows(kind, ids, title)`: открыть раздел с таблицей, отобранной по этим строкам;
- `order({kind,text,to,project,step,value})`: записать указание и разбудить Claude, вернёт `"sent" | "saved" | false`;
- `safe(name, fn)`: сбой блока показывает «Блок не открылся» и «Повторить», остальное работает;
- `saveFile(name, text)`: выгрузка.

`Table(root, {id, cols, rows, key, views, actions, expand, card, href, empty, state, error, retry})`
столбец `{k, t, w, num, hide, get(row), cell(row), filter:"set"|"text"|"num"|"date", opts, edit:{type:"select"|"text"|"date", opts, save(row, value)}, csv(row), hint}`. Настройки таблицы лежат в `UI.tables[id]` и `UI.views[id]`.

`Chart.bars(o)`, `Chart.line(o)`, `Chart.hbars(o)`: возвращают элемент с подсказкой, подписями и «Показать таблицей». `o: {title, unit, x:[подписи], series:[{t, v:[...], color}], onPick(i, s), prev}`.
