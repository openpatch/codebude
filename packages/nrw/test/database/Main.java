import nrw.*;

public class Main {
  private static final DatabaseConnector db = new DatabaseConnector("ignored", 42, "test.db", "user", "password");

  static void check(boolean ok, String what) {
    if (!ok) throw new RuntimeException(what + " / " + db.getErrorMessage());
  }

  static QueryResult sql(String statement) {
    db.executeStatement(statement);
    check(db.getErrorMessage() == null, statement);
    return db.getCurrentQueryResult();
  }

  public static void main(String[] args) {
    check(db.getErrorMessage() == null && db.getCurrentQueryResult() == null, "initial state");
    check(sql("CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, name TEXT, score REAL)") == null, "ddl");
    int previous = Integer.parseInt(sql("SELECT COUNT(*) FROM t").getData()[0][0]);
    System.out.println("previous=" + previous);
    sql("BEGIN");
    sql("INSERT INTO t VALUES (3, 'temporary', 4.5)");
    sql("ROLLBACK");
    check(sql("INSERT OR REPLACE INTO t VALUES (1, 'Köln', 2.5), (2, NULL, 7)") == null, "insert");
    QueryResult r = sql("SELECT name AS city, score, id FROM t ORDER BY id");
    check(r.getRowCount() == 2 && r.getColumnCount() == 3, "dimensions");
    check(r.getColumnNames()[0].equals("city"), "column label");
    check(r.getColumnTypes()[0].equals("TEXT") && r.getColumnTypes()[1].equals("REAL") && r.getColumnTypes()[2].equals("INTEGER"), "types");
    check(r.getData()[0][0].equals("Köln") && r.getData()[0][1].equals("2.5") && r.getData()[1][0] == null, "values");
    QueryResult empty = sql("SELECT name AS city FROM t WHERE 0");
    check(empty.getRowCount() == 0 && empty.getColumnCount() == 0 && empty.getColumnNames()[0].equals("city"), "empty result");
    check(empty.getColumnTypes()[0].equals("TEXT"), "empty column type");
    QueryResult lineComment = sql("-- comment\nSELECT id, score FROM t WHERE 0");
    check(lineComment.getColumnTypes()[0].equals("INTEGER") && lineComment.getColumnTypes()[1].equals("REAL"), "line comment types");
    QueryResult blockComment = sql("/* comment */ SELECT name FROM t WHERE 0");
    check(blockComment.getColumnTypes()[0].equals("TEXT"), "block comment types");
    db.executeStatement("INSERT INTO t VALUES (3, 'not written', 0); INSERT INTO t VALUES (4, 'not written', 0)");
    check(db.getErrorMessage() != null && db.getCurrentQueryResult() == null, "multiple statements");
    check(sql("SELECT COUNT(*) FROM t").getData()[0][0].equals("2"), "multiple statements do not execute");
    check(sql("SELECT 1;").getData()[0][0].equals("1"), "trailing semicolon");
    db.executeStatement("SELECT nope FROM t");
    check(db.getErrorMessage() != null && db.getCurrentQueryResult() == null, "sql error");
    check(sql("SELECT 9007199254740993").getData()[0][0].equals("9007199254740993"), "integer precision");
    check(sql("UPDATE t SET score = score + 1") == null, "result cleared");
    db.close();
    db.close();
    db.executeStatement("SELECT 1");
    check(db.getErrorMessage() != null && db.getCurrentQueryResult() == null, "closed");
    check(r.getData()[0][1].equals("2.5"), "snapshot");
    DatabaseConnector copy = new DatabaseConnector("", 0, "test.db", "", "");
    copy.executeStatement("SELECT score FROM t WHERE id = 1");
    check(copy.getCurrentQueryResult().getData()[0][0].equals("3.5"), "reopen");
    copy.close();
    DatabaseConnector temp = new DatabaseConnector("", 0, ":memory:", "", "");
    temp.executeStatement("SELECT name FROM t");
    check(temp.getErrorMessage() != null, "private database");
    temp.close();
    System.out.println("passed");
  }
}
