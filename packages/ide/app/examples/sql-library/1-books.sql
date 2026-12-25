-- All books, the oldest first
SELECT title, year
FROM book
ORDER BY year;

-- Books from after 1900
SELECT title, year
FROM book
WHERE year > 1900;
