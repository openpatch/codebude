import nrw.*;
import ui.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Clients chat via a server. The first line introduces the sender
 * with HELLO <name>. Each MESSAGE <text> becomes MESSAGE <name>: <text>.
 * Try adding a PRIVATE command or a list of connected users.
 */
public class Main {
  public static void main(String[] args) {
    if ("true".equals(System.getProperty("codebude.classroom"))) {
      classroom();
      return;
    }
    // Local demo, with both clients in this browser.
    MessengerServer server = new MessengerServer(8000);
    if (!server.isOpen()) {
      System.out.println("Port 8000 is already in use.");
      return;
    }
    new MessengerClient("Alice", "localhost");
    new MessengerClient("Bob", "localhost");
  }

  // One person hosts. Everyone else enters that person's virtual IP.
  static void classroom() {
    Window setup = new Window("Classroom Messenger", 380, 300);
    TextField name = new TextField(20);
    TextField address = new TextField("10.0.0.1", 20);
    Label status = new Label("");
    setup.add(new Label("Nickname"));
    setup.addRow(name, new Button("Host chat") {
      public void onClick() {
        if (name.getText().trim().isEmpty()) {
          status.setText("Enter a nickname first.");
          return;
        }
        MessengerServer server = new MessengerServer(8000);
        if (server.isOpen()) {
          new MessengerClient(name.getText().trim(), "localhost");
          setup.close();
        } else status.setText("Could not start the server.");
      }
    });
    setup.add(new Label("Or enter the host's virtual IP"));
    setup.addRow(address, new Button("Join chat") {
      public void onClick() {
        if (name.getText().trim().isEmpty()) {
          status.setText("Enter a nickname first.");
          return;
        }
        MessengerClient client = new MessengerClient(name.getText().trim(), address.getText().trim());
        if (client.isConnected()) setup.close();
        else status.setText("Check the address and that the host is running.");
      }
    });
    setup.add(status);
    setup.show();
  }
}

class MessengerServer extends Server {
  private final ConcurrentHashMap<String, String> names = new ConcurrentHashMap<>();

  MessengerServer(int port) {
    super(port);
  }

  @Override
  public void processNewConnection(String ip, int port) {
    send(ip, port, "WELCOME");
  }

  @Override
  public void processMessage(String ip, int port, String message) {
    String address = ip + ":" + port;
    if (message.startsWith("HELLO ")) {
      names.put(address, message.substring(6));
    } else if (message.startsWith("MESSAGE ") && names.containsKey(address)) {
      sendToAll("MESSAGE " + names.get(address) + ": " + message.substring(8));
    }
  }

  @Override
  public void processClosingConnection(String ip, int port) {
    names.remove(ip + ":" + port);
  }
}

class MessengerClient extends Client {
  private final TextArea history = new TextArea(9, 40, false);
  private final TextField input = new TextField(25);

  MessengerClient(String name, String ip) {
    super(ip, 8000);
    if (!isConnected()) return;
    Window window = new Window("Messenger — " + name, 380, 300);
    window.add(history);
    window.addRow(input, new Button("Send") {
      @Override
      public void onClick() {
        String text = input.getText().trim();
        if (text.isEmpty()) return;
        if (!isConnected()) {
          history.appendLine("— Disconnected —");
          return;
        }
        send("MESSAGE " + text);
        input.setText("");
      }
    });
    window.show();
    send("HELLO " + name);
  }

  @Override
  public void processMessage(String message) {
    if (message.startsWith("MESSAGE ")) {
      history.appendLine(message.substring(8));
    } else if (message.equals("WELCOME")) {
      history.appendLine("— Connected —");
    }
  }
}
