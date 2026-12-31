# @code-bude/jaja-nrw

The classes of the Zentralabitur in North Rhine-Westphalia (`List`, `Queue`, `Stack`, `BinaryTree`, …) for the Java runtime `@code-bude/jaja`.

```js
import { Jaja } from "@code-bude/jaja";
import nrw from "@code-bude/jaja-nrw";

const jaja = new Jaja({ libraries: [nrw] });
```

The IDE `@code-bude/ide` already contains it.

## SQLite databases

The SQLite version of the NRW Abitur `DatabaseConnector` opens a database
file in the Java project. Only the third constructor argument is used. Use
`:memory:` for a private database that disappears when the connector closes.

```java
import nrw.*;

public class Main {
  public static void main(String[] args) {
    DatabaseConnector db = new DatabaseConnector("", 0, "books.sqlite", "", "");
    db.executeStatement("CREATE TABLE IF NOT EXISTS books (title TEXT PRIMARY KEY)");
    db.executeStatement("INSERT OR IGNORE INTO books VALUES ('Frankenstein')");
    db.executeStatement("SELECT title FROM books ORDER BY title");
    QueryResult result = db.getCurrentQueryResult();
    if (result != null) {
      for (String[] row : result.getData()) System.out.println(row[0]);
    } else {
      System.out.println(db.getErrorMessage());
    }
    db.close();
  }
}
```

Pass exactly one SQL statement per call; additional statements are rejected
before any of them executes. Each call clears the preceding result and error. A query returns column names, types and a `String[][]` indexed by row
and column. SQL `NULL` becomes Java `null`. As in the supplied Abitur
implementation, an empty table has a row and column count of zero. You can
still read its column names.

The IDE can start from an existing SQLite file. Committed changes are saved
as project files and survive another run. Connectors to the same file in one
run share a SQLite session, including its transactions. The database is local
to the project even when classroom networking is enabled. Queries run in a
worker with a ten-second timeout and a limit of one million result cells.

## Network classes

`nrw.Server`, `nrw.Client` and `nrw.Connection` follow the public interfaces of
the NRW Abitur network classes for exams from 2018 onward. By default the
server and clients run in the same Java program. Use `localhost` or
`127.0.0.1` and a matching port. Each connection gets a distinct client
port. The simulation opens no operating system sockets.

```java
import nrw.*;

public class Main {
  public static void main(String[] args) {
    Server server = new Server(8000) {
      public void processNewConnection(String ip, int port) {}

      public void processMessage(String ip, int port, String message) {
        send(ip, port, "Echo " + message);
      }

      public void processClosingConnection(String ip, int port) {}
    };

    Connection connection = new Connection("localhost", 8000);
    connection.send("Hello");
    System.out.println(connection.receive()); // Echo Hello
    connection.close();
    server.close();
  }
}
```

Each `send` adds a line separator. `Connection.receive()` waits for the next
line and returns `null` at the end of the stream or if the connection failed.
For event-driven programs, extend `Client` and implement
`public void processMessage(String message)`. Its receiver runs on a separate
thread. Close the client when finished. The Messenger example uses two such
clients and `Server.sendToAll` with the `ui` library.

### Classroom connections

In a Java task with classroom networking enabled, the teacher and students
can each run a server. Start the server above on one device, leaving it open
instead of running the local client and calling `server.close()`. On another
device, use the virtual IP shown in the host's task panel.

```java
Connection c = new Connection("10.0.0.1", 8000);
c.send("Hello");
System.out.println(c.receive());
c.close();
```

The teacher's virtual IP is `10.0.0.1`. Each student has a different one.
`localhost` still connects to the current program. Each run can check
`"true".equals(System.getProperty("codebude.classroom"))` to decide whether
to offer classroom features. See the [teacher instructions](../../platform/server/README.md#classroom-networking).

### Optional simulation settings

Codebude adds `nrw.Network` for protocol experiments. Delivery is ordered and
reliable by default. These settings affect all connections in the current run.
For classroom connections, the sending run applies them before relaying a line;
the receiving run does not apply them a second time.

```java
Network.setDelay(250);           // milliseconds per direction
Network.setLossProbability(0.1); // drop roughly one line in ten
Network.setReordering(true);     // allow adjacent lines to arrive out of order
```

[Codebude](https://github.com/openpatch/codebude) · [MIT](https://github.com/openpatch/codebude/blob/main/LICENSE) · [Third-party licenses](https://github.com/openpatch/codebude/blob/main/THIRD-PARTY.md)
