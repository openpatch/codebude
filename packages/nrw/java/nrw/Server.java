package nrw;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/**
 * A line-oriented server. Each connection has its own receiver thread.
 * The client address and port together identify the peer for replies.
 */
public abstract class Server {
  private static final Map<Integer, Server> servers = new HashMap<>();
  private static final String LOCAL = "127.0.0.1";
  private final Map<String, Network.Link> clients = new HashMap<>();
  private final int port;
  private static final int FIRST_CLIENT_PORT = 49152;
  private int nextPort = FIRST_CLIENT_PORT;
  private volatile boolean open;
  private int listener;

  /** Starts listening immediately. An unavailable port leaves the server closed. */
  public Server(int pPort) {
    synchronized (servers) {
      port = pPort == 0 ? freePort() : pPort;
      if (port > 0 && port <= 65535 && !servers.containsKey(port)) {
        servers.put(port, this);
        open = true;
      }
    }
    if (open && Classroom.enabled) {
      listener = Classroom.listen(port);
      if (Classroom.opened(listener)) {
        new Thread(() -> listen(), "Classroom " + port).start();
      } else {
        close();
      }
    }
  }

  private void listen() {
    while (open && Classroom.status(listener) == 1) {
      int socket = Classroom.accept(listener);
      if (socket == 0) {
        if (!Classroom.pause()) break;
      } else {
        accept(new Network.Link(Classroom.ip(socket), Classroom.port(socket), socket));
      }
    }
    close();
  }

  private static int freePort() {
    for (int p = 49152; p <= 65535; p++) {
      if (!servers.containsKey(p)) return p;
    }
    return -1;
  }

  /** Whether this server is accepting connections. */
  public boolean isOpen() {
    return open;
  }

  static Network.Link connect(String ip, int port) {
    if (!LOCAL.equals(ip) && !"localhost".equalsIgnoreCase(ip) && !"::1".equals(ip)) {
      if (!Classroom.enabled || ip == null || !ip.startsWith("10.")) return null;
      int socket = Classroom.connect(ip, port);
      return Classroom.opened(socket) ? new Network.Link(ip, port, socket) : null;
    }
    synchronized (servers) {
      Server server = servers.get(port);
      return server == null ? null : server.accept();
    }
  }

  private Network.Link accept() {
    int start = nextPort;
    int candidate;
    do {
      candidate = nextPort;
      nextPort = candidate == 65535 ? FIRST_CLIENT_PORT : candidate + 1;
      if (candidate != port && !clients.containsKey(LOCAL + ":" + candidate)) break;
      if (nextPort == start) return null;
    } while (true);
    Network.Link link = new Network.Link(LOCAL, candidate, 0);
    accept(link);
    return link;
  }

  private void accept(Network.Link link) {
    clients.put(link.ip + ":" + link.port, link);
    new Thread(() -> {
      if (link.serverClosed) return;
      processNewConnection(link.ip, link.port);
      String line;
      while ((line = link.toServer.read()) != null) {
        processMessage(link.ip, link.port, line);
      }
      finish(link, false);
    }, "Server " + port + " / " + link.port).start();
  }

  private Network.Link find(String ip, int port) {
    synchronized (servers) {
      return clients.get(ip + ":" + port);
    }
  }

  /** Whether this client is connected. */
  public boolean isConnectedTo(String pClientIP, int pClientPort) {
    return find(pClientIP, pClientPort) != null;
  }

  /** Sends a line to one connected client. */
  public void send(String pClientIP, int pClientPort, String pMessage) {
    Network.Link link = find(pClientIP, pClientPort);
    if (link != null) link.toClient.write(pMessage);
  }

  /** Sends a line to every connected client. */
  public void sendToAll(String pMessage) {
    synchronized (servers) {
      for (Network.Link link : clients.values()) link.toClient.write(pMessage);
    }
  }

  /** Ends one connection. Repeated closes have no effect. */
  public void closeConnection(String pClientIP, int pClientPort) {
    Network.Link link = find(pClientIP, pClientPort);
    if (link != null) finish(link, true);
  }

  private void finish(Network.Link link, boolean initiatedHere) {
    synchronized (servers) {
      if (link.closing) return;
      link.closing = true;
    }
    // The Abitur server can still send a final line in its own close callback.
    // On end of stream the peer has already left when the callback runs.
    if (!initiatedHere) disconnect(link);
    try {
      processClosingConnection(link.ip, link.port);
    } finally {
      if (initiatedHere) disconnect(link);
    }
  }

  private void disconnect(Network.Link link) {
    synchronized (servers) {
      link.serverClosed = true;
      // A late cleanup for an old connection must not remove its replacement.
      clients.remove(link.ip + ":" + link.port, link);
      if (link.socket != 0) Classroom.close(link.socket);
    }
  }

  /** Stops listening and ends all remaining connections. */
  public void close() {
    ArrayList<Network.Link> remaining;
    synchronized (servers) {
      if (!open) return;
      open = false;
      servers.remove(port);
      if (listener != 0) Classroom.close(listener);
      remaining = new ArrayList<>(clients.values());
    }
    for (Network.Link link : remaining) finish(link, true);
  }

  /** Called before the first message from a new client. */
  public abstract void processNewConnection(String pClientIP, int pClientPort);

  /** Called for each incoming line, without the line separator. */
  public abstract void processMessage(String pClientIP, int pClientPort, String pMessage);

  /** Called once when this connection ends. */
  public abstract void processClosingConnection(String pClientIP, int pClientPort);
}
