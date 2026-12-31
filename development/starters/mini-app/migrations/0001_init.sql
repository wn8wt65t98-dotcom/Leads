CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  key TEXT NOT NULL,              -- ключ заявки со страницы: повтор не создаёт вторую
  items TEXT NOT NULL,
  total INTEGER NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  comment TEXT NOT NULL,
  created INTEGER NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0, -- дошло ли уведомление владельцу
  next_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id, key)
);
CREATE INDEX orders_due ON orders (sent, next_at);
