import nrw.*;

public class Main {
  static class Echo extends Server {
    volatile int opened;
    volatile int closed;
    volatile int lastPort;
    volatile int received;

    Echo(int port) {
      super(port);
    }

    public void processNewConnection(String ip, int port) {
      check("127.0.0.1".equals(ip) && isConnectedTo(ip, port), "peer address");
      opened++;
      lastPort = port;
      send(ip, port, "ready");
    }

    public void processMessage(String ip, int port, String message) {
      received++;
      if (message.equals("quit")) {
        closeConnection(ip, port);
      } else {
        send(ip, port, "echo " + message);
      }
    }

    public void processClosingConnection(String ip, int port) {
      if (isConnectedTo(ip, port)) send(ip, port, "bye");
      closed++;
    }
  }

  static class Listener extends Client {
    volatile String messages = "";

    Listener(int port) {
      super("localhost", port);
    }

    public void processMessage(String message) {
      messages += "[" + message + "]";
    }
  }

  static void check(boolean ok, String what) {
    if (!ok) throw new RuntimeException(what);
  }

  public static void main(String[] args) throws Exception {
    Listener failed = new Listener(8000);
    check(!failed.isConnected(), "unavailable server");
    failed.send("ignored");
    failed.close();

    Echo server = new Echo(8000);
    Echo duplicate = new Echo(8000);
    check(server.isOpen() && !duplicate.isOpen(), "exclusive bind");
    duplicate.close();
    check(new Connection("example.invalid", 8000).receive() == null, "unknown host");

    Connection first = new Connection("127.0.0.1", 8000);
    check("ready".equals(first.receive()), "blocking read");
    int port = server.lastPort;
    check(!server.isConnectedTo("other", port), "address matters");
    first.send("A\r\nB\nC\r");
    for (String line : new String[] {"A", "B", "C", ""}) {
      check(("echo " + line).equals(first.receive()), "line framing");
    }
    Listener second = new Listener(8000);
    check(second.isConnected(), "client connected");
    second.send("two");
    while (!second.messages.equals("[ready][echo two]")) Thread.sleep(1);
    check(server.opened == 2 && server.lastPort != port, "distinct clients");
    server.sendToAll("both");
    check("both".equals(first.receive()), "broadcast to connection");
    while (!second.messages.endsWith("[both]")) Thread.sleep(1);

    Network.setLossProbability(1);
    first.send("lost");
    Network.setLossProbability(0);
    Network.setDelay(10);
    long start = System.currentTimeMillis();
    first.send("delayed");
    check("echo delayed".equals(first.receive()), "loss");
    check(System.currentTimeMillis() - start >= 10, "delay");
    Network.setDelay(0);
    Network.setReordering(true);
    first.send("last");
    check("echo last".equals(first.receive()), "last line arrives");
    Network.setReordering(false);

    first.send("quit");
    check("bye".equals(first.receive()) && first.receive() == null, "remote close");
    first.close();
    first.send("ignored");
    server.closeConnection("127.0.0.1", port);
    check(!server.isConnectedTo("127.0.0.1", port), "peer removed");
    second.close();
    second.close();
    second.send("ignored");
    while (server.closed < 2) Thread.sleep(1);
    check(!second.isConnected() && server.received == 8, "closed clients");

    Listener third = new Listener(8000);
    while (!third.messages.equals("[ready]")) Thread.sleep(1);
    server.close();
    server.close();
    check(!server.isOpen() && !third.isConnected() && server.closed == 3, "shutdown");
    Echo rebound = new Echo(8000);
    check(rebound.isOpen() && !failed.isConnected(), "port reuse");
    rebound.close();
    System.out.println("passed");
  }
}
