-- How often was each book lent? Also those that nobody wanted
SELECT book.title, COUNT(loan.book_id) AS loans
FROM book
LEFT JOIN loan ON loan.book_id = book.id
GROUP BY book.id
ORDER BY loans DESC, book.title;

-- Authors with more than one book
SELECT author.name, COUNT(*) AS books
FROM author
JOIN book ON book.author_id = author.id
GROUP BY author.id
HAVING COUNT(*) > 1;
