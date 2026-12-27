-- Who wrote what?
SELECT author.name, book.title
FROM book
JOIN author ON author.id = book.author_id
ORDER BY author.name;

-- Which books are not back yet, and who has them?
SELECT book.title, reader.name, reader.class, loan.since
FROM loan
JOIN book ON book.id = loan.book_id
JOIN reader ON reader.id = loan.reader_id
WHERE loan.returned IS NULL;
