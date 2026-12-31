package ui;

import ui.internal.UiHost;

/**
 * A text that is shown in the window, for example as a heading or a description.
 *
 * <pre>
 * Label title = new Label("Welcome!");
 * window.add(title);
 * title.setText("Goodbye!");
 * </pre>
 */
public class Label extends Component {
  private String text;

  /** Creates a label with the given text. */
  public Label(String text) {
    super(UiHost.createLabel(text), 0, 0);
    this.text = text;
  }

  /** Sets the text of the label. */
  public void setText(String text) {
    this.text = text;
    UiHost.setText(id, text);
  }

  /** Returns the text of the label. */
  public String getText() {
    return text;
  }
}
