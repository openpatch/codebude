-- The library of a school. This file runs first, each time.
CREATE TABLE author (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  born INTEGER
);

CREATE TABLE book (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  year INTEGER,
  author_id INTEGER NOT NULL REFERENCES author(id)
);

CREATE TABLE reader (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  class TEXT
);

CREATE TABLE loan (
  book_id INTEGER NOT NULL REFERENCES book(id),
  reader_id INTEGER NOT NULL REFERENCES reader(id),
  since TEXT NOT NULL,
  returned TEXT,
  PRIMARY KEY (book_id, reader_id, since)
);

INSERT INTO author VALUES
  (1, 'Mary Shelley', 1797),
  (2, 'Jules Verne', 1828),
  (3, 'Astrid Lindgren', 1907),
  (4, 'Erich Kästner', 1899);

INSERT INTO book VALUES
  (1, 'Frankenstein', 1818, 1),
  (2, 'Journey to the Centre of the Earth', 1864, 2),
  (3, 'Around the World in Eighty Days', 1872, 2),
  (4, 'Pippi Longstocking', 1945, 3),
  (5, 'Ronia, the Robber''s Daughter', 1981, 3),
  (6, 'Emil and the Detectives', 1929, 4);

INSERT INTO reader VALUES
  (1, 'Ada', '7a'),
  (2, 'Bilal', '7a'),
  (3, 'Cem', '7b'),
  (4, 'Dora', '8a');

INSERT INTO loan VALUES
  (1, 4, '2026-09-02', '2026-09-20'),
  (4, 1, '2026-09-05', '2026-09-12'),
  (4, 2, '2026-09-14', NULL),
  (6, 1, '2026-09-15', NULL),
  (3, 3, '2026-09-21', '2026-10-01'),
  (6, 3, '2026-08-30', '2026-09-10');
