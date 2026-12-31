package nrw;

/** A snapshot of a database query. The first index selects a row, the second a column. */
public class QueryResult {
  private final String[][] data;
  private final String[] columnNames;
  private final String[] columnTypes;

  QueryResult(String[][] pData, String[] pColumnNames, String[] pColumnTypes) {
    data = pData;
    columnNames = pColumnNames;
    columnTypes = pColumnTypes;
  }

  /** All rows as strings. SQL NULL is represented by Java null. */
  public String[][] getData() {
    return data;
  }

  /** Column labels in query order, including aliases. */
  public String[] getColumnNames() {
    return columnNames;
  }

  /** The SQLite type of each result column. */
  public String[] getColumnTypes() {
    return columnTypes;
  }

  public int getRowCount() {
    return data == null ? 0 : data.length;
  }

  /** As in the Abitur classes, an empty table has a count of zero. */
  public int getColumnCount() {
    return getRowCount() == 0 || data[0] == null ? 0 : data[0].length;
  }
}
