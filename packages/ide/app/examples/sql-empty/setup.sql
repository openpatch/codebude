-- The tables. This file runs first, each time.
CREATE TABLE animal (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  age INTEGER
);

INSERT INTO animal (name, age) VALUES
  ('Rex', 4),
  ('Minka', 7);
