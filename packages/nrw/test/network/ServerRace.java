package nrw;

import java.lang.reflect.Method;

/** Regression for an old classroom connection cleaning up after its replacement. */
public final class ServerRace {
  private static final class TestServer extends Server {
    TestServer() {
      super(0);
    }

    public void processNewConnection(String ip, int port) {}
    public void processMessage(String ip, int port, String message) {}
    public void processClosingConnection(String ip, int port) {}
  }

  public static void main(String[] args) throws Exception {
    TestServer server = new TestServer();
    Method accept = Server.class.getDeclaredMethod("accept", Network.Link.class);
    Method disconnect = Server.class.getDeclaredMethod("disconnect", Network.Link.class);
    accept.setAccessible(true);
    disconnect.setAccessible(true);
    Network.Link oldLink = new Network.Link("10.0.0.2", 49152, 0);
    Network.Link newLink = new Network.Link("10.0.0.2", 49152, 0);
    try {
      // Model the relay delivering a replacement before the old receiver finishes.
      accept.invoke(server, oldLink);
      accept.invoke(server, newLink);
      disconnect.invoke(server, oldLink);
      if (!server.isConnectedTo("10.0.0.2", 49152)) {
        throw new AssertionError("old cleanup removed the replacement connection");
      }
    } finally {
      disconnect.invoke(server, newLink);
      disconnect.invoke(server, oldLink);
      server.close();
    }
    Thread.sleep(50);
    System.out.println("passed");
  }
}
