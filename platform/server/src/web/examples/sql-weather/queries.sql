-- Every CSV file is a table with the name of the file.
SELECT * FROM temperatures;

-- Months in which it freezes on the mountain
SELECT month, mountain
FROM temperatures
WHERE mountain < 0
ORDER BY mountain;

-- The mean of the year
SELECT ROUND(AVG(town), 1) AS town, ROUND(AVG(mountain), 1) AS mountain
FROM temperatures;
