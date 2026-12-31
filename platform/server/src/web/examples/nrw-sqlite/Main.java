import nrw.*;

/** Add another book or change the query to find a different author. */
public class Main {
  public static void main(String[] args) {
    DatabaseConnector db = new DatabaseConnector("", 0, "books.sqlite", "", "");
    if (db.getErrorMessage() != null) {
      System.out.println(db.getErrorMessage());
      return;
    }
    db.executeStatement("CREATE TABLE IF NOT EXISTS books (title TEXT PRIMARY KEY, author TEXT, year INTEGER)");
    db.executeStatement("INSERT OR IGNORE INTO books VALUES " +
        "('Frankenstein', 'Mary Shelley', 1818), " +
        "('The Time Machine', 'H. G. Wells', 1895), " +
        "('The Last Man', 'Mary Shelley', 1826)");

    db.executeStatement("SELECT title, year FROM books WHERE author = 'Mary Shelley' ORDER BY year");
    QueryResult result = db.getCurrentQueryResult();
    if (db.getErrorMessage() != null) {
      System.out.println(db.getErrorMessage());
    } else {
      String[][] rows = result.getData();
      for (int i = 0; i < result.getRowCount(); i++) {
        System.out.println(rows[i][0] + " (" + rows[i][1] + ")");
      }
    }
    db.close();
  }
}
