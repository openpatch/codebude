package nrw;

/**
 * A client that delivers each line from the server to {@link #processMessage}
 * on a separate receiver thread. Constructing the client opens the connection.
 */
public abstract class Client {
  private final Connection connection;

  public Client(String pServerIP, int pServerPort) {
    connection = new Connection(pServerIP, pServerPort);
    if (connection.connected()) {
      new Thread(() -> {
        String line;
        while ((line = connection.receive()) != null) processMessage(line);
      }, "Client " + pServerPort).start();
    }
  }

  /** Whether the connection to the server is still open. */
  public boolean isConnected() {
    return connection.connected();
  }

  /** Sends a line to the server. */
  public void send(String pMessage) {
    connection.send(pMessage);
  }

  /** Ends the connection permanently. */
  public void close() {
    connection.close();
  }

  /** Called for each incoming line, without the line separator. */
  public abstract void processMessage(String pMessage);
}
