package nrw;

/** A local SQLite database. Look up the result or error after each statement. */
public class DatabaseConnector {
  private int connection;
  private boolean opening = true;
  private QueryResult result;
  private String message;

  /**
   * Opens a project file, creating it if needed. Use ":memory:" for a temporary
   * database. SQLite ignores the address, port, username and password.
   */
  public DatabaseConnector(String pIP, int pPort, String pDatabase, String pUsername, String pPassword) {
    connection = open(pDatabase);
  }

  /** Executes a SQL statement, replacing both the previous result and error. */
  public void executeStatement(String pSQLStatement) {
    finishOpen();
    result = null;
    if (connection == 0) {
      message = "Database closed";
      return;
    }
    int request = execute(connection, pSQLStatement);
    try {
      message = waitFor(request);
      if (message == null && names(request) != null) {
        result = new QueryResult(rows(request), names(request), types(request));
      }
    } finally {
      release(request);
    }
  }

  /** The last result, or null after an error or a statement without a result table. */
  public QueryResult getCurrentQueryResult() {
    return result;
  }

  /** The last error message, or null if the operation succeeded. */
  public String getErrorMessage() {
    finishOpen();
    return message;
  }

  /** Closes the connection. Previously returned results remain usable. */
  public void close() {
    finishOpen();
    if (connection != 0) disconnect(connection);
    connection = 0;
  }

  // A connector may be constructed in a static field. Wait for the worker
  // on first use, where Jaja can pause the calling thread.
  private void finishOpen() {
    if (!opening) return;
    int request = connection;
    String error = waitFor(request);
    if (!opening) return;
    opening = false;
    release(request);
    message = error;
    if (error != null) connection = 0;
  }

  private static String waitFor(int request) {
    while (!ready(request)) {
      try {
        Thread.sleep(1);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        return "Database operation interrupted";
      }
    }
    return error(request);
  }

  private static native int open(String path);
  private static native int execute(int connection, String sql);
  private static native boolean ready(int request);
  private static native String error(int request);
  private static native String[] names(int request);
  private static native String[] types(int request);
  private static native String[][] rows(int request);
  private static native void release(int request);
  private static native void disconnect(int connection);
}
