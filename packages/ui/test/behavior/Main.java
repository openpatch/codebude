import ui.*;

public class Main {
  private static int clicks = 0;
  private static String lastText = "";
  private static String lastAreaText = "";
  private static int areaChanges = 0;
  private static int lastSelection = -1;

  public static void main(String[] args) {
    Window window = new Window("Test", 400, 300);

    Label label = new Label("Hello");
    window.add(label);
    label.setText("World");
    System.out.println("label: " + label.getText());

    TextField field = new TextField("abc", 20) {
      public void onTextChanged() {
        lastText = getText();
      }
    };
    window.add(field);
    System.out.println("field: " + field.getText());
    field.setText("def");
    System.out.println("field after setText: " + field.getText());

    TextArea area = new TextArea(5, 30, true) {
      public void onTextChanged() {
        lastAreaText = getText();
        areaChanges++;
      }
    };
    area.setChangeListener(new ChangeListener() {
      public void onChange() {
        areaChanges += 10;
      }
    });
    window.add(area);
    area.appendLine("Line 1");
    area.appendLine("Line 2");
    System.out.println("area: " + area.getText().replace("\n", "|"));
    area.setText("Area edited");

    ListView list = new ListView() {
      public void onSelectionChanged() {
        lastSelection = getSelectedIndex();
      }
    };
    list.add("a");
    list.add("b");
    list.add("c");
    window.add(list);
    System.out.println("list size: " + list.size());
    list.setSelectedIndex(1);
    System.out.println("list selection: " + list.getSelectedItem());

    Button button = new Button("Click") {
      public void onClick() {
        clicks++;
      }
    };
    window.add(button);
    button.setClickListener(new ClickListener() {
      public void onClick() {
        clicks += 10;
      }
    });
    System.out.println("button: " + button.getText());

    ListView cleared = new ListView();
    cleared.add("a");
    cleared.add("b");
    cleared.setSelectedIndex(1);
    cleared.clear();
    cleared.add("x");
    cleared.add("y");
    window.add(cleared);
    System.out.println("cleared selection: " + cleared.getSelectedIndex() + ":" + cleared.getSelectedItem());

    Window closed = new Window("Closed", 200, 100);
    closed.add(new Label("closed label"));
    closed.show();
    closed.close();
    closed.show();
    System.out.println("closed window visible: " + closed.isVisible());

    window.show();
    System.out.println("window visible: " + window.isVisible());
    System.out.println("window title: " + window.getTitle());
    window.setTitle("New");
    System.out.println("window title new: " + window.getTitle());

    System.out.println("ready");
  }

  public static String getResult() {
    return "clicks=" + clicks + " lastText=" + lastText + " lastAreaText=" + lastAreaText
        + " areaChanges=" + areaChanges + " lastSelection=" + lastSelection;
  }
}
