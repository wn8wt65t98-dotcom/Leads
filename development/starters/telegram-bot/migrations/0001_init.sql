-- Время записи хранится в минутах от начала дня по местному времени, остальные отметки в миллисекундах.
CREATE TABLE updates (            -- обработанные сообщения Telegram: повтор не выполняется дважды
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created INTEGER NOT NULL,
  lease INTEGER NOT NULL,         -- до этого момента сообщение считается взятым в работу
  tries INTEGER NOT NULL DEFAULT 1,
  done INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX updates_user ON updates (user_id, created);

CREATE TABLE sessions (           -- незаконченный диалог записи
  user_id INTEGER PRIMARY KEY,
  sid TEXT NOT NULL,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL
);

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,            -- совпадает с sid диалога, поэтому двойное нажатие не создаёт вторую запись
  user_id INTEGER NOT NULL,
  service TEXT NOT NULL,          -- название и цена на момент записи
  price INTEGER NOT NULL,
  day TEXT NOT NULL,              -- 2027-01-31
  start INTEGER NOT NULL,
  finish INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  cancelled_by TEXT,
  created INTEGER NOT NULL
);
CREATE INDEX bookings_day ON bookings (day, status);
CREATE INDEX bookings_user ON bookings (user_id, day);

CREATE TABLE outbox (             -- уведомления: создаются вместе с записью и ждут, пока Telegram их примет
  booking_id TEXT NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,             -- new | by_client | by_owner | unwarned: клиент не узнал, звоните
  next_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (booking_id, kind)
);
CREATE INDEX outbox_due ON outbox (sent, next_at);
