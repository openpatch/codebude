package nrw;

/**
 * A connection with explicit, line-by-line reads. Use {@link Client} for
 * automatic callbacks instead. A failed connection stays closed.
 */
public class Connection {
  private final Network.Link link;

  /** Connects to a local server or to a virtual IP in an enabled classroom task. */
  public Connection(String pServerIP, int pServerPort) {
    link = Server.connect(pServerIP, pServerPort);
  }

  boolean connected() {
    return link != null && !link.clientClosed && !link.serverClosed
        && (link.socket == 0 || Classroom.status(link.socket) == 1);
  }

  /** Waits for the next line. Returns null on failure or end of stream. */
  public String receive() {
    return link == null ? null : link.toClient.read();
  }

  /** Sends a line if the connection is still open. */
  public void send(String pMessage) {
    if (connected()) link.toServer.write(pMessage);
  }

  /** Ends the connection permanently and wakes any waiting reader. */
  public void close() {
    if (link == null) return;
    link.clientClosed = true;
    if (link.socket != 0) Classroom.close(link.socket);
  }
}
