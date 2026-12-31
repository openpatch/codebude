package nrw;

import java.util.ArrayDeque;
import java.util.Random;

/**
 * Optional Codebude simulation settings shared by the current program.
 * The default is reliable, ordered delivery with no artificial delay.
 */
public final class Network {
  private Network() {}

  private static final Random random = new Random();
  private static volatile double lossProbability;
  private static volatile int delayMs;
  private static volatile boolean reordering;

  /** Sets the probability of dropping a line, between 0 and 1. */
  public static void setLossProbability(double p) {
    if (!(p >= 0 && p <= 1)) throw new IllegalArgumentException("Expected a probability between 0 and 1.");
    lossProbability = p;
  }

  public static double getLossProbability() {
    return lossProbability;
  }

  /** Sets the minimum delay per line in milliseconds. Sending never waits. */
  public static void setDelay(int milliseconds) {
    if (milliseconds < 0) throw new IllegalArgumentException("The delay must not be negative.");
    delayMs = milliseconds;
  }

  public static int getDelay() {
    return delayMs;
  }

  /** Occasionally lets the next line on the same stream overtake a line. */
  public static void setReordering(boolean enabled) {
    reordering = enabled;
  }

  public static boolean isReordering() {
    return reordering;
  }

  static final class Link {
    final String ip;
    final int port;
    final int socket;
    final Pipe toClient = new Pipe(this, true);
    final Pipe toServer = new Pipe(this, false);
    volatile boolean clientClosed;
    volatile boolean serverClosed;
    boolean closing;

    Link(String ip, int port, int socket) {
      this.ip = ip;
      this.port = port;
      this.socket = socket;
    }
  }

  private static final class Line {
    final String text;
    final long due;

    Line(String text) {
      this(text, System.currentTimeMillis() + delayMs);
    }

    Line(String text, long due) {
      this.text = text;
      this.due = due;
    }
  }

  /** One direction of a connection. A sender's close follows its queued lines. */
  static final class Pipe {
    private final Link link;
    private final boolean toClient;
    private final ArrayDeque<Line> lines = new ArrayDeque<>();
    private Line held;

    Pipe(Link link, boolean toClient) {
      this.link = link;
      this.toClient = toClient;
    }

    synchronized void write(String message) {
      if (link.clientClosed || link.serverClosed) return;
      // println adds one terminator, so a trailing separator produces an empty line.
      for (String text : String.valueOf(message).split("\\r\\n|\\r|\\n", -1)) {
        if (link.socket == 0) enqueue(text);
        else Classroom.send(link.socket, text, delayMs, lossProbability, reordering);
      }
    }

    private void enqueue(String text) {
      if (lossProbability > 0 && random.nextDouble() < lossProbability) return;
      Line line = new Line(text);
      if (held == null && reordering && random.nextBoolean()) {
        held = line;
      } else {
        lines.add(line);
        if (held != null) {
          lines.add(held);
          held = null;
        }
      }
    }

    /** Classroom lines have already been simulated by the sending browser. */
    private void enqueueClassroom(String text) {
      lines.add(new Line(text, 0));
    }

    String read() {
      while (true) {
        synchronized (this) {
          if (toClient ? link.clientClosed : link.serverClosed) return null;
          boolean eof = toClient ? link.serverClosed : link.clientClosed;
          if (link.socket != 0) {
            // The sending browser already applied loss, delay and reordering.
            String text;
            while ((text = Classroom.read(link.socket)) != null) enqueueClassroom(text);
            eof = Classroom.status(link.socket) < 0;
          }
          long now = System.currentTimeMillis();
          // Bound the wait even if the sender never writes another line.
          if (held != null && (!reordering || eof || now >= held.due + 50)) {
            lines.add(held);
            held = null;
          }
          if (!lines.isEmpty() && lines.peek().due <= now) return lines.remove().text;
          if (eof && lines.isEmpty()) {
            if (link.socket != 0) Classroom.close(link.socket);
            return null;
          }
        }
        try {
          // Yield to the other Java threads and to the browser.
          Thread.sleep(1);
        } catch (InterruptedException e) {
          Thread.currentThread().interrupt();
          return null;
        }
      }
    }
  }
}

/** Only the school app can provide the virtual sockets for an enabled task. */
final class Classroom {
  static final boolean enabled = "true".equals(System.getProperty("codebude.classroom"));

  static native int listen(int port);
  static native int connect(String ip, int port);
  static native int status(int socket);
  static native int accept(int listener);
  static native String ip(int socket);
  static native int port(int socket);
  static native void send(int socket, String line, int delayMs, double lossProbability, boolean reordering);
  static native String read(int socket);
  static native void close(int socket);

  static boolean pause() {
    try {
      Thread.sleep(10);
      return true;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return false;
    }
  }

  static boolean opened(int socket) {
    if (socket == 0) return false;
    while (status(socket) == 0 && pause()) {}
    if (status(socket) == 1) return true;
    close(socket);
    return false;
  }
}
